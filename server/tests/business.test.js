import { beforeAll, describe, expect, it, vi } from 'vitest';
import { as, addDays, code, course, db, instructor, learner, rawBooking, today, tomorrow, user, vehicle } from './helpers.js';
import { accountBalance, includedTax } from '../src/services/finance.js';
import { addMonths, fromLocal } from '../src/lib/time.js';

let owner, staff, ownerUser;
beforeAll(async () => { ownerUser = await user('OWNER'); owner = await as(ownerUser); staff = await as(await user('STAFF')); });
const progress = async (l) => (await staff.get(`/learners/${l.id}/progress`)).body.data;
const account = async (l) => (await staff.get(`/learners/${l.id}`)).body.data.enrollments;

describe('enquiry to enrolment', () => {
  it('converts once, reuses the details and keeps the enquiry', async () => {
    const c = await course('CAR_LEARNER');
    const e = (await staff.post('/enquiries', { name: 'Asha Rao', phone: '9876543210', source: 'WALK_IN', pickupLocation: 'Aundh', courseId: c.id })).body.data;
    const body = { email: 'asha@school.test', enrolment: { courseId: c.id } };
    const results = await Promise.all([staff.post(`/enquiries/${e.id}/convert`, body), staff.post(`/enquiries/${e.id}/convert`, body)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const { learnerId } = results.find((r) => r.status === 201).body.data;
    const l = (await staff.get(`/learners/${learnerId}`)).body.data;
    expect([l.user.name, l.pickupLocation, l.enrollments[0].account.outstandingPaise]).toEqual(['Asha Rao', 'Aundh', 750000]);
    expect((await staff.get(`/enquiries/${e.id}`)).body.data).toMatchObject({ status: 'CONVERTED', name: 'Asha Rao', learner: { id: learnerId } });
    expect((await owner.del(`/enquiries/${e.id}`)).status).toBe(409);
  });
  it('lists a follow-up due today from midnight, India time', async () => {
    const e = (await staff.post('/enquiries', { name: 'Due Today', phone: '9876543212', source: 'PHONE', followUpDate: today() })).body.data;
    vi.useFakeTimers({ toFake: ['Date'], now: fromLocal(today(), 60) });
    try { expect((await staff.get('/enquiries?due=true')).body.data.map((r) => r.id)).toContain(e.id); } finally { vi.useRealTimers(); }
  });
  it('rolls everything back when the enrolment is not allowed', async () => {
    const e = (await staff.post('/enquiries', { name: 'No Licence', phone: '9876543211', source: 'PHONE' })).body.data;
    const res = await staff.post(`/enquiries/${e.id}/convert`, { email: 'nl@school.test', enrolment: { courseId: (await course('REFRESHER')).id, lessons: 3 } });
    expect(code(res)).toBe('LICENCE_REQUIRED');
    expect(await db.user.count({ where: { email: 'nl@school.test' } })).toBe(0);
    expect((await staff.get(`/enquiries/${e.id}`)).body.data.status).toBe('NEW');
  });
});

describe('courses and lessons', () => {
  it('reduces remaining lessons on completion and accepts feedback from the right instructor only', async () => {
    const [i, other, v, l] = [await instructor(), await instructor(), await vehicle(), await learner()];
    const b = await rawBooking(l, i, v, new Date(Date.now() - 3600e3));
    const teacher = await as(i.user);
    const skillId = (await db.courseSkill.findFirst({ where: { courseId: l.enrollment.courseId } })).skillId;
    const feedback = { summary: 'Good lane control', rating: 4, handoverNote: 'Private note', skills: [{ skillId, score: 4 }] };
    expect(code(await teacher.put(`/bookings/${b.id}/feedback`, feedback))).toBe('NOT_COMPLETED');
    expect((await (await as(other.user)).post(`/bookings/${b.id}/complete`)).status).toBe(404);
    expect((await teacher.post(`/bookings/${b.id}/complete`)).status).toBe(200);
    expect(code(await teacher.post(`/bookings/${b.id}/complete`))).toBe('INVALID_TRANSITION');
    expect((await teacher.put(`/bookings/${b.id}/feedback`, feedback)).status).toBe(200);
    const p = await progress(l);
    expect(p.enrollment.balance).toMatchObject({ total: 20, completed: 1, remaining: 19, percent: 5 });
    expect(p.lessons[0].feedback.summary).toBe('Good lane control');
    expect(JSON.stringify(p)).not.toContain('Private note');
  });
  it('refuses to complete a lesson before it starts', async () => {
    const [i, v, l] = [await instructor(), await vehicle(), await learner()];
    const b = await rawBooking(l, i, v, tomorrow(600));
    expect(code(await (await as(i.user)).post(`/bookings/${b.id}/complete`))).toBe('NOT_STARTED');
  });
  it('charges additional lessons at the configured price', async () => {
    const l = await learner();
    await staff.post(`/enrolments/${l.enrollment.id}/lessons`, { quantity: 2 });
    await owner.put('/admin/settings', { 'pricing.extra_lesson_paise': 50000 });
    await staff.post(`/enrolments/${l.enrollment.id}/lessons`, { quantity: 1 });
    const [e] = await account(l);
    expect(e.charges.filter((c) => c.category === 'ADDITIONAL_LESSON').map((c) => c.amountPaise)).toEqual([90000, 50000]);
    expect([e.balance.total, e.account.totalPaise]).toEqual([23, 890000]);
  });
  it('keeps the price of existing enrolments when a course price changes', async () => {
    const [l, c] = [await learner(), await course('CAR_LEARNER')];
    await owner.patch(`/courses/${c.id}`, { pricePaise: 800000 });
    expect((await account(l))[0].pricePaise).toBe(750000);
    await owner.patch(`/courses/${c.id}`, { pricePaise: 750000 });
  });
  it('upgrades for the difference and preserves the original enrolment', async () => {
    const [i, v, l] = [await instructor(), await vehicle(), await learner()];
    await rawBooking(l, i, v, new Date(Date.now() - 86400e3), { status: 'COMPLETED', countsAsUsed: true });
    const future = await rawBooking(l, i, v, tomorrow(600));
    expect((await staff.post(`/enrolments/${l.enrollment.id}/upgrade`, { courseId: (await course('CAR_LICENCE')).id })).status).toBe(201);
    const list = await account(l);
    const old = list.find((e) => e.id === l.enrollment.id);
    const now = list.find((e) => e.id !== l.enrollment.id);
    expect(old).toMatchObject({ status: 'UPGRADED', pricePaise: 750000, balance: { completed: 1 } });
    expect(now).toMatchObject({ status: 'ACTIVE', pricePaise: 1050000, upgradedFromId: old.id, account: { totalPaise: 300000 }, balance: { used: 1, scheduled: 1, remaining: 19 } });
    expect((await db.booking.findUnique({ where: { id: future.id } })).enrollmentId).toBe(now.id);
  });
  it('blocks a duplicate active enrolment', async () => {
    const l = await learner();
    expect(code(await staff.post('/enrolments', { learnerId: l.id, courseId: (await course('CAR_LICENCE')).id }))).toBe('ALREADY_ENROLLED');
  });
  it('marks mock tests on the server and hides the answers beforehand', async () => {
    const l = await learner();
    const me = await as(l.user);
    const [t] = (await me.get('/mock-tests')).body.data;
    const paper = (await me.get(`/mock-tests/${t.id}`)).body.data;
    expect(JSON.stringify(paper)).not.toMatch(/correctIndex|explanation/);
    const key = await db.mockQuestion.findMany({ where: { testId: t.id } });
    const res = await me.post(`/mock-tests/${t.id}/attempts`, { answers: Object.fromEntries(key.map((q) => [q.id, q.correctIndex])) });
    expect(res.body.data).toMatchObject({ percent: 100, passed: true });
  });
});

describe('licence', () => {
  const documents = (l) => db.enrollmentDocument.createMany({ data: ['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO'].map((type) => ({ learnerId: l.id, type, status: 'VERIFIED', fileName: 'x', mimeType: 'application/pdf', sizeBytes: 1, provider: 'local', storageKey: 'x' })) });
  const issue = (l, daysAgo) => staff.put(`/licences/${l.id}`, { number: `LL-${l.id.slice(0, 8)}`, issueDate: addDays(today(), -daysAgo), status: 'ISSUED' });
  const test = (l, days, extra) => staff.post(`/licences/${l.id}/appointments`, { appointmentAt: tomorrow(600, days), rtoOffice: 'Pune', ...extra });

  it('enforces the waiting period, using the configured number of days', async () => {
    const l = await learner();
    await documents(l);
    expect((await issue(l, 10)).body.data.facts).toMatchObject({ earliestTestDate: addDays(today(), 20), expiryDate: addMonths(addDays(today(), -10), 6), eligibleToday: false });
    expect(code(await test(l, 19))).toBe('WAITING_PERIOD');
    await owner.put('/admin/settings', { 'licence.min_wait_days': 40 });
    expect(code(await test(l, 20))).toBe('WAITING_PERIOD');
    await owner.put('/admin/settings', { 'licence.min_wait_days': 30 });
    expect((await test(l, 20)).body.data).toMatchObject({ status: 'REQUESTED', attemptNumber: 1 });
  });
  it('flags expired licences and refuses tests on them', async () => {
    const l = await learner();
    await documents(l);
    await issue(l, 200);
    expect((await progress(l)).licence).toMatchObject({ isExpired: true, eligibleToday: false });
    expect(code(await test(l, 5))).toBe('LICENCE_EXPIRED');
    const rows = (await staff.get('/licences?view=expired')).body.data;
    expect(rows.map((r) => r.learnerId)).toContain(l.id);
  });
  it('reports missing documents and blocks the booking', async () => {
    const l = await learner();
    await issue(l, 60);
    await db.enrollmentDocument.create({ data: { learnerId: l.id, type: 'ID_PROOF', status: 'VERIFIED', fileName: 'x', mimeType: 'x', sizeBytes: 1, provider: 'local', storageKey: 'x' } });
    const res = await test(l, 5);
    expect([code(res), res.body.error.details]).toEqual(['DOCUMENTS_MISSING', ['ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO']]);
  });
  it('is only confirmed with a reference, and records a fail and re-test', async () => {
    const l = await learner();
    await documents(l); await issue(l, 60);
    const first = (await test(l, 3)).body.data;
    expect(first.status).toBe('REQUESTED');
    expect((await staff.post(`/licences/${l.id}/appointments/${first.id}/confirm`, {})).status).toBe(400);
    expect((await staff.post(`/licences/${l.id}/appointments/${first.id}/confirm`, { confirmationRef: 'RTO-1' })).body.data.status).toBe('CONFIRMED');
    expect(code(await test(l, 6))).toBe('TEST_ALREADY_BOOKED');
    expect(code(await staff.post(`/licences/${l.id}/appointments/${first.id}/result`, { result: 'PASSED' }))).toBe('TEST_NOT_HELD');
    await db.rTOAppointment.update({ where: { id: first.id }, data: { appointmentAt: new Date(Date.now() - 3600e3) } });
    expect((await staff.post(`/licences/${l.id}/appointments/${first.id}/result`, { result: 'FAILED', recommendedExtraLessons: 3 })).body.data).toMatchObject({ result: 'FAILED', recommendedExtraLessons: 3 });
    expect((await test(l, 8)).body.data).toMatchObject({ attemptNumber: 2, status: 'REQUESTED' });
  });
});

describe('finance', () => {
  const pay = (l, amountPaise, extra = {}) => staff.post(`/finance/accounts/${l.enrollment.id}/payments`, { amountPaise, method: 'UPI', ...extra });

  it('tracks partial payments exactly and refuses overpayment', async () => {
    const l = await learner();
    expect((await pay(l, 333333)).body.data.balance.outstandingPaise).toBe(416667);
    expect(code(await pay(l, 416668))).toBe('OVERPAYMENT');
    expect((await pay(l, 416667)).body.data.balance.outstandingPaise).toBe(0);
  });
  it('cannot be overpaid by simultaneous requests', async () => {
    const l = await learner();
    const results = await Promise.all(Array.from({ length: 4 }, () => pay(l, 500000)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
  });
  it('records a repeated payment reference only once', async () => {
    const l = await learner();
    const results = await Promise.all([pay(l, 10000, { reference: 'UTR-1' }), pay(l, 10000, { reference: 'UTR-1' })]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await account(l))[0].account.paidPaise).toBe(10000);
  });
  it('keeps government fees apart and outside school tax', async () => {
    await owner.put('/admin/settings', { 'finance.tax_rate_bps': 1800 });
    const l = await learner();
    await staff.post(`/finance/accounts/${l.enrollment.id}/charges`, { category: 'GOVERNMENT_FEE', description: 'RTO fee', amountPaise: 100000 });
    const inv = (await staff.post(`/finance/accounts/${l.enrollment.id}/invoices`)).body.data;
    expect(inv).toMatchObject({ schoolPaise: 750000, governmentPaise: 100000, totalPaise: 850000, taxPaise: 114407 });
    expect(code(await staff.post(`/finance/accounts/${l.enrollment.id}/invoices`))).toBe('NOTHING_TO_INVOICE');
    expect(includedTax(118, 1800)).toBe(18);
    expect(accountBalance({ charges: [], payments: [] }).outstandingPaise).toBe(0);
  });
  it('allows refunds and adjustments for the owner only, within what was paid', async () => {
    const l = await learner();
    await pay(l, 100000);
    const refund = { amountPaise: 40000, method: 'UPI', note: 'Left early' };
    expect((await staff.post(`/finance/accounts/${l.enrollment.id}/refunds`, refund)).status).toBe(403);
    expect((await staff.post(`/finance/accounts/${l.enrollment.id}/adjustments`, { amountPaise: -100, description: 'x' })).status).toBe(403);
    expect((await owner.post(`/finance/accounts/${l.enrollment.id}/refunds`, refund)).body.data.balance.paidPaise).toBe(60000);
    expect(code(await owner.post(`/finance/accounts/${l.enrollment.id}/refunds`, { ...refund, amountPaise: 60001 }))).toBe('REFUND_TOO_LARGE');
    expect(await db.auditLog.count({ where: { action: 'payment.refunded', actorId: ownerUser.id } })).toBe(1);
  });
  it('keeps payments append-only in the database', async () => {
    await expect(db.payment.deleteMany({})).rejects.toThrow(/append-only/);
  });
  it('generates payouts once per period and posts each cost once', async () => {
    const [i, v, l] = [await instructor(), await vehicle(), await learner()];
    await rawBooking(l, i, v, new Date(Date.now() - 5 * 86400e3), { status: 'COMPLETED', countsAsUsed: true });
    const period = { periodStart: addDays(today(), -7), periodEnd: addDays(today(), -1) };
    expect((await owner.post('/finance/payouts/generate', period)).status).toBe(201);
    expect(code(await owner.post('/finance/payouts/generate', period))).toBe('PERIOD_OVERLAP');
    const p = await db.instructorPayout.findFirst({ where: { instructorId: i.id } });
    expect([p.lessonCount, p.amountPaise]).toEqual([1, 10000]);
    const paid = await Promise.all([owner.post(`/finance/payouts/${p.id}/pay`), owner.post(`/finance/payouts/${p.id}/pay`)]);
    expect(paid.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await db.expense.count({ where: { sourceKey: `payout:${p.id}` } })).toBe(1);
  });
  it('returns a dashboard from live data', async () => {
    const d = (await owner.get('/dashboard/owner')).body.data;
    const [{ total }] = await db.$queryRaw`SELECT SUM(CASE WHEN kind = 'REFUND' THEN -"amountPaise" ELSE "amountPaise" END)::int AS total FROM "Payment"`;
    expect(d.finance.monthlyPaise).toBe(total);
    expect((await staff.get('/dashboard/staff')).status).toBe(200);
  });
});
