import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { config } from '../config.js';
import { db, transaction } from '../lib/db.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { created, email, ok, pageMeta, pageQuery, paging, password, phone, text, validate } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { SETTINGS, getSettings } from '../lib/settings.js';
import { can, has } from '../middleware/auth.js';
import { createAccount, issuePasswordLink } from '../services/learners.js';
import { aiConfigured } from '../services/ai.js';
import { MAX_ATTEMPTS, dispatchDue, makeConfigured } from '../jobs/dispatcher.js';
import { enqueueAll, enqueueDailyReport } from '../jobs/enqueue.js';

export const adminRouter = Router();

// ───────────── Settings ─────────────
adminRouter.get('/settings', can('settings.manage'), async (_req, res) => {
  const values = await getSettings();
  ok(res, Object.entries(SETTINGS).map(([key, s]) => ({ key, label: s.label, unit: s.unit ?? null, value: values[key], default: s.default })));
});
adminRouter.put('/settings', can('settings.manage'), validate({ body: z.record(z.string(), z.unknown()) }), async (req, res) => {
  const changes = Object.entries(req.valid.body).map(([key, value]) => {
    if (!Object.hasOwn(SETTINGS, key)) throw badRequest(`Unknown setting: ${key.slice(0, 60)}`);
    const r = SETTINGS[key].schema.safeParse(value);
    if (!r.success) throw badRequest(`${SETTINGS[key].label}: ${r.error.issues[0].message}`, 'VALIDATION_FAILED', [{ field: key, message: r.error.issues[0].message }]);
    return [key, r.data];
  });
  await transaction(async (tx) => {
    const before = await getSettings(tx);
    const next = { ...before, ...Object.fromEntries(changes) };
    if (next['school.open_minute'] >= next['school.close_minute']) throw badRequest('Closing time must be after opening time');
    for (const [key, value] of changes) await tx.systemSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
    await audit(tx, req, 'settings.updated', 'SystemSetting', null, Object.fromEntries(changes.map(([k, v]) => [k, { from: before[k], to: v }])));
  });
  ok(res, { saved: changes.length });
});

// ───────────── Users ─────────────
const LOWER = ['LEARNER', 'PARENT'];
adminRouter.get('/users', can('users.manage'), validate({ query: pageQuery.extend({ role: z.string().max(20).optional() }) }), async (req, res) => {
  const q = req.valid.query;
  const where = { roleName: q.role || undefined, ...(q.search && { OR: ['name', 'email'].map((f) => ({ [f]: { contains: q.search, mode: 'insensitive' } })) }) };
  const [rows, total] = await Promise.all([db.user.findMany({ where, orderBy: { name: 'asc' }, ...paging(q), select: { id: true, name: true, email: true, phone: true, roleName: true, isActive: true, lastLoginAt: true } }), db.user.count({ where })]);
  ok(res, rows, pageMeta(q, total));
});
adminRouter.post('/users', can('users.manage'), validate({ body: z.object({ name: text(100), email, phone, role: z.enum(['OWNER', 'STAFF']) }) }), async (req, res) => {
  const { role, ...data } = req.valid.body;
  created(res, await transaction(async (tx) => {
    const { user, activationToken } = await createAccount(tx, { ...data, roleName: role });
    await audit(tx, req, 'user.created', 'User', user.id, { role });
    return { id: user.id, activationUrl: `${config.APP_URL}/reset-password#${activationToken}` };
  }));
});
adminRouter.patch('/users/:id/active', can('users.manage'), validate({ body: z.object({ isActive: z.boolean() }) }), async (req, res) => {
  const { isActive } = req.valid.body;
  if (req.params.id === req.user.id) throw conflict('You cannot deactivate your own account', 'SELF_DEACTIVATION');
  await transaction(async (tx) => {
    const u = await tx.user.update({ where: { id: req.params.id }, data: { isActive }, include: { instructor: true } });
    if (!isActive && u.instructor && (await tx.booking.count({ where: { instructorId: u.instructor.id, status: 'SCHEDULED', startAt: { gt: new Date() } } }))) throw conflict('This instructor has upcoming lessons. Reassign them first.', 'HAS_LESSONS');
    if (!isActive) await tx.refreshSession.updateMany({ where: { userId: u.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(tx, req, isActive ? 'user.activated' : 'user.deactivated', 'User', u.id);
  });
  ok(res, { isActive });
});
/** Staff may issue links for learners and parents only, so they cannot take over senior accounts. */
adminRouter.post('/users/:id/password-link', can('users.manage', 'learners.manage'), async (req, res) => {
  const user = await db.user.findUnique({ where: { id: req.params.id } });
  if (!user) throw notFound('User');
  if (!has(req.user, 'users.manage') && !LOWER.includes(user.roleName)) throw forbidden();
  created(res, await transaction(async (tx) => {
    const token = await issuePasswordLink(tx, user.id, 1);
    await audit(tx, req, 'user.reset_link_issued', 'User', user.id);
    return { url: `${config.APP_URL}/reset-password#${token}`, expiresInHours: 24 };
  }));
});
/** The owner may choose a new password for anyone but an owner, who must know the current one (/auth/change-password). */
adminRouter.post('/users/:id/password', can('users.manage'), validate({ body: z.object({ password }) }), async (req, res) => {
  const user = await db.user.findUnique({ where: { id: req.params.id } });
  if (!user) throw notFound('User');
  if (user.roleName === 'OWNER') throw forbidden('Owners change their own password in Your account');
  const passwordHash = await bcrypt.hash(req.valid.body.password, 11);
  await transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
    // Unused links and open sessions end with the old password.
    await tx.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await tx.refreshSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(tx, req, 'user.password_set', 'User', user.id, { name: user.name });
  });
  ok(res, { changed: true });
});

adminRouter.get('/audit', can('audit.view'), validate({ query: pageQuery }), async (req, res) => {
  const q = req.valid.query;
  const where = q.search ? { OR: ['action', 'actorName', 'entity'].map((f) => ({ [f]: { contains: q.search, mode: 'insensitive' } })) } : {};
  const [rows, total] = await Promise.all([db.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...paging(q) }), db.auditLog.count({ where })]);
  ok(res, rows, pageMeta(q, total));
});

// ───────────── Automation monitor ─────────────
adminRouter.get('/automation', can('automation.view'), validate({ query: pageQuery.extend({ status: z.enum(['PENDING', 'PROCESSING', 'DELIVERED', 'DRY_RUN', 'SKIPPED', 'FAILED', 'DEAD']).optional(), type: z.string().max(40).optional() }) }), async (req, res) => {
  const q = req.valid.query;
  const where = { status: q.status, type: q.type || undefined };
  const [rows, total, counts, settings] = await Promise.all([
    db.workflowEvent.findMany({ where, orderBy: { createdAt: 'desc' }, ...paging(q), select: { id: true, type: true, status: true, attempts: true, lastError: true, createdAt: true, deliveredAt: true, nextAttemptAt: true, payload: true } }),
    db.workflowEvent.count({ where }), db.workflowEvent.groupBy({ by: ['status'], _count: true }), getSettings(),
  ]);
  ok(res, {
    events: rows.map(({ payload, ...e }) => ({ ...e, recipient: payload.recipient?.name ?? null })), counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
    make: { configured: makeConfigured(), dryRun: config.MAKE_DRY_RUN, whatsapp: config.WHATSAPP_ENABLED, dailyLimit: settings['automation.max_events_per_day'] }, gemini: { configured: aiConfigured() }, maxAttempts: MAX_ATTEMPTS,
  }, pageMeta(q, total));
});
adminRouter.post('/automation/run', can('automation.manage'), async (req, res) => {
  const queued = await enqueueAll();
  const sent = await dispatchDue(5);
  await audit(db, req, 'automation.run', 'WorkflowEvent', null, { sent });
  ok(res, { queued, sent });
});
adminRouter.post('/automation/daily-report', can('automation.manage'), async (_req, res) => ok(res, { queued: await enqueueDailyReport(await getSettings(), true), sent: await dispatchDue(1) }));
adminRouter.post('/automation/:id/retry', can('automation.manage'), async (req, res) => {
  const { count } = await db.workflowEvent.updateMany({ where: { id: req.params.id, status: { in: ['FAILED', 'DEAD'] } }, data: { status: 'PENDING', attempts: 0, nextAttemptAt: new Date(), lastError: null } });
  if (!count) throw conflict('Only failed events can be retried', 'NOT_RETRYABLE');
  await audit(db, req, 'automation.retry', 'WorkflowEvent', req.params.id);
  ok(res, { queued: true });
});

// ───────────── In-app notifications ─────────────
export const notificationsRouter = Router();
notificationsRouter.get('/', async (req, res) => {
  const where = { userId: req.user.id, channel: 'IN_APP' };
  const [rows, unread] = await Promise.all([db.notificationLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: 25, select: { id: true, title: true, body: true, readAt: true, createdAt: true } }), db.notificationLog.count({ where: { ...where, readAt: null } })]);
  ok(res, rows, { unread });
});
notificationsRouter.post('/read', async (req, res) => { await db.notificationLog.updateMany({ where: { userId: req.user.id, readAt: null }, data: { readAt: new Date() } }); ok(res, { read: true }); });
