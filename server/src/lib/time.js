// The school runs on India Standard Time, which has a fixed +05:30 offset and no DST.
const OFFSET_MIN = 330;
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

/** Instant -> school-local calendar parts. */
export function toLocal(date) {
  const d = new Date(date.getTime() + OFFSET_MIN * MIN);
  return { date: d.toISOString().slice(0, 10), weekday: d.getUTCDay(), minute: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
/** School-local date + minutes since midnight -> instant. */
export const fromLocal = (dateStr, minute = 0) => new Date(Date.parse(`${dateStr}T00:00:00Z`) + (minute - OFFSET_MIN) * MIN);
export const today = () => toLocal(new Date()).date;
export const dayRange = (dateStr) => ({ gte: fromLocal(dateStr), lt: new Date(fromLocal(dateStr).getTime() + DAY) });
export const monthStart = (dateStr = today()) => `${dateStr.slice(0, 7)}-01`;

/** Calendar date column helpers: DATE values are UTC midnight. */
export const asDate = (dateStr) => new Date(`${dateStr}T00:00:00Z`);
export const dateStr = (d) => d.toISOString().slice(0, 10);
export const addDays = (str, n) => dateStr(new Date(asDate(str).getTime() + n * DAY));
export function addMonths(str, n) {
  const [y, m, d] = str.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return dateStr(new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))));
}
export const daysUntil = (str) => Math.round((asDate(str) - asDate(today())) / DAY);
export const overlaps = (aStart, aEnd, bStart, bEnd) => aStart < bEnd && aEnd > bStart;
/** '2027-01-19' as '19 Jan 2027' */
export const formatDate = (str) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(asDate(str));
export const formatInstant = (d) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(d);
export const formatRupees = (paise) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(paise / 100);
