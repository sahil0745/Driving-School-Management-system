import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { db, transaction } from '../lib/db.js';
import { AppError, badRequest, notFound, unauthorized } from '../lib/errors.js';
import { created, email, ok, optText, phone, text, validate } from '../lib/http.js';
import { safeEqual } from '../lib/tokens.js';
import { dailyFacts } from '../services/metrics.js';
import { replacementOptions } from '../services/scheduling.js';
import { summariseDay } from '../services/ai.js';
import { createEnquiry } from './enquiries.routes.js';

/** Endpoints Make.com calls. They only read facts or report outcomes; bookings and payments
 *  can never be changed from here. */
export const automationRouter = Router();
automationRouter.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false, skip: () => config.NODE_ENV === 'test' }));
automationRouter.use((req, _res, next) => {
  if (!config.AUTOMATION_API_KEY) throw new AppError(503, 'NOT_CONFIGURED', 'The automation API is not configured');
  if (!safeEqual(req.get('x-automation-key') ?? '', config.AUTOMATION_API_KEY)) throw unauthorized('Invalid automation key');
  next();
});

automationRouter.get('/daily-metrics', async (_req, res) => {
  const facts = await dailyFacts();
  ok(res, { facts, summary: await summariseDay(facts) });
});
automationRouter.get('/vehicles/:id/replacements', async (req, res) => {
  ok(res, (await replacementOptions(req.params.id)).map(({ booking: b, options }) => ({ bookingId: b.id, startAt: b.startAt, learner: b.learner.user.name, instructor: b.instructor.user.name, options })));
});

const RANK = { sent: 'DELIVERED', dry_run: 'DRY_RUN', failed: 'FAILED' };
automationRouter.post('/events/:id/status', validate({ body: z.object({ status: z.enum(['sent', 'dry_run', 'failed']), detail: optText(300) }) }), async (req, res) => {
  const { status, detail } = req.valid.body;
  const event = await db.workflowEvent.findUnique({ where: { id: req.params.id } });
  if (!event) throw notFound('Event');
  // Final states are never overwritten, so repeated or late callbacks are harmless.
  if (['DELIVERED', 'DRY_RUN'].includes(event.status)) return ok(res, { status: event.status, changed: false });
  await db.workflowEvent.update({ where: { id: event.id }, data: { status: RANK[status], lastError: status === 'failed' ? detail ?? 'Reported by Make' : null, ...(status !== 'failed' && { deliveredAt: new Date() }) } });
  ok(res, { status: RANK[status], changed: true });
});

/** Inbound leads, e.g. from a WhatsApp scenario. The Idempotency-Key header stops duplicates. */
automationRouter.post('/enquiries', validate({ body: z.object({ name: text(100), phone, email: email.nullish(), notes: optText(2000), source: z.enum(['WHATSAPP', 'PHONE', 'WEBSITE', 'REFERRAL']).default('WHATSAPP'), contactConsent: z.boolean().default(false) }) }), async (req, res) => {
  const key = req.get('idempotency-key');
  if (!key || key.length > 200) throw badRequest('Send an Idempotency-Key header', 'IDEMPOTENCY_KEY_REQUIRED');
  const eventKey = `enquiry.inbound:${key}`;
  const result = await transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${eventKey}))`;
    const seen = await tx.workflowEvent.findUnique({ where: { idempotencyKey: eventKey } });
    if (seen) return { enquiryId: seen.payload.data.enquiry_id, duplicate: true };
    return { enquiryId: (await createEnquiry(tx, req.valid.body, 'Make.com', eventKey)).id, duplicate: false };
  });
  result.duplicate ? ok(res, result) : created(res, result);
});
