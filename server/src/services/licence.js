import { addDays, addMonths, dateStr, daysUntil, formatDate, toLocal, today } from '../lib/time.js';

/** Licence facts derived from configurable policy. Never decided by AI. */
export function licenceFacts(licence, settings) {
  if (!licence?.issueDate) return { hasLicence: false, earliestTestDate: null, daysToExpiry: null, isExpired: false, eligibleToday: false };
  const issue = dateStr(licence.issueDate);
  const expiry = licence.expiryDate ? dateStr(licence.expiryDate) : defaultExpiry(issue, settings);
  const earliest = addDays(issue, settings['licence.min_wait_days']);
  const days = daysUntil(expiry);
  return { hasLicence: true, earliestTestDate: earliest, expiryDate: expiry, daysToExpiry: days, isExpired: days < 0, eligibleToday: today() >= earliest && days >= 0 };
}
export const defaultExpiry = (issue, settings) => addMonths(issue, settings['licence.validity_months']);

/** Returns the reason a test cannot be held at `at`, or null when it can. */
export function testDateIssue(licence, at, settings) {
  const f = licenceFacts(licence, settings);
  if (!f.hasLicence) return { code: 'NO_LEARNER_LICENCE', message: 'Record the Learner Licence before booking a test' };
  const day = toLocal(at).date;
  if (day < f.earliestTestDate) return { code: 'WAITING_PERIOD', message: `The earliest test date is ${formatDate(f.earliestTestDate)}, ${settings['licence.min_wait_days']} days after the Learner Licence was issued` };
  if (day > f.expiryDate) return { code: 'LICENCE_EXPIRED', message: `The Learner Licence expires on ${f.expiryDate}, before that date` };
  return null;
}

export function documentStatus(documents, required) {
  const items = required.map((type) => {
    const mine = documents.filter((d) => d.type === type);
    const best = mine.find((d) => d.status === 'VERIFIED') ?? mine.find((d) => d.status === 'PENDING') ?? mine[0];
    return { type, status: best?.status ?? 'MISSING' };
  });
  return { items, missing: items.filter((i) => i.status === 'MISSING' || i.status === 'REJECTED').map((i) => i.type), complete: items.every((i) => i.status === 'VERIFIED') };
}
