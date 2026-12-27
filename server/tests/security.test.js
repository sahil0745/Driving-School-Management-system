import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, as, code, course, db, instructor, learner, rawBooking, user, vehicle } from './helpers.js';

let owner, staff, l1, l2, me, parent, teacher, i;
beforeAll(async () => {
  owner = await as(await user('OWNER')); staff = await as(await user('STAFF'));
  [l1, l2, i] = [await learner(), await learner(), await instructor()];
  me = await as(l1.user); teacher = await as(i.user);
  parent = await as(await user('PARENT', { parent: { create: { links: { create: { learnerId: l1.id } } } } }));
  await rawBooking(l1, i, await vehicle(), new Date(Date.now() - 3600e3));
});

describe('authentication', () => {
  it('rejects every protected route without a token', async () => {
    for (const p of ['/enquiries', '/learners', `/learners/${l1.id}`, '/bookings', '/finance/summary', '/dashboard/owner', '/admin/settings', '/vehicles', '/licences', '/courses', '/notifications']) {
      expect((await request(app).get(`/api${p}`)).status, p).toBe(401);
    }
    expect((await request(app).get('/api/learners').set('authorization', 'Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4In0.')).status).toBe(401);
  });
  it('gives the same answer for a wrong password and an unknown email', async () => {
    const a = await request(app).post('/api/auth/login').send({ email: l1.user.email, password: 'wrong' });
    const b = await request(app).post('/api/auth/login').send({ email: 'nobody@school.test', password: 'wrong' });
    expect([a.status, a.body]).toEqual([b.status, b.body]);
  });
  it('ignores a role supplied at registration', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'Eve', email: 'eve@school.test', phone: '9876543210', password: 'long-enough-1', role: 'OWNER', roleName: 'OWNER' });
    expect(res.body.data.user.role).toBe('LEARNER');
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/);
  });
  it('ends access at once on logout and deactivation', async () => {
    const u = await user('LEARNER', { learner: { create: {} } });
    const agent = request.agent(app);
    const { accessToken } = (await agent.post('/api/auth/login').send({ email: u.email, password: 'test-password-1' })).body.data;
    const call = () => request(app).get('/api/auth/me').set('authorization', `Bearer ${accessToken}`);
    expect((await call()).status).toBe(200);
    expect((await agent.post('/api/auth/refresh')).status).toBe(200);
    await agent.post('/api/auth/logout');
    expect((await call()).status).toBe(401);
    expect((await agent.post('/api/auth/refresh')).status).toBe(401);
    const client = await as(u);
    await owner.patch(`/admin/users/${u.id}/active`, { isActive: false });
    expect((await client.get('/auth/me')).status).toBe(401);
  });
  it('makes reset links single-use and ends other sessions', async () => {
    const u = await user('LEARNER', { learner: { create: {} } });
    const session = await as(u);
    const { url } = (await staff.post(`/admin/users/${u.id}/password-link`)).body.data;
    const token = url.split('#')[1];
    const reset = () => request(app).post('/api/auth/reset-password').send({ token, password: 'brand-new-pass' });
    expect((await Promise.all([reset(), reset()])).map((r) => r.status).sort()).toEqual([200, 400]);
    expect((await session.get('/auth/me')).status).toBe(401);
    expect(await db.passwordResetToken.count({ where: { tokenHash: token } })).toBe(0);
  });
  it('lets only the owner set a new password for other people', async () => {
    const people = [await user('STAFF'), (await instructor()).user, (await learner()).user, await user('PARENT', { parent: { create: {} } })];
    for (const u of people) {
      const path = `/admin/users/${u.id}/password`;
      const session = await as(u);
      const login = async (password) => (await request(app).post('/api/auth/login').send({ email: u.email, password })).status;
      const token = (await owner.post(`${path}-link`)).body.data.url.split('#')[1];
      expect((await request(app).post(`/api${path}`).send({ password: 'taken-over-1' })).status).toBe(401);
      for (const c of [staff, teacher, me, parent, session]) expect((await c.post(path, { password: 'taken-over-1' })).status, u.roleName).toBe(403);
      expect(code(await owner.post(path, { password: 'short' }))).toBe('VALIDATION_FAILED');
      expect([await login('test-password-1'), (await session.get('/auth/me')).status], u.roleName).toEqual([200, 200]);
      expect((await owner.post(path, { password: 'set-by-owner-1' })).status).toBe(200);
      expect([await login('test-password-1'), await login('set-by-owner-1'), (await session.get('/auth/me')).status], u.roleName).toEqual([401, 200, 401]);
      expect(code(await request(app).post('/api/auth/reset-password').send({ token, password: 'from-an-old-link' }))).toBe('INVALID_RESET_LINK');
    }
    const log = await db.auditLog.findMany({ where: { action: 'user.password_set' }, orderBy: { createdAt: 'asc' } });
    expect(log.map((l) => l.entityId)).toEqual(people.map((u) => u.id));
    expect(JSON.stringify(log)).not.toMatch(/set-by-owner|\$2[aby]\$/);
    // An owner's password needs the current one, so an unlocked screen is not enough to take over the school.
    for (const id of [(await owner.get('/auth/me')).body.data.id, (await user('OWNER')).id]) expect((await owner.post(`/admin/users/${id}/password`, { password: 'set-by-owner-1' })).status).toBe(403);
  });
});

describe('role and record isolation', () => {
  it('stops a learner reaching another learner', async () => {
    for (const p of [`/learners/${l2.id}`, `/learners/${l2.id}/progress`, `/learners/${l2.id}/progress-summary`, `/bookings/slots?enrollmentId=${l2.enrollment.id}&date=2027-01-05`]) expect((await me.get(p)).status, p).toBe(404);
    expect((await me.post('/bookings', { enrollmentId: l2.enrollment.id, startAt: new Date(Date.now() + 86400e3).toISOString() })).status).toBe(404);
    expect((await me.patch(`/learners/${l2.id}`, { phone: '9999999999' })).status).toBe(404);
    expect((await me.get('/learners')).status).toBe(403);
    expect((await me.get(`/learners/${l1.id}`)).status).toBe(200);
  });
  it('drops fields a learner may not change', async () => {
    await me.patch(`/learners/${l1.id}`, { holdsDrivingLicence: true, name: 'Changed', address: 'New address' });
    const row = await db.learner.findUnique({ where: { id: l1.id }, include: { user: true } });
    expect([row.holdsDrivingLicence, row.user.name, row.address]).toEqual([false, l1.user.name, 'New address']);
  });
  it('limits parents to progress of linked learners', async () => {
    expect((await parent.get(`/learners/${l1.id}/progress`)).status).toBe(200);
    expect((await parent.get(`/learners/${l2.id}/progress`)).status).toBe(404);
    expect((await parent.get(`/learners/${l1.id}`)).status).toBe(404);
    expect((await parent.get('/bookings')).body.data).toEqual([]);
  });
  it('limits instructors to learners they teach, without private or financial data', async () => {
    expect((await teacher.get(`/learners/${l1.id}/progress`)).status).toBe(200);
    expect((await teacher.get(`/learners/${l2.id}/progress`)).status).toBe(404);
    expect((await teacher.get(`/learners/${l1.id}`)).status).toBe(404);
    for (const p of ['/finance/summary', '/finance/payments', '/finance/payouts', '/finance/expenses', '/dashboard/owner', '/admin/audit', '/admin/users']) expect((await teacher.get(p)).status, p).toBe(403);
  });
  it('keeps owner-only areas from staff', async () => {
    for (const p of ['/finance/summary', '/finance/expenses', '/admin/settings', '/admin/audit', '/admin/users', '/dashboard/owner']) expect((await staff.get(p)).status, p).toBe(403);
    expect((await staff.patch(`/courses/${(await course('CAR_LEARNER')).id}`, { pricePaise: 1 })).status).toBe(403);
    const boss = await db.user.findFirst({ where: { roleName: 'OWNER' } });
    expect((await staff.post(`/admin/users/${boss.id}/password-link`)).status).toBe(403);
    expect(JSON.stringify((await staff.get('/instructors')).body)).not.toContain('ratePerLessonPaise');
  });
  it('never returns password hashes or storage keys', async () => {
    const text = JSON.stringify([(await staff.get('/learners')).body, (await staff.get(`/learners/${l1.id}`)).body, (await owner.get('/admin/users')).body]);
    expect(text).not.toMatch(/passwordHash|storageKey|\$2[aby]\$/);
  });
});

describe('uploads and input', () => {
  const upload = (client, id, buffer, name) => request(app).post(`/api/learners/${id}/documents`).set('authorization', `Bearer ${client.token}`).field('type', 'ID_PROOF').attach('file', buffer, name);
  it('checks real file contents, size and ownership', async () => {
    expect(code(await upload(me, l1.id, Buffer.from('<script>alert(1)</script>'), 'id.pdf'))).toBe('FILE_TYPE');
    expect(code(await upload(me, l1.id, Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(6 * 1024 * 1024)]), 'big.pdf'))).toBe('UPLOAD_REJECTED');
    expect((await upload(me, l2.id, Buffer.from('%PDF-1.4'), 'id.pdf')).status).toBe(404);
    const ok = await upload(me, l1.id, Buffer.from('%PDF-1.4 test'), '../../evil.pdf');
    expect([ok.status, ok.body.data.status, ok.body.data.fileName.includes('/')]).toEqual([201, 'PENDING', false]);
    const path = `/learners/${l1.id}/documents/${ok.body.data.id}`;
    expect((await me.get(`${path}/file`)).status).toBe(200);
    for (const c of [await as(l2.user), parent, teacher]) expect((await c.get(`${path}/file`)).status).toBe(404);
    expect((await me.patch(path, { status: 'VERIFIED' })).status).toBe(403);
  });
  it('returns clean errors for bad input', async () => {
    const res = await staff.post('/enquiries', { name: '', phone: 'abc', source: 'FAX' });
    expect([res.status, code(res)]).toEqual([400, 'VALIDATION_FAILED']);
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['name', 'phone', 'source']);
    expect((await staff.get('/enquiries/not-a-uuid')).status).toBe(404);
    expect((await staff.get(`/enquiries?search=${encodeURIComponent("' OR 1=1 --")}`)).body.data).toEqual([]);
    expect((await request(app).post('/api/auth/login').set('content-type', 'application/json').send('{bad')).status).toBe(400);
  });
});
