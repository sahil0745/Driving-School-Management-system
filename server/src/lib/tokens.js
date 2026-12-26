import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export const sha256 = (v) => createHash('sha256').update(v).digest('hex');
export const randomToken = () => randomBytes(32).toString('base64url');
export const signAccess = (user, sessionId) =>
  jwt.sign({ sid: sessionId }, config.JWT_SECRET, { subject: user.id, expiresIn: `${config.ACCESS_TOKEN_MINUTES}m`, algorithm: 'HS256' });
export const verifyAccess = (token) => jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] });
/** Constant-time comparison (hashing first makes lengths equal). */
export const safeEqual = (a, b) => timingSafeEqual(Buffer.from(sha256(String(a))), Buffer.from(sha256(String(b))));
