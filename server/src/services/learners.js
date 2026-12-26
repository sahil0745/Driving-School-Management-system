import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { randomToken, sha256 } from '../lib/tokens.js';
import { dateOnly, email, optText, phone, text } from '../lib/http.js';
import { DAY, asDate } from '../lib/time.js';

export const learnerInput = z.object({
  name: text(100), email, phone, dateOfBirth: dateOnly.nullish(), gender: z.enum(['FEMALE', 'MALE', 'OTHER']).nullish(),
  address: optText(300), pickupLocation: optText(200), preferredTime: optText(100), prefersWomanInstructor: z.boolean().optional(),
  holdsDrivingLicence: z.boolean().optional(), contactConsent: z.boolean().optional(), notes: optText(2000),
});

/** One-time link that lets a person set their own password. Staff never see passwords. */
export async function issuePasswordLink(tx, userId, days = 7) {
  const token = randomToken();
  await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
  await tx.passwordResetToken.create({ data: { userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + days * DAY) } });
  return token;
}

/** Creates an account whose password is unknown to everyone until the link is used. */
export async function createAccount(tx, { name, email: address, phone: number, roleName, ...relation }) {
  const user = await tx.user.create({ data: { name, email: address, phone: number, roleName, passwordHash: await bcrypt.hash(randomToken(), 8), ...relation } });
  return { user, activationToken: await issuePasswordLink(tx, user.id) };
}

export async function createLearner(tx, { name, email: address, phone: number, dateOfBirth, ...rest }, enquiryId) {
  const { user, activationToken } = await createAccount(tx, { name, email: address, phone: number, roleName: 'LEARNER', learner: { create: { ...rest, dateOfBirth: dateOfBirth ? asDate(dateOfBirth) : null, enquiryId } } });
  return { learner: await tx.learner.findUnique({ where: { userId: user.id } }), activationToken };
}
