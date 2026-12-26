import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/lib/db.js';
import { addDays, asDate, fromLocal, today } from '../src/lib/time.js';

export { db, addDays, asDate, fromLocal, today };
export const app = createApp();
const PASSWORD = 'test-password-1';
const hash = bcrypt.hashSync(PASSWORD, 4);
let n = 0;

export const course = (code) => db.course.findUnique({ where: { code } });
export const tomorrow = (minute, days = 1) => fromLocal(addDays(today(), days), minute).toISOString();

export async function user(roleName, relation = {}) {
  n++;
  return db.user.create({ data: { name: `${roleName} ${n}`, email: `u${n}@school.test`, phone: '+91 90000 00000', roleName, passwordHash: hash, ...relation }, include: { learner: true, instructor: true, parent: true } });
}
/** Signed-in client for a user. */
export async function as(u) {
  const res = await request(app).post('/api/auth/login').send({ email: u.email, password: PASSWORD });
  const token = res.body.data.accessToken;
  const call = (method) => (path, body) => { const r = request(app)[method](`/api${path}`).set('authorization', `Bearer ${token}`); return body ? r.send(body) : r; };
  return { get: call('get'), post: call('post'), put: call('put'), patch: call('patch'), del: call('delete'), token };
}
export async function instructor({ gender = 'MALE', teaches = ['CAR'], start = 360, end = 1200 } = {}) {
  const u = await user('INSTRUCTOR', { instructor: { create: { gender, teaches, licenceNumber: `L${n}`, ratePerLessonPaise: 10000 } } });
  await db.instructorShift.createMany({ data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ instructorId: u.instructor.id, weekday, startMinute: start, endMinute: end })) });
  return { ...u.instructor, user: u };
}
export const vehicle = (data = {}) => db.vehicle.create({ data: { registrationNumber: `MH 12 AB ${1000 + n++}`, type: 'CAR', model: 'Test car', isDualControl: true, ...data } });
export async function learner(courseCode = 'CAR_LEARNER', { data = {}, enrolment = {} } = {}) {
  const u = await user('LEARNER', { learner: { create: { contactConsent: true, ...data } } });
  const c = await course(courseCode);
  const e = await db.enrollment.create({ data: { learnerId: u.learner.id, courseId: c.id, pricePaise: c.pricePaise, lessonsIncluded: c.lessonCount || 5, lessonMinutes: c.lessonMinutes, charges: { create: { category: 'COURSE_FEE', description: c.name, unitPaise: c.pricePaise, amountPaise: c.pricePaise } }, ...enrolment } });
  return { ...u.learner, user: u, enrollment: e };
}
/** Inserts a booking directly, for states the API would not allow (such as the past). */
export const rawBooking = (l, i, v, start, data = {}) => {
  const startAt = new Date(start);
  return db.booking.create({ data: { enrollmentId: l.enrollment.id, learnerId: l.id, instructorId: i.id, vehicleId: v.id, startAt, blockStartAt: startAt, endAt: new Date(startAt.getTime() + 45 * 60000), ...data } });
};
export const code = (res) => res.body.error?.code;
