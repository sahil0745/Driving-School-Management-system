import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { config, isProd } from './config.js';
import { db } from './lib/db.js';
import { ok } from './lib/http.js';
import { AppError } from './lib/errors.js';
import { authenticate } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { authRouter } from './modules/auth.routes.js';
import { enquiriesRouter, publicRouter } from './modules/enquiries.routes.js';
import { learnersRouter } from './modules/learners.routes.js';
import { coursesRouter, enrolmentsRouter } from './modules/courses.routes.js';
import { bookingsRouter } from './modules/bookings.routes.js';
import { instructorsRouter } from './modules/instructors.routes.js';
import { vehiclesRouter } from './modules/vehicles.routes.js';
import { licencesRouter } from './modules/licences.routes.js';
import { mockTestsRouter } from './modules/mocktests.routes.js';
import { financeRouter } from './modules/finance.routes.js';
import { dashboardRouter } from './modules/dashboard.routes.js';
import { adminRouter, notificationsRouter } from './modules/admin.routes.js';
import { automationRouter } from './modules/automation.routes.js';

export function createApp() {
  const app = express();
  if (isProd) app.set('trust proxy', config.TRUST_PROXY_HOPS);
  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());

  app.get('/health', async (_req, res) => {
    try { await db.$queryRaw`SELECT 1`; } catch { throw new AppError(503, 'DATABASE_DOWN', 'The database is unavailable'); }
    ok(res, { status: 'ok', time: new Date() });
  });
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 400, standardHeaders: true, legacyHeaders: false, skip: () => config.NODE_ENV === 'test' }));
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/api/auth', authRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/automation', automationRouter);

  // Everything below requires a signed-in user.
  app.use('/api', authenticate);
  app.use('/api/enquiries', enquiriesRouter);
  app.use('/api/learners', learnersRouter);
  app.use('/api/courses', coursesRouter);
  app.use('/api/enrolments', enrolmentsRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api/instructors', instructorsRouter);
  app.use('/api/vehicles', vehiclesRouter);
  app.use('/api/licences', licencesRouter);
  app.use('/api/mock-tests', mockTestsRouter);
  app.use('/api/finance', financeRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
