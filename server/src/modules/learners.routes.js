import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { db, transaction } from '../lib/db.js';
import { conflict, notFound } from '../lib/errors.js';
import { created, email, ok, optText, pageMeta, pageQuery, paging, phone, text, validate } from '../lib/http.js';
import { asDate } from '../lib/time.js';
import { audit } from '../lib/audit.js';
import { getSettings } from '../lib/settings.js';
import { assertLearnerAccess, can, has } from '../middleware/auth.js';
import { createAccount, createLearner, learnerInput } from '../services/learners.js';
import { accountBalance } from '../services/finance.js';
import { balanceInclude, lessonBalance } from '../services/lessons.js';
import { documentStatus, licenceFacts } from '../services/licence.js';
import { learnerProgress } from '../services/progress.js';
import { summariseProgress } from '../services/ai.js';
import { readStored, storeFile, upload } from '../services/storage.js';

export const learnersRouter = Router();
const userSelect = { select: { id: true, name: true, email: true, phone: true, isActive: true } };

learnersRouter.get('/', can('learners.manage'), validate({ query: pageQuery.extend({ filter: z.enum(['active', 'incomplete-documents', 'no-enrolment']).optional() }) }), async (req, res) => {
  const q = req.valid.query;
  const settings = await getSettings();
  const required = settings['licence.required_documents'];
  const where = {
    ...(q.search && { user: { OR: ['name', 'email', 'phone'].map((f) => ({ [f]: { contains: q.search, mode: 'insensitive' } })) } }),
    ...(q.filter === 'active' && { enrollments: { some: { status: 'ACTIVE' } } }),
    ...(q.filter === 'no-enrolment' && { enrollments: { none: {} } }),
    ...(q.filter === 'incomplete-documents' && { NOT: { AND: required.map((type) => ({ documents: { some: { type, status: 'VERIFIED' } } })) } }),
  };
  const [rows, total] = await Promise.all([
    db.learner.findMany({ where, orderBy: { createdAt: 'desc' }, ...paging(q), include: { user: userSelect, documents: { select: { type: true, status: true } }, licence: true, enrollments: { orderBy: { createdAt: 'desc' }, include: { course: { select: { name: true } }, charges: true, payments: true, ...balanceInclude } } } }),
    db.learner.count({ where }),
  ]);
  ok(res, rows.map((l) => {
    const e = l.enrollments.find((x) => x.status === 'ACTIVE') ?? l.enrollments[0];
    return {
      ...l.user, id: l.id, course: e?.course.name ?? null, enrolmentStatus: e?.status ?? null, balance: e ? lessonBalance(e) : null,
      outstandingPaise: l.enrollments.reduce((t, x) => t + accountBalance(x).outstandingPaise, 0), documentsMissing: documentStatus(l.documents, required).missing.length, licence: licenceFacts(l.licence, settings),
    };
  }), pageMeta(q, total));
});

learnersRouter.post('/', can('learners.manage'), validate({ body: learnerInput }), async (req, res) => {
  created(res, await transaction(async (tx) => {
    const { learner, activationToken } = await createLearner(tx, req.valid.body);
    await audit(tx, req, 'learner.created', 'Learner', learner.id);
    return { id: learner.id, activationUrl: `${config.APP_URL}/reset-password#${activationToken}` };
  }));
});

learnersRouter.get('/linked', async (req, res) => {
  ok(res, await db.learner.findMany({ where: { id: { in: req.user.linkedLearnerIds } }, select: { id: true, user: { select: { name: true } } } }));
});

/** Private profile: contact details, documents and accounts. */
learnersRouter.get('/:id', async (req, res) => {
  await assertLearnerAccess(req.user, req.params.id, 'private');
  const [l, settings] = await Promise.all([
    db.learner.findUnique({
      where: { id: req.params.id },
      include: {
        user: userSelect, licence: { include: { appointments: { orderBy: { attemptNumber: 'desc' } } } }, documents: { orderBy: { createdAt: 'desc' }, omit: { storageKey: true, provider: true } },
        parents: { include: { parent: { include: { user: userSelect } } } },
        enrollments: { orderBy: { createdAt: 'desc' }, include: { course: true, charges: { orderBy: { createdAt: 'asc' } }, payments: { orderBy: { paidAt: 'desc' } }, invoices: { orderBy: { issuedAt: 'desc' } }, ...balanceInclude } },
      },
    }),
    getSettings(),
  ]);
  if (!l) throw notFound('Learner');
  const staff = has(req.user, 'learners.manage');
  ok(res, {
    ...l, notes: staff ? l.notes : undefined, licenceFacts: licenceFacts(l.licence, settings), documentStatus: documentStatus(l.documents, settings['licence.required_documents']),
    enrollments: l.enrollments.map(({ bookings, ...e }) => ({ ...e, balance: lessonBalance({ ...e, bookings }), account: accountBalance(e) })),
  });
});

const selfFields = ['phone', 'address', 'pickupLocation', 'preferredTime', 'prefersWomanInstructor', 'contactConsent'];
learnersRouter.patch('/:id', validate({ body: learnerInput.omit({ email: true }).partial() }), async (req, res) => {
  await assertLearnerAccess(req.user, req.params.id, 'private');
  let input = req.valid.body;
  if (!has(req.user, 'learners.manage')) input = Object.fromEntries(Object.entries(input).filter(([k]) => selfFields.includes(k)));
  const { name, phone: number, dateOfBirth, ...data } = input;
  ok(res, await db.learner.update({
    where: { id: req.params.id }, include: { user: userSelect },
    data: { ...data, ...(dateOfBirth !== undefined && { dateOfBirth: dateOfBirth ? asDate(dateOfBirth) : null }), user: { update: { name, phone: number } } },
  }));
});

learnersRouter.get('/:id/progress', async (req, res) => {
  await assertLearnerAccess(req.user, req.params.id);
  ok(res, await learnerProgress(req.params.id));
});
learnersRouter.get('/:id/progress-summary', async (req, res) => {
  await assertLearnerAccess(req.user, req.params.id);
  ok(res, await summariseProgress(await learnerProgress(req.params.id)));
});

learnersRouter.post('/:id/parents', can('learners.manage'), validate({ body: z.object({ name: text(100), email, phone, relationship: text(40).default('Guardian') }) }), async (req, res) => {
  const b = req.valid.body;
  created(res, await transaction(async (tx) => {
    if (!(await tx.learner.findUnique({ where: { id: req.params.id } }))) throw notFound('Learner');
    let user = await tx.user.findUnique({ where: { email: b.email }, include: { parent: true } });
    let activationToken;
    if (user && !user.parent) throw conflict('That email belongs to another kind of account', 'EMAIL_IN_USE');
    if (!user) {
      ({ user, activationToken } = await createAccount(tx, { name: b.name, email: b.email, phone: b.phone, roleName: 'PARENT', parent: { create: {} } }));
      user = await tx.user.findUnique({ where: { id: user.id }, include: { parent: true } });
    }
    await tx.parentLearnerLink.create({ data: { parentId: user.parent.id, learnerId: req.params.id, relationship: b.relationship } });
    await audit(tx, req, 'parent.linked', 'Learner', req.params.id, { parentId: user.parent.id });
    return { parentId: user.parent.id, activationUrl: activationToken ? `${config.APP_URL}/reset-password#${activationToken}` : null };
  }));
});
learnersRouter.delete('/:id/parents/:parentId', can('learners.manage'), async (req, res) => {
  await transaction(async (tx) => {
    await tx.parentLearnerLink.delete({ where: { parentId_learnerId: { parentId: req.params.parentId, learnerId: req.params.id } } });
    await audit(tx, req, 'parent.unlinked', 'Learner', req.params.id, { parentId: req.params.parentId });
  });
  ok(res, { removed: true });
});

// ───────────── Documents ─────────────
const TYPES = ['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO', 'LEARNER_LICENCE', 'DRIVING_LICENCE', 'OTHER'];
learnersRouter.post('/:id/documents', async (req, _res, next) => { await assertLearnerAccess(req.user, req.params.id, 'private'); next(); }, upload.single('file'), validate({ body: z.object({ type: z.enum(TYPES) }) }), async (req, res) => {
  if (!(await db.learner.count({ where: { id: req.params.id } }))) throw notFound('Learner');
  const stored = await storeFile(req.file);
  const doc = await db.enrollmentDocument.create({ data: { ...stored, learnerId: req.params.id, type: req.valid.body.type, uploadedById: req.user.id } });
  await audit(db, req, 'document.uploaded', 'Learner', req.params.id, { type: doc.type });
  created(res, { id: doc.id, type: doc.type, status: doc.status, fileName: doc.fileName });
});
async function findDocument(req) {
  await assertLearnerAccess(req.user, req.params.id, 'private');
  const doc = await db.enrollmentDocument.findFirst({ where: { id: req.params.documentId, learnerId: req.params.id } });
  if (!doc) throw notFound('Document');
  return doc;
}
learnersRouter.get('/:id/documents/:documentId/file', async (req, res) => {
  const doc = await findDocument(req);
  const data = await readStored(doc);
  await audit(db, req, 'document.viewed', 'Learner', req.params.id, { type: doc.type });
  res.set({ 'Content-Type': doc.mimeType, 'Content-Disposition': `inline; filename="${doc.fileName}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }).send(data);
});
learnersRouter.patch('/:id/documents/:documentId', can('documents.manage'), validate({ body: z.object({ status: z.enum(['VERIFIED', 'REJECTED']), reviewNote: optText(300) }) }), async (req, res) => {
  const doc = await findDocument(req);
  const row = await db.enrollmentDocument.update({ where: { id: doc.id }, data: req.valid.body });
  await audit(db, req, `document.${row.status.toLowerCase()}`, 'Learner', req.params.id, { type: row.type });
  ok(res, { id: row.id, status: row.status });
});
