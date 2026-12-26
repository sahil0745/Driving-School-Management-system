import { enqueueAll } from './enqueue.js';
import { dispatchDue } from './dispatcher.js';

const guard = (name, fn) => async () => { try { await fn(); } catch (e) { console.error(`[job:${name}]`, e.message); } };

/** Safe to run in several processes: idempotency keys and row claims prevent duplicates. */
export function startScheduler() {
  const enqueue = guard('enqueue', enqueueAll);
  const dispatch = guard('dispatch', dispatchDue);
  const timers = [setTimeout(async () => { await enqueue(); await dispatch(); }, 3_000), setInterval(enqueue, 5 * 60_000), setInterval(dispatch, 30_000)];
  return () => timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
}
