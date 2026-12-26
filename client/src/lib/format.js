// The school runs on Indian time, whatever time zone the browser is in.
const TZ = 'Asia/Kolkata';
const f = (o) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...o });
const time = f({ hour: 'numeric', minute: '2-digit', hour12: true });
const day = f({ weekday: 'short', day: 'numeric', month: 'short' });
const long = f({ weekday: 'long', day: 'numeric', month: 'long' });
const full = f({ day: 'numeric', month: 'short', year: 'numeric' });
const iso = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const hm = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

const d = (v) => new Date(v);
export const fmtTime = (v) => time.format(d(v)).replace(' ', '\u00a0');
export const fmtDay = (v) => day.format(d(v));
export const fmtLong = (v) => long.format(d(v));
export const fmtDate = (v) => (v ? full.format(d(v)) : '');
export const fmtWhen = (v) => (v ? `${fmtDay(v)}, ${fmtTime(v)}` : '');
export const fmtRange = (a, b) => `${fmtTime(a)} to ${fmtTime(b)}`;

/** YYYY-MM-DD in school time. */
export const dateKey = (v = new Date()) => iso.format(d(v));
export const addDays = (key, n) => new Date(Date.parse(`${key}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const weekStart = (key) => addDays(key, -((new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7));
export const minuteOfDay = (v) => { const [h, m] = hm.format(d(v)).split(':'); return +h * 60 + +m; };
export const minuteLabel = (m) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`; };
export const minuteToInput = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const inputToMinute = (s) => { const [h, m] = s.split(':'); return +h * 60 + +m; };
/** Value for a datetime-local input, and back to an instant. */
export const toLocalInput = (v) => (v ? `${dateKey(v)}T${hm.format(d(v))}` : '');
export const fromLocalInput = (s) => `${s}:00+05:30`;

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const money = (paise) => inr.format((paise ?? 0) / 100).replace('-', '−');
export const shortMoney = (paise) => {
  const r = (paise ?? 0) / 100;
  const a = Math.abs(r);
  if (a >= 1e7) return `₹${+(r / 1e7).toFixed(1)} cr`;
  if (a >= 1e5) return `₹${+(r / 1e5).toFixed(1)} lakh`;
  if (a >= 1e3) return `₹${+(r / 1e3).toFixed(1)}k`;
  return `₹${Math.round(r)}`;
};

const WORDS = {
  SMS: 'SMS', UPI: 'UPI', WHATSAPP: 'WhatsApp', ID_PROOF: 'ID proof', WALK_IN: 'Walk-in', DRY_RUN: 'Dry run', NO_SHOW: 'No-show', LATE_CANCELLED: 'Cancelled late',
  DEAD: 'Gave up', DOCUMENTS_PENDING: 'Documents pending', ISSUED: 'Learner Licence issued', LEARNER_LICENCE: 'Learner Licence', DRIVING_LICENCE: 'Driving licence', POLLUTION: 'Pollution (PUC)',
};
/** Turns a stored code such as TRIAL_SCHEDULED into words. */
export const label = (code) => (!code ? '' : WORDS[code] ?? code.charAt(0) + code.slice(1).toLowerCase().replaceAll('_', ' '));
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${n} days` : plural(-n, 'day') + ' ago');
/** "Good morning" by the clock in Pune. */
export const greeting = () => { const m = minuteOfDay(new Date()); return m < 720 ? 'Good morning' : m < 1020 ? 'Good afternoon' : 'Good evening'; };
export const monthName = (ym, style = 'short') => new Intl.DateTimeFormat('en-IN', { month: style, timeZone: 'UTC' }).format(new Date(`${ym}-15T00:00:00Z`));
/** 0 for Sunday, as the shift records count it. */
export const weekdayOf = (key = dateKey()) => new Date(`${key}T00:00:00Z`).getUTCDay();
/** Minutes as hours, for example 5.5 h. */
export const hours = (minutes) => `${+(minutes / 60).toFixed(1)} h`;
