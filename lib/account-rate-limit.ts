import "server-only";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/db/schema";

/*
 * Limite por conta (gravações das Server Actions, por exemplo), na mesma tabela do
 * limite de tentativas de login do Better Auth (`rate_limit`), para valer em todas as
 * instâncias da Vercel sem serviço novo. O Better Auth só lê as chaves dele (que
 * começam pelo IP); a chave de cada limite é do app, com um prefixo próprio.
 *
 * Janela fixa: `last_request` guarda o início da janela, e `count` os pedidos nela.
 * Uma consulta só (insert ... on conflict), atômica: dois pedidos ao mesmo tempo nunca
 * leem a mesma contagem. Pedidos recusados também contam, então um script que continua
 * mandando continua recusado.
 */

/** Quantos pedidos (`max`) cabem em cada janela de `windowMs` milissegundos. */
export type RateLimit = { windowMs: number; max: number };

/** Conta um pedido na chave e diz se ele ainda cabe na janela atual de `limit`. */
export async function consumeRateLimit(key: string, limit: RateLimit, now = Date.now()): Promise<boolean> {
  const expired = sql`${rateLimit.lastRequest} <= ${now - limit.windowMs}`;
  const [row] = await db
    .insert(rateLimit)
    // `id` aleatório: só a `key` decide o conflito. Com `id = key`, os dois primeiros
    // pedidos ao mesmo tempo batiam também na chave primária, que o `on conflict (key)`
    // não cobre, e um deles falhava com "duplicate key".
    .values({ id: randomUUID(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  return (row?.count ?? 1) <= limit.max;
}

/** Apaga a contagem da chave (ao excluir a conta: a linha não tem chave estrangeira). */
export async function clearRateLimit(key: string): Promise<void> {
  await db.delete(rateLimit).where(eq(rateLimit.key, key));
}
