import { db, lockRow, transaction } from '../lib/db.js';
import { conflict, forbidden, notFound, unprocessable } from '../lib/errors.js';
import { getSettings } from '../lib/settings.js';
import { DAY, HOUR, MIN, dateStr, dayRange, formatInstant, fromLocal, overlaps, today, toLocal } from '../lib/time.js';
import { has } from '../middleware/auth.js';
import { balanceInclude, lessonBalance } from './lessons.js';
import { consentingRecipient, emitEvent, notify } from './events.js';

const OCCUPYING = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'];
const issue = (code, message) => ({ code, message });

export const bookingInclude = {
  learner: { select: { id: true, pickupLocation: true, prefersWomanInstructor: true, contactConsent: true, user: { select: { id: true, name: true, phone: true, email: true } } } },
  instructor: { select: { id: true, gender: true, user: { select: { id: true, name: true, phone: true } } } },
  vehicle: { select: { id: true, registrationNumber: true, model: true, type: true, status: true } },
  enrollment: { select: { id: true, course: { select: { id: true, name: true, code: true, vehicleType: true } } } },
  lesson: { include: { skills: { include: { skill: true } } } },
};

// ───────────── Rules ─────────────

/** Loads everything the rules need for one school day. */
async function loadContext(tx, date, settings) {
  const day = dayRange(date);
  const [bookings, instructors, vehicles] = await Promise.all([
    tx.booking.findMany({
      where: { status: { in: OCCUPYING }, blockStartAt: { lt: day.lt }, endAt: { gt: day.gte } },
      select: { id: true, instructorId: true, vehicleId: true, learnerId: true, startAt: true, endAt: true, blockStartAt: true },
    }),
    tx.instructor.findMany({
      include: {
        user: { select: { id: true, name: true, isActive: true } },
        shifts: { where: { weekday: toLocal(day.gte).weekday } },
        leaves: { where: { status: 'APPROVED', startAt: { lt: day.lt }, endAt: { gt: day.gte } } },
      },
    }),
    tx.vehicle.findMany({
      include: { maintenance: { where: { status: { in: ['SCHEDULED', 'OPEN'] }, kind: { not: 'ISSUE_REPORT' }, startAt: { lt: day.lt }, OR: [{ endAt: null }, { endAt: { gt: day.gte } }] } } },
    }),
  ]);
  const group = (key) => Map.groupBy(bookings, (b) => b[key]);
  return { settings, instructors, vehicles, byInstructor: group('instructorId'), byVehicle: group('vehicleId'), byLearner: group('learnerId') };
}

const busy = (list, start, end, excludeId, field = 'blockStartAt') =>
  (list ?? []).some((b) => b.id !== excludeId && overlaps(start, end, b[field], b.endAt));

/** Pickup lessons occupy the car and instructor for travel time before the lesson. */
export function lessonWindow({ startAt, minutes, pickup, settings }) {
  const endAt = new Date(startAt.getTime() + minutes * MIN);
  const blockStartAt = new Date(startAt.getTime() - (pickup ? settings['booking.pickup_buffer_minutes'] * MIN : 0));
  return { startAt, endAt, blockStartAt };
}

function timeIssues({ startAt, endAt }, ctx) {
  const s = toLocal(startAt);
  const e = toLocal(endAt);
  const open = ctx.settings['school.open_minute'];
  const close = ctx.settings['school.close_minute'];
  if (startAt <= new Date()) return [issue('IN_PAST', 'Lessons can only be booked for a future time')];
  if (s.date !== e.date || s.minute < open || e.minute > close) return [issue('OUTSIDE_SCHOOL_HOURS', 'That time is outside school operating hours')];
  return [];
}
function learnerIssues(w, learnerId, ctx, excludeId) {
  return busy(ctx.byLearner.get(learnerId), w.startAt, w.endAt, excludeId, 'startAt')
    ? [issue('LEARNER_BUSY', 'The learner already has a lesson at that time')] : [];
}
function instructorIssues(i, w, { vehicleType, womanOnly }, ctx, excludeId) {
  const out = [];
  if (!i.user.isActive) out.push(issue('INSTRUCTOR_INACTIVE', `${i.user.name} is not active`));
  if (!i.teaches.includes(vehicleType)) out.push(issue('INSTRUCTOR_INCOMPATIBLE', `${i.user.name} does not teach this vehicle type`));
  if (womanOnly && i.gender !== 'FEMALE') out.push(issue('WOMAN_INSTRUCTOR_REQUESTED', 'This learner has asked for a woman instructor'));
  const from = toLocal(w.blockStartAt).minute;
  const to = toLocal(w.endAt).minute;
  if (!i.shifts.some((s) => from >= s.startMinute && to <= s.endMinute)) out.push(issue('OUTSIDE_SHIFT', `That time is outside ${i.user.name}'s shift`));
  if (i.leaves.some((l) => overlaps(w.blockStartAt, w.endAt, l.startAt, l.endAt))) out.push(issue('INSTRUCTOR_ON_LEAVE', `${i.user.name} is on leave then`));
  if (busy(ctx.byInstructor.get(i.id), w.blockStartAt, w.endAt, excludeId)) out.push(issue('INSTRUCTOR_BUSY', `${i.user.name} already has a lesson at that time`));
  return out;
}
function vehicleIssues(v, w, { vehicleType }, ctx, excludeId) {
  const out = [];
  if (v.type !== vehicleType) out.push(issue('VEHICLE_INCOMPATIBLE', `${v.registrationNumber} is the wrong vehicle type for this course`));
  if (v.type === 'CAR' && !v.isDualControl) out.push(issue('VEHICLE_NOT_DUAL_CONTROL', `${v.registrationNumber} does not have dual controls`));
  if (v.status !== 'ACTIVE') out.push(issue('VEHICLE_UNAVAILABLE', `${v.registrationNumber} is not available`));
  if (v.maintenance.some((m) => overlaps(w.blockStartAt, w.endAt, m.startAt, m.endAt ?? new Date(8.64e15)))) out.push(issue('VEHICLE_IN_MAINTENANCE', `${v.registrationNumber} is under maintenance then`));
  if (v.insuranceExpiry && dateStr(v.insuranceExpiry) < toLocal(w.startAt).date) out.push(issue('INSURANCE_EXPIRED', `${v.registrationNumber} will not be insured on that date`));
  if (busy(ctx.byVehicle.get(v.id), w.blockStartAt, w.endAt, excludeId)) out.push(issue('VEHICLE_BUSY', `${v.registrationNumber} is already booked at that time`));
  return out;
}

/** Ranks instructors by continuity with the learner, then lightest day. */
function rankInstructors(ctx, preferredId) {
  return [...ctx.instructors].sort((a, b) =>
    Number(b.id === preferredId) - Number(a.id === preferredId) ||
    (ctx.byInstructor.get(a.id)?.length ?? 0) - (ctx.byInstructor.get(b.id)?.length ?? 0) || a.id.localeCompare(b.id));
}
function rankVehicles(ctx, instructorId, preferredId) {
  const score = (v) => (v.id === preferredId ? 4 : 0) + (v.assignedInstructorId === instructorId ? 2 : 0) + (v.assignedInstructorId ? 0 : 1);
  return [...ctx.vehicles].sort((a, b) => score(b) - score(a) || (ctx.byVehicle.get(a.id)?.length ?? 0) - (ctx.byVehicle.get(b.id)?.length ?? 0) || a.id.localeCompare(b.id));
}

/** Valid instructor + vehicle pairs for a window, best first. */
function* candidates(w, need, ctx, { instructorId, vehicleId, preferInstructorId, preferVehicleId, excludeId } = {}) {
  for (const i of rankInstructors(ctx, preferInstructorId)) {
    if ((instructorId && i.id !== instructorId) || instructorIssues(i, w, need, ctx, excludeId).length) continue;
    for (const v of rankVehicles(ctx, i.id, preferVehicleId)) {
      if ((vehicleId && v.id !== vehicleId) || vehicleIssues(v, w, need, ctx, excludeId).length) continue;
      yield { instructor: i, vehicle: v };
    }
  }
}

async function lastInstructorId(tx, learnerId) {
  const last = await tx.booking.findFirst({ where: { learnerId, status: { in: OCCUPYING } }, orderBy: { startAt: 'desc' }, select: { instructorId: true } });
  return last?.instructorId;
}

// ───────────── Slot search ─────────────

export async function findSlots({ enrollmentId, date, instructorId, excludeId }) {
  const enrollment = await db.enrollment.findUnique({ where: { id: enrollmentId }, include: { course: true, learner: true } });
  if (!enrollment) throw notFound('Enrolment');
  const settings = await getSettings();
  const ctx = await loadContext(db, date, settings);
  const need = { vehicleType: enrollment.course.vehicleType, womanOnly: enrollment.learner.prefersWomanInstructor };
  const preferInstructorId = await lastInstructorId(db, enrollment.learnerId);
  const pickup = enrollment.course.homePickup && Boolean(enrollment.learner.pickupLocation);
  const slots = [];
  const step = settings['booking.slot_step_minutes'];
  for (let m = settings['school.open_minute']; m + enrollment.lessonMinutes <= settings['school.close_minute']; m += step) {
    const w = lessonWindow({ startAt: fromLocal(date, m), minutes: enrollment.lessonMinutes, pickup, settings });
    if (timeIssues(w, ctx).length || learnerIssues(w, enrollment.learnerId, ctx, excludeId).length) continue;
    const seen = new Map();
    for (const c of candidates(w, need, ctx, { instructorId, preferInstructorId, excludeId })) {
      if (!seen.has(c.instructor.id)) seen.set(c.instructor.id, { id: c.instructor.id, name: c.instructor.user.name, gender: c.instructor.gender, usual: c.instructor.id === preferInstructorId });
    }
    if (seen.size) slots.push({ startAt: w.startAt, endAt: w.endAt, instructors: [...seen.values()] });
  }
  return { date, minutes: enrollment.lessonMinutes, pickup, slots };
}

// ───────────── Reservation ─────────────

/**
 * Picks and locks an instructor and vehicle for a window, re-checking every rule after
 * the row locks are held. Leave and breakdown changes take the same locks, so they cannot
 * slip in between. The exclusion constraints remain the final guarantee.
 */
async function reserve(tx, { learnerId, need, window: w, settings, options }) {
  const date = toLocal(w.startAt).date;
  let ctx = await loadContext(tx, date, settings);
  const general = [...timeIssues(w, ctx), ...learnerIssues(w, learnerId, ctx, options.excludeId)];
  if (general.length) throw (general[0].code === 'LEARNER_BUSY' ? conflict : unprocessable)(general[0].message, general[0].code, general);

  for (const c of [...candidates(w, need, ctx, options)].slice(0, 25)) {
    await lockRow(tx, 'Instructor', c.instructor.id);
    await lockRow(tx, 'Vehicle', c.vehicle.id);
    ctx = await loadContext(tx, date, settings);
    const instructor = ctx.instructors.find((i) => i.id === c.instructor.id);
    const vehicle = ctx.vehicles.find((v) => v.id === c.vehicle.id);
    if (!instructorIssues(instructor, w, need, ctx, options.excludeId).length && !vehicleIssues(vehicle, w, need, ctx, options.excludeId).length) return { instructor, vehicle };
  }

  // Nothing fits: explain why, precisely when a specific resource was requested.
  const reasons = [];
  if (options.instructorId) {
    const i = ctx.instructors.find((x) => x.id === options.instructorId);
    if (!i) throw notFound('Instructor');
    reasons.push(...instructorIssues(i, w, need, ctx, options.excludeId));
  }
  if (options.vehicleId) {
    const v = ctx.vehicles.find((x) => x.id === options.vehicleId);
    if (!v) throw notFound('Vehicle');
    reasons.push(...vehicleIssues(v, w, need, ctx, options.excludeId));
  }
  const first = reasons[0] ?? issue('NO_AVAILABILITY', 'No instructor and vehicle are free at that time');
  throw conflict(first.message, first.code, reasons);
}

const canManage = (user) => has(user, 'bookings.manage');
const snapshot = (b) => ({ startAt: b.startAt, instructorId: b.instructorId, vehicleId: b.vehicleId, status: b.status });
const history = (tx, user, bookingId, change, before, after, reason) =>
  tx.bookingHistory.create({ data: { bookingId, change, before: before && snapshot(before), after: after && snapshot(after), reason, actorName: user?.name ?? 'System' } });

export async function createBooking(user, input) {
  return transaction(async (tx) => {
    // Locking the learner serialises lesson-balance checks for simultaneous requests.
    const found = await tx.enrollment.findUnique({ where: { id: input.enrollmentId }, select: { learnerId: true } });
    if (!found || (!canManage(user) && found.learnerId !== user.learnerId)) throw notFound('Enrolment');
    await lockRow(tx, 'Learner', found.learnerId);
    const enrollment = await tx.enrollment.findUnique({ where: { id: input.enrollmentId }, include: { course: true, learner: true, ...balanceInclude } });
    if (enrollment.status !== 'ACTIVE') throw unprocessable('This enrolment is not active', 'ENROLMENT_INACTIVE');
    if (lessonBalance(enrollment).bookable < 1) throw unprocessable('No lessons left to book. Add extra lessons to continue.', 'NO_LESSONS_LEFT');
    const settings = await getSettings(tx);
    if (input.startAt > new Date(Date.now() + settings['booking.max_advance_days'] * DAY)) throw unprocessable(`Lessons can be booked up to ${settings['booking.max_advance_days']} days ahead`, 'TOO_FAR_AHEAD');

    const pickupLocation = enrollment.course.homePickup ? (input.pickupLocation || enrollment.learner.pickupLocation) : null;
    const window = lessonWindow({ startAt: input.startAt, minutes: enrollment.lessonMinutes, pickup: Boolean(pickupLocation), settings });
    const { instructor, vehicle } = await reserve(tx, {
      learnerId: enrollment.learnerId, window, settings,
      need: { vehicleType: enrollment.course.vehicleType, womanOnly: enrollment.learner.prefersWomanInstructor },
      options: { instructorId: input.instructorId, vehicleId: canManage(user) ? input.vehicleId : undefined, preferInstructorId: await lastInstructorId(tx, enrollment.learnerId) },
    });
    const booking = await tx.booking.create({
      data: { enrollmentId: enrollment.id, learnerId: enrollment.learnerId, instructorId: instructor.id, vehicleId: vehicle.id, ...window, pickupLocation, createdById: user.id },
      include: bookingInclude,
    });
    await history(tx, user, booking.id, 'CREATED', null, booking);
    await notify(tx, [booking.learner.user.id, booking.instructor.user.id], 'Lesson booked', `${booking.learner.user.name} with ${booking.instructor.user.name}, ${formatInstant(booking.startAt)}, ${booking.vehicle.registrationNumber}`);
    return booking;
  });
}

async function loadForChange(tx, id) {
  if (!(await lockRow(tx, 'Booking', id))) throw notFound('Booking');
  return tx.booking.findUnique({ where: { id }, include: { ...bookingInclude, enrollment: { include: { course: true } } } });
}

export async function rescheduleBooking(user, id, input) {
  return transaction(async (tx) => {
    const b = await loadForChange(tx, id);
    if (!canManage(user) && b.learnerId !== user.learnerId) throw notFound('Booking');
    if (b.status !== 'SCHEDULED') throw unprocessable('Only upcoming lessons can be rescheduled', 'NOT_RESCHEDULABLE');
    const settings = await getSettings(tx);
    const hours = settings['booking.cancel_window_hours'];
    if (!canManage(user) && b.startAt - Date.now() < hours * HOUR) throw unprocessable(`Lessons can only be moved ${hours} or more hours before they start`, 'TOO_LATE_TO_RESCHEDULE');
    if (input.startAt > new Date(Date.now() + settings['booking.max_advance_days'] * DAY)) throw unprocessable(`Lessons can be booked up to ${settings['booking.max_advance_days']} days ahead`, 'TOO_FAR_AHEAD');
    const window = lessonWindow({ startAt: input.startAt, minutes: b.enrollment.lessonMinutes, pickup: Boolean(b.pickupLocation), settings });
    const { instructor, vehicle } = await reserve(tx, {
      learnerId: b.learnerId, window, settings,
      need: { vehicleType: b.enrollment.course.vehicleType, womanOnly: b.learner.prefersWomanInstructor },
      options: { instructorId: input.instructorId, vehicleId: canManage(user) ? input.vehicleId : undefined, preferInstructorId: b.instructorId, preferVehicleId: b.vehicleId, excludeId: b.id },
    });
    const updated = await tx.booking.update({ where: { id }, data: { ...window, instructorId: instructor.id, vehicleId: vehicle.id }, include: bookingInclude });
    await history(tx, user, id, 'RESCHEDULED', b, updated, input.reason);
    await announceChange(tx, updated, 'Lesson rescheduled', b.instructor.user.id);
    return updated;
  });
}

/** Swaps the vehicle (and optionally the instructor) while keeping the time. */
export async function reassignBooking(user, id, input) {
  return transaction(async (tx) => {
    const b = await loadForChange(tx, id);
    if (b.status !== 'SCHEDULED') throw unprocessable('Only upcoming lessons can be reassigned', 'NOT_REASSIGNABLE');
    const settings = await getSettings(tx);
    const { instructor, vehicle } = await reserve(tx, {
      learnerId: b.learnerId, settings, window: { startAt: b.startAt, endAt: b.endAt, blockStartAt: b.blockStartAt },
      need: { vehicleType: b.enrollment.course.vehicleType, womanOnly: b.learner.prefersWomanInstructor },
      options: { instructorId: input.instructorId ?? b.instructorId, vehicleId: input.vehicleId ?? (input.instructorId ? b.vehicleId : undefined), excludeId: b.id },
    });
    if (instructor.id === b.instructorId && vehicle.id === b.vehicleId) throw unprocessable('Choose a different vehicle or instructor', 'NO_CHANGE');
    const updated = await tx.booking.update({ where: { id }, data: { instructorId: instructor.id, vehicleId: vehicle.id }, include: bookingInclude });
    await history(tx, user, id, vehicle.id !== b.vehicleId ? 'VEHICLE_REASSIGNED' : 'INSTRUCTOR_REASSIGNED', b, updated, input.reason);
    await announceChange(tx, updated, vehicle.id !== b.vehicleId ? 'Vehicle changed for your lesson' : 'Instructor changed for your lesson', b.instructor.user.id);
    return updated;
  });
}

async function announceChange(tx, b, title, previousInstructorUserId) {
  const version = await tx.bookingHistory.count({ where: { bookingId: b.id } });
  await emitEvent(tx, {
    type: 'lesson.updated', key: `lesson.updated:${b.id}:${version}`, recipient: consentingRecipient(b.learner), expiresAt: b.startAt,
    data: { title, lesson_time: formatInstant(b.startAt), instructor: b.instructor.user.name, vehicle: `${b.vehicle.model} (${b.vehicle.registrationNumber})`, pickup: b.pickupLocation ?? 'School premises' },
    inApp: { userIds: [b.learner.user.id, b.instructor.user.id, previousInstructorUserId], title, body: `${b.learner.user.name} with ${b.instructor.user.name}, ${formatInstant(b.startAt)}, ${b.vehicle.registrationNumber}` },
  });
}

export async function cancelBooking(user, id, { reason, bySchool }) {
  return transaction(async (tx) => {
    const b = await loadForChange(tx, id);
    if (!canManage(user) && b.learnerId !== user.learnerId) throw notFound('Booking');
    if (b.status !== 'SCHEDULED') throw unprocessable('Only upcoming lessons can be cancelled', 'NOT_CANCELLABLE');
    if (bySchool && !canManage(user)) throw forbidden();
    if (b.startAt <= new Date() && !canManage(user)) throw unprocessable('This lesson has already started', 'ALREADY_STARTED');
    const settings = await getSettings(tx);
    const late = !bySchool && b.startAt - Date.now() < settings['booking.cancel_window_hours'] * HOUR;
    const updated = await tx.booking.update({
      where: { id }, include: bookingInclude,
      data: { status: late ? 'LATE_CANCELLED' : 'CANCELLED', countsAsUsed: late, cancelledAt: new Date(), cancelReason: reason, cancelledById: user.id },
    });
    await history(tx, user, id, 'CANCELLED', b, updated, `${bySchool ? 'By the school: ' : ''}${reason}`);
    await notify(tx, [b.learner.user.id, b.instructor.user.id], 'Lesson cancelled', `${b.learner.user.name}, ${formatInstant(b.startAt)}. ${late ? 'Counted as a used lesson under the late-cancellation policy.' : 'No lesson was used.'}`);
    if (late) await closeIfFinished(tx, b.enrollmentId);
    return updated;
  });
}

// ───────────── Lesson outcome ─────────────

export async function closeIfFinished(tx, enrollmentId) {
  const e = await tx.enrollment.findUnique({ where: { id: enrollmentId }, include: balanceInclude });
  if (e.status === 'ACTIVE' && lessonBalance(e).remaining <= 0) await tx.enrollment.update({ where: { id: e.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
}

export async function setLessonStatus(user, id, action) {
  return transaction(async (tx) => {
    const b = await loadForChange(tx, id);
    if (!canManage(user) && b.instructorId !== user.instructorId) throw notFound('Booking');
    const allowed = { start: ['SCHEDULED'], complete: ['SCHEDULED', 'IN_PROGRESS'], 'no-show': ['SCHEDULED'] }[action];
    if (!allowed.includes(b.status)) throw unprocessable('That is not possible for this lesson any more', 'INVALID_TRANSITION');
    if (b.startAt > new Date()) throw unprocessable('This lesson has not started yet', 'NOT_STARTED');
    const [status, change] = { start: ['IN_PROGRESS', 'STARTED'], complete: ['COMPLETED', 'COMPLETED'], 'no-show': ['NO_SHOW', 'NO_SHOW'] }[action];
    const updated = await tx.booking.update({ where: { id }, data: { status, countsAsUsed: status !== 'IN_PROGRESS' }, include: bookingInclude });
    await history(tx, user, id, change, b, updated);
    if (status !== 'IN_PROGRESS') await closeIfFinished(tx, b.enrollmentId);
    return updated;
  });
}

// ───────────── Vehicle breakdown ─────────────

export const affectedBookings = (client, vehicleId, until) =>
  client.booking.findMany({
    where: { vehicleId, status: 'SCHEDULED', endAt: { gt: new Date() }, ...(until && { blockStartAt: { lt: until } }) },
    include: bookingInclude, orderBy: { startAt: 'asc' },
  });

/** Affected lessons with vehicles that genuinely pass every rule at that time. */
export async function replacementOptions(vehicleId) {
  const settings = await getSettings();
  const bookings = await affectedBookings(db, vehicleId);
  const contexts = new Map();
  const result = [];
  for (const b of bookings) {
    const date = toLocal(b.startAt).date;
    if (!contexts.has(date)) contexts.set(date, await loadContext(db, date, settings));
    const ctx = contexts.get(date);
    const need = { vehicleType: b.enrollment.course.vehicleType };
    const options = b.startAt <= new Date() ? [] : rankVehicles(ctx, b.instructorId)
      .filter((v) => v.id !== vehicleId && !vehicleIssues(v, b, need, ctx, b.id).length)
      .map((v) => ({ id: v.id, registrationNumber: v.registrationNumber, model: v.model }));
    result.push({ booking: b, options });
  }
  return result;
}

export const isToday = (d) => toLocal(d).date === today();
