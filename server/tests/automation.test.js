import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { app, as, asDate, addDays, db, instructor, learner, rawBooking, today, user, vehicle } from './helpers.js';
import { config } from '../src/config.js';
import { dispatchDue, resolveRecipient } from '../src/jobs/dispatcher.js';
import { enqueueAll, enqueueDailyReport, enqueueLessonReminders, enqueueLicenceAlerts, enqueuePaymentReminders } from '../src/jobs/enqueue.js';
import { getSettings } from '../src/lib/settings.js';
import { draftFollowUp, extractEnquiry, summariseDay } from '../src/services/ai.js';

let server, received, reply;
beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c)).on('end', () => { received.push(JSON.parse(body)); const [status, data] = reply(received.length); res.writeHead(status); res.end(typeof data === 'string' ? data : JSON.stringify(data)); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  config.MAKE_WEBHOOK_URL = `http://127.0.0.1:${server.address().port}`;
  config.MAKE_WEBHOOK_TOKEN = 'secret-token';
});
afterAll(() => server.close());
beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "User", "Vehicle", "SystemSetting", "WorkflowEvent", "Enquiry" CASCADE');
  received = []; reply = () => [200, { status: 'dry_run' }];
  await user('OWNER');
});
const newEvent = (type = 'lesson.updated') => db.workflowEvent.create({ data: { type, idempotencyKey: `k${Math.random()}`, payload: { recipient: { name: 'A', email: 'a@school.test' }, data: { amount: '1' } } } });
const makeDue = () => db.workflowEvent.updateMany({ data: { nextAttemptAt: new Date(0) } });

describe('delivery to Make', () => {
  it('sends the token and idempotency key and records the confirmed result', async () => {
    const e = await newEvent();
    await dispatchDue();
    expect(received[0]).toMatchObject({ token: 'secret-token', event_id: e.id, idempotency_key: e.idempotencyKey, dry_run: true, recipient: { email: 'a@school.test' } });
    expect((await db.workflowEvent.findUnique({ where: { id: e.id } })).status).toBe('DRY_RUN');
    expect(await dispatchDue()).toBe(0);
  });
  it('retries failures with backoff, then moves to manual retry', async () => {
    const owner = await as(await user('OWNER'));
    const e = await newEvent();
    reply = () => [500, 'oops'];
    await dispatchDue();
    let row = await db.workflowEvent.findUnique({ where: { id: e.id } });
    expect([row.status, row.attempts, row.nextAttemptAt > new Date()]).toEqual(['FAILED', 1, true]);
    expect(await dispatchDue()).toBe(0);
    for (let k = 0; k < 4; k++) { await makeDue(); await dispatchDue(); }
    row = await db.workflowEvent.findUnique({ where: { id: e.id } });
    expect([row.status, row.attempts]).toEqual(['DEAD', 5]);
    reply = () => [200, { status: 'sent' }];
    expect((await owner.post(`/admin/automation/${e.id}/retry`)).status).toBe(200);
    await dispatchDue();
    expect((await db.workflowEvent.findUnique({ where: { id: e.id } })).status).toBe('DELIVERED');
    expect((await owner.post(`/admin/automation/${e.id}/retry`)).status).toBe(409);
  });
  it('does not trust an unconfirmed "Accepted", stops on a rejected token, and accepts "duplicate"', async () => {
    const [a, b, c] = [await newEvent(), await newEvent(), await newEvent()];
    reply = (n) => [[200, 'Accepted'], [401, { error: 'unauthorized' }], [200, { status: 'duplicate' }]][n - 1];
    await dispatchDue();
    const status = async (e) => (await db.workflowEvent.findUnique({ where: { id: e.id } })).status;
    expect([await status(a), await status(b), await status(c)]).toEqual(['FAILED', 'DEAD', 'DELIVERED']);
  });
  it('respects the daily limit and expires stale events', async () => {
    await db.systemSetting.create({ data: { key: 'automation.max_events_per_day', value: 2 } });
    for (let k = 0; k < 4; k++) await newEvent();
    expect(await dispatchDue()).toBe(2);
    expect(await dispatchDue()).toBe(0);
    await db.workflowEvent.updateMany({ where: { status: 'PENDING' }, data: { expiresAt: new Date(0) } });
    await dispatchDue();
    expect(await db.workflowEvent.count({ where: { status: 'SKIPPED' } })).toBe(2);
  });
  it('sends urgent alerts before bulk reminders and keeps room for them', async () => {
    await db.systemSetting.create({ data: { key: 'automation.max_events_per_day', value: 3 } });
    for (let k = 0; k < 4; k++) await newEvent('payment.due');
    await newEvent('vehicle.breakdown');
    expect(await dispatchDue()).toBe(2);
    expect(received.map((r) => r.event_type)).toEqual(['vehicle.breakdown', 'payment.due']);
    await newEvent('vehicle.breakdown');
    expect(await dispatchDue()).toBe(1);
    expect(received[2].event_type).toBe('vehicle.breakdown');
  });
  it('adds a WhatsApp message only when switched on, and records what WhatsApp said', async () => {
    const lesson = { title: 'Lesson moved', lesson_time: 'Mon 10:00', instructor: 'I', vehicle: 'V', pickup: 'P' };
    const add = () => db.workflowEvent.create({ data: { type: 'lesson.updated', idempotencyKey: `k${Math.random()}`, payload: { recipient: { name: 'Asha Rao', email: 'a@school.test', phone: '98765 43210' }, data: lesson } } });
    await add(); await dispatchDue();
    expect(received[0].recipient.phone).toBeUndefined();
    expect(received[0].whatsapp_text).toBeNull();
    config.WHATSAPP_ENABLED = true; config.WHATSAPP_TEST_PHONE = '+91 99999 00000';
    try {
      reply = () => [200, { status: 'sent', whatsapp: 'failed' }];
      const e = await add(); await dispatchDue();
      expect(received[1].recipient.phone).toBe('+919999900000');
      expect(received[1].whatsapp_text).toContain('Hello Asha');
      expect((await db.workflowEvent.findUnique({ where: { id: e.id } })).status).toBe('DELIVERED');
      expect(await db.notificationLog.findFirst({ where: { eventId: e.id, channel: 'WHATSAPP' } })).toMatchObject({ status: 'FAILED' });
    } finally { config.WHATSAPP_ENABLED = false; config.WHATSAPP_TEST_PHONE = undefined; }
  });
  it('never uses a real phone number while email is redirected, or a demo learner\'s number', () => {
    const real = { name: 'B', email: 'b@gmail.com', phone: '098765 43210' };
    expect(resolveRecipient(real, { dryRun: false }).phone).toBe('+919876543210');
    expect(resolveRecipient(real, { dryRun: false, testRecipient: 'me@real.com' }).phone).toBeNull();
    expect(resolveRecipient({ ...real, email: 'a@driveflow.example' }, { dryRun: true }).phone).toBeNull();
    expect(resolveRecipient({ ...real, phone: null }, { dryRun: false, testPhone: '+919999900000' }).phone).toBeNull();
  });
  it('never sends live mail to demo addresses and redirects when a test inbox is set', () => {
    const demo = { name: 'A', email: 'a@driveflow.example' };
    expect(resolveRecipient(demo, { dryRun: false })).toBeNull();
    expect(resolveRecipient(demo, { dryRun: true })).toMatchObject(demo);
    expect(resolveRecipient(demo, { dryRun: false, testRecipient: 'me@real.com' }).email).toBe('me@real.com');
    expect(resolveRecipient({ name: 'B', email: 'b@gmail.com' }, { dryRun: false }).email).toBe('b@gmail.com');
  });
});

describe('scheduled events', () => {
  it('queues each reminder, alert and report once however often jobs run', async () => {
    const [i, v, l] = [await instructor(), await vehicle(), await learner()];
    await rawBooking(l, i, v, new Date(Date.now() + 5 * 3600e3));
    await db.learnerLicence.create({ data: { learnerId: l.id, number: 'A', status: 'ISSUED', issueDate: asDate(addDays(today(), -176)), expiryDate: asDate(addDays(today(), 6)) } });
    await db.$executeRawUnsafe(`UPDATE "Enrollment" SET "createdAt" = now() - interval '20 days'`);
    const s = await getSettings();
    for (let k = 0; k < 2; k++) { await enqueueAll(); await Promise.all([enqueueLessonReminders(s), enqueueLicenceAlerts(s), enqueuePaymentReminders(s), enqueueDailyReport(s, true)]); }
    const events = await db.workflowEvent.findMany();
    expect(events.map((e) => e.type).sort()).toEqual(['lesson.reminder', 'licence.expiring', 'payment.due', 'report.daily']);
    expect(events.find((e) => e.type === 'licence.expiring').idempotencyKey).toMatch(/:7$/);
    expect(await db.notificationLog.count({ where: { title: 'Lesson reminder' } })).toBe(1);
  });
  it('does not message learners without consent', async () => {
    const [i, v, l] = [await instructor(), await vehicle(), await learner('CAR_LEARNER', { data: { contactConsent: false } })];
    await rawBooking(l, i, v, new Date(Date.now() + 5 * 3600e3));
    await enqueueLessonReminders(await getSettings());
    await dispatchDue();
    expect(received).toHaveLength(0);
    expect((await db.workflowEvent.findFirst()).status).toBe('SKIPPED');
  });
});

describe('API for Make', () => {
  const call = (method, path, key = 'test-automation-key') => request(app)[method](`/api/automation${path}`).set('x-automation-key', key);
  it('rejects missing or wrong keys', async () => {
    expect((await request(app).get('/api/automation/daily-metrics')).status).toBe(401);
    expect((await call('get', '/daily-metrics', 'wrong')).status).toBe(401);
    expect((await call('get', '/daily-metrics')).body.data.facts).toMatchObject({ newEnquiries: 0 });
  });
  it('accepts an inbound enquiry once per idempotency key', async () => {
    const send = () => call('post', '/enquiries').set('idempotency-key', 'wa-1').send({ name: 'Ravi', phone: '9876543210', notes: 'car' });
    const results = await Promise.all([send(), send(), send()]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(results.map((r) => r.body.data.enquiryId)).size).toBe(1);
    expect(await db.enquiry.count()).toBe(1);
    expect((await call('post', '/enquiries').send({ name: 'X', phone: '9876543210' })).status).toBe(400);
  });
  it('treats repeated and late status callbacks as harmless', async () => {
    const e = await newEvent();
    const post = (status) => call('post', `/events/${e.id}/status`).send({ status });
    expect((await post('sent')).body.data).toEqual({ status: 'DELIVERED', changed: true });
    expect((await post('failed')).body.data).toEqual({ status: 'DELIVERED', changed: false });
  });
});

describe('AI', () => {
  const NOTES = 'Rahul wants car driving classes, prefers morning sessions, has a learner licence, and needs pickup near Hinjewadi. Call 98765 43210.';
  const gemini = (payload, status = 200) => vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] }), { status }));
  beforeEach(() => { config.GEMINI_API_KEY = undefined; vi.restoreAllMocks(); });

  it('works without a key and leaves unknown fields empty', async () => {
    const r = await extractEnquiry(NOTES);
    expect(r).toMatchObject({ source: 'rules', name: 'Rahul', courseCode: 'CAR_LEARNER', preferredTime: 'morning', hasLearnerLicence: true, pickupLocation: 'Hinjewadi', phone: '98765 43210', email: null, missing: ['email'] });
    expect((await extractEnquiry('Someone asked about fees')).missing).toHaveLength(7);
  });
  it('reads a self-introduction without Gemini', async () => {
    expect((await extractEnquiry('Hi, I am Meera Joshi, want to learn car driving')).name).toBe('Meera Joshi');
    expect((await extractEnquiry('Hi, I am looking for car lessons')).name).toBeNull();
  });
  it('tries the lighter model when the first is busy or unreachable', async () => {
    config.GEMINI_API_KEY = 'k';
    const good = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ name: 'Rahul', courseCode: null, vehiclePreference: null, preferredTime: null, hasLearnerLicence: null, pickupLocation: null, suggestedAction: 'Call' }) }] } }] }));
    const now = Date.now();
    for (const [i, first] of [async () => new Response('{}', { status: 503 }), async () => { throw new Error('timeout'); }].entries()) {
      vi.restoreAllMocks();
      vi.spyOn(Date, 'now').mockReturnValue(now + (i + 1) * 3_600_000);
      const f = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(first).mockImplementation(async () => good());
      expect((await extractEnquiry(`Rahul called, ${i}`)).source).toBe('gemini');
      expect((await extractEnquiry(`Rahul called again, ${i}`)).source).toBe('gemini');
      const [main, backup] = [config.GEMINI_MODEL, config.GEMINI_BACKUP_MODEL].map((m) => `${m}:generateContent`);
      expect(f.mock.calls.map((c) => c[0].split('/models/')[1])).toEqual([main, backup, backup]); // the busy one is then skipped
    }
  });
  it('masks contact details and discards invented names', async () => {
    config.GEMINI_API_KEY = 'k';
    const f = gemini({ name: 'Priya', courseCode: 'CAR_LEARNER', vehiclePreference: 'CAR', preferredTime: null, hasLearnerLicence: true, pickupLocation: 'Hinjewadi', suggestedAction: 'Call' });
    const r = await extractEnquiry(NOTES);
    expect([r.source, r.name, r.pickupLocation]).toEqual(['gemini', null, 'Hinjewadi']);
    expect(f.mock.calls[0][1].body).not.toContain('98765');
    expect(f.mock.calls[0][0]).not.toContain('key=');
  });
  it('falls back on malformed output, invented figures and network failure', async () => {
    config.GEMINI_API_KEY = 'k';
    gemini({ courseCode: 'ROCKET' });
    expect((await extractEnquiry(`${NOTES} v2`)).source).toBe('rules');
    const facts = { date: today(), newEnquiries: 2, enrolments: 1, completedLessons: 9, cancelledLessons: 0, noShows: 0, collectedPaise: 500000, outstandingPaise: 0, outstandingAccounts: 0, vehiclesOffRoad: [], rtoTestsNext7Days: 0, licencesExpiring30Days: 0 };
    vi.restoreAllMocks();
    gemini({ headline: 'Great day', summary: 'Revenue rose 42% to 5,000', actions: [] });
    expect((await summariseDay(facts)).source).toBe('rules');
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    expect(await draftFollowUp({ name: 'Asha Rao', course: 'Refresher', status: 'NEW', stage: 'first', notes: '', schoolName: 'FirstGear' })).toMatchObject({ source: 'rules', whatsapp: expect.stringContaining('Asha') });
  });
  it('pauses after a quota error instead of retrying', async () => {
    config.GEMINI_API_KEY = 'k';
    const f = gemini({}, 429);
    await extractEnquiry('Quota one'); await extractEnquiry('Quota two');
    expect(f).toHaveBeenCalledTimes(1);
  });
});
