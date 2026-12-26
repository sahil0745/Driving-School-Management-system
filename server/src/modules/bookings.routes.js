import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../lib/db.js';
import { badRequest, notFound, unprocessable } from '../lib/errors.js';
import { created, dateOnly, id, instant, ok, optText, text, validate } from '../lib/http.js';
import { DAY, addDays, fromLocal, today } from '../lib/time.js';
import { getSettings } from '../lib/settings.js';
import { assertLearnerAccess, can, has } from '../middleware/auth.js';
import { bookingInclude, cancelBooking, createBooking, findSlots, reassignBooking, rescheduleBooking, setLessonStatus } from '../services/scheduling.js';
import { notify } from '../services/events.js';

export const bookingsRouter = Router();

/** What each role may see of a booking. Contact details go only to people who need them. */
function present(user, b) {
  const staff = has(user, 'bookings.manage');
  const teaching = user.instructorId === b.instructorId;
  const own = user.learnerId === b.learnerId;
  return {
    ...b,
    learner: { id: b.learner.id, name: b.learner.user.name, phone: staff || teaching || own ? b.learner.user.phone : null },
    instructor: { id: b.instructor.id, name: b.instructor.user.name, phone: staff || own ? b.instructor.user.phone : null },
    course: b.enrollment.course, enrollment: undefined, cancelledById: undefined, createdById: undefined,
    lesson: b.lesson && { ...b.lesson, handoverNote: staff || user.instructorId ? b.lesson.handoverNote : undefined },
  };
}
const canSee = (user, b) => has(user, 'bookings.manage') || b.instructorId === user.instructorId || b.learnerId === user.learnerId;

bookingsRouter.get('/', validate({ query: z.object({ from: dateOnly.optional(), to: dateOnly.optional(), instructorId: id.optional(), vehicleId: id.optional(), learnerId: id.optional(), status: z.string().max(80).optional(), order: z.enum(['asc', 'desc']).default('asc'), limit: z.coerce.number().int().min(1).max(500).default(300) }) }), async (req, res) => {
  const q = req.valid.query;
  const from = q.from ?? today();
  const to = q.to ?? addDays(from, 6);
  if ((Date.parse(to) - Date.parse(from)) / DAY > 400) throw badRequest('Choose a shorter date range');
  const where = { startAt: { gte: fromLocal(from), lt: new Date(fromLocal(to).getTime() + DAY) }, instructorId: q.instructorId, vehicleId: q.vehicleId, learnerId: q.learnerId };
  const statuses = q.status?.split(',').filter((s) => ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'LATE_CANCELLED', 'NO_SHOW'].includes(s));
  if (statuses?.length) where.status = { in: statuses };
  if (!has(req.user, 'bookings.manage')) {
    if (req.user.instructorId) where.instructorId = req.user.instructorId;
    else if (req.user.learnerId) where.learnerId = req.user.learnerId;
    else return ok(res, []);
  }
  const rows = await db.booking.findMany({ where, include: bookingInclude, orderBy: { startAt: q.order }, take: q.limit });
  ok(res, rows.map((b) => present(req.user, b)));
});

bookingsRouter.get('/slots', validate({ query: z.object({ enrollmentId: id, date: dateOnly, instructorId: id.optional(), excludeId: id.optional() }) }), async (req, res) => {
  const e = await db.enrollment.findUnique({ where: { id: req.valid.query.enrollmentId }, select: { learnerId: true } });
  if (!e) throw notFound('Enrolment');
  await assertLearnerAccess(req.user, e.learnerId, 'private');
  ok(res, await findSlots(req.valid.query));
});

/** Policy facts the booking screens display. */
bookingsRouter.get('/policy', async (_req, res) => {
  const s = await getSettings();
  ok(res, { cancelWindowHours: s['booking.cancel_window_hours'], maxAdvanceDays: s['booking.max_advance_days'], pickupBufferMinutes: s['booking.pickup_buffer_minutes'], openMinute: s['school.open_minute'], closeMinute: s['school.close_minute'] });
});

const learnerOrStaff = (req, _res, next) => { if (!has(req.user, 'bookings.manage') && !req.user.learnerId) throw notFound('Booking'); next(); };

bookingsRouter.post('/', learnerOrStaff, validate({ body: z.object({ enrollmentId: id, startAt: instant, instructorId: id.nullish(), vehicleId: id.nullish(), pickupLocation: optText(200) }) }), async (req, res) => created(res, present(req.user, await createBooking(req.user, req.valid.body))));

bookingsRouter.get('/:id', async (req, res) => {
  const b = await db.booking.findUnique({ where: { id: req.params.id }, include: { ...bookingInclude, history: { orderBy: { createdAt: 'asc' } } } });
  if (!b || !canSee(req.user, b)) throw notFound('Booking');
  ok(res, { ...present(req.user, b), history: b.history.map(({ change, reason, actorName, createdAt, before, after }) => ({ change, reason, actorName, createdAt, before, after })) });
});
bookingsRouter.post('/:id/reschedule', learnerOrStaff, validate({ body: z.object({ startAt: instant, instructorId: id.nullish(), vehicleId: id.nullish(), reason: optText(300) }) }), async (req, res) => ok(res, present(req.user, await rescheduleBooking(req.user, req.params.id, req.valid.body))));
bookingsRouter.post('/:id/cancel', learnerOrStaff, validate({ body: z.object({ reason: text(300), bySchool: z.boolean().default(false) }) }), async (req, res) => ok(res, present(req.user, await cancelBooking(req.user, req.params.id, req.valid.body))));
bookingsRouter.post('/:id/reassign', can('bookings.manage'), validate({ body: z.object({ vehicleId: id.optional(), instructorId: id.optional(), reason: optText(300) }).refine((b) => b.vehicleId || b.instructorId, 'Choose a vehicle or instructor') }), async (req, res) => ok(res, present(req.user, await reassignBooking(req.user, req.params.id, req.valid.body))));

for (const action of ['start', 'complete', 'no-show']) {
  bookingsRouter.post(`/:id/${action}`, can('lessons.teach', 'bookings.manage'), async (req, res) => ok(res, present(req.user, await setLessonStatus(req.user, req.params.id, action))));
}

const feedback = z.object({
  summary: text(1500), rating: z.number().int().min(1).max(5), strengths: optText(600), improvements: optText(600), recommendations: optText(600), nextFocus: optText(300), handoverNote: optText(600),
  skills: z.array(z.object({ skillId: id, score: z.number().int().min(1).max(5) })).min(1, 'Score at least one skill').max(40),
});
bookingsRouter.put('/:id/feedback', can('lessons.teach'), validate({ body: feedback }), async (req, res) => {
  const { skills, ...data } = req.valid.body;
  const b = await transaction(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: req.params.id }, include: { enrollment: { include: { course: { include: { skills: true } } } }, learner: true } });
    if (!booking || booking.instructorId !== req.user.instructorId) throw notFound('Booking');
    if (booking.status !== 'COMPLETED') throw unprocessable('Mark the lesson complete before adding feedback', 'NOT_COMPLETED');
    const allowed = new Set(booking.enrollment.course.skills.map((s) => s.skillId));
    if (skills.some((s) => !allowed.has(s.skillId))) throw badRequest('One of those skills is not part of this course', 'INVALID_SKILL');
    const lesson = await tx.lessonRecord.upsert({ where: { bookingId: booking.id }, create: { ...data, bookingId: booking.id }, update: data });
    await tx.lessonSkill.deleteMany({ where: { lessonId: lesson.id } });
    await tx.lessonSkill.createMany({ data: [...new Map(skills.map((s) => [s.skillId, { ...s, lessonId: lesson.id }])).values()] });
    await notify(tx, [booking.learner.userId], 'New lesson feedback', `${req.user.name} has reviewed your lesson.`);
    return tx.booking.findUnique({ where: { id: booking.id }, include: bookingInclude });
  });
  ok(res, present(req.user, b));
});
