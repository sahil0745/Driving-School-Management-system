// Sends one dry-run event per workflow to the live Make scenario, plus security checks.
// Usage: node --env-file=.env scripts/check-make.js        (uses about 45 Make credits)
import { randomUUID } from 'node:crypto';

const { MAKE_WEBHOOK_URL: url, MAKE_WEBHOOK_TOKEN: token } = process.env;
if (!url || !token) { console.error('Set MAKE_WEBHOOK_URL and MAKE_WEBHOOK_TOKEN first'); process.exit(1); }
const run = randomUUID().slice(0, 8);
const recipient = { name: 'Demo "Test" <b>Learner</b>', email: 'demo@driveflow.example' };
const lesson = { lesson_time: 'Mon, 4 Jan, 9:00 am', course: 'Car Learner', instructor: 'Vikram Patil', vehicle: 'Maruti Swift (MH 12 DF 1101)', pickup: 'Baner' };
const events = {
  'enquiry.created': { name: 'Rahul "R" Joshi', phone: '+91 90000 00000', course: null, source: 'WHATSAPP', preferred_time: null, pickup: 'Hinjewadi', notes: '<script>x</script>', suggested_message: 'Hello Rahul' },
  'lesson.reminder': lesson,
  'licence.expiring': { expiry_date: '2027-01-02', days_left: 7 },
  'payment.due': { amount: '₹3,750', course: 'Car Learner' },
  'vehicle.breakdown': { vehicle: 'Maruti Swift (MH 12 DF 1101)', reported_by: 'Vikram Patil', description: 'Clutch failed', affected_count: 2, affected_lessons: 'Lesson one | Lesson two' },
  'lesson.updated': { ...lesson, title: 'Vehicle changed for your lesson' },
  'report.daily': { date: '2026-12-26', headline: '9 lessons completed', summary: 'All good.', actions: 'One | Two' },
};
const post = async (type, data, key, secret = token) => {
  const started = Date.now();
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(45_000), body: JSON.stringify({ token: secret, event_id: randomUUID(), event_type: type, idempotency_key: key, dry_run: true, school: 'FirstGear Driving School', recipient, data }) });
  return { status: res.status, body: (await res.text()).slice(0, 200), ms: Date.now() - started };
};
let failed = 0;
const check = (name, r, status, text) => { const ok = r.status === status && r.body.includes(text); if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(28)} ${r.status} ${r.body} (${r.ms} ms)`); };

// The first event runs alone so the duplicate check has something to find.
const [[first, data], ...rest] = Object.entries(events);
check(first, await post(first, data, `check:${run}:${first}`), 200, 'dry_run');
await Promise.all([
  ...rest.map(async ([type, d]) => check(type, await post(type, d, `check:${run}:${type}`), 200, 'dry_run')),
  post(first, data, `check:${run}:${first}`).then((r) => check('duplicate event', r, 200, 'duplicate')),
  post(first, data, `check:${run}:bad`, 'wrong').then((r) => check('wrong token', r, 401, 'unauthorized')),
]);
process.exit(failed ? 1 : 0);
