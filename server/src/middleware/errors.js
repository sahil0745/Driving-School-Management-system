import { z, ZodError } from 'zod';
import multer from 'multer';
import { AppError } from '../lib/errors.js';
import { isProd } from '../config.js';

// Plain wording for every built-in validation message. Rules with their own message keep it.
const size = (i, text, word) => (i.origin === 'string' ? (word === 'least' && Number(text) === 1 ? 'This is required' : `Use at ${word} ${text} characters`) : i.origin === 'array' ? `Choose at ${word} ${text}` : `Must be at ${word} ${text}`);
z.config({
  customError: (i) => {
    if (i.code === 'too_small') return size(i, i.minimum, 'least');
    if (i.code === 'too_big') return size(i, i.maximum, 'most');
    if (i.code === 'invalid_type') return i.input === undefined || i.input === null ? 'This is required' : 'This value is not valid';
    if (i.code === 'invalid_value') return 'Choose one of the listed options';
    if (i.code === 'invalid_format') return i.format === 'email' ? 'Enter a valid email address' : 'This value is not valid';
    return undefined;
  },
});

const UNIQUE_MESSAGES = {
  email: 'That email address is already in use',
  reference: 'A payment with this reference is already recorded',
  registrationNumber: 'That registration number is already in the fleet',
  challanNumber: 'That challan number is already recorded',
  licenceNumber: 'That licence number is already in use',
  number: 'That number is already in use',
};

function translate(e) {
  if (e instanceof AppError) return e;
  if (e instanceof ZodError) {
    return new AppError(400, 'VALIDATION_FAILED', 'Some details need correcting', e.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
  }
  if (e instanceof multer.MulterError) return new AppError(400, 'UPLOAD_REJECTED', e.code === 'LIMIT_FILE_SIZE' ? 'Files can be up to 5 MB' : 'That upload was not accepted');
  if (e?.type === 'entity.parse.failed') return new AppError(400, 'INVALID_JSON', 'The request body is not valid JSON');
  if (e?.type === 'entity.too.large') return new AppError(413, 'TOO_LARGE', 'The request is too large');
  if (/23P01|_no_overlap/.test(String(e?.message))) return new AppError(409, 'SLOT_TAKEN', 'That slot was just taken. Please choose another.');
  if (e?.code === 'P2002') {
    const fields = [e.meta?.target].flat().filter(Boolean).map(String);
    const key = Object.keys(UNIQUE_MESSAGES).find((k) => fields.some((f) => f.includes(k)));
    return new AppError(409, 'DUPLICATE', key ? UNIQUE_MESSAGES[key] : 'That record already exists');
  }
  if (e?.code === 'P2003') return new AppError(409, 'IN_USE', 'This record is linked to other records');
  if (e?.code === 'P2025' || e?.code === 'P2023') return new AppError(404, 'NOT_FOUND', 'Record was not found');
  return null;
}

export const notFoundHandler = (_req, _res, next) => next(new AppError(404, 'ROUTE_NOT_FOUND', 'That endpoint does not exist'));

export function errorHandler(err, req, res, _next) {
  const known = translate(err);
  if (!known) console.error(`[error] ${req.method} ${req.path}`, isProd ? err?.message : err);
  const e = known ?? new AppError(500, 'INTERNAL', 'Something went wrong on our side. Please try again.');
  res.status(e.status).json({ success: false, error: { code: e.code, message: e.message, ...(e.details && { details: e.details }) } });
}
