import { PrismaClient } from '@prisma/client';

export const db = new PrismaClient();

const RETRYABLE = /40P01|40001|deadlock detected|could not serialize/;

/** Interactive transaction that retries deadlocks and serialization failures. */
export async function transaction(fn, attempts = 4) {
  for (let i = 1; ; i++) {
    try {
      return await db.$transaction(fn, { maxWait: 10_000, timeout: 20_000 });
    } catch (e) {
      const retry = e?.code === 'P2034' || RETRYABLE.test(String(e?.message));
      if (!retry || i >= attempts) throw e;
      await new Promise((r) => setTimeout(r, 20 * i + Math.random() * 40));
    }
  }
}

/** Row lock. `table` is always a literal from our own code. */
export async function lockRow(tx, table, id) {
  const rows = await tx.$queryRawUnsafe(`SELECT id FROM "${table}" WHERE id = $1::uuid FOR UPDATE`, id);
  return rows.length > 0;
}
