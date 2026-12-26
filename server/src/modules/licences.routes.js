import { Router } from 'express';
import { z } from 'zod';
import { db, lockRow, transaction } from '../lib/db.js';
import { conflict, notFound, unprocessable } from '../lib/errors.js';
import { created, dateOnly, instant, ok, optText, pageMeta, pageQuery, paging, text, validate } from '../lib/http.js';
import { addDays, asDate, formatInstant, today } from '../lib/time.js';
import { audit } from '../lib/audit.js';
import { getSettings } from '../lib/settings.js';
import { can } from '../middleware/auth.js';
import { defaultExpiry, documentStatus, licenceFacts, testDateIssue } from '../services/licence.js';
import { notify } from '../services/events.js';

export const licencesRouter = Router();
licencesRouter.use(can('licences.manage'));

licencesRouter.get('/', validate({ query: pageQuery.extend({ view: z.enum(['all', 'expiring', 'expired', 'tests', 'documents']).default('all') }) }), async (req, res) => {
  const q = req.valid.query;
  const settings = await getSettings();
  const required = settings['licence.required_documents'];
  const t = asDate(today());
  const where = {
    enrollments: { some: {} },
    ...(q.search && { user: { name: { contains: q.search, mode: 'insensitive' } } }),
    ...(q.view === 'expiring' && { licence: { status: { not: 'PASSED' }, expiryDate: { gte: t, lte: asDate(addDays(today(), 30)) } } }),
    ...(q.view === 'expired' && { licence: { status: { not: 'PASSED' }, expiryDate: { lt: t } } }),
    ...(q.view === 'tests' && { licence: { appointments: { some: { status: { in: ['REQUESTED', 'CONFIRMED'] } } } } }),
    ...(q.view === 'documents' && { NOT: { AND: required.map((type) => ({ documents: { some: { type, status: 'VERIFIED' } } })) } }),
  };
  const [rows, total] = await Promise.all([
    db.learner.findMany({ where, ...paging(q), orderBy: [{ licence: { expiryDate: { sort: 'asc', nulls: 'last' } } }, { createdAt: 'desc' }], include: { user: { select: { name: true, phone: true } }, documents: { select: { type: true, status: true } }, licence: { include: { appointments: { orderBy: { attemptNumber: 'desc' } } } } } }),
    db.learner.count({ where }),
  ]);
  ok(res, rows.map((l) => ({ learnerId: l.id, name: l.user.name, phone: l.user.phone, licence: l.licence, facts: licenceFacts(l.licence, settings), documents: documentStatus(l.documents, required) })), pageMeta(q, total));
});

licencesRouter.put('/:learnerId', validate({ body: z.object({ number: optText(40), issueDate: dateOnly.nullish(), expiryDate: dateOnly.nullish(), status: z.enum(['DOCUMENTS_PENDING', 'APPLIED', 'ISSUED']) }) }), async (req, res) => {
  const b = req.valid.body;
  const settings = await getSettings();
  if (b.status === 'ISSUED' && !(b.number && b.issueDate)) throw unprocessable('Enter the licence number and issue date', 'LICENCE_DETAILS_REQUIRED');
  if (b.issueDate && b.issueDate > today()) throw unprocessable('The issue date cannot be in the future', 'FUTURE_ISSUE_DATE');
  const data = { number: b.number, status: b.status, issueDate: b.issueDate ? asDate(b.issueDate) : null, expiryDate: b.issueDate ? asDate(b.expiryDate ?? defaultExpiry(b.issueDate, settings)) : null };
  const row = await transaction(async (tx) => {
    if (!(await tx.learner.findUnique({ where: { id: req.params.learnerId } }))) throw notFound('Learner');
    const current = await tx.learnerLicence.findUnique({ where: { learnerId: req.params.learnerId } });
    if (current && ['TEST_BOOKED', 'PASSED', 'FAILED'].includes(current.status)) data.status = current.status;
    await audit(tx, req, 'licence.updated', 'Learner', req.params.learnerId, { status: data.status });
    return tx.learnerLicence.upsert({ where: { learnerId: req.params.learnerId }, create: { ...data, learnerId: req.params.learnerId }, update: data });
  });
  ok(res, { ...row, facts: licenceFacts(row, settings) });
});

/** Records an RTO test. It stays "requested" until a real confirmation reference exists. */
licencesRouter.post('/:learnerId/appointments', validate({ body: z.object({ appointmentAt: instant, rtoOffice: text(100), confirmationRef: optText(80) }) }), async (req, res) => {
  const b = req.valid.body;
  created(res, await transaction(async (tx) => {
    const settings = await getSettings(tx);
    const found = await tx.learnerLicence.findUnique({ where: { learnerId: req.params.learnerId } });
    if (!found) throw unprocessable('Record the Learner Licence before booking a test', 'NO_LEARNER_LICENCE');
    await lockRow(tx, 'LearnerLicence', found.id);
    const licence = await tx.learnerLicence.findUnique({ where: { id: found.id }, include: { appointments: true, learner: { include: { documents: true } } } });
    if (licence.status === 'PASSED') throw conflict('This learner has already passed', 'ALREADY_PASSED');
    if (licence.appointments.some((a) => ['REQUESTED', 'CONFIRMED'].includes(a.status))) throw conflict('A test is already booked. Cancel it first.', 'TEST_ALREADY_BOOKED');
    if (b.appointmentAt <= new Date()) throw unprocessable('Choose a future date', 'IN_PAST');
    const problem = testDateIssue(licence, b.appointmentAt, settings);
    if (problem) throw unprocessable(problem.message, problem.code);
    const docs = documentStatus(licence.learner.documents, settings['licence.required_documents']);
    if (docs.missing.length) throw unprocessable('Some required documents are missing', 'DOCUMENTS_MISSING', docs.missing);
    await tx.learnerLicence.update({ where: { id: licence.id }, data: { status: 'TEST_BOOKED' } });
    await audit(tx, req, 'rto.requested', 'Learner', licence.learnerId, { confirmed: Boolean(b.confirmationRef) });
    await notify(tx, [licence.learner.userId], b.confirmationRef ? 'RTO test confirmed' : 'RTO test requested', `${formatInstant(b.appointmentAt)} at ${b.rtoOffice}. ${b.confirmationRef ? `Reference ${b.confirmationRef}.` : 'Waiting for RTO confirmation.'}`);
    return tx.rTOAppointment.create({ data: { ...b, licenceId: licence.id, status: b.confirmationRef ? 'CONFIRMED' : 'REQUESTED', attemptNumber: Math.max(0, ...licence.appointments.map((a) => a.attemptNumber)) + 1 } });
  }));
});

const load = async (tx, req) => {
  if (!(await lockRow(tx, 'RTOAppointment', req.params.appointmentId))) throw notFound('Appointment');
  const a = await tx.rTOAppointment.findUnique({ where: { id: req.params.appointmentId }, include: { licence: { include: { learner: true } } } });
  if (a.licence.learnerId !== req.params.learnerId) throw notFound('Appointment');
  if (!['REQUESTED', 'CONFIRMED'].includes(a.status)) throw conflict('This appointment is already closed', 'APPOINTMENT_CLOSED');
  return a;
};
licencesRouter.post('/:learnerId/appointments/:appointmentId/confirm', validate({ body: z.object({ confirmationRef: text(80) }) }), async (req, res) => {
  ok(res, await transaction(async (tx) => {
    const a = await load(tx, req);
    await notify(tx, [a.licence.learner.userId], 'RTO test confirmed', `${formatInstant(a.appointmentAt)} at ${a.rtoOffice}. Reference ${req.valid.body.confirmationRef}.`);
    return tx.rTOAppointment.update({ where: { id: a.id }, data: { status: 'CONFIRMED', ...req.valid.body } });
  }));
});
licencesRouter.post('/:learnerId/appointments/:appointmentId/cancel', async (req, res) => {
  ok(res, await transaction(async (tx) => {
    const a = await load(tx, req);
    const failedBefore = await tx.rTOAppointment.count({ where: { licenceId: a.licenceId, result: 'FAILED' } });
    await tx.learnerLicence.update({ where: { id: a.licenceId }, data: { status: failedBefore ? 'FAILED' : 'ISSUED' } });
    return tx.rTOAppointment.update({ where: { id: a.id }, data: { status: 'CANCELLED' } });
  }));
});
licencesRouter.post('/:learnerId/appointments/:appointmentId/result', validate({ body: z.object({ result: z.enum(['PASSED', 'FAILED']), resultNote: optText(500), recommendedExtraLessons: z.number().int().min(0).max(30).default(0) }) }), async (req, res) => {
  const b = req.valid.body;
  ok(res, await transaction(async (tx) => {
    const a = await load(tx, req);
    if (a.appointmentAt > new Date()) throw unprocessable('The test has not taken place yet', 'TEST_NOT_HELD');
    await tx.learnerLicence.update({ where: { id: a.licenceId }, data: { status: b.result } });
    await audit(tx, req, 'rto.result', 'Learner', a.licence.learnerId, { result: b.result });
    if (b.result === 'PASSED') await tx.learner.update({ where: { id: a.licence.learnerId }, data: { holdsDrivingLicence: true } });
    await notify(tx, [a.licence.learner.userId], b.result === 'PASSED' ? 'Congratulations, you passed' : 'Test result recorded',
      b.result === 'PASSED' ? 'You passed your driving test. We would love a review, and refresher lessons are open to you any time.' : `You can take the test again.${b.recommendedExtraLessons ? ` Your instructor recommends ${b.recommendedExtraLessons} more lessons first.` : ''}`);
    return tx.rTOAppointment.update({ where: { id: a.id }, data: { ...b, recommendedExtraLessons: b.result === 'FAILED' ? b.recommendedExtraLessons : 0, status: 'COMPLETED' } });
  }));
});
