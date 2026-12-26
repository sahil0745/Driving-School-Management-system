import { db } from '../lib/db.js';
import { notFound } from '../lib/errors.js';
import { getSettings } from '../lib/settings.js';
import { bookingInclude } from './scheduling.js';
import { lessonBalance } from './lessons.js';
import { documentStatus, licenceFacts } from './licence.js';

const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

/** Full progress view for one learner, computed from recorded lessons and assessments. */
export async function learnerProgress(learnerId) {
  const [learner, settings, tests] = await Promise.all([
    db.learner.findUnique({
      where: { id: learnerId },
      include: {
        user: { select: { name: true } }, licence: { include: { appointments: { orderBy: { attemptNumber: 'desc' } } } }, documents: { select: { type: true, status: true } },
        mockAttempts: { orderBy: { createdAt: 'desc' }, take: 20, include: { test: { select: { title: true } } } },
        enrollments: { orderBy: { createdAt: 'desc' }, include: { course: { include: { modules: { orderBy: { position: 'asc' } }, skills: { orderBy: { position: 'asc' }, include: { skill: true } } } }, modules: true, bookings: { orderBy: { startAt: 'desc' }, include: bookingInclude } } },
      },
    }),
    getSettings(),
    db.mockTest.count({ where: { isActive: true } }),
  ]);
  if (!learner) throw notFound('Learner');
  const current = learner.enrollments.find((e) => e.status === 'ACTIVE') ?? learner.enrollments[0] ?? null;
  const lessons = learner.enrollments.flatMap((e) => e.bookings).filter((b) => b.lesson).sort((a, b) => b.startAt - a.startAt);

  // Latest score per skill, with the previous one to show direction.
  const scores = new Map();
  for (const b of lessons) for (const s of b.lesson.skills) scores.set(s.skillId, [...(scores.get(s.skillId) ?? []), s.score]);
  const skills = (current?.course.skills ?? []).map(({ skill }) => {
    const s = scores.get(skill.id) ?? [];
    return { id: skill.id, name: skill.name, score: s[0] ?? null, previous: s[1] ?? null };
  });
  const balance = current && lessonBalance(current);
  const skillAverage = avg(skills.filter((s) => s.score).map((s) => s.score));
  const facts = licenceFacts(learner.licence, settings);
  const documents = documentStatus(learner.documents, settings['licence.required_documents']);

  const criteria = [
    { label: `At least ${settings['readiness.min_lesson_percent']}% of lessons completed`, met: Boolean(balance && balance.percent >= settings['readiness.min_lesson_percent']), detail: balance ? `${balance.percent}% done` : 'No enrolment' },
    { label: `Average skill score of ${settings['readiness.min_skill_average']} or more`, met: skillAverage !== null && skillAverage >= settings['readiness.min_skill_average'], detail: skillAverage === null ? 'Not assessed yet' : `${skillAverage} of 5` },
    { label: 'Passed a theory mock test', met: learner.mockAttempts.some((a) => a.passed), detail: learner.mockAttempts.length ? `Best score ${Math.max(...learner.mockAttempts.map((a) => a.percent))}%` : tests ? 'Not attempted yet' : 'No tests available' },
    { label: 'Learner Licence valid and waiting period over', met: facts.eligibleToday, detail: !facts.hasLicence ? 'Not recorded yet' : facts.isExpired ? 'Expired' : facts.eligibleToday ? 'Eligible now' : `Eligible from ${facts.earliestTestDate}` },
  ];
  const upcoming = learner.enrollments.flatMap((e) => e.bookings).filter((b) => b.status === 'SCHEDULED' && b.startAt > new Date()).sort((a, b) => a.startAt - b.startAt);

  return {
    learnerId, name: learner.user.name,
    enrollment: current && {
      id: current.id, status: current.status, course: { id: current.course.id, name: current.course.name, vehicleType: current.course.vehicleType }, balance,
      modules: current.course.modules.filter((m) => m.kind !== 'PRACTICAL').map((m) => ({ id: m.id, kind: m.kind, title: m.title, sessions: m.sessions, completed: current.modules.find((p) => p.moduleId === m.id)?.completedSessions ?? 0 })),
    },
    upcoming: upcoming.slice(0, 10).map(slimBooking),
    skills, skillAverage,
    lessons: lessons.slice(0, 30).map((b) => ({ ...slimBooking(b), feedback: publicFeedback(b.lesson) })),
    mockAttempts: learner.mockAttempts.map((a) => ({ id: a.id, title: a.test.title, percent: a.percent, passed: a.passed, createdAt: a.createdAt })),
    readiness: { ready: criteria.every((c) => c.met), met: criteria.filter((c) => c.met).length, criteria },
    licence: learner.licence && { status: learner.licence.status, ...facts, nextAppointment: learner.licence.appointments.find((a) => ['REQUESTED', 'CONFIRMED'].includes(a.status)) ?? null },
    documentsComplete: documents.complete,
  };
}

export const slimBooking = (b) => ({
  id: b.id, startAt: b.startAt, endAt: b.endAt, status: b.status, pickupLocation: b.pickupLocation,
  instructor: { id: b.instructor.id, name: b.instructor.user.name }, vehicle: { registrationNumber: b.vehicle.registrationNumber, model: b.vehicle.model },
});
// Handover notes are for instructors and staff, so learners and parents never receive them.
const publicFeedback = (l) => ({
  summary: l.summary, rating: l.rating, strengths: l.strengths, improvements: l.improvements, recommendations: l.recommendations, nextFocus: l.nextFocus,
  skills: l.skills.map((s) => ({ name: s.skill.name, score: s.score })),
});
