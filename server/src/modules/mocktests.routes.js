import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { notFound } from '../lib/errors.js';
import { created, id, ok, validate } from '../lib/http.js';
import { role } from '../middleware/auth.js';

export const mockTestsRouter = Router();
mockTestsRouter.use(role('LEARNER'));

mockTestsRouter.get('/', async (req, res) => {
  const rows = await db.mockTest.findMany({ where: { isActive: true }, orderBy: { title: 'asc' }, include: { _count: { select: { questions: true } }, attempts: { where: { learnerId: req.user.learnerId }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, percent: true, passed: true, createdAt: true } } } });
  ok(res, rows);
});
// Correct answers are never sent before the attempt is marked.
mockTestsRouter.get('/:id', async (req, res) => {
  const t = await db.mockTest.findFirst({ where: { id: req.params.id, isActive: true }, include: { questions: { orderBy: { position: 'asc' }, select: { id: true, prompt: true, options: true } } } });
  if (!t) throw notFound('Mock test');
  ok(res, t);
});
mockTestsRouter.post('/:id/attempts', validate({ body: z.object({ answers: z.record(id, z.number().int().min(0).max(9)) }) }), async (req, res) => {
  const t = await db.mockTest.findFirst({ where: { id: req.params.id, isActive: true }, include: { questions: { orderBy: { position: 'asc' } } } });
  if (!t?.questions.length) throw notFound('Mock test');
  const { answers } = req.valid.body;
  const review = t.questions.map((q) => ({ id: q.id, prompt: q.prompt, options: q.options, chosen: answers[q.id] ?? null, correctIndex: q.correctIndex, explanation: q.explanation }));
  const correct = review.filter((r) => r.chosen === r.correctIndex).length;
  const percent = Math.round((correct / review.length) * 100);
  const attempt = await db.mockTestAttempt.create({ data: { testId: t.id, learnerId: req.user.learnerId, answers: Object.fromEntries(review.map((r) => [r.id, r.chosen])), correct, total: review.length, percent, passed: percent >= t.passPercent } });
  created(res, { id: attempt.id, correct, total: review.length, percent, passed: attempt.passed, review });
});
