import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/db/schema";
import { SAVE_RATE, saveLimitKey } from "@/lib/limits";

/**
 * Counts one save of the account and says whether it is within `SAVE_RATE`.
 * Reuses Better Auth's `rate_limit` table; the row goes away with the account
 * (`lib/auth.ts`). One atomic statement: the first save of a window
 * starts it, the others add to it, and a save after the window starts a new one.
 * Refused saves count too, so a script that keeps sending stays refused.
 */
export async function allowSave(userId: string, now = Date.now()): Promise<boolean> {
  const key = saveLimitKey(userId);
  const expired = sql`${rateLimit.lastRequest} <= ${now - SAVE_RATE.windowMs}`;
  const [row] = await db
    .insert(rateLimit)
    .values({ id: randomUUID(), key, count: 1, lastRequest: now })
    // random `id`: only `key` decides the conflict (with `id = key`, two concurrent
    // first saves also collided on the primary key and one of them failed)
    .onConflictDoUpdate({
      target: rateLimit.key,
      // `last_request` keeps when the window started
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  return (row?.count ?? 1) <= SAVE_RATE.max;
}
