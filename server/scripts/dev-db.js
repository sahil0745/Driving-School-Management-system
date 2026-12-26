// Runs a project-local PostgreSQL (no system install or admin rights needed).
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const DATA_DIR = fileURLToPath(new URL('../.pgdata', import.meta.url));

const portOpen = (port) =>
  new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1');
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });

/** Starts the dev database if it is not already up. Returns a stop function. */
export async function startDevDb() {
  const url = new URL(process.env.DATABASE_URL);
  const port = Number(url.port);
  if (await portOpen(port)) return async () => {};
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    port,
    persistent: true,
    authMethod: 'scram-sha-256',
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    postgresFlags: ['-c', 'listen_addresses=127.0.0.1', '-c', 'max_connections=200'],
    onLog: () => {},
    onError: (e) => { if (/FATAL|PANIC/.test(String(e))) console.error(String(e)); },
  });
  if (!existsSync(`${DATA_DIR}/PG_VERSION`)) await pg.initialise();
  await pg.start();
  const client = pg.getPgClient();
  await client.connect();
  const name = url.pathname.slice(1);
  const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
  if (!rowCount) await client.query(`CREATE DATABASE "${name.replaceAll('"', '')}"`);
  await client.end();
  return () => pg.stop();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
  const stop = await startDevDb();
  console.log(`DriveFlow database ready on port ${new URL(process.env.DATABASE_URL).port}`);
  const quit = async () => { await stop(); process.exit(0); };
  process.on('SIGINT', quit);
  process.on('SIGTERM', quit);
  setInterval(() => {}, 1 << 30);
}
