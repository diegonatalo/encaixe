import { creditTotal } from "@/lib/credits";
import { buildSession, isUpcoming, type SeatStudent } from "@/lib/schedule";
import { studentsInSlot } from "@/lib/students";
import type { BlockedPeriod, Booking, ClassSlot, DateKey, Student } from "@/types/pilates";

/**
 * O que a conta tem salvo, só o necessário para conferir vagas e créditos: das
 * fichas, só quem ocupa qual horário (sem os textos de saúde e a evolução).
 */
export type CapacityData = {
  students: SeatStudent[];
  bookings: Booking[];
  blockedPeriods: BlockedPeriod[];
  slots: ClassSlot[];
  capacity: number;
  /** Hoje no fuso do estúdio: as sessões que já passaram não contam para as vagas de um aluno fixo. */
  today: DateKey;
};

/** O que um lote de mudanças pode ter lotado. */
export type CapacityTouch = {
  /** Sessões (horário + data) que ganharam ou reativaram uma presença. */
  sessions: { slotId: string; date: DateKey }[];
  /** Horários fixos dos alunos editados. */
  slotIds: string[];
  /**
   * Alunos cujo saldo de reposições pode ter caído: ganharam uma reposição ou
   * reativaram uma aula fixa desmarcada (o crédito dela pode já ter sido usado).
   */
  creditStudentIds: string[];
};

/** Aula fixa desmarcada: apagá-la ou mudar o status dela devolve o aluno à sessão. */
const isCancelledRegular = (b: Booking) => b.kind === "regular" && b.status === "cancelled";

/**
 * O que conferir depois de gravar um lote: as presenças gravadas, os alunos
 * editados e as aulas fixas desmarcadas que o lote reativou. Desfazer o
 * "Desmarcou" apaga o registro (`removed`, como estava salvo) ou troca o status
 * dele (`before`, a versão anterior das presenças gravadas): o aluno volta a
 * ocupar a vaga e a gastar o crédito que aquela aula tinha gerado.
 */
export const touchedBy = (
  bookings: Booking[],
  students: Student[],
  removed: Booking[] = [],
  before: Booking[] = [],
): CapacityTouch => {
  const active = bookings.filter((b) => b.status !== "cancelled");
  const wasCancelled = new Set(before.filter(isCancelledRegular).map((b) => b.id));
  const reactivated = [
    ...removed.filter(isCancelledRegular),
    ...active.filter((b) => b.kind === "regular" && wasCancelled.has(b.id)),
  ];
  const sessions = new Map(
    [...active, ...reactivated].map(({ slotId, date }) => [`${slotId}|${date}`, { slotId, date }]),
  );
  const credits = [...active.filter((b) => b.kind === "makeup"), ...reactivated];
  return {
    sessions: [...sessions.values()],
    slotIds: [...new Set(students.filter((s) => s.active).flatMap((s) => s.slotIds))],
    creditStudentIds: [...new Set(credits.flatMap((b) => (b.studentId ? [b.studentId] : [])))],
  };
};

export const isEmptyTouch = (touch: CapacityTouch) =>
  touch.sessions.length === 0 && touch.slotIds.length === 0 && touch.creditStudentIds.length === 0;

const occupied = (data: CapacityData, slotId: string, date: DateKey) => {
  const slot = data.slots.find((s) => s.id === slotId);
  if (!slot) return 0;
  return buildSession(slot, date, data.students, data.bookings, data.blockedPeriods, data.capacity).occupied;
};

/** Horário fixo sem vaga: com alunos fixos demais (`date` nulo) ou só numa data, por um encaixe. */
export type FullFixedSlot = { slotId: string; date: DateKey | null };

/**
 * O primeiro dos horários fixos que passou da capacidade, ou `null`: com mais
 * alunos fixos que vagas, ou lotado numa data que já tem uma reposição ou um
 * experimental marcado (a última delas, para a pessoa poder começar depois). Só
 * olha as sessões que ainda não aconteceram e só conta o que piorou de `before`
 * para `after`: um aluno novo no horário ou um inativo que voltou. A ficha
 * confere o mesmo antes de salvar.
 */
export const fullFixedSlot = (before: CapacityData, after: CapacityData, slotIds: string[]): FullFixedSlot | null => {
  const { capacity, today } = after;
  for (const slotId of slotIds) {
    const enrolled = studentsInSlot(slotId, after.students).length;
    if (enrolled > capacity && enrolled > studentsInSlot(slotId, before.students).length) return { slotId, date: null };
    const dates = after.bookings
      .filter((b) => b.slotId === slotId && b.kind !== "regular" && b.status !== "cancelled" && isUpcoming(b, today))
      .map((b) => b.date);
    const full = [...new Set(dates)].filter((date) => {
      const now = occupied(after, slotId, date);
      return now > capacity && now > occupied(before, slotId, date);
    });
    if (full.length > 0) return { slotId, date: full.sort()[full.length - 1] };
  }
  return null;
};

/**
 * `true` quando o lote passou do limite: uma sessão acima da capacidade, um horário
 * fixo sem vaga para quem entrou nele (veja `fullFixedSlot`) ou um aluno com mais
 * reposições que créditos (inclusive ao reativar a aula desmarcada que gerou o crédito já usado).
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
  const noCredit = touch.creditStudentIds.some((studentId) => {
    const now = creditTotal(studentId, after.bookings);
    return now < 0 && now < creditTotal(studentId, before.bookings);
  });
  return fullSession || noCredit || fullFixedSlot(before, after, touch.slotIds) !== null;
};
