import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../lib/db.js';
import { conflict, notFound, unprocessable } from '../lib/errors.js';
import { created, dateOnly, id, instant, ok, optText, pageMeta, pageQuery, paging, paise, text, validate } from '../lib/http.js';
import { DAY, asDate, dateStr, fromLocal, today } from '../lib/time.js';
import { audit } from '../lib/audit.js';
import { getSettings } from '../lib/settings.js';
import { assertLearnerAccess, can } from '../middleware/auth.js';
import { accountBalance, issueInvoice, recordPayment, recordRefund } from '../services/finance.js';
import { financeSummary, outstandingAccounts } from '../services/metrics.js';

export const financeRouter = Router();
const record = can('payments.record');
const view = can('finance.view');
const adjust = can('finance.adjust');
const amount = paise.min(1, 'Enter an amount');

financeRouter.get('/summary', view, async (_req, res) => ok(res, await financeSummary()));
financeRouter.get('/methods', record, async (_req, res) => ok(res, (await getSettings())['finance.payment_methods']));
financeRouter.get('/outstanding', record, async (_req, res) => ok(res, await outstandingAccounts(200)));

financeRouter.get('/payments', record, validate({ query: pageQuery.extend({ method: z.string().max(30).optional() }) }), async (req, res) => {
  const q = req.valid.query;
  const where = { method: q.method, ...(q.search && { OR: [{ reference: { contains: q.search, mode: 'insensitive' } }, { enrollment: { learner: { user: { name: { contains: q.search, mode: 'insensitive' } } } } }] }) };
  const [rows, total] = await Promise.all([db.payment.findMany({ where, orderBy: { paidAt: 'desc' }, ...paging(q), include: { enrollment: { select: { id: true, course: { select: { name: true } }, learner: { select: { id: true, user: { select: { name: true } } } } } } } }), db.payment.count({ where })]);
  ok(res, rows, pageMeta(q, total));
});

const reference = optText(80);
financeRouter.post('/accounts/:id/payments', record, validate({ body: z.object({ amountPaise: amount, method: z.string().max(30), reference, note: optText(300) }) }), async (req, res) => created(res, await recordPayment(req, req.params.id, req.valid.body)));
financeRouter.post('/accounts/:id/refunds', adjust, validate({ body: z.object({ amountPaise: amount, method: z.string().max(30), reference, note: text(300) }) }), async (req, res) => created(res, await recordRefund(req, req.params.id, req.valid.body)));

/** Extra charges. Government fees stay in their own category, apart from school fees. */
financeRouter.post('/accounts/:id/charges', record, validate({ body: z.object({ category: z.enum(['GOVERNMENT_FEE', 'LICENCE_SERVICE', 'OTHER']), description: text(200), amountPaise: amount }) }), async (req, res) => {
  const b = req.valid.body;
  created(res, await transaction(async (tx) => {
    const c = await tx.charge.create({ data: { ...b, enrollmentId: req.params.id, unitPaise: b.amountPaise, createdById: req.user.id } });
    await audit(tx, req, 'charge.added', 'Enrollment', req.params.id, b);
    return c;
  }));
});
financeRouter.post('/accounts/:id/adjustments', adjust, validate({ body: z.object({ amountPaise: z.number().int().min(-100_000_000).max(100_000_000).refine((v) => v !== 0, 'Enter an amount'), description: text(200) }) }), async (req, res) => {
  const b = req.valid.body;
  created(res, await transaction(async (tx) => {
    const account = await tx.enrollment.findUnique({ where: { id: req.params.id }, include: { charges: true, payments: true } });
    if (!account) throw notFound('Enrolment');
    if (accountBalance(account).totalPaise + b.amountPaise < 0) throw unprocessable('That would make the total negative', 'ADJUSTMENT_TOO_LARGE');
    const c = await tx.charge.create({ data: { ...b, category: 'ADJUSTMENT', enrollmentId: req.params.id, unitPaise: b.amountPaise, createdById: req.user.id } });
    await audit(tx, req, 'charge.adjusted', 'Enrollment', req.params.id, b);
    return c;
  }));
});

financeRouter.post('/accounts/:id/invoices', record, async (req, res) => created(res, await issueInvoice(req, req.params.id)));
financeRouter.get('/invoices/:id', async (req, res) => {
  const inv = await db.invoice.findUnique({ where: { id: req.params.id }, include: { charges: { orderBy: { createdAt: 'asc' } }, enrollment: { include: { course: { select: { name: true } }, learner: { include: { user: { select: { name: true, phone: true, email: true } } } } } } } });
  if (!inv) throw notFound('Invoice');
  await assertLearnerAccess(req.user, inv.enrollment.learnerId, 'private');
  const s = await getSettings();
  const { learner } = inv.enrollment;
  ok(res, { ...inv, enrollment: undefined, course: inv.enrollment.course.name, billTo: { name: inv.billToName, phone: learner.user.phone, email: learner.user.email, address: learner.address }, school: { name: s['school.name'], address: s['school.address'] } });
});

const CATEGORIES = ['FUEL', 'MAINTENANCE', 'INSURANCE', 'SALARY', 'RENT', 'MARKETING', 'FINE', 'OTHER'];
financeRouter.get('/expenses', view, validate({ query: pageQuery.extend({ category: z.enum(CATEGORIES).optional() }) }), async (req, res) => {
  const q = req.valid.query;
  const where = { category: q.category, ...(q.search && { description: { contains: q.search, mode: 'insensitive' } }) };
  const [rows, total] = await Promise.all([db.expense.findMany({ where, orderBy: { spentAt: 'desc' }, ...paging(q), include: { vehicle: { select: { registrationNumber: true } } } }), db.expense.count({ where })]);
  ok(res, rows, pageMeta(q, total));
});
financeRouter.post('/expenses', view, validate({ body: z.object({ category: z.enum(CATEGORIES), description: text(200), amountPaise: amount, spentAt: instant, vehicleId: id.nullish() }) }), async (req, res) => {
  created(res, await transaction(async (tx) => {
    const e = await tx.expense.create({ data: { ...req.valid.body, createdById: req.user.id } });
    await audit(tx, req, 'expense.recorded', 'Expense', e.id, { amountPaise: e.amountPaise, category: e.category });
    return e;
  }));
});

financeRouter.get('/payouts', view, async (_req, res) => ok(res, await db.instructorPayout.findMany({ orderBy: [{ periodEnd: 'desc' }, { amountPaise: 'desc' }], take: 100, include: { instructor: { select: { user: { select: { name: true } } } } } })));
/** Creates payouts from completed lessons. Overlapping periods are refused so no lesson is paid twice. */
financeRouter.post('/payouts/generate', adjust, validate({ body: z.object({ periodStart: dateOnly, periodEnd: dateOnly }).refine((p) => p.periodStart <= p.periodEnd, 'The period must end after it starts') }), async (req, res) => {
  const { periodStart, periodEnd } = req.valid.body;
  if (periodEnd >= today()) throw unprocessable('Choose a period that has finished', 'PERIOD_OPEN');
  created(res, await transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7301)`;
    const clash = await tx.instructorPayout.findFirst({ where: { periodStart: { lte: asDate(periodEnd) }, periodEnd: { gte: asDate(periodStart) } } });
    if (clash) throw conflict(`Payouts already exist for ${dateStr(clash.periodStart)} to ${dateStr(clash.periodEnd)}`, 'PERIOD_OVERLAP');
    const instructors = await tx.instructor.findMany({ include: { _count: { select: { bookings: { where: { status: 'COMPLETED', startAt: { gte: fromLocal(periodStart), lt: new Date(fromLocal(periodEnd).getTime() + DAY) } } } } } } });
    const data = instructors.filter((i) => i._count.bookings).map((i) => ({ instructorId: i.id, periodStart: asDate(periodStart), periodEnd: asDate(periodEnd), lessonCount: i._count.bookings, ratePaise: i.ratePerLessonPaise, amountPaise: i.ratePerLessonPaise * i._count.bookings }));
    if (!data.length) throw unprocessable('No lessons were completed in that period', 'NO_LESSONS');
    await audit(tx, req, 'payouts.generated', 'InstructorPayout', null, { periodStart, periodEnd, count: data.length });
    return tx.instructorPayout.createMany({ data });
  }));
});
financeRouter.post('/payouts/:id/pay', adjust, async (req, res) => {
  ok(res, await transaction(async (tx) => {
    const { count } = await tx.instructorPayout.updateMany({ where: { id: req.params.id, status: 'PENDING' }, data: { status: 'PAID', paidAt: new Date() } });
    if (!count) throw conflict('This payout is already marked paid', 'ALREADY_PAID');
    const p = await tx.instructorPayout.findUnique({ where: { id: req.params.id }, include: { instructor: { include: { user: true } } } });
    if (p.amountPaise) await tx.expense.create({ data: { category: 'SALARY', description: `Payout to ${p.instructor.user.name}, ${p.lessonCount} lessons`, amountPaise: p.amountPaise, spentAt: new Date(), sourceKey: `payout:${p.id}`, createdById: req.user.id } });
    await audit(tx, req, 'payout.paid', 'InstructorPayout', p.id, { amountPaise: p.amountPaise });
    return { id: p.id, status: p.status };
  }));
});
