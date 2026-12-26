// Builds one migrated template database; every test file then gets its own copy.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { startDevDb } from '../scripts/dev-db.js';

export default async function () {
  if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
  const base = new URL(process.env.DATABASE_URL);
  const stop = ['localhost', '127.0.0.1'].includes(base.hostname) && base.port === '54329' ? await startDevDb() : async () => {};
  const admin = new PrismaClient({ datasourceUrl: base.href });
  const drop = async () => {
    const rows = await admin.$queryRaw`SELECT datname FROM pg_database WHERE datname LIKE 'dftest\_%'`;
    for (const r of rows) await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${r.datname}" WITH (FORCE)`);
  };
  await drop();
  await admin.$executeRawUnsafe('CREATE DATABASE "dftest_template"');
  const template = new URL(base);
  template.pathname = '/dftest_template';
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { env: { ...process.env, DATABASE_URL: template.href }, stdio: 'pipe' });
  const db = new PrismaClient({ datasourceUrl: template.href });
  const { ensureReferenceData } = await import('../prisma/reference.js');
  await ensureReferenceData(db);
  await db.$disconnect();
  process.env.DF_TEST_ADMIN_URL = base.href;
  return async () => { await drop(); await admin.$disconnect(); await stop(); };
}
