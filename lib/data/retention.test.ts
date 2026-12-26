import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

vi.mock("server-only", () => ({}));
const background = vi.hoisted(() => [] as Promise<unknown>[]);
vi.mock("@vercel/functions", () => ({ waitUntil: (task: Promise<unknown>) => void background.push(task) }));
const calls = vi.hoisted(() => ({ set: [] as unknown[], where: [] as unknown[] }));
const db = vi.hoisted(() => ({ update: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));

import { appointments, bookings, queue } from "@/lib/db/schema";
import { ANONYMOUS_GUEST } from "@/lib/retention";
import { anonymizeOldGuests, scheduleGuestCleanup } from "./retention";

beforeEach(() => {
  calls.set.length = 0;
  calls.where.length = 0;
  db.update.mockReset();
  db.delete.mockImplementation((table: unknown) => {
    expect(table).toBe(queue);
    return { where: async (where: unknown) => void calls.where.push(where) };
  });
  db.update.mockImplementation((table: unknown) => {
    expect([bookings, appointments]).toContain(table);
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
    expect(calls.set).toEqual([{ guestName: ANONYMOUS_GUEST }, { guestName: ANONYMOUS_GUEST }]);
    const { sql, params } = new PgDialect().sqlToQuery(calls.where[0] as SQL);
    expect(sql).toBe(
      '("bookings"."user_id" = $1 and "bookings"."kind" = $2 and "bookings"."date" < $3 and "bookings"."guest_name" <> $4)',
    );
    // 90 dias antes de 10/12/2026
    expect(params).toEqual(["u1", "trial", "2026-09-11", ANONYMOUS_GUEST]);
    // na agenda por serviço, avulso é quem não tem ficha
    const visits = new PgDialect().sqlToQuery(calls.where[1] as SQL);
    expect(visits.sql).toBe(
      '("appointments"."user_id" = $1 and "appointments"."student_id" is null and "appointments"."date" < $2 and "appointments"."guest_name" <> $3)',
    );
    expect(visits.params).toEqual(["u1", "2026-09-11", ANONYMOUS_GUEST]);
    // a fila de ontem ainda pode ser a de hoje em outro fuso
    const old = new PgDialect().sqlToQuery(calls.where[2] as SQL);
    expect(old.sql).toBe('("queue"."user_id" = $1 and "queue"."date" < $2)');
    expect(old.params).toEqual(["u1", "2026-12-09"]);
  });
});

describe("scheduleGuestCleanup", () => {
  const HOUR = 60 * 60 * 1000;
  const start = Date.parse("2026-12-10T12:00:00Z");

  it("alcança as contas que ninguém abre, no máximo uma vez por hora", async () => {
    scheduleGuestCleanup(start);
    scheduleGuestCleanup(start + HOUR - 1);
    await Promise.all(background);
    expect(calls.where).toHaveLength(3);
    const { sql, params } = new PgDialect().sqlToQuery(calls.where[0] as SQL);
    expect(sql).toBe('("bookings"."kind" = $1 and "bookings"."date" < $2 and "bookings"."guest_name" <> $3)');
    expect(params).toEqual(["trial", "2026-09-11", ANONYMOUS_GUEST]);
  });

  it("uma falha não atrapalha o login nem leva dado para o log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    db.update.mockImplementation(() => {
      throw new Error("params: Rita");
    });
    scheduleGuestCleanup(start + 2 * HOUR);
    await Promise.all(background);
    expect(log.mock.calls.flat().join(" ")).toBe("scheduleGuestCleanup failed no code");
    log.mockRestore();
  });
});
