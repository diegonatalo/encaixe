import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyStudent } from "@/lib/students";
import { emptyChanges } from "@/lib/studio-changes";

const transaction = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ db: { transaction } }));
vi.mock("@/lib/session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));

import { saveChanges } from "./actions";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { slots, studioSettings } from "@/lib/db/schema";
import { settingsToRow, slotToRow, studentToRow } from "./rows";

const base = { ...createEmptyStudent("a", "2026-01-01"), name: "Ana" };

beforeEach(() => {
  transaction.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("saveChanges", () => {
  it("não leva os valores da ficha para o erro nem para o log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("Failed query: insert\nparams: hérnia de disco", { cause: { code: "40001" } });
    transaction.mockRejectedValue(failure);

    const error = await saveChanges("u1", emptyChanges()).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain("hérnia");
    expect((error as Error).cause).toBeUndefined();
    const logged = log.mock.calls.flat().map(String).join(" ");
    expect(logged).not.toContain("hérnia");
    expect(logged).toContain("40001");
  });

  it("devolve conflito sem gravar quando o campo mudou no banco", async () => {
    const insert = vi.fn();
    const locked = [studentToRow("u1", { ...base, goals: "do outro aparelho" })];
    // a trava da conta e, depois dela, as fichas
    const select = () => ({
      from: () => ({ where: () => ({ for: async () => [], orderBy: () => ({ for: async () => locked }) }) }),
    });
    transaction.mockImplementation((run: (tx: unknown) => unknown) => run({ select, insert }));

    const changes = emptyChanges();
    changes.upsert.students.push({ ...base, goals: "deste aparelho" });
    changes.before.students.push(base);

    expect(await saveChanges("u1", changes)).toBe("conflict");
    expect(insert).not.toHaveBeenCalled();
  });

  it("devolve conflito sem gravar quando outro aparelho criou um horário que se sobrepõe", async () => {
    const mine = { id: "s2", weekday: 1 as const, startTime: "08:30" };
    const theirs = slotToRow("u1", { id: "s1", weekday: 1, startTime: "08:00" });
    const settings = settingsToRow("u1", DEFAULT_SETTINGS);
    let slotReads = 0;
    const rowsOf = (table: unknown) => {
      if (table === studioSettings) return [settings];
      if (table === slots) return slotReads++ === 0 ? [theirs] : [theirs, slotToRow("u1", mine)];
      return [];
    };
    const select = () => ({
      from: (table: unknown) => ({
        where: () => {
          const rows = rowsOf(table);
          return { then: (resolve: (r: unknown) => unknown) => resolve(rows), for: async () => rows };
        },
      }),
    });
    const insert = vi.fn(() => ({ values: () => ({ onConflictDoUpdate: async () => {} }) }));
    transaction.mockImplementation(async (run: (tx: unknown) => unknown) => run({ select, insert }));

    const changes = emptyChanges();
    changes.upsert.slots.push(mine);

    expect(await saveChanges("u1", changes)).toBe("conflict");
  });
});
