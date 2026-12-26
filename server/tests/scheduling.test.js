import { beforeEach, describe, expect, it } from 'vitest';
import { as, asDate, addDays, code, db, instructor, learner, rawBooking, today, tomorrow, user, vehicle } from './helpers.js';

let staff;
beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "User", "Vehicle", "SystemSetting", "WorkflowEvent" CASCADE');
  staff = await as(await user('STAFF'));
});
const book = (client, l, startAt, extra = {}) => client.post('/bookings', { enrollmentId: l.enrollment.id, startAt, ...extra });

describe('conflicts', () => {
  it('rejects a second learner booking the same instructor', async () => {
    const [i, , , a, b] = [await instructor(), await vehicle(), await vehicle(), await learner(), await learner()];
    expect((await book(staff, a, tomorrow(600), { instructorId: i.id })).status).toBe(201);
    const res = await book(staff, b, tomorrow(630), { instructorId: i.id });
    expect([res.status, code(res)]).toEqual([409, 'INSTRUCTOR_BUSY']);
  });
  it('rejects a second learner booking the same vehicle', async () => {
    await instructor(); await instructor();
    const [v, a, b] = [await vehicle(), await learner(), await learner()];
    expect((await book(staff, a, tomorrow(600), { vehicleId: v.id })).status).toBe(201);
    const res = await book(staff, b, tomorrow(600), { vehicleId: v.id });
    expect([res.status, code(res)]).toEqual([409, 'VEHICLE_BUSY']);
  });
  it('rejects overlapping lessons for one learner but allows back-to-back', async () => {
    await instructor(); await instructor(); await vehicle(); await vehicle();
    const a = await learner();
    expect((await book(staff, a, tomorrow(600))).status).toBe(201);
    expect(code(await book(staff, a, tomorrow(630)))).toBe('LEARNER_BUSY');
    expect((await book(staff, a, tomorrow(645))).status).toBe(201);
  });
  it('lets exactly one of many simultaneous requests win the last slot', async () => {
    await instructor(); await vehicle();
    const learners = await Promise.all(Array.from({ length: 8 }, () => learner()));
    const clients = await Promise.all(learners.map((l) => as(l.user)));
    const results = await Promise.all(clients.map((c, k) => book(c, learners[k], tomorrow(600))));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409, 409, 409, 409]);
    expect(await db.booking.count()).toBe(1);
  });
  it('gives simultaneous requests different resources when enough are free', async () => {
    for (let k = 0; k < 4; k++) { await instructor(); await vehicle(); }
    const learners = await Promise.all(Array.from({ length: 4 }, () => learner()));
    const results = await Promise.all(learners.map((l) => book(staff, l, tomorrow(600))));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    expect(new Set((await db.booking.findMany()).map((b) => b.vehicleId)).size).toBe(4);
  });
  it('blocks overlaps in the database even when application checks are bypassed', async () => {
    const [i, v, w, a, b] = [await instructor(), await vehicle(), await vehicle(), await learner(), await learner()];
    await rawBooking(a, i, v, tomorrow(600));
    await expect(rawBooking(b, i, w, tomorrow(620))).rejects.toThrow(/booking_instructor_no_overlap/);
    await expect(rawBooking(b, await instructor(), v, tomorrow(620))).rejects.toThrow(/booking_vehicle_no_overlap/);
    await expect(rawBooking(a, await instructor(), w, tomorrow(620))).rejects.toThrow(/booking_learner_no_overlap/);
  });
  it('never spends more lessons than remain under simultaneous requests', async () => {
    for (let k = 0; k < 3; k++) { await instructor(); await vehicle(); }
    const a = await learner('CAR_LEARNER', { enrolment: { lessonsIncluded: 1 } });
    const results = await Promise.all([600, 700, 800].map((m) => book(staff, a, tomorrow(m))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => code(r) === 'NO_LESSONS_LEFT')).toHaveLength(2);
  });
});

describe('availability rules', () => {
  it('rejects bookings outside school hours and outside the shift', async () => {
    const i = await instructor({ start: 360, end: 840 });
    await vehicle();
    const a = await learner();
    expect(code(await book(staff, a, tomorrow(330)))).toBe('OUTSIDE_SCHOOL_HOURS');
    expect(code(await book(staff, a, tomorrow(1170)))).toBe('OUTSIDE_SCHOOL_HOURS');
    expect(code(await book(staff, a, tomorrow(810), { instructorId: i.id }))).toBe('OUTSIDE_SHIFT');
    expect((await book(staff, a, tomorrow(795), { instructorId: i.id })).status).toBe(201);
  });
  it('rejects bookings during approved leave, but not pending leave', async () => {
    const [i, a] = [await instructor(), await learner()];
    await vehicle();
    const leave = await db.instructorLeave.create({ data: { instructorId: i.id, startAt: new Date(tomorrow(0)), endAt: new Date(tomorrow(1439)), reason: 'Leave', status: 'APPROVED' } });
    expect(code(await book(staff, a, tomorrow(600), { instructorId: i.id }))).toBe('INSTRUCTOR_ON_LEAVE');
    await db.instructorLeave.update({ where: { id: leave.id }, data: { status: 'PENDING' } });
    expect((await book(staff, a, tomorrow(600))).status).toBe(201);
  });
  it('rejects vehicles that are off the road, in the workshop, uninsured, or the wrong type', async () => {
    await instructor();
    const a = await learner();
    const attempt = async (data) => { const v = await vehicle(data); return code(await book(staff, a, tomorrow(600), { vehicleId: v.id })); };
    expect(await attempt({ status: 'BREAKDOWN' })).toBe('VEHICLE_UNAVAILABLE');
    expect(await attempt({ maintenance: { create: { kind: 'SERVICE', status: 'SCHEDULED', description: 'Service', startAt: new Date(tomorrow(540)), endAt: new Date(tomorrow(720)) } } })).toBe('VEHICLE_IN_MAINTENANCE');
    expect(await attempt({ insuranceExpiry: asDate(today()) })).toBe('INSURANCE_EXPIRED');
    expect(await attempt({ isDualControl: false })).toBe('VEHICLE_NOT_DUAL_CONTROL');
    expect(await attempt({ type: 'SCOOTER' })).toBe('VEHICLE_INCOMPATIBLE');
  });
  it('honours a request for a woman instructor', async () => {
    const man = await instructor();
    await vehicle();
    const a = await learner('CAR_LEARNER', { data: { prefersWomanInstructor: true } });
    expect(code(await book(staff, a, tomorrow(600), { instructorId: man.id }))).toBe('WOMAN_INSTRUCTOR_REQUESTED');
    const woman = await instructor({ gender: 'FEMALE' });
    expect((await book(staff, a, tomorrow(600))).body.data.instructor.id).toBe(woman.id);
  });
  it('reserves travel time before home-pickup lessons', async () => {
    await instructor(); await vehicle();
    const [a, b] = [await learner(), await learner('CAR_LEARNER', { data: { pickupLocation: 'Baner' } })];
    expect((await book(staff, a, tomorrow(600))).status).toBe(201); // ends 10:45
    expect((await book(staff, b, tomorrow(650))).status).toBe(409); // needs the car from 10:35
    expect((await book(staff, b, tomorrow(660))).status).toBe(201);
  });
  it('uses the lesson length of each course', async () => {
    await instructor({ teaches: ['CAR', 'SCOOTER'] }); await vehicle(); await vehicle({ type: 'SCOOTER', isDualControl: false });
    const length = async (c, m) => { const b = (await book(staff, await learner(c), tomorrow(m))).body.data; return (new Date(b.endAt) - new Date(b.startAt)) / 60000; };
    expect([await length('CAR_LEARNER', 600), await length('TWO_WHEELER', 700), await length('REFRESHER', 800)]).toEqual([45, 30, 60]);
  });
  it('only offers slots that can really be booked', async () => {
    await instructor({ start: 600, end: 720 }); await vehicle();
    const [a, b] = [await learner(), await learner()];
    await book(staff, a, tomorrow(600));
    const { slots } = (await staff.get(`/bookings/slots?enrollmentId=${b.enrollment.id}&date=${addDays(today(), 1)}`)).body.data;
    expect(slots.map((s) => new Date(s.startAt).toISOString())).toEqual([tomorrow(645), tomorrow(660), tomorrow(675)]);
    for (const s of slots.slice(-1)) expect((await book(staff, b, s.startAt)).status).toBe(201);
  });
});

describe('changes', () => {
  it('reschedules and keeps history; a conflicting move leaves the booking untouched', async () => {
    await instructor(); await vehicle();
    const [a, b] = [await learner(), await learner()];
    const first = (await book(staff, a, tomorrow(600))).body.data;
    await book(staff, b, tomorrow(720));
    expect((await staff.post(`/bookings/${first.id}/reschedule`, { startAt: tomorrow(720) })).status).toBe(409);
    expect((await db.booking.findUnique({ where: { id: first.id } })).startAt.toISOString()).toBe(tomorrow(600));
    const moved = await staff.post(`/bookings/${first.id}/reschedule`, { startAt: tomorrow(610) });
    expect([moved.status, moved.body.data.startAt]).toEqual([200, tomorrow(610)]);
    expect((await staff.get(`/bookings/${first.id}`)).body.data.history.map((h) => h.change)).toEqual(['CREATED', 'RESCHEDULED']);
  });
  it('counts a cancellation inside the window as used, and follows the configured window', async () => {
    const [i, v, a] = [await instructor(), await vehicle(), await learner()];
    const me = await as(a.user);
    const soon = await rawBooking(a, i, v, new Date(Date.now() + 2 * 3600e3));
    const later = await rawBooking(a, i, v, new Date(Date.now() + 5 * 3600e3));
    expect((await me.post(`/bookings/${soon.id}/reschedule`, { startAt: tomorrow(600) })).body.error.code).toBe('TOO_LATE_TO_RESCHEDULE');
    expect((await me.post(`/bookings/${soon.id}/cancel`, { reason: 'Ill' })).body.data).toMatchObject({ status: 'LATE_CANCELLED', countsAsUsed: true });
    await db.systemSetting.create({ data: { key: 'booking.cancel_window_hours', value: 6 } });
    expect((await me.post(`/bookings/${later.id}/cancel`, { reason: 'Ill' })).body.data.status).toBe('LATE_CANCELLED');
    const row = await db.booking.findUnique({ where: { id: soon.id } });
    expect([row.cancelReason, row.cancelledById, row.cancelledAt instanceof Date]).toEqual(['Ill', a.user.id, true]);
    expect((await me.get(`/learners/${a.id}/progress`)).body.data.enrollment.balance).toMatchObject({ used: 2, remaining: 18, completed: 0 });
  });
  it('does not charge the learner when the school cancels, and learners cannot claim that', async () => {
    const [i, v, a] = [await instructor(), await vehicle(), await learner()];
    const b = await rawBooking(a, i, v, new Date(Date.now() + 3600e3));
    expect((await (await as(a.user)).post(`/bookings/${b.id}/cancel`, { reason: 'x', bySchool: true })).status).toBe(403);
    expect((await staff.post(`/bookings/${b.id}/cancel`, { reason: 'Car fault', bySchool: true })).body.data).toMatchObject({ status: 'CANCELLED', countsAsUsed: false });
  });
});

describe('vehicle breakdown', () => {
  it('blocks the vehicle, finds valid replacements, and reassigns with history', async () => {
    const [i, j, broken, busy, free] = [await instructor(), await instructor(), await vehicle(), await vehicle(), await vehicle()];
    await vehicle({ type: 'SCOOTER' });
    const [a, b] = [await learner(), await learner()];
    const booking = (await book(staff, a, tomorrow(600), { instructorId: i.id, vehicleId: broken.id })).body.data;
    await book(staff, b, tomorrow(600), { instructorId: j.id, vehicleId: busy.id });
    const teacher = await as(i.user);
    expect((await teacher.post(`/vehicles/${broken.id}/breakdown`, { description: 'Clutch failed' })).body.data.affected).toBe(1);
    expect(code(await teacher.post(`/vehicles/${broken.id}/breakdown`, { description: 'Again' }))).toBe('ALREADY_REPORTED');
    const affected = (await staff.get(`/vehicles/${broken.id}/affected`)).body.data;
    expect(affected[0].options.map((o) => o.id)).toEqual([free.id]);
    expect(code(await staff.post(`/bookings/${booking.id}/reassign`, { vehicleId: busy.id }))).toBe('VEHICLE_BUSY');
    expect((await db.booking.findUnique({ where: { id: booking.id } })).vehicleId).toBe(broken.id);
    expect((await staff.post(`/vehicles/${broken.id}/reassign-affected`)).body.data).toMatchObject([{ ok: true, vehicle: free.registrationNumber }]);
    expect(await db.bookingHistory.count({ where: { bookingId: booking.id, change: 'VEHICLE_REASSIGNED' } })).toBe(1);
    expect((await db.workflowEvent.findMany({ orderBy: { createdAt: 'asc' } })).map((e) => e.type)).toEqual(['vehicle.breakdown', 'lesson.updated']);
  });
  it('reports lessons that cannot be covered instead of forcing them', async () => {
    const [i, broken, a] = [await instructor(), await vehicle(), await learner()];
    await book(staff, a, tomorrow(600), { instructorId: i.id });
    await staff.post(`/vehicles/${broken.id}/breakdown`, { description: 'Flat battery' });
    expect((await staff.post(`/vehicles/${broken.id}/reassign-affected`)).body.data[0].ok).toBe(false);
  });
});
