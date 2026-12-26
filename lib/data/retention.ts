import "server-only";
import { waitUntil } from "@vercel/functions";
import { and, eq, isNull, lt, ne } from "drizzle-orm";
import { addDays, todayKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { appointments, bookings, queue } from "@/lib/db/schema";
import { ANONYMOUS_GUEST, guestNameCutoff } from "@/lib/retention";
import type { DateKey } from "@/types/pilates";

/**
 * Troca pelo texto neutro o nome de quem veio uma vez (experimental, avulso) há mais de
 * `GUEST_NAME_DAYS` dias. Roda ao abrir o app, antes da leitura, então a tela já recebe
 * a agenda sem esses nomes. Apaga também a fila de antes de ontem para trás: `today` é o
 * de Brasília, e em outro fuso o dia pode não ter virado. Só toca nas linhas desta conta; com `null`, nas de todas.
 */
export async function anonymizeOldGuests(userId: string | null, today: DateKey): Promise<void> {
  await db
    .update(bookings)
    .set({ guestName: ANONYMOUS_GUEST })
    .where(
      and(
        userId === null ? undefined : eq(bookings.userId, userId),
        eq(bookings.kind, "trial"),
        lt(bookings.date, guestNameCutoff(today)),
        ne(bookings.guestName, ANONYMOUS_GUEST),
      ),
    );
  await db
    .update(appointments)
    .set({ guestName: ANONYMOUS_GUEST })
    .where(
      and(
        userId === null ? undefined : eq(appointments.userId, userId),
        isNull(appointments.studentId),
        lt(appointments.date, guestNameCutoff(today)),
        ne(appointments.guestName, ANONYMOUS_GUEST),
      ),
    );
  await db
    .delete(queue)
    .where(and(userId === null ? undefined : eq(queue.userId, userId), lt(queue.date, addDays(today, -1))));
}

const RUN_EVERY_MS = 60 * 60 * 1000;
let lastRun = 0;

/**
 * O mesmo prazo para as contas que ninguém abre mais. Roda depois da resposta de um login
 * de qualquer conta, no máximo uma vez por hora em cada instância, como a limpeza de
 * `lib/auth-cleanup.ts`; sem cron nem segredo. Uma falha vai para o log sem dado nenhum.
 */
export function scheduleGuestCleanup(now = Date.now()): void {
  if (now - lastRun < RUN_EVERY_MS) return;
  lastRun = now;
  waitUntil(
    anonymizeOldGuests(null, todayKey(undefined, new Date(now))).catch((error: unknown) => {
      const code = (error as { cause?: { code?: unknown } } | null)?.cause?.code;
      console.error("scheduleGuestCleanup failed", typeof code === "string" ? code : "no code");
    }),
  );
}
