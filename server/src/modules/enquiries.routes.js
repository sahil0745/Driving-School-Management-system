import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { db, lockRow, transaction } from '../lib/db.js';
import { conflict, notFound, unprocessable } from '../lib/errors.js';
import { created, dateOnly, email, id, instant, ok, optText, pageMeta, pageQuery, paging, phone, text, validate } from '../lib/http.js';
import { asDate, today } from '../lib/time.js';
import { audit } from '../lib/audit.js';
import { getSettings } from '../lib/settings.js';
import { can } from '../middleware/auth.js';
import { emitEvent, officeRecipient, officeUserIds } from '../services/events.js';
import { draftFollowUp, extractEnquiry } from '../services/ai.js';
import { createEnrollment, enrolInput } from '../services/enrolment.js';
import { createLearner, learnerInput } from '../services/learners.js';

export const STATUSES = ['NEW', 'CONTACTED', 'TRIAL_SCHEDULED', 'TRIAL_COMPLETED', 'INTERESTED', 'CONVERTED', 'LOST'];
const SOURCES = ['PHONE', 'WALK_IN', 'WHATSAPP', 'WEBSITE', 'REFERRAL'];

const fields = {
  name: text(100), phone, email: email.nullish().or(z.literal('').transform(() => null)), courseId: id.nullish(),
  vehiclePreference: z.enum(['CAR', 'SCOOTER']).nullish(), hasLearnerLicence: z.boolean().nullish(),
  pickupLocation: optText(200), preferredTime: optText(100), notes: optText(2000), contactConsent: z.boolean().default(false),
};
const createBody = z.object({ ...fields, source: z.enum(SOURCES), followUpDate: dateOnly.nullish(), assignedToId: id.nullish() });
const include = { course: { select: { id: true, name: true, code: true } }, assignedTo: { select: { id: true, name: true } }, learner: { select: { id: true } } };

/** Every enquiry, whichever channel it came from, goes through here. */
export async function createEnquiry(tx, data, actorName, eventKey) {
  const enquiry = await tx.enquiry.create({ data: { ...data, followUpDate: data.followUpDate ? asDate(data.followUpDate) : null }, include });
  await tx.enquiryFollowUp.create({ data: { enquiryId: enquiry.id, channel: enquiry.source, note: 'Enquiry received', toStatus: 'NEW', actorName } });
  await emitEvent(tx, {
    type: 'enquiry.created', key: eventKey ?? `enquiry.created:${enquiry.id}`, recipient: await officeRecipient(tx),
    data: { enquiry_id: enquiry.id, name: enquiry.name, phone: enquiry.phone, course: enquiry.course?.name ?? null, source: enquiry.source, preferred_time: enquiry.preferredTime, pickup: enquiry.pickupLocation, notes: enquiry.notes },
    inApp: { userIds: enquiry.assignedToId ? [enquiry.assignedToId] : await officeUserIds(tx), title: 'New enquiry', body: `${enquiry.name}, ${enquiry.course?.name ?? 'course not chosen'}` },
  });
  return enquiry;
}

// ───────────── Public website form ─────────────
export const publicRouter = Router();
publicRouter.get('/courses', async (_req, res) => {
  ok(res, await db.course.findMany({ where: { isActive: true }, orderBy: { pricePaise: 'asc' }, select: { id: true, name: true, description: true, pricePaise: true, pricingModel: true, lessonCount: true, lessonMinutes: true, vehicleType: true, homePickup: true } }));
});
publicRouter.post('/enquiries',
  rateLimit({ windowMs: 60 * 60_000, limit: 8, standardHeaders: true, legacyHeaders: false, skip: () => config.NODE_ENV === 'test', message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many enquiries from here. Please call us instead.' } } }),
  validate({ body: z.object(fields) }),
  async (req, res) => {
    await transaction((tx) => createEnquiry(tx, { ...req.valid.body, source: 'WEBSITE' }, 'Website form'));
    created(res, { received: true });
  });

// ───────────── Staff ─────────────
export const enquiriesRouter = Router();
enquiriesRouter.use(can('enquiries.manage'));

enquiriesRouter.get('/', validate({ query: pageQuery.extend({ status: z.enum(STATUSES).optional(), source: z.enum(SOURCES).optional(), assignedToId: id.optional(), due: z.enum(['true']).optional() }) }), async (req, res) => {
  const q = req.valid.query;
  const where = {
    status: q.status ?? (q.due ? { notIn: ['CONVERTED', 'LOST'] } : undefined), source: q.source, assignedToId: q.assignedToId,
    ...(q.due && { followUpDate: { lte: asDate(today()) } }),
    ...(q.search && { OR: ['name', 'phone', 'email', 'pickupLocation'].map((f) => ({ [f]: { contains: q.search, mode: 'insensitive' } })) }),
  };
  const [rows, total] = await Promise.all([db.enquiry.findMany({ where, include, orderBy: { createdAt: 'desc' }, ...paging(q) }), db.enquiry.count({ where })]);
  ok(res, rows, pageMeta(q, total));
});

enquiriesRouter.get('/assignees', async (_req, res) => ok(res, await db.user.findMany({ where: { roleName: { in: ['OWNER', 'STAFF'] }, isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } })));

const aiLimit = rateLimit({ windowMs: 60_000, limit: 15, standardHeaders: true, legacyHeaders: false, skip: () => config.NODE_ENV === 'test', keyGenerator: (req) => req.user.id, message: { success: false, error: { code: 'RATE_LIMITED', message: 'Please wait a minute before asking again.' } } });

// Suggestions only. Nothing is saved until staff review and submit the form.
enquiriesRouter.post('/extract', can('ai.use'), aiLimit, validate({ body: z.object({ notes: text(2000) }) }), async (req, res) => {
  const result = await extractEnquiry(req.valid.body.notes);
  const course = result.courseCode && (await db.course.findUnique({ where: { code: result.courseCode }, select: { id: true } }));
  ok(res, { ...result, courseId: course?.id ?? null });
});

enquiriesRouter.post('/', validate({ body: createBody }), async (req, res) => {
  created(res, await transaction((tx) => createEnquiry(tx, req.valid.body, req.user.name)));
});

enquiriesRouter.get('/:id', async (req, res) => {
  const row = await db.enquiry.findUnique({ where: { id: req.params.id }, include: { ...include, followUps: { orderBy: { createdAt: 'desc' } } } });
  if (!row) throw notFound('Enquiry');
  ok(res, row);
});

enquiriesRouter.patch('/:id', validate({ body: createBody.partial().extend({ status: z.enum(STATUSES).optional(), trialAt: instant.nullish(), contactConsent: z.boolean().optional() }) }), async (req, res) => {
  const { status, followUpDate, ...data } = req.valid.body;
  if (status === 'CONVERTED') throw unprocessable('Use "Convert to learner" so the enrolment is created too', 'USE_CONVERT');
  const row = await transaction(async (tx) => {
    if (!(await lockRow(tx, 'Enquiry', req.params.id))) throw notFound('Enquiry');
    const before = await tx.enquiry.findUnique({ where: { id: req.params.id } });
    if (before.status === 'CONVERTED') throw conflict('Converted enquiries are kept as they were', 'ALREADY_CONVERTED');
    if (status === 'TRIAL_SCHEDULED' && !(data.trialAt ?? before.trialAt)) throw unprocessable('Choose the trial date and time', 'TRIAL_TIME_REQUIRED');
    if (status && status !== before.status) await tx.enquiryFollowUp.create({ data: { enquiryId: before.id, channel: 'STATUS', note: `Moved to ${status.toLowerCase().replaceAll('_', ' ')}`, fromStatus: before.status, toStatus: status, actorName: req.user.name } });
    return tx.enquiry.update({ where: { id: before.id }, data: { ...data, status, ...(followUpDate !== undefined && { followUpDate: followUpDate ? asDate(followUpDate) : null }) }, include });
  });
  ok(res, row);
});

enquiriesRouter.post('/:id/follow-ups', validate({ body: z.object({ channel: z.enum(['CALL', 'WHATSAPP', 'SMS', 'EMAIL', 'IN_PERSON']), note: text(1000), nextFollowUpDate: dateOnly.nullish() }) }), async (req, res) => {
  const { nextFollowUpDate, ...data } = req.valid.body;
  created(res, await transaction(async (tx) => {
    const enquiry = await tx.enquiry.findUnique({ where: { id: req.params.id } });
    if (!enquiry) throw notFound('Enquiry');
    const status = enquiry.status === 'NEW' ? 'CONTACTED' : enquiry.status;
    await tx.enquiry.update({ where: { id: enquiry.id }, data: { status, followUpDate: nextFollowUpDate ? asDate(nextFollowUpDate) : null } });
    return tx.enquiryFollowUp.create({ data: { ...data, enquiryId: enquiry.id, actorName: req.user.name, ...(status !== enquiry.status && { fromStatus: enquiry.status, toStatus: status }) } });
  }));
});

enquiriesRouter.post('/:id/draft-message', can('ai.use'), aiLimit, validate({ body: z.object({ stage: optText(200) }) }), async (req, res) => {
  const e = await db.enquiry.findUnique({ where: { id: req.params.id }, include: { course: true, followUps: { orderBy: { createdAt: 'desc' }, take: 3 } } });
  if (!e) throw notFound('Enquiry');
  const settings = await getSettings();
  const draft = await draftFollowUp({ name: e.name, course: e.course?.name, status: e.status, stage: req.valid.body.stage ?? 'follow-up', notes: [e.notes, ...e.followUps.filter((f) => f.channel !== 'STATUS').map((f) => f.note)].filter(Boolean).join('\n'), schoolName: settings['school.name'] });
  ok(res, { ...draft, contactConsent: e.contactConsent });
});

/** Turns an enquiry into a learner and enrolment in one transaction, keeping the enquiry. */
enquiriesRouter.post('/:id/convert', validate({ body: z.object({ email, enrolment: enrolInput.omit({ learnerId: true }), learner: learnerInput.partial().optional() }) }), async (req, res) => {
  const b = req.valid.body;
  created(res, await transaction(async (tx) => {
    if (!(await lockRow(tx, 'Enquiry', req.params.id))) throw notFound('Enquiry');
    const e = await tx.enquiry.findUnique({ where: { id: req.params.id } });
    if (e.status === 'CONVERTED') throw conflict('This enquiry was already converted', 'ALREADY_CONVERTED');
    const { learner, activationToken } = await createLearner(tx, {
      name: e.name, phone: e.phone, pickupLocation: e.pickupLocation, preferredTime: e.preferredTime, contactConsent: e.contactConsent, notes: e.notes, ...b.learner, email: b.email,
    }, e.id);
    const enrollment = await createEnrollment(tx, req, { ...b.enrolment, learnerId: learner.id });
    await tx.enquiry.update({ where: { id: e.id }, data: { status: 'CONVERTED', convertedAt: new Date(), followUpDate: null } });
    await tx.enquiryFollowUp.create({ data: { enquiryId: e.id, channel: 'STATUS', note: 'Converted to an enrolled learner', fromStatus: e.status, toStatus: 'CONVERTED', actorName: req.user.name } });
    await audit(tx, req, 'enquiry.converted', 'Enquiry', e.id, { learnerId: learner.id, enrollmentId: enrollment.id });
    return { learnerId: learner.id, enrollmentId: enrollment.id, activationUrl: `${config.APP_URL}/reset-password#${activationToken}` };
  }));
});

enquiriesRouter.delete('/:id', can('settings.manage'), async (req, res) => {
  await transaction(async (tx) => {
    const e = await tx.enquiry.findUnique({ where: { id: req.params.id } });
    if (!e) throw notFound('Enquiry');
    if (e.status === 'CONVERTED') throw conflict('Converted enquiries are kept for reporting', 'ALREADY_CONVERTED');
    await tx.enquiry.delete({ where: { id: e.id } });
    await audit(tx, req, 'enquiry.deleted', 'Enquiry', e.id, { name: e.name });
  });
  ok(res, { deleted: true });
});
