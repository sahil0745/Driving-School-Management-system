import { Router } from 'express';
import { db } from '../lib/db.js';
import { ok } from '../lib/http.js';
import { dayRange, today } from '../lib/time.js';
import { getSettings } from '../lib/settings.js';
import { can, role } from '../middleware/auth.js';
import { bookingInclude } from '../services/scheduling.js';
import { slimBooking } from '../services/progress.js';
import { dailyFacts, financeSummary, instructorUtilisation, operationalMetrics, outstandingAccounts } from '../services/metrics.js';
import { summariseDay } from '../services/ai.js';

export const dashboardRouter = Router();
const todaysLessons = async (where = {}) =>
  (await db.booking.findMany({ where: { startAt: dayRange(today()), ...where }, include: bookingInclude, orderBy: { startAt: 'asc' } })).map((b) => ({ ...slimBooking(b), learner: b.learner.user.name, course: b.enrollment.course.name, hasFeedback: Boolean(b.lesson) }));

dashboardRouter.get('/owner', role('OWNER'), async (_req, res) => {
  const [metrics, finance, utilisation, lessons] = await Promise.all([operationalMetrics(), financeSummary(), instructorUtilisation(), todaysLessons()]);
  ok(res, { ...metrics, finance, utilisation, lessons });
});
dashboardRouter.get('/owner/summary', role('OWNER'), async (_req, res) => {
  const facts = await dailyFacts();
  ok(res, { ...(await summariseDay(facts)), facts });
});
dashboardRouter.get('/staff', can('reports.view'), async (_req, res) => {
  const required = (await getSettings())['licence.required_documents'];
  const [metrics, lessons, outstanding, incompleteDocuments, pendingRegistrations, trials] = await Promise.all([
    operationalMetrics(), todaysLessons(), outstandingAccounts(8),
    db.learner.count({ where: { enrollments: { some: { status: 'ACTIVE' } }, NOT: { AND: required.map((type) => ({ documents: { some: { type, status: 'VERIFIED' } } })) } } }),
    db.learner.count({ where: { enrollments: { none: {} } } }),
    db.enquiry.findMany({ where: { status: 'TRIAL_SCHEDULED' }, orderBy: { trialAt: 'asc' }, take: 6, select: { id: true, name: true, phone: true, trialAt: true } }),
  ]);
  ok(res, { ...metrics, lessons, outstanding, incompleteDocuments, pendingRegistrations, trialList: trials });
});
dashboardRouter.get('/instructor', role('INSTRUCTOR'), async (req, res) => {
  const mine = { instructorId: req.user.instructorId };
  const [lessons, upcoming, pending, learners] = await Promise.all([
    todaysLessons(mine),
    db.booking.findMany({ where: { ...mine, status: 'SCHEDULED', startAt: { gte: dayRange(today()).lt } }, include: bookingInclude, orderBy: { startAt: 'asc' }, take: 8 }),
    db.booking.findMany({ where: { ...mine, OR: [{ status: 'COMPLETED', lesson: null }, { status: { in: ['SCHEDULED', 'IN_PROGRESS'] }, endAt: { lt: new Date() } }] }, include: bookingInclude, orderBy: { startAt: 'desc' }, take: 20 }),
    db.booking.findMany({ where: mine, distinct: ['learnerId'], select: { learnerId: true } }),
  ]);
  const slim = (b) => ({ ...slimBooking(b), learner: b.learner.user.name, course: b.enrollment.course.name });
  ok(res, { lessons, upcoming: upcoming.map(slim), pendingFeedback: pending.map(slim), learnerCount: learners.length });
});
dashboardRouter.get('/reports', can('reports.view'), async (_req, res) => {
  const [m, utilisation] = await Promise.all([operationalMetrics(), instructorUtilisation()]);
  ok(res, { conversion: m.conversion, enquiryByStatus: m.enquiryByStatus, sources: m.sources, firstAttempt: m.firstAttempt, utilisation });
});
