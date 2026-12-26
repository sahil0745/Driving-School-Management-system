import { z } from 'zod';

export const ok = (res, data, meta) => res.json({ success: true, data, ...(meta && { meta }) });
export const created = (res, data) => res.status(201).json({ success: true, data });

/** Validates request parts; handlers read the parsed result from req.valid. */
export const validate = (schemas) => (req, _res, next) => {
  req.valid = {};
  for (const [part, schema] of Object.entries(schemas)) req.valid[part] = schema.parse(req[part] ?? {});
  next();
};

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
});
export const paging = ({ page, pageSize }) => ({ skip: (page - 1) * pageSize, take: pageSize });
export const pageMeta = ({ page, pageSize }, total) => ({ page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) });

// Shared field types
export const id = z.uuid();
export const dateOnly = z.iso.date();
export const instant = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
export const paise = z.number().int().min(0).max(1_000_000_000);
export const phone = z.string().trim().regex(/^\+?[0-9][0-9 -]{7,15}$/, 'Enter a valid phone number');
export const text = (max = 500) => z.string().trim().min(1).max(max);
export const optText = (max = 500) => z.string().trim().max(max).nullish().transform((v) => v || null);
export const password = z.string().min(8, 'Use at least 8 characters').max(72);
export const email = z.string().trim().toLowerCase().pipe(z.email());
