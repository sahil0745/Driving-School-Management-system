import { getSettings } from '../lib/settings.js';

/** Creates in-app notifications for a list of user ids. */
export const notify = (tx, userIds, title, body, eventId) => {
  const ids = [...new Set(userIds.filter(Boolean))];
  return ids.length ? tx.notificationLog.createMany({ data: ids.map((userId) => ({ userId, eventId, channel: 'IN_APP', status: 'SENT', title, body })) }) : null;
};

/**
 * Writes an event to the outbox in the caller's transaction. The unique idempotency key
 * means the same business fact is only ever queued once; repeats return null.
 * `recipient` is null when the person has not consented or has no email address.
 */
export async function emitEvent(tx, { type, key, recipient, data, expiresAt, inApp }) {
  const { count } = await tx.workflowEvent.createMany({
    data: [{
      type, idempotencyKey: key, payload: { recipient: recipient ?? null, data }, expiresAt,
      ...(!recipient?.email && { status: 'SKIPPED', lastError: 'No consenting email recipient' }),
    }],
    skipDuplicates: true,
  });
  if (!count) return null;
  const event = await tx.workflowEvent.findUnique({ where: { idempotencyKey: key } });
  if (inApp) await notify(tx, inApp.userIds, inApp.title, inApp.body, event.id);
  return event;
}

export const consentingRecipient = (learner) =>
  learner.contactConsent && learner.user.email ? { name: learner.user.name, email: learner.user.email, phone: learner.user.phone } : null;

export async function officeRecipient(tx) {
  const settings = await getSettings(tx);
  if (settings['school.notification_email']) return { name: 'School office', email: settings['school.notification_email'] };
  const owner = await tx.user.findFirst({ where: { roleName: 'OWNER', isActive: true }, orderBy: { createdAt: 'asc' } });
  return owner ? { name: owner.name, email: owner.email } : null;
}
export const officeUserIds = async (tx, roles = ['OWNER', 'STAFF']) =>
  (await tx.user.findMany({ where: { roleName: { in: roles }, isActive: true }, select: { id: true } })).map((u) => u.id);
