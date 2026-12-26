import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../lib/db.js';
import { badRequest, notFound } from '../lib/errors.js';
import { created, id, ok, pageMeta, pageQuery, paging, paise, text, validate } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { can } from '../middleware/auth.js';
import { addLessons, createEnrollment, enrolInput, upgradeEnrollment } from '../services/enrolment.js';
import { accountBalance } from '../services/finance.js';
import { balanceInclude, lessonBalance } from '../services/lessons.js';

export const coursesRouter = Router();
const include = { modules: { orderBy: { position: 'asc' } }, skills: { orderBy: { position: 'asc' }, include: { skill: true } } };
const body = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,40}$/, 'Use letters, numbers and underscores'), name: text(100), description: text(1000), vehicleType: z.enum(['CAR', 'SCOOTER']),
  pricingModel: z.enum(['PACKAGE', 'PER_LESSON']), pricePaise: paise, extraLessonPricePaise: paise.nullish(), lessonCount: z.number().int().min(0).max(200), lessonMinutes: z.number().int().min(10).max(240),
  homePickup: z.boolean(), includesLicenceService: z.boolean(), requiresLicence: z.boolean(), isActive: z.boolean(),
});

coursesRouter.get('/', async (req, res) => ok(res, await db.course.findMany({ where: req.user.permissions.has('courses.manage') ? {} : { isActive: true }, include: { ...include, _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } } }, orderBy: { createdAt: 'asc' } })));
coursesRouter.get('/skills', async (_req, res) => ok(res, await db.skill.findMany({ orderBy: { name: 'asc' } })));
coursesRouter.post('/', can('courses.manage'), validate({ body }), async (req, res) => {
  created(res, await transaction(async (tx) => {
    const course = await tx.course.create({ data: { ...req.valid.body, modules: { create: { kind: 'PRACTICAL', title: 'Practical lessons', sessions: req.valid.body.lessonCount } } }, include });
    await audit(tx, req, 'course.created', 'Course', course.id, { code: course.code });
    return course;
  }));
});
coursesRouter.patch('/:id', can('courses.manage'), validate({ body: body.omit({ code: true, vehicleType: true, pricingModel: true }).partial().extend({ skillIds: z.array(id).max(40).optional() }) }), async (req, res) => {
  const { skillIds, ...data } = req.valid.body;
  ok(res, await transaction(async (tx) => {
    const before = await tx.course.findUnique({ where: { id: req.params.id } });
    if (!before) throw notFound('Course');
    if (skillIds) {
      await tx.courseSkill.deleteMany({ where: { courseId: before.id } });
      await tx.courseSkill.createMany({ data: [...new Set(skillIds)].map((skillId, position) => ({ courseId: before.id, skillId, position })) });
    }
    if (data.lessonCount !== undefined) await tx.courseModule.updateMany({ where: { courseId: before.id, kind: 'PRACTICAL' }, data: { sessions: data.lessonCount } });
    await audit(tx, req, 'course.updated', 'Course', before.id, { ...data, previousPricePaise: before.pricePaise });
    return tx.course.update({ where: { id: before.id }, data, include });
  }));
});

export const enrolmentsRouter = Router();
enrolmentsRouter.use(can('enrolments.manage'));
enrolmentsRouter.get('/', validate({ query: pageQuery.extend({ status: z.enum(['ACTIVE', 'COMPLETED', 'CANCELLED', 'UPGRADED']).optional(), courseId: id.optional() }) }), async (req, res) => {
  const q = req.valid.query;
  const where = { status: q.status, courseId: q.courseId, ...(q.search && { learner: { user: { OR: ['name', 'phone', 'email'].map((f) => ({ [f]: { contains: q.search, mode: 'insensitive' } })) } } }) };
  const [rows, total] = await Promise.all([
    db.enrollment.findMany({ where, orderBy: { createdAt: 'desc' }, ...paging(q), include: { course: { select: { id: true, name: true, vehicleType: true } }, learner: { select: { id: true, user: { select: { name: true, phone: true } } } }, charges: true, payments: true, ...balanceInclude } }),
    db.enrollment.count({ where }),
  ]);
  ok(res, rows.map(({ charges, payments, bookings, ...e }) => ({ ...e, balance: lessonBalance({ ...e, bookings }), account: accountBalance({ charges, payments }) })), pageMeta(q, total));
});
enrolmentsRouter.post('/', validate({ body: enrolInput }), async (req, res) => created(res, await transaction((tx) => createEnrollment(tx, req, req.valid.body))));
enrolmentsRouter.post('/:id/lessons', validate({ body: z.object({ quantity: z.number().int().min(1).max(30) }) }), async (req, res) => created(res, await transaction((tx) => addLessons(tx, req, req.params.id, req.valid.body.quantity))));
enrolmentsRouter.post('/:id/upgrade', validate({ body: z.object({ courseId: id }) }), async (req, res) => created(res, await transaction((tx) => upgradeEnrollment(tx, req, req.params.id, req.valid.body.courseId))));
enrolmentsRouter.put('/:id/modules/:moduleId', validate({ body: z.object({ completedSessions: z.number().int().min(0).max(100) }) }), async (req, res) => {
  const [enrollment, module] = await Promise.all([db.enrollment.findUnique({ where: { id: req.params.id } }), db.courseModule.findUnique({ where: { id: req.params.moduleId } })]);
  if (!enrollment || module?.courseId !== enrollment.courseId) throw notFound('Course module');
  const { completedSessions } = req.valid.body;
  if (completedSessions > module.sessions) throw badRequest(`This module has ${module.sessions} sessions`, 'TOO_MANY_SESSIONS');
  const key = { enrollmentId: enrollment.id, moduleId: module.id };
  ok(res, await db.moduleProgress.upsert({ where: { enrollmentId_moduleId: key }, create: { ...key, completedSessions }, update: { completedSessions } }));
});
