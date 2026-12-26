import { z } from 'zod';
import { id } from '../lib/http.js';
import { lockRow } from '../lib/db.js';
import { conflict, notFound, unprocessable } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { getSettings } from '../lib/settings.js';
import { balanceInclude, lessonBalance } from './lessons.js';
import { formatRupees } from '../lib/time.js';

export const enrolInput = z.object({ learnerId: id, courseId: id, lessons: z.number().int().min(1).max(60).optional() });

export async function createEnrollment(tx, req, { learnerId, courseId, lessons }) {
  if (!(await lockRow(tx, 'Learner', learnerId))) throw notFound('Learner');
  const [course, learner] = await Promise.all([tx.course.findUnique({ where: { id: courseId } }), tx.learner.findUnique({ where: { id: learnerId } })]);
  if (!course?.isActive) throw unprocessable('That course is not open for enrolment', 'COURSE_INACTIVE');
  if (course.requiresLicence && !learner.holdsDrivingLicence) throw unprocessable('This course is only for people who already hold a driving licence', 'LICENCE_REQUIRED');
  const existing = await tx.enrollment.findFirst({ where: { learnerId, status: 'ACTIVE', course: { vehicleType: course.vehicleType } }, include: { course: true } });
  if (existing) throw conflict(`This learner is already enrolled in ${existing.course.name}. Upgrade or add lessons instead.`, 'ALREADY_ENROLLED');
  const perLesson = course.pricingModel === 'PER_LESSON';
  if (perLesson && !lessons) throw unprocessable('Choose how many lessons to book', 'LESSONS_REQUIRED');
  const quantity = perLesson ? lessons : 1;
  const amountPaise = course.pricePaise * quantity;
  const enrollment = await tx.enrollment.create({
    data: {
      learnerId, courseId, pricePaise: amountPaise, lessonsIncluded: perLesson ? lessons : course.lessonCount, lessonMinutes: course.lessonMinutes,
      charges: { create: { category: perLesson ? 'REFRESHER' : 'COURSE_FEE', description: course.name, quantity, unitPaise: course.pricePaise, amountPaise, createdById: req.user.id } },
    },
  });
  await audit(tx, req, 'enrolment.created', 'Enrollment', enrollment.id, { course: course.code, amountPaise });
  return enrollment;
}

/** Sells additional lessons at the configured price. */
export async function addLessons(tx, req, enrollmentId, quantity) {
  if (!(await lockRow(tx, 'Enrollment', enrollmentId))) throw notFound('Enrolment');
  const e = await tx.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: true } });
  if (!['ACTIVE', 'COMPLETED'].includes(e.status)) throw unprocessable('Lessons can only be added to a current enrolment', 'ENROLMENT_INACTIVE');
  const perLesson = e.course.pricingModel === 'PER_LESSON';
  const unitPaise = e.course.extraLessonPricePaise ?? (perLesson ? e.course.pricePaise : (await getSettings(tx))['pricing.extra_lesson_paise']);
  await tx.charge.create({ data: { enrollmentId, category: perLesson ? 'REFRESHER' : 'ADDITIONAL_LESSON', description: `${quantity} additional lesson${quantity > 1 ? 's' : ''}`, quantity, unitPaise, amountPaise: unitPaise * quantity, createdById: req.user.id } });
  await audit(tx, req, 'enrolment.lessons_added', 'Enrollment', enrollmentId, { quantity, unitPaise });
  return tx.enrollment.update({ where: { id: enrollmentId }, data: { extraLessons: { increment: quantity }, status: 'ACTIVE', completedAt: null } });
}

/**
 * Upgrades to a dearer course of the same vehicle type. The old enrolment keeps its price,
 * charges, payments and lessons; the new one charges only the difference and carries the
 * lessons already used. Upcoming bookings move across.
 */
export async function upgradeEnrollment(tx, req, enrollmentId, courseId) {
  if (!(await lockRow(tx, 'Enrollment', enrollmentId))) throw notFound('Enrolment');
  const old = await tx.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: true, modules: true, ...balanceInclude } });
  const target = await tx.course.findUnique({ where: { id: courseId } });
  if (!['ACTIVE', 'COMPLETED'].includes(old.status)) throw unprocessable('Only a current enrolment can be upgraded', 'ENROLMENT_INACTIVE');
  if (!target?.isActive || target.vehicleType !== old.course.vehicleType || target.pricingModel !== 'PACKAGE' || old.course.pricingModel !== 'PACKAGE' || target.pricePaise <= old.pricePaise) {
    throw unprocessable('Choose a higher package for the same vehicle type', 'INVALID_UPGRADE');
  }
  const { used } = lessonBalance(old);
  const difference = target.pricePaise - old.pricePaise;
  await tx.enrollment.update({ where: { id: old.id }, data: { status: 'UPGRADED', completedAt: new Date() } });
  const next = await tx.enrollment.create({
    data: {
      learnerId: old.learnerId, courseId, pricePaise: target.pricePaise, lessonsIncluded: target.lessonCount, extraLessons: old.extraLessons, carriedLessons: used, lessonMinutes: target.lessonMinutes, upgradedFromId: old.id,
      charges: { create: { category: 'COURSE_FEE', description: `Upgrade from ${old.course.name} to ${target.name} (full price ${formatRupees(target.pricePaise)})`, unitPaise: difference, amountPaise: difference, createdById: req.user.id } },
    },
  });
  await tx.booking.updateMany({ where: { enrollmentId: old.id, status: 'SCHEDULED' }, data: { enrollmentId: next.id } });
  // Theory and simulator sessions already done count towards the matching new modules.
  const [before, after] = await Promise.all([tx.courseModule.findMany({ where: { courseId: old.courseId } }), tx.courseModule.findMany({ where: { courseId } })]);
  for (const p of old.modules) {
    const from = before.find((m) => m.id === p.moduleId);
    const to = after.find((m) => m.kind === from?.kind && m.title === from?.title);
    if (to) await tx.moduleProgress.create({ data: { enrollmentId: next.id, moduleId: to.id, completedSessions: Math.min(p.completedSessions, to.sessions) } });
  }
  await audit(tx, req, 'enrolment.upgraded', 'Enrollment', next.id, { from: old.id, differencePaise: difference });
  return next;
}
