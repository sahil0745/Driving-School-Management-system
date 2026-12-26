import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { db, lockRow, transaction } from '../lib/db.js';
import { badRequest, notFound } from '../lib/errors.js';
import { created, email, instant, ok, paise, phone, text, validate } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { can, role } from '../middleware/auth.js';
import { createAccount } from '../services/learners.js';
import { bookingInclude } from '../services/scheduling.js';
import { slimBooking } from '../services/progress.js';
import { balanceInclude, lessonBalance } from '../services/lessons.js';

export const instructorsRouter = Router();
const view = can('instructors.view', 'instructors.manage');
const manage = can('instructors.manage');
const profile = { gender: z.enum(['FEMALE', 'MALE', 'OTHER']), licenceNumber: text(40), teaches: z.array(z.enum(['CAR', 'SCOOTER'])).min(1).transform((v) => [...new Set(v)]) };

instructorsRouter.get('/me/learners', role('INSTRUCTOR'), async (req, res) => {
  const learners = await db.learner.findMany({
    where: { bookings: { some: { instructorId: req.user.instructorId } } },
    include: { user: { select: { name: true, phone: true } }, enrollments: { orderBy: { createdAt: 'desc' }, take: 1, include: { course: { select: { name: true } }, ...balanceInclude } }, bookings: { where: { lesson: { isNot: null } }, orderBy: { startAt: 'desc' }, take: 1, include: { lesson: true, instructor: { include: { user: true } } } } },
  });
  ok(res, learners.map((l) => {
    const last = l.bookings[0];
    return { id: l.id, name: l.user.name, phone: l.user.phone, course: l.enrollments[0]?.course.name, balance: l.enrollments[0] && lessonBalance(l.enrollments[0]), lastLesson: last && { at: last.startAt, rating: last.lesson.rating, nextFocus: last.lesson.nextFocus, handoverNote: last.lesson.handoverNote, by: last.instructor.user.name } };
  }));
});

instructorsRouter.get('/', view, async (req, res) => {
  const rows = await db.instructor.findMany({
    orderBy: { user: { name: 'asc' } },
    include: { user: { select: { id: true, name: true, email: true, phone: true, isActive: true } }, shifts: { orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }] }, leaves: { where: { endAt: { gt: new Date() } }, orderBy: { startAt: 'asc' } }, _count: { select: { bookings: { where: { status: 'SCHEDULED', startAt: { gt: new Date() } } } } } },
  });
  // Pay rates are financial data.
  ok(res, rows.map(({ ratePerLessonPaise, ...i }) => ({ ...i, ...(req.user.permissions.has('finance.view') && { ratePerLessonPaise }) })));
});
instructorsRouter.post('/', manage, validate({ body: z.object({ name: text(100), email, phone, ...profile, ratePerLessonPaise: paise.default(0) }) }), async (req, res) => {
  const { name, email: address, phone: number, ...data } = req.valid.body;
  created(res, await transaction(async (tx) => {
    const { user, activationToken } = await createAccount(tx, { name, email: address, phone: number, roleName: 'INSTRUCTOR', instructor: { create: data } });
    await audit(tx, req, 'instructor.created', 'User', user.id);
    return { userId: user.id, activationUrl: `${config.APP_URL}/reset-password#${activationToken}` };
  }));
});
instructorsRouter.patch('/:id', manage, validate({ body: z.object({ name: text(100), phone, ...profile, ratePerLessonPaise: paise }).partial() }), async (req, res) => {
  const { name, phone: number, ...data } = req.valid.body;
  ok(res, await transaction(async (tx) => {
    await audit(tx, req, 'instructor.updated', 'Instructor', req.params.id, data);
    return tx.instructor.update({ where: { id: req.params.id }, data: { ...data, user: { update: { name, phone: number } } } });
  }));
});

const shift = z.object({ weekday: z.number().int().min(0).max(6), startMinute: z.number().int().min(0).max(1440), endMinute: z.number().int().min(0).max(1440) }).refine((s) => s.startMinute < s.endMinute, 'A shift must end after it starts');
/** Lessons that no longer fit. They are reported for staff to resolve, never silently moved. */
const stranded = async (tx, instructorId, where) => (await tx.booking.findMany({ where: { instructorId, status: 'SCHEDULED', startAt: { gt: new Date() }, ...where }, include: bookingInclude, orderBy: { startAt: 'asc' } }));

instructorsRouter.put('/:id/shifts', manage, validate({ body: z.object({ shifts: z.array(shift).max(21) }) }), async (req, res) => {
  const { shifts } = req.valid.body;
  if (shifts.some((a, i) => shifts.some((b, j) => i < j && a.weekday === b.weekday && a.startMinute < b.endMinute && a.endMinute > b.startMinute))) throw badRequest('Two shifts on the same day overlap', 'SHIFT_OVERLAP');
  await transaction(async (tx) => {
    if (!(await lockRow(tx, 'Instructor', req.params.id))) throw notFound('Instructor');
    await tx.instructorShift.deleteMany({ where: { instructorId: req.params.id } });
    await tx.instructorShift.createMany({ data: shifts.map((s) => ({ ...s, instructorId: req.params.id })) });
    await audit(tx, req, 'instructor.shifts_changed', 'Instructor', req.params.id);
  });
  ok(res, { saved: true });
});

const leaveBody = z.object({ startAt: instant, endAt: instant, reason: text(200) }).refine((l) => l.startAt < l.endAt, 'Leave must end after it starts');
instructorsRouter.post('/me/leaves', role('INSTRUCTOR'), validate({ body: leaveBody }), async (req, res) => {
  created(res, await db.instructorLeave.create({ data: { ...req.valid.body, instructorId: req.user.instructorId, status: 'PENDING' } }));
});
instructorsRouter.get('/me/leaves', role('INSTRUCTOR'), async (req, res) => ok(res, await db.instructorLeave.findMany({ where: { instructorId: req.user.instructorId }, orderBy: { startAt: 'desc' }, take: 20 })));
instructorsRouter.post('/:id/leaves', manage, validate({ body: leaveBody }), async (req, res) => {
  created(res, await transaction(async (tx) => {
    // The same row lock is taken when booking, so leave and bookings cannot race.
    if (!(await lockRow(tx, 'Instructor', req.params.id))) throw notFound('Instructor');
    const leave = await tx.instructorLeave.create({ data: { ...req.valid.body, instructorId: req.params.id } });
    await audit(tx, req, 'instructor.leave_added', 'Instructor', req.params.id);
    return { leave, affected: (await stranded(tx, req.params.id, { blockStartAt: { lt: leave.endAt }, endAt: { gt: leave.startAt } })).map(slimBooking) };
  }));
});
instructorsRouter.patch('/:id/leaves/:leaveId', manage, validate({ body: z.object({ status: z.enum(['APPROVED', 'REJECTED']) }) }), async (req, res) => {
  ok(res, await transaction(async (tx) => {
    if (!(await lockRow(tx, 'Instructor', req.params.id))) throw notFound('Instructor');
    const leave = await tx.instructorLeave.update({ where: { id: req.params.leaveId, instructorId: req.params.id }, data: req.valid.body });
    await audit(tx, req, `instructor.leave_${leave.status.toLowerCase()}`, 'Instructor', req.params.id);
    return { leave, affected: leave.status === 'APPROVED' ? (await stranded(tx, req.params.id, { blockStartAt: { lt: leave.endAt }, endAt: { gt: leave.startAt } })).map(slimBooking) : [] };
  }));
});
instructorsRouter.delete('/:id/leaves/:leaveId', manage, async (req, res) => {
  await transaction(async (tx) => {
    await tx.instructorLeave.delete({ where: { id: req.params.leaveId, instructorId: req.params.id } });
    await audit(tx, req, 'instructor.leave_removed', 'Instructor', req.params.id);
  });
  ok(res, { removed: true });
});
