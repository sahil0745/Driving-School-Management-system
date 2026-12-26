import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config, isProd } from '../config.js';
import { db, transaction } from '../lib/db.js';
import { badRequest, unauthorized } from '../lib/errors.js';
import { created, email, ok, optText, password, phone, text, validate } from '../lib/http.js';
import { randomToken, sha256, signAccess } from '../lib/tokens.js';
import { audit } from '../lib/audit.js';
import { DAY } from '../lib/time.js';
import { authenticate } from '../middleware/auth.js';

export const authRouter = Router();
const COOKIE = 'df_session';
const cookieOptions = { httpOnly: true, secure: isProd, sameSite: 'lax', path: '/api/auth' };
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 10);

const limiter = (max) => rateLimit({
  windowMs: 15 * 60_000, limit: max, standardHeaders: true, legacyHeaders: false, skip: () => config.NODE_ENV === 'test',
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many attempts. Please wait a few minutes.' } },
});

// Counts failures per account, so guessing one password from many addresses is also stopped.
const accountLimiter = rateLimit({
  windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true, standardHeaders: false, legacyHeaders: false, skip: () => config.NODE_ENV === 'test',
  keyGenerator: (req) => sha256(String(req.body?.email ?? '').trim().toLowerCase()),
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many attempts on this account. Please wait a few minutes.' } },
});

const profile = (u) => ({
  id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.roleName, roleLabel: u.role.label, permissions: u.role.permissions,
  learnerId: u.learner?.id ?? null, instructorId: u.instructor?.id ?? null,
});
const withRole = { role: true, learner: { select: { id: true } }, instructor: { select: { id: true } } };

async function openSession(res, user) {
  const token = randomToken();
  const session = await db.refreshSession.create({
    data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + config.REFRESH_TOKEN_DAYS * DAY) },
  });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: config.REFRESH_TOKEN_DAYS * DAY });
  return { accessToken: signAccess(user, session.id), user: profile(user) };
}

authRouter.post('/login', limiter(20), accountLimiter, validate({ body: z.object({ email, password: z.string().min(1).max(200) }) }), async (req, res) => {
  const user = await db.user.findUnique({ where: { email: req.valid.body.email }, include: withRole });
  const match = await bcrypt.compare(req.valid.body.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !match || !user.isActive) throw unauthorized('Email or password is incorrect');
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  ok(res, await openSession(res, user));
});

// Public sign-up only ever creates learners. Every other role is created by the school.
authRouter.post('/register', limiter(10), validate({ body: z.object({ name: text(100), email, phone, password, pickupLocation: optText(200), contactConsent: z.boolean().default(false) }) }), async (req, res) => {
  const b = req.valid.body;
  const passwordHash = await bcrypt.hash(b.password, 11);
  const user = await db.user.create({
    data: {
      name: b.name, email: b.email, phone: b.phone, passwordHash, roleName: 'LEARNER',
      learner: { create: { pickupLocation: b.pickupLocation, contactConsent: b.contactConsent } },
    },
    include: withRole,
  });
  created(res, await openSession(res, user));
});

authRouter.post('/refresh', async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (!token) throw unauthorized();
  const session = await db.refreshSession.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { include: withRole } } });
  if (!session || session.revokedAt || session.expiresAt < new Date() || !session.user.isActive) {
    res.clearCookie(COOKIE, cookieOptions);
    throw unauthorized('Your session has ended');
  }
  ok(res, { accessToken: signAccess(session.user, session.id), user: profile(session.user) });
});

authRouter.post('/logout', async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (token) await db.refreshSession.updateMany({ where: { tokenHash: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
  res.clearCookie(COOKIE, cookieOptions);
  ok(res, { signedOut: true });
});

// The reply never reveals whether the account exists. Staff see the request and issue a one-time link.
authRouter.post('/forgot-password', limiter(5), validate({ body: z.object({ email }) }), async (req, res) => {
  const user = await db.user.findUnique({ where: { email: req.valid.body.email } });
  if (user?.isActive) {
    const recent = await db.notificationLog.count({ where: { title: 'Password reset requested', body: { contains: user.email }, createdAt: { gte: new Date(Date.now() - DAY / 24) } } });
    const helpers = recent ? [] : await db.user.findMany({ where: { isActive: true, roleName: ['LEARNER', 'PARENT'].includes(user.roleName) ? { in: ['OWNER', 'STAFF'] } : 'OWNER' }, select: { id: true } });
    await db.notificationLog.createMany({
      data: helpers.map((h) => ({ userId: h.id, channel: 'IN_APP', status: 'SENT', title: 'Password reset requested', body: `${user.name} (${user.email}) needs a reset link. Confirm who they are before sharing one.` })),
    });
  }
  ok(res, { message: 'If that account exists, the school office has been asked to send a reset link.' });
});

authRouter.post('/reset-password', limiter(10), validate({ body: z.object({ token: z.string().min(20).max(200), password }) }), async (req, res) => {
  const passwordHash = await bcrypt.hash(req.valid.body.password, 11);
  await transaction(async (tx) => {
    const where = { tokenHash: sha256(req.valid.body.token), usedAt: null, expiresAt: { gt: new Date() } };
    const row = await tx.passwordResetToken.findFirst({ where });
    // The conditional update makes the link single-use even under simultaneous requests.
    const claimed = row && (await tx.passwordResetToken.updateMany({ where, data: { usedAt: new Date() } })).count === 1;
    if (!claimed) throw badRequest('This link has expired or was already used', 'INVALID_RESET_LINK');
    await tx.user.update({ where: { id: row.userId }, data: { passwordHash } });
    await tx.refreshSession.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(tx, req, 'user.password_reset', 'User', row.userId);
  });
  ok(res, { reset: true });
});

authRouter.get('/me', authenticate, async (req, res) => {
  ok(res, profile(await db.user.findUnique({ where: { id: req.user.id }, include: withRole })));
});

authRouter.patch('/me', authenticate, validate({ body: z.object({ name: text(100).optional(), phone: phone.optional() }) }), async (req, res) => {
  ok(res, profile(await db.user.update({ where: { id: req.user.id }, data: req.valid.body, include: withRole })));
});

authRouter.post('/change-password', authenticate, limiter(10), validate({ body: z.object({ currentPassword: z.string().min(1).max(200), newPassword: password }) }), async (req, res) => {
  const user = await db.user.findUnique({ where: { id: req.user.id } });
  if (!(await bcrypt.compare(req.valid.body.currentPassword, user.passwordHash))) throw badRequest('Your current password is incorrect', 'WRONG_PASSWORD');
  const passwordHash = await bcrypt.hash(req.valid.body.newPassword, 11);
  await transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
    await tx.refreshSession.updateMany({ where: { userId: user.id, revokedAt: null, id: { not: req.user.sessionId } }, data: { revokedAt: new Date() } });
    await audit(tx, req, 'user.password_changed', 'User', user.id);
  });
  ok(res, { changed: true });
});
