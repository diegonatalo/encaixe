// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const db = vi.hoisted(() => ({ insert: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));

import { rateLimit } from "@/lib/db/schema";
import { clearRateLimit, consumeRateLimit, type RateLimit } from "@/lib/account-rate-limit";

/*
 * Aqui, só a decisão a partir da contagem que o banco devolve. A consulta de verdade
 * (janela e upsert atômico) se testa no app, contra o Postgres do CI.
 */

const LIMIT: RateLimit = { windowMs: 60_000, max: 3 };

/** O banco responde `rows` depois de contar este pedido. */
const answers = (rows: { count: number }[]) => {
  const conflict = vi.fn(() => ({ returning: async () => rows }));
  const values = vi.fn(() => ({ onConflictDoUpdate: conflict }));
  db.insert.mockImplementation(() => ({ values }));
  return { values, conflict };
};
const counted = (count: number) => answers([{ count }]);

beforeEach(() => {
  db.insert.mockReset();
  db.delete.mockReset();
});

describe("consumeRateLimit", () => {
  it("conta o pedido na tabela de limite do Better Auth, com a chave do app", async () => {
    const { values, conflict } = counted(1);
    expect(await consumeRateLimit("app:writes:u1", LIMIT, 1000)).toBe(true);
    expect(db.insert).toHaveBeenCalledWith(rateLimit);
    expect(values).toHaveBeenCalledWith({ id: expect.any(String), key: "app:writes:u1", count: 1, lastRequest: 1000 });
    expect(conflict).toHaveBeenCalledWith(expect.objectContaining({ target: rateLimit.key }));
  });

  it("usa um id aleatório, e não a chave, para dois primeiros pedidos juntos não colidirem", async () => {
    const { values } = counted(1);
    await consumeRateLimit("k", LIMIT);
    await consumeRateLimit("k", LIMIT);
    const [first, second] = values.mock.calls.map((call: unknown[]) => (call[0] as { id: string }).id);
    expect(first).not.toBe("k");
    expect(first).not.toBe(second);
  });

  it("aceita até o teto da janela e recusa acima dele", async () => {
    counted(LIMIT.max);
    expect(await consumeRateLimit("k", LIMIT)).toBe(true);
    counted(LIMIT.max + 1);
    expect(await consumeRateLimit("k", LIMIT)).toBe(false);
  });

  it("sem linha devolvida, conta como o primeiro pedido", async () => {
    answers([]);
    expect(await consumeRateLimit("k", LIMIT)).toBe(true);
  });
});

describe("clearRateLimit", () => {
  it("apaga a contagem da chave", async () => {
    const where = vi.fn(async () => {});
    db.delete.mockImplementation(() => ({ where }));
    await clearRateLimit("app:writes:u1");
    expect(db.delete).toHaveBeenCalledWith(rateLimit);
    expect(where).toHaveBeenCalledTimes(1);
  });
});
