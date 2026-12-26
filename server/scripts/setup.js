// First-run setup: writes .env with random secrets, starts the database, migrates and seeds.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { execSync } from 'node:child_process';
import { startDevDb } from './dev-db.js';

const secret = (n) => randomBytes(n).toString('hex');
if (!existsSync('.env')) {
  const env = readFileSync('.env.example', 'utf8')
    .replace('driveflow:CHANGE_ME', `driveflow:${secret(12)}`)
    .replace('JWT_SECRET=CHANGE_ME', `JWT_SECRET=${secret(48)}`)
    .replace(/^MAKE_WEBHOOK_TOKEN=$/m, `MAKE_WEBHOOK_TOKEN=${secret(32)}`)
    .replace(/^AUTOMATION_API_KEY=$/m, `AUTOMATION_API_KEY=${secret(32)}`)
    .replace(/^DEMO_PASSWORD=$/m, `DEMO_PASSWORD=drive-${secret(4)}`);
  writeFileSync('.env', env);
  console.log('Created server/.env with random local secrets. Demo sign-in password: DEMO_PASSWORD in that file.');
}
process.loadEnvFile('.env');
const stop = await startDevDb();
const run = (cmd) => execSync(cmd, { stdio: 'inherit', env: process.env });
try {
  run('npx prisma generate');
  run('npx prisma migrate deploy');
  run('node prisma/seed.js');
} finally {
  await stop();
}
process.exit(0);
