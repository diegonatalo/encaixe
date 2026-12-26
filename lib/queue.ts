import { openingsFor } from "@/lib/appointments";
import { validateGuestName } from "@/lib/schedule";
import { formatMinutes } from "@/lib/settings";
import { minutesToTime } from "@/lib/slots";
import type { Appointment, DateKey, Professional, QueueEntry, Service } from "@/types/pilates";

/*
 * Fila de quem chegou sem hora marcada, na agenda por serviço. Vale só no dia: a espera
 * de cada um sai dos espaços livres da agenda, descontando quem chegou antes.
 */

const DAY_SECONDS = 24 * 60 * 60;

/** Quem está esperando naquele dia, por ordem de chegada. */
export const queueOn = (date: DateKey, queue: QueueEntry[]): QueueEntry[] =>
  queue.filter((q) => q.date === date).sort((a, b) => a.arrived - b.arrived || a.id.localeCompare(b.id));

/** "10:25". */
export const arrivedAt = ({ arrived }: Pick<QueueEntry, "arrived">): string => minutesToTime(Math.floor(arrived / 60));

export type Estimate = { professional: Professional; start: number; wait: number };

type Day = {
  date: DateKey;
  professionals: Professional[];
  services: Service[];
  /** Os atendimentos do dia. */
  items: Appointment[];
  /** Minutos de agora. */
  now: number;
};

type Waiting = Pick<QueueEntry, "id" | "serviceId" | "professionalId">;

/**
 * O primeiro espaço em que cada um cabe, na ordem em que chegaram: o lugar previsto para
 * quem está na frente já conta como ocupado. `null` quando não cabe mais no dia.
 */
export const estimateQueue = (
  entries: Waiting[],
  { date, professionals, services, items, now }: Day,
): Map<string, Estimate | null> => {
  const taken = [...items];
  const estimates = new Map<string, Estimate | null>();
  for (const entry of entries) {
    const service = services.find((s) => s.id === entry.serviceId);
    // quem saiu da equipe não prende ninguém na fila: vale qualquer profissional
    const wanted = professionals.filter((p) => p.id === entry.professionalId);
    const opening = service
      ? openingsFor(service, date, wanted.length ? wanted : professionals, taken, now)[0]
      : undefined;
    if (!service || !opening) {
      estimates.set(entry.id, null);
      continue;
    }
    const { professional, start } = opening;
    estimates.set(entry.id, { professional, start, wait: Math.max(0, start - now) });
    taken.push({
      id: entry.id,
      date,
      start: minutesToTime(start),
      minutes: service.minutes,
      ...(service.gap ? { gap: service.gap } : {}),
      professionalId: professional.id,
      serviceId: service.id,
      serviceName: service.name,
      price: service.price,
      studentId: null,
      guestName: null,
      status: "scheduled",
      standingId: null,
    });
  }
  return estimates;
};

/** "Livre agora com Duda", "Espera de 40 min com Duda". A agenda anda de 5 em 5 minutos. */
export const waitText = (estimate: Estimate | null): string => {
  if (!estimate) return "Não cabe mais hoje";
  const { professional, wait } = estimate;
  return wait < 5 ? `Livre agora com ${professional.name}` : `Espera de ${formatMinutes(wait)} com ${professional.name}`;
};

/** Confere os campos de quem entra na fila. É o que o servidor também exige. */
export const validateQueueEntry = (q: QueueEntry): string | null => {
  if (!Number.isInteger(q.arrived) || q.arrived < 0 || q.arrived >= DAY_SECONDS) return "A hora de chegada não é válida.";
  if (q.studentId === null) return validateGuestName(q.guestName ?? "");
  return q.guestName === null ? null : "Escolha uma ficha ou informe um nome, não os dois.";
};
