import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => ({ select: vi.fn(), insert: vi.fn(), transaction: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));

import { DEFAULT_SETTINGS } from "@/lib/constants";
import { studioSettings } from "@/lib/db/schema";
import { loadStudio } from "./queries";
import { settingsToRow } from "./rows";

/** Every table is empty except the settings, which answer `settingsReads` in order. */
const mockTables = (settingsReads: unknown[][]) => {
  db.select.mockImplementation(() => ({
    from: (table: unknown) => ({
      where: async () => (table === studioSettings ? (settingsReads.shift() ?? []) : []),
    }),
  }));
  const onConflictDoNothing = vi.fn(async () => {});
  const values = vi.fn(() => ({ onConflictDoNothing }));
  db.insert.mockImplementation(() => ({ values }));
  // the reads run in the transaction, on the same mocked `select`
  db.transaction.mockImplementation(async (run: (tx: unknown) => unknown) => run({ select: db.select }));
  return { values, onConflictDoNothing };
};

beforeEach(() => {
  db.select.mockReset();
  db.insert.mockReset();
  db.transaction.mockReset();
});

describe("loadStudio", () => {
  it("só lê quando a conta já tem configurações", async () => {
    const saved = { ...DEFAULT_SETTINGS, capacity: 5 };
    mockTables([[settingsToRow("u1", saved)]]);

    const state = await loadStudio("u1");

    expect(db.insert).not.toHaveBeenCalled();
    expect(state.settings.capacity).toBe(5);
  });

  it("lê todas as tabelas num único retrato do banco, só leitura", async () => {
    mockTables([[settingsToRow("u1", DEFAULT_SETTINGS)]]);

    await loadStudio("u1");

    expect(db.transaction).toHaveBeenCalledOnce();
    expect(db.transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "repeatable read",
      accessMode: "read only",
    });
    expect(db.select).toHaveBeenCalledTimes(7);
  });

  it("cria as configurações na primeira visita e devolve o que ficou salvo", async () => {
    // Outra aba criou a linha entre a leitura e o INSERT: vale a que está no banco.
    const fromOtherTab = { ...DEFAULT_SETTINGS, capacity: 7 };
    const { values, onConflictDoNothing } = mockTables([[], [settingsToRow("u1", fromOtherTab)]]);

    const state = await loadStudio("u1");

    expect(values).toHaveBeenCalledWith(settingsToRow("u1", DEFAULT_SETTINGS));
    expect(onConflictDoNothing).toHaveBeenCalledOnce();
    expect(state.settings.capacity).toBe(7);
  });
});
