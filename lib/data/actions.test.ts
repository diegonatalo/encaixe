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

  /** A transaction whose slots table holds `saved`, plus what the batch inserted. */
  const gridTx = (saved: Parameters<typeof slotToRow>[1][]) => {
    const settings = settingsToRow("u1", DEFAULT_SETTINGS);
    const grid = saved.map((slot) => slotToRow("u1", slot));
    const rowsOf = (table: unknown) => (table === studioSettings ? [settings] : table === slots ? [...grid] : []);
    const select = () => ({
      from: (table: unknown) => ({
        where: () => {
          const rows = rowsOf(table);
          return { then: (resolve: (r: unknown) => unknown) => resolve(rows), for: async () => rows };
        },
      }),
    });
    const insert = vi.fn((table: unknown) => ({
      values: (rows: ReturnType<typeof slotToRow>[]) => ({
        onConflictDoUpdate: async () => {
          if (table === slots) grid.push(...rows);
        },
      }),
    }));
    transaction.mockImplementation(async (run: (tx: unknown) => unknown) => run({ select, insert }));
  };

  it("devolve conflito quando outro aparelho criou um horário que se sobrepõe", async () => {
    gridTx([{ id: "s1", weekday: 1, startTime: "08:00" }]);
    const changes = emptyChanges();
    changes.upsert.slots.push({ id: "s2", weekday: 1, startTime: "08:30" });

    expect(await saveChanges("u1", changes)).toBe("conflict");
  });

  it("horários sobrepostos salvos antes da regra não impedem de criar outro que não conflita", async () => {
    gridTx([
      { id: "s1", weekday: 1, startTime: "08:00" },
      { id: "s2", weekday: 1, startTime: "08:30" },
    ]);
    const changes = emptyChanges();
    changes.upsert.slots.push({ id: "s3", weekday: 2, startTime: "08:00" });

    expect(await saveChanges("u1", changes)).toBe("saved");
  });
});
