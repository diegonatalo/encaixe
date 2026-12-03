import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => ({ insert: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));

import { rateLimit } from "@/lib/db/schema";
import { SAVE_RATE } from "@/lib/limits";
import { allowSave } from "./save-limit";

/** The database answers with `count` after counting this save. */
const counted = (count: number) => {
  const values = vi.fn(() => ({ onConflictDoUpdate: () => ({ returning: async () => [{ count }] }) }));
  db.insert.mockImplementation(() => ({ values }));
  return values;
};

beforeEach(() => db.insert.mockReset());

describe("allowSave", () => {
  it("conta a gravação da conta na tabela de limite do Better Auth", async () => {
    const values = counted(1);
    expect(await allowSave("u1", 1000)).toBe(true);
    expect(db.insert).toHaveBeenCalledWith(rateLimit);
    expect(values).toHaveBeenCalledWith({ id: expect.any(String), key: "save-changes:u1", count: 1, lastRequest: 1000 });
  });

  it("aceita até o teto da janela", async () => {
    counted(SAVE_RATE.max);
    expect(await allowSave("u1")).toBe(true);
  });

  it("recusa acima do teto", async () => {
    counted(SAVE_RATE.max + 1);
    expect(await allowSave("u1")).toBe(false);
  });
});
