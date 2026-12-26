import { config } from './config.js';
import { createApp } from './app.js';
import { db } from './lib/db.js';
import { startScheduler } from './jobs/scheduler.js';

const server = createApp().listen(config.PORT, () => console.log(`DriveFlow API listening on port ${config.PORT}`));
const stopJobs = config.RUN_SCHEDULER ? startScheduler() : () => {};

const shutdown = () => {
  stopJobs();
  server.close(async () => { await db.$disconnect(); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
