import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

vi.mock("server-only", () => ({}));
const calls = vi.hoisted(() => ({ set: [] as unknown[], where: [] as unknown[] }));
const db = vi.hoisted(() => ({ update: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));

import { bookings } from "@/lib/db/schema";
import { ANONYMOUS_GUEST } from "@/lib/retention";
import { anonymizeOldGuests } from "./retention";

beforeEach(() => {
  calls.set.length = 0;
  calls.where.length = 0;
  db.update.mockReset();
  db.update.mockImplementation((table: unknown) => {
    expect(table).toBe(bookings);
    return {
      set: (values: unknown) => {
        calls.set.push(values);
        return { where: async (where: unknown) => void calls.where.push(where) };
      },
    };
  });
});

describe("anonymizeOldGuests", () => {
  it("troca pelo texto neutro só o nome dos experimentais desta conta de antes do prazo", async () => {
    await anonymizeOldGuests("u1", "2026-12-10");
    expect(calls.set).toEqual([{ guestName: ANONYMOUS_GUEST }]);
    const { sql, params } = new PgDialect().sqlToQuery(calls.where[0] as SQL);
    expect(sql).toBe(
      '("bookings"."user_id" = $1 and "bookings"."kind" = $2 and "bookings"."date" < $3 and "bookings"."guest_name" <> $4)',
    );
    // 90 dias antes de 10/12/2026
    expect(params).toEqual(["u1", "trial", "2026-09-11", ANONYMOUS_GUEST]);
  });
});
