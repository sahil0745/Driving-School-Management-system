import { db, transaction } from '../lib/db.js';
import { getSettings } from '../lib/settings.js';
import { DAY, HOUR, addDays, asDate, dateStr, daysUntil, formatDate, formatInstant, formatRupees, fromLocal, today, toLocal } from '../lib/time.js';
import { bookingInclude } from '../services/scheduling.js';
import { consentingRecipient, emitEvent, officeRecipient, officeUserIds } from '../services/events.js';
import { dailyFacts, outstandingAccounts } from '../services/metrics.js';

const endOfToday = () => new Date(fromLocal(today()).getTime() + DAY);

export async function enqueueLessonReminders(settings) {
  const until = new Date(Date.now() + settings['automation.reminder_hours'] * HOUR);
  const bookings = await db.booking.findMany({ where: { status: 'SCHEDULED', startAt: { gt: new Date(), lte: until } }, include: bookingInclude, orderBy: { startAt: 'asc' } });
  for (const b of bookings) {
    await transaction((tx) => emitEvent(tx, {
      type: 'lesson.reminder', key: `lesson.reminder:${b.id}:${b.startAt.toISOString()}`, recipient: consentingRecipient(b.learner), expiresAt: b.startAt,
      data: { lesson_time: formatInstant(b.startAt), course: b.enrollment.course.name, instructor: b.instructor.user.name, vehicle: `${b.vehicle.model} (${b.vehicle.registrationNumber})`, pickup: b.pickupLocation ?? 'School premises' },
      inApp: { userIds: [b.learner.user.id], title: 'Lesson reminder', body: `${formatInstant(b.startAt)} with ${b.instructor.user.name}. ${b.pickupLocation ? `Pickup: ${b.pickupLocation}` : 'Meet at the school.'}` },
    }));
  }
  return bookings.length;
}

export async function enqueueLicenceAlerts(settings) {
  const thresholds = [...settings['licence.alert_days']].sort((a, b) => a - b);
  const licences = await db.learnerLicence.findMany({
    where: { status: { not: 'PASSED' }, expiryDate: { gte: asDate(today()), lte: asDate(addDays(today(), thresholds.at(-1))) } },
    include: { learner: { include: { user: true } } },
  });
  for (const l of licences) {
    const expiry = dateStr(l.expiryDate);
    const days = daysUntil(expiry);
    const threshold = thresholds.find((t) => days <= t);
    await transaction(async (tx) => emitEvent(tx, {
      type: 'licence.expiring', key: `licence.expiring:${l.id}:${expiry}:${threshold}`, recipient: consentingRecipient(l.learner), expiresAt: new Date(asDate(expiry).getTime() + DAY),
      data: { expiry_date: formatDate(expiry), days_left: days },
      inApp: { userIds: [l.learner.userId, ...(await officeUserIds(tx, ['STAFF']))], title: 'Learner Licence expiring', body: `${l.learner.user.name}'s Learner Licence expires on ${formatDate(expiry)} (${days} day${days === 1 ? '' : 's'} left).` },
    }));
  }
  return licences.length;
}

export async function enqueuePaymentReminders(settings) {
  const cooldown = new Date(Date.now() - settings['automation.payment_reminder_days'] * DAY);
  let queued = 0;
  for (const a of await outstandingAccounts()) {
    const enrollment = await db.enrollment.findUnique({ where: { id: a.enrollmentId }, include: { learner: { include: { user: true } } } });
    if (enrollment.createdAt > cooldown) continue; // new learners get time to pay first
    if (await db.workflowEvent.count({ where: { type: 'payment.due', idempotencyKey: { startsWith: `payment.due:${a.enrollmentId}:` }, createdAt: { gt: cooldown } } })) continue;
    const amount = formatRupees(a.outstandingPaise);
    await transaction((tx) => emitEvent(tx, {
      type: 'payment.due', key: `payment.due:${a.enrollmentId}:${today()}`, recipient: consentingRecipient(enrollment.learner), expiresAt: new Date(Date.now() + 3 * DAY),
      data: { amount, course: a.course },
      inApp: { userIds: [enrollment.learner.userId], title: 'Payment reminder', body: `${amount} is outstanding for ${a.course}.` },
    }));
    queued++;
  }
  return queued;
}

export async function enqueueDailyReport(settings, force = false) {
  if (!force && toLocal(new Date()).minute < settings['automation.daily_report_minute']) return 0;
  const key = `report.daily:${today()}`;
  if (await db.workflowEvent.count({ where: { idempotencyKey: key } })) return 0;
  const facts = await dailyFacts();
  const event = await transaction(async (tx) => {
    const owner = await tx.user.findFirst({ where: { roleName: 'OWNER', isActive: true }, orderBy: { createdAt: 'asc' } });
    return emitEvent(tx, {
      type: 'report.daily', key, recipient: (await officeRecipient(tx)) ?? owner, data: { facts }, expiresAt: new Date(endOfToday().getTime() + 12 * HOUR),
      inApp: { userIds: await officeUserIds(tx, ['OWNER']), title: 'Daily report is ready', body: `${facts.completedLessons} lessons completed, ${facts.newEnquiries} new enquiries, ${formatRupees(facts.collectedPaise)} collected.` },
    });
  });
  return event ? 1 : 0;
}

export async function enqueueAll() {
  const settings = await getSettings();
  return {
    lessonReminders: await enqueueLessonReminders(settings),
    licenceAlerts: await enqueueLicenceAlerts(settings),
    paymentReminders: await enqueuePaymentReminders(settings),
    dailyReport: await enqueueDailyReport(settings),
  };
}
