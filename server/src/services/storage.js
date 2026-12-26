import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { config } from '../config.js';
import { badRequest, notFound } from '../lib/errors.js';

const ROOT = config.UPLOAD_DIR ? path.resolve(config.UPLOAD_DIR) : fileURLToPath(new URL('../../uploads/', import.meta.url));
if (config.STORAGE_PROVIDER === 'cloudinary') {
  cloudinary.config({ cloud_name: config.CLOUDINARY_CLOUD_NAME, api_key: config.CLOUDINARY_API_KEY, api_secret: config.CLOUDINARY_API_SECRET, secure: true });
}
export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 10 } });

const SIGNATURES = [
  { mime: 'application/pdf', ext: 'pdf', test: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
  { mime: 'image/png', ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
];

/** Stores a private file. The type is decided by its contents, not by the client's claim. */
export async function storeFile(file) {
  if (!file) throw badRequest('Choose a file to upload', 'FILE_REQUIRED');
  const kind = SIGNATURES.find((s) => s.test(file.buffer));
  if (!kind) throw badRequest('Only PDF, PNG and JPG files are accepted', 'FILE_TYPE');
  const key = `${randomUUID()}.${kind.ext}`;
  const base = { mimeType: kind.mime, sizeBytes: file.size, fileName: path.basename(file.originalname).replace(/[^\w. -]/g, '_').slice(0, 120), provider: config.STORAGE_PROVIDER };
  if (config.STORAGE_PROVIDER === 'cloudinary') {
    const result = await new Promise((resolve, reject) =>
      cloudinary.uploader.upload_stream({ type: 'authenticated', resource_type: 'raw', public_id: `driveflow/${key}` }, (e, r) => (e ? reject(e) : resolve(r))).end(file.buffer));
    return { ...base, storageKey: result.public_id };
  }
  await mkdir(ROOT, { recursive: true });
  await writeFile(path.join(ROOT, key), file.buffer);
  return { ...base, storageKey: key };
}

/** Files are always streamed through the API after an access check; no public URLs exist. */
export async function readStored(doc) {
  if (doc.provider === 'cloudinary') {
    const url = cloudinary.utils.private_download_url(doc.storageKey, '', { type: 'authenticated', resource_type: 'raw', expires_at: Math.floor(Date.now() / 1000) + 60 });
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`storage responded ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
  return readFile(path.join(ROOT, path.basename(doc.storageKey))).catch(() => { throw notFound('The stored file'); });
}
