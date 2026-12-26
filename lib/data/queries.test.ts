import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => ({ select: vi.fn(), insert: vi.fn(), transaction: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));
const anonymizeOldGuests = vi.hoisted(() => vi.fn<(userId: string, today: string) => Promise<void>>(async () => {}));
vi.mock("./retention", () => ({ anonymizeOldGuests }));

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
  anonymizeOldGuests.mockReset();
  anonymizeOldGuests.mockImplementation(async () => {});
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
    expect(db.select).toHaveBeenCalledTimes(11);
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

  it("tira o nome dos experimentais antigos antes de ler, para a tela já chegar sem eles", async () => {
    const order: string[] = [];
    mockTables([[settingsToRow("u1", DEFAULT_SETTINGS)]]);
    anonymizeOldGuests.mockImplementation(async () => void order.push("anonymize"));
    const read = db.transaction.getMockImplementation()!;
    db.transaction.mockImplementation(async (...args: unknown[]) => {
      order.push("read");
      return read(...args);
    });

    await loadStudio("u1");

    expect(anonymizeOldGuests).toHaveBeenCalledWith("u1", expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    expect(order).toEqual(["anonymize", "read"]);
  });

  it("abre o app mesmo se a limpeza falhar, sem mandar dado nenhum para o log", async () => {
    mockTables([[settingsToRow("u1", DEFAULT_SETTINGS)]]);
    anonymizeOldGuests.mockRejectedValue(Object.assign(new Error("Ana Souza"), { cause: { code: "57P01" } }));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const state = await loadStudio("u1");

    expect(state.settings).toEqual(DEFAULT_SETTINGS);
    expect(log).toHaveBeenCalledWith("anonymizeOldGuests failed", "57P01");
    log.mockRestore();
  });
});
