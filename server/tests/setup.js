import { randomBytes } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';

const name = `dftest_${randomBytes(6).toString('hex')}`;
const admin = new PrismaClient({ datasourceUrl: process.env.DF_TEST_ADMIN_URL });
for (let i = 0; ; i++) {
  try { await admin.$executeRawUnsafe(`CREATE DATABASE "${name}" TEMPLATE "dftest_template"`); break; } catch (e) { if (i > 40) throw e; await new Promise((r) => setTimeout(r, 100)); }
}
await admin.$disconnect();
const url = new URL(process.env.DF_TEST_ADMIN_URL);
url.pathname = `/${name}`;
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_URL: url.href, JWT_SECRET: randomBytes(32).toString('hex'), AUTOMATION_API_KEY: 'test-automation-key', RUN_SCHEDULER: 'false',
  MAKE_WEBHOOK_URL: '', MAKE_WEBHOOK_TOKEN: '', MAKE_TEST_RECIPIENT: '', MAKE_DRY_RUN: 'true', GEMINI_API_KEY: '', STORAGE_PROVIDER: 'local', UPLOAD_DIR: path.join(tmpdir(), name),
});
afterAll(async () => { const { db } = await import('../src/lib/db.js'); await db.$disconnect(); await rm(process.env.UPLOAD_DIR, { recursive: true, force: true }); });
