import "server-only";
import { and, eq, lt, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { bookings } from "@/lib/db/schema";
import { ANONYMOUS_GUEST, guestNameCutoff } from "@/lib/retention";
import type { DateKey } from "@/types/pilates";

/**
 * Troca pelo texto neutro o nome de quem veio uma vez (experimental, avulso) há mais de
 * `GUEST_NAME_DAYS` dias. Roda ao abrir o app, antes da leitura, então a tela já recebe
 * a agenda sem esses nomes; sem cron nem segredo. Só toca nas linhas desta conta.
 */
export async function anonymizeOldGuests(userId: string, today: DateKey): Promise<void> {
  await db
    .update(bookings)
    .set({ guestName: ANONYMOUS_GUEST })
    .where(
      and(
        eq(bookings.userId, userId),
        eq(bookings.kind, "trial"),
        lt(bookings.date, guestNameCutoff(today)),
        ne(bookings.guestName, ANONYMOUS_GUEST),
      ),
    );
}
