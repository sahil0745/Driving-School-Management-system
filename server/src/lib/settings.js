import { z } from 'zod';
import { db } from './db.js';

const minutes = z.number().int().min(0).max(1440);
/** Every configurable policy: default, validation, and the text shown in Settings. */
export const SETTINGS = {
  'school.name': { default: 'FirstGear Driving School', schema: z.string().min(1).max(100), label: 'School name' },
  'school.address': { default: 'Pune, Maharashtra, India', schema: z.string().max(300), label: 'Address on invoices' },
  'school.notification_email': { default: '', schema: z.union([z.literal(''), z.email()]), label: 'Office inbox for alerts' },
  'school.open_minute': { default: 360, schema: minutes, label: 'Opening time', unit: 'time' },
  'school.close_minute': { default: 1200, schema: minutes, label: 'Closing time', unit: 'time' },
  'booking.cancel_window_hours': { default: 3, schema: z.number().min(0).max(72), label: 'Late-cancellation window', unit: 'hours' },
  'booking.pickup_buffer_minutes': { default: 15, schema: z.number().int().min(0).max(120), label: 'Travel time before a home-pickup lesson', unit: 'minutes' },
  'booking.max_advance_days': { default: 30, schema: z.number().int().min(1).max(180), label: 'How far ahead learners can book', unit: 'days' },
  'booking.slot_step_minutes': { default: 15, schema: z.number().int().min(5).max(60), label: 'Slot interval', unit: 'minutes' },
  'pricing.extra_lesson_paise': { default: 45000, schema: z.number().int().min(0), label: 'Additional lesson price', unit: 'money' },
  'licence.min_wait_days': { default: 30, schema: z.number().int().min(0).max(365), label: 'Wait after Learner Licence before the test', unit: 'days' },
  'licence.validity_months': { default: 6, schema: z.number().int().min(1).max(60), label: 'Learner Licence validity', unit: 'months' },
  'licence.alert_days': { default: [30, 7, 1], schema: z.array(z.number().int().min(0).max(180)).min(1).max(6), label: 'Licence expiry alerts, days before', unit: 'list' },
  'licence.required_documents': { default: ['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO'], schema: z.array(z.enum(['ID_PROOF', 'ADDRESS_PROOF', 'AGE_PROOF', 'PHOTO', 'LEARNER_LICENCE', 'DRIVING_LICENCE'])), label: 'Documents every learner must provide', unit: 'documents' },
  'readiness.min_lesson_percent': { default: 80, schema: z.number().int().min(0).max(100), label: 'Lessons done to be test-ready', unit: 'percent' },
  'readiness.min_skill_average': { default: 3.5, schema: z.number().min(1).max(5), label: 'Average skill score to be test-ready', unit: 'of 5' },
  'finance.tax_rate_bps': { default: 0, schema: z.number().int().min(0).max(5000), label: 'GST rate on school fees, included in prices', unit: 'bps' },
  'finance.gstin': { default: '', schema: z.string().max(20), label: 'School GSTIN' },
  'finance.payment_methods': { default: ['CASH', 'CARD', 'UPI', 'BANK_TRANSFER'], schema: z.array(z.string().regex(/^[A-Z_]{2,30}$/)).min(1), label: 'Accepted payment methods', unit: 'list' },
  'automation.reminder_hours': { default: 24, schema: z.number().int().min(1).max(72), label: 'Lesson reminder lead time', unit: 'hours' },
  'automation.payment_reminder_days': { default: 7, schema: z.number().int().min(1).max(60), label: 'Days between payment reminders', unit: 'days' },
  'automation.daily_report_minute': { default: 1215, schema: minutes, label: 'Owner report time', unit: 'time' },
  'automation.max_events_per_day': { default: 15, schema: z.number().int().min(0).max(10000), label: 'Most Make.com events per day', unit: 'events' },
};

/** Defaults merged with stored overrides. Pass `tx` inside transactions. */
export async function getSettings(client = db) {
  const rows = await client.systemSetting.findMany();
  const out = Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.default]));
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out;
}
