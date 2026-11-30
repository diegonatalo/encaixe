import { creditTotal } from "@/lib/credits";
import { buildSession } from "@/lib/schedule";
import { studentsInSlot } from "@/lib/students";
import type { BlockedPeriod, Booking, ClassSlot, DateKey, Student } from "@/types/pilates";

/** O que a conta tem salvo, só o necessário para conferir vagas e créditos. */
export type CapacityData = {
  students: Student[];
  bookings: Booking[];
  blockedPeriods: BlockedPeriod[];
  slots: ClassSlot[];
  capacity: number;
};

/** O que um lote de mudanças pode ter lotado. */
export type CapacityTouch = {
  /** Sessões (horário + data) que ganharam ou reativaram uma presença. */
  sessions: { slotId: string; date: DateKey }[];
  /** Horários fixos dos alunos editados. */
  slotIds: string[];
  /** Alunos que ganharam ou reativaram uma reposição. */
  makeupStudentIds: string[];
};

/** O que conferir depois de gravar um lote: as presenças e os alunos editados. */
export const touchedBy = (bookings: Booking[], students: Student[]): CapacityTouch => {
  const active = bookings.filter((b) => b.status !== "cancelled");
  const sessions = new Map(active.map(({ slotId, date }) => [`${slotId}|${date}`, { slotId, date }]));
  return {
    sessions: [...sessions.values()],
    slotIds: [...new Set(students.filter((s) => s.active).flatMap((s) => s.slotIds))],
    makeupStudentIds: [
      ...new Set(active.flatMap((b) => (b.kind === "makeup" && b.studentId ? [b.studentId] : []))),
    ],
  };
};

export const isEmptyTouch = (touch: CapacityTouch) =>
  touch.sessions.length === 0 && touch.slotIds.length === 0 && touch.makeupStudentIds.length === 0;

const occupied = (data: CapacityData, slotId: string, date: DateKey) => {
  const slot = data.slots.find((s) => s.id === slotId);
  if (!slot) return 0;
  return buildSession(slot, date, data.students, data.bookings, data.blockedPeriods, data.capacity).occupied;
};

/**
 * `true` quando o lote passou do limite: uma sessão acima da capacidade, um horário
 * fixo com mais alunos que a capacidade ou um aluno com mais reposições que créditos.
 * Só conta o que o lote piorou: o que já estava acima antes (a capacidade diminuiu
 * depois, por exemplo) não trava as outras gravações. São as mesmas regras da tela
 * (`canAddToSession`, `eligibleForMakeup` e a ficha), conferidas de novo no servidor
 * porque dois aparelhos podem ver a mesma última vaga livre.
 */
export const exceedsCapacity = (before: CapacityData, after: CapacityData, touch: CapacityTouch): boolean => {
  const { capacity } = after;
  const fullSession = touch.sessions.some(({ slotId, date }) => {
    const now = occupied(after, slotId, date);
    return now > capacity && now > occupied(before, slotId, date);
  });
  const fullSlot = touch.slotIds.some((slotId) => {
    const now = studentsInSlot(slotId, after.students).length;
    return now > capacity && now > studentsInSlot(slotId, before.students).length;
  });
  const noCredit = touch.makeupStudentIds.some((studentId) => {
    const now = creditTotal(studentId, after.bookings);
    return now < 0 && now < creditTotal(studentId, before.bookings);
  });
  return fullSession || fullSlot || noCredit;
};
