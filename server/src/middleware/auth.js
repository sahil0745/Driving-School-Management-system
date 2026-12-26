import { db } from '../lib/db.js';
import { forbidden, notFound, unauthorized } from '../lib/errors.js';
import { verifyAccess } from '../lib/tokens.js';

/** Loads the user from the database on every request, so role changes, sign-outs and
 *  deactivation apply immediately. Roles are never read from the token or the client. */
export async function authenticate(req, _res, next) {
  const token = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw unauthorized();
  let claims;
  try { claims = verifyAccess(token); } catch { throw unauthorized('Your session has expired'); }
  const session = await db.refreshSession.findUnique({
    where: { id: claims.sid },
    include: { user: { include: { role: true, learner: { select: { id: true } }, instructor: { select: { id: true } }, parent: { select: { id: true, links: { select: { learnerId: true } } } } } } },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date() || session.userId !== claims.sub || !session.user.isActive) throw unauthorized('Your session has ended');
  const u = session.user;
  req.user = {
    id: u.id, name: u.name, email: u.email, role: u.roleName, permissions: new Set(u.role.permissions), sessionId: session.id,
    learnerId: u.learner?.id, instructorId: u.instructor?.id, linkedLearnerIds: u.parent?.links.map((l) => l.learnerId) ?? [],
  };
  next();
}

export const has = (user, permission) => user.permissions.has(permission);

/** Requires at least one of the listed permissions. */
export const can = (...permissions) => (req, _res, next) => {
  if (!permissions.some((p) => has(req.user, p))) throw forbidden();
  next();
};
export const role = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) throw forbidden();
  next();
};

/**
 * Row-level access to one learner. scope:
 *  'progress' - staff, the learner, linked parents, instructors who teach them
 *  'private'  - staff and the learner only (documents, payments, contact details)
 * Unlinked callers get 404 so record existence is not disclosed.
 */
export async function assertLearnerAccess(user, learnerId, scope = 'progress') {
  if (has(user, 'learners.manage')) return;
  if (user.learnerId && user.learnerId === learnerId) return;
  if (scope === 'progress') {
    if (user.linkedLearnerIds.includes(learnerId)) return;
    if (user.instructorId && (await db.booking.count({ where: { learnerId, instructorId: user.instructorId } }))) return;
  }
  throw notFound('Learner');
}
