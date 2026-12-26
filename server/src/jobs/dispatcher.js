import { config } from '../config.js';
import { db } from '../lib/db.js';
import { getSettings } from '../lib/settings.js';
import { dayRange, today } from '../lib/time.js';
import { whatsappText } from '../services/whatsapp.js';
import { draftFollowUp, summariseDay } from '../services/ai.js';

const BACKOFF_MIN = [1, 5, 15, 60];
export const MAX_ATTEMPTS = 5;
const RESERVED = /@(?:[\w-]+\.)*(?:example\.(?:com|org|net)|example|test|invalid|localhost)$/i;

export const makeConfigured = () => Boolean(config.MAKE_WEBHOOK_URL && config.MAKE_WEBHOOK_TOKEN);

/** Decides who actually receives a message. Demo addresses, and the made-up phone numbers beside them, never get real ones. */
export function resolveRecipient({ name, email, phone }, { testRecipient = config.MAKE_TEST_RECIPIENT, testPhone = config.WHATSAPP_TEST_PHONE, dryRun = config.MAKE_DRY_RUN } = {}) {
  if (!testRecipient && !dryRun && RESERVED.test(email)) return null;
  // Someone's real number is only used when nothing is being redirected to a tester.
  const to = !phone ? null : testPhone ?? (testRecipient || RESERVED.test(email) ? null : phone);
  return { name, email: testRecipient ?? email, phone: to && internationalPhone(to) };
}

/** '98765 43210' as '+919876543210' */
export function internationalPhone(phone) {
  const digits = phone.replace(/\D/g, '');
  return phone.trim().startsWith('+') ? `+${digits}` : `+91${digits.replace(/^(?:0|91(?=\d{10}$))/, '')}`;
}

/** Claims due events so that several API processes never send the same one. */
async function claim(limit, types) {
  const rows = await db.$queryRaw`
    UPDATE "WorkflowEvent" SET status = 'PROCESSING', attempts = attempts + 1, "updatedAt" = now()
    WHERE id IN (
      SELECT id FROM "WorkflowEvent"
      WHERE type::text = ANY(${types}) AND ((status IN ('PENDING', 'FAILED') AND "nextAttemptAt" <= now()) OR (status = 'PROCESSING' AND "updatedAt" < now() - interval '5 minutes'))
      ORDER BY "createdAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED)
    RETURNING id, type, payload, attempts, "idempotencyKey", "createdAt"`;
  return rows.sort((a, b) => a.createdAt - b.createdAt); // RETURNING does not keep the subquery's order
}

/** Adds AI text just before sending, outside any database transaction. */
async function enrich(event, settings) {
  const { data } = event.payload;
  if (event.type === 'enquiry.created' && !data.suggested_message) {
    const draft = await draftFollowUp({ name: data.name, course: data.course, status: 'NEW', stage: 'first reply', notes: data.notes, schoolName: settings['school.name'] });
    return { ...data, suggested_message: draft.whatsapp };
  }
  if (event.type === 'report.daily' && !data.headline) {
    const s = await summariseDay(data.facts);
    return { headline: s.headline, summary: s.summary, actions: s.actions.join(' | '), date: data.facts.date };
  }
  return data;
}

async function finish(event, data) {
  await db.workflowEvent.update({ where: { id: event.id }, data });
  if (data.status && data.status !== 'FAILED') {
    await db.notificationLog.create({
      data: { eventId: event.id, channel: 'EMAIL', recipient: event.payload.recipient?.email ?? null, title: event.type, body: data.lastError ?? 'Handled by Make.com', status: data.status },
    });
  }
}

async function deliver(event, settings) {
  const recipient = resolveRecipient(event.payload.recipient);
  if (!recipient) return finish(event, { status: 'SKIPPED', lastError: 'Demo address: no real email is sent to it' });
  let failure;
  try {
    const data = await enrich(event, settings);
    if (data !== event.payload.data) await db.workflowEvent.update({ where: { id: event.id }, data: { payload: { ...event.payload, data } } });
    const text = config.WHATSAPP_ENABLED && recipient.phone ? whatsappText(event.type, recipient.name, data, settings['school.name']) : null;
    const res = await fetch(config.MAKE_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token: config.MAKE_WEBHOOK_TOKEN, event_id: event.id, event_type: event.type, idempotency_key: event.idempotencyKey,
        occurred_at: event.createdAt, dry_run: config.MAKE_DRY_RUN, school: settings['school.name'], data, whatsapp_text: text,
        recipient: { name: recipient.name, email: recipient.email, ...(text && { phone: recipient.phone }) }, // the number is shared only when it is needed
      }),
      signal: AbortSignal.timeout(45_000),
    });
    const raw = await res.text();
    let reply = null;
    try { reply = JSON.parse(raw); } catch { /* Make answers plain "Accepted" when the scenario did not run to its reply */ }
    if (res.ok && ['sent', 'dry_run', 'duplicate'].includes(reply?.status)) {
      // The email has gone, so a WhatsApp problem is recorded rather than retried: a retry would send the email twice.
      if (['sent', 'failed'].includes(reply.whatsapp)) {
        await db.notificationLog.create({ data: { eventId: event.id, channel: 'WHATSAPP', recipient: recipient.phone, title: event.type, body: reply.whatsapp === 'sent' ? 'Accepted by WhatsApp' : 'WhatsApp refused the message', status: reply.whatsapp === 'sent' ? 'SENT' : 'FAILED' } });
      }
      return finish(event, { status: reply.status === 'dry_run' ? 'DRY_RUN' : 'DELIVERED', deliveredAt: new Date(), response: reply, lastError: null });
    }
    if (res.status === 401) return finish(event, { status: 'DEAD', lastError: 'Make rejected the token. Check MAKE_WEBHOOK_TOKEN.' });
    failure = res.ok ? 'Make accepted the event but did not confirm it ran. Is the scenario on?' : `Make responded ${res.status}${reply?.error ? `: ${String(reply.error).slice(0, 200)}` : ''}`;
  } catch (e) {
    failure = e.name === 'TimeoutError' ? 'Make did not answer in time' : 'Could not reach Make';
  }
  if (event.attempts >= MAX_ATTEMPTS) return finish(event, { status: 'DEAD', lastError: failure });
  return finish(event, { status: 'FAILED', lastError: failure, nextAttemptAt: new Date(Date.now() + BACKOFF_MIN[event.attempts - 1] * 60_000) });
}

// Bulk reminders can queue in dozens. They go last and leave part of the daily cap free,
// so a breakdown or a changed lesson later in the day can still be sent.
const URGENT = ['vehicle.breakdown', 'lesson.updated', 'lesson.reminder', 'enquiry.created', 'report.daily'];
const BULK = ['payment.due', 'licence.expiring'];

let running = false;
/** Sends due events one at a time. Returns how many were handled. */
export async function dispatchDue(limit = 10) {
  if (running) return 0;
  running = true;
  try {
    await db.workflowEvent.updateMany({ where: { status: { in: ['PENDING', 'FAILED'] }, expiresAt: { lt: new Date() } }, data: { status: 'SKIPPED', lastError: 'Expired before it could be sent' } });
    if (!makeConfigured()) return 0;
    const settings = await getSettings();
    // Every attempt costs Make credits, so the cap counts attempts rather than events.
    const { _sum } = await db.workflowEvent.aggregate({ where: { attempts: { gt: 0 }, updatedAt: dayRange(today()) }, _sum: { attempts: true } });
    const room = settings['automation.max_events_per_day'] - (_sum.attempts ?? 0);
    if (room <= 0) return 0;
    const events = await claim(Math.min(limit, room), URGENT);
    const reserve = Math.ceil(settings['automation.max_events_per_day'] / 3);
    const spare = Math.min(limit, room - reserve) - events.length;
    if (spare > 0) events.push(...await claim(spare, BULK));
    for (const e of events) await deliver(e, settings);
    return events.length;
  } finally {
    running = false;
  }
}
