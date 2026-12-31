import { DEFAULT_SETTINGS } from "@/lib/constants";
import { creditBalance, creditTotal } from "@/lib/credits";
import { formatDateBr, isValidDateKey, weekdayOf } from "@/lib/dates";
import { sortSlots } from "@/lib/slots";
import type {
  BlockedPeriod,
  Booking,
  BookingKind,
  BookingStatus,
  ClassSlot,
  DateKey,
  Student,
} from "@/types/pilates";

/** O que a sessão usa da ficha para saber quem ocupa vaga. */
export type SeatStudent = Pick<Student, "id" | "active" | "slotIds" | "startedAt">;

export type Attendee<S extends SeatStudent = Student> = {
  key: string;
  /** Registro de presença; `null` para aluno fixo ainda sem marcação. */
  bookingId: string | null;
  kind: BookingKind;
  status: BookingStatus;
  /** `null` para aula experimental ou aluno que já foi excluído. */
  student: S | null;
  guestName: string | null;
};

export type Session<S extends SeatStudent = Student> = {
  slot: ClassSlot;
  date: DateKey;
  blockedBy: BlockedPeriod | null;
  attendees: Attendee<S>[];
  /** Alunos que ocupam vaga (quem desmarcou não ocupa). */
  occupied: number;
  capacity: number;
  vacancies: number;
};

export const findBlockedPeriod = (
  date: DateKey,
  periods: BlockedPeriod[],
): BlockedPeriod | null =>
  periods.find((p) => p.startDate <= date && date <= p.endDate) ?? null;

/**
 * Monta uma sessão: os alunos fixos do horário (ativos e já iniciados na data)
 * mais as presenças registradas para aquela data. Sem registro, o aluno fixo
 * está `scheduled`. Em dia bloqueado a sessão fica sem alunos.
 *
 * Vale também para as datas que já passaram: só a presença marcada fica no histórico. Quem não
 * foi marcado aparece conforme a ficha de hoje, e some se trocou de horário ou ficou inativo.
 */
export const buildSession = <S extends SeatStudent = Student>(
  slot: ClassSlot,
  date: DateKey,
  students: S[],
  bookings: Booking[],
  periods: BlockedPeriod[],
  capacity: number = DEFAULT_SETTINGS.capacity,
): Session<S> => {
  const blockedBy = findBlockedPeriod(date, periods);
  if (blockedBy) {
    return {
      slot,
      date,
      blockedBy,
      attendees: [],
      occupied: 0,
      capacity,
      vacancies: 0,
    };
  }

  const dayBookings = bookings.filter(
    (b) => b.slotId === slot.id && b.date === date,
  );
  const attendees: Attendee<S>[] = [];

  for (const student of students) {
    if (
      !student.active ||
      !student.slotIds.includes(slot.id) ||
      student.startedAt > date
    )
      continue;
    const booking = dayBookings.find(
      (b) => b.kind === "regular" && b.studentId === student.id,
    );
    attendees.push({
      key: `regular:${student.id}`,
      bookingId: booking?.id ?? null,
      kind: "regular",
      status: booking?.status ?? "scheduled",
      student,
      guestName: null,
    });
  }

  for (const booking of dayBookings) {
    const alreadyListed =
      booking.kind === "regular" &&
      attendees.some((a) => a.student?.id === booking.studentId);
    if (alreadyListed) continue;
    attendees.push({
      key: `booking:${booking.id}`,
      bookingId: booking.id,
      kind: booking.kind,
      status: booking.status,
      student: students.find((s) => s.id === booking.studentId) ?? null,
      guestName: booking.guestName,
    });
  }

  // quem virou fixo num horário em que já tinha uma reposição aparece nas duas, mas ocupa uma vaga só
  const coming = attendees.filter((a) => a.status !== "cancelled");
  const fixed = new Set(coming.filter((a) => a.kind === "regular").map((a) => a.student?.id));
  const occupied = coming.filter((a) => a.kind !== "makeup" || !a.student || !fixed.has(a.student.id)).length;
  return {
    slot,
    date,
    blockedBy: null,
    attendees,
    occupied,
    capacity,
    vacancies: Math.max(0, capacity - occupied),
  };
};

/** Sessões do dia, em ordem de horário. */
export const sessionsForDate = (
  date: DateKey,
  slots: ClassSlot[],
  students: Student[],
  bookings: Booking[],
  periods: BlockedPeriod[],
  capacity: number = DEFAULT_SETTINGS.capacity,
): Session[] =>
  sortSlots(slots.filter((slot) => slot.weekday === weekdayOf(date))).map(
    (slot) => buildSession(slot, date, students, bookings, periods, capacity),
  );

type AttendanceTarget = {
  slotId: string;
  date: DateKey;
  studentId: string;
};

/**
 * Registra a presença de um aluno fixo. Voltar para `scheduled` apaga o
 * registro, já que "agendado" é o estado padrão.
 */
export const setAttendance = (
  bookings: Booking[],
  target: AttendanceTarget,
  status: BookingStatus,
  newId: string,
): Booking[] => {
  const index = bookings.findIndex(
    (b) =>
      b.kind === "regular" &&
      b.slotId === target.slotId &&
      b.date === target.date &&
      b.studentId === target.studentId,
  );
  if (status === "scheduled") {
    return index < 0 ? bookings : bookings.filter((_, i) => i !== index);
  }
  if (index >= 0) {
    return bookings.map((b, i) => (i === index ? { ...b, status } : b));
  }
  return [
    ...bookings,
    {
      id: newId,
      slotId: target.slotId,
      date: target.date,
      kind: "regular",
      status,
      studentId: target.studentId,
      guestName: null,
    },
  ];
};

/** Por que uma aula fixa desmarcada não pode voltar: sem vaga ou sem o crédito. */
export type ReactivationBlock = "full" | "credit";

/**
 * Desfazer o "Desmarcou" de um aluno fixo devolve a ele a vaga e gasta o crédito
 * que aquela aula gerou. Recusa quando a vaga já foi ocupada (por uma reposição
 * ou um encaixe) ou quando o crédito já foi usado numa reposição. O servidor
 * confere o mesmo (`exceedsCapacity`).
 */
export const reactivationBlock = (
  session: Session,
  studentId: string,
  bookings: Booking[],
  status: BookingStatus,
): ReactivationBlock | null => {
  if (status === "cancelled") return null;
  const current = session.attendees.find((a) => a.kind === "regular" && a.student?.id === studentId);
  if (current?.status !== "cancelled") return null;
  if (session.vacancies === 0) return "full";
  if (creditTotal(studentId, bookings) < 1) return "credit";
  return null;
};

/** Só dá para encaixar alguém em dia sem bloqueio e com vaga livre. */
export const canAddToSession = (session: Session): boolean =>
  session.blockedBy === null && session.vacancies > 0;

/** Alunos ativos com crédito que ainda não têm lugar nesta sessão. */
export const eligibleForMakeup = (
  session: Session,
  students: Student[],
  bookings: Booking[],
): { student: Student; credits: number }[] => {
  const present = new Set(session.attendees.map((a) => a.student?.id));
  return students
    .filter((s) => s.active && !present.has(s.id))
    .map((student) => ({ student, credits: creditBalance(student.id, bookings) }))
    .filter((entry) => entry.credits > 0);
};

type SessionTarget = { slotId: string; date: DateKey };

/** Marca uma reposição. Ignora se o aluno já tem registro naquela sessão. */
export const addMakeup = (
  bookings: Booking[],
  target: SessionTarget & { studentId: string },
  newId: string,
): Booking[] => {
  const duplicated = bookings.some(
    (b) =>
      b.slotId === target.slotId &&
      b.date === target.date &&
      b.studentId === target.studentId,
  );
  if (duplicated) return bookings;
  return [
    ...bookings,
    {
      id: newId,
      slotId: target.slotId,
      date: target.date,
      kind: "makeup",
      status: "scheduled",
      studentId: target.studentId,
      guestName: null,
    },
  ];
};

export const addTrial = (
  bookings: Booking[],
  target: SessionTarget & { guestName: string },
  newId: string,
): Booking[] => [
  ...bookings,
  {
    id: newId,
    slotId: target.slotId,
    date: target.date,
    kind: "trial",
    status: "scheduled",
    studentId: null,
    guestName: target.guestName.trim(),
  },
];

/** Muda o status de um registro (reposição ou experimental). */
export const setBookingStatus = (
  bookings: Booking[],
  bookingId: string,
  status: BookingStatus,
): Booking[] =>
  bookings.map((b) => (b.id === bookingId ? { ...b, status } : b));

/** Apaga um registro; apagar uma reposição devolve o crédito. */
export const removeBooking = (
  bookings: Booking[],
  bookingId: string,
): Booking[] => bookings.filter((b) => b.id !== bookingId);

export const validateGuestName = (name: string): string | null =>
  name.trim() ? null : "Informe o nome de quem vem.";

export const removeBookingsOfStudent = (
  bookings: Booking[],
  studentId: string,
): Booking[] => bookings.filter((b) => b.studentId !== studentId);

/**
 * A sessão ainda não aconteceu. Hoje conta como passado se já tem presença,
 * falta ou desmarcação registrada.
 */
export const isUpcoming = (booking: Pick<Booking, "date" | "status">, today: DateKey): boolean =>
  booking.date > today || (booking.date === today && booking.status === "scheduled");

/** Aula fixa desmarcada: vale um crédito de reposição. */
const isCancelledRegular = (b: Booking): boolean => b.kind === "regular" && b.status === "cancelled";

/**
 * Apaga os registros de `isGone`, menos a aula desmarcada cujo crédito já foi
 * usado numa reposição que fica: sem ela, o aluno teria mais reposições que créditos.
 */
const removeUnlessCreditUsed = (bookings: Booking[], isGone: (b: Booking) => boolean): Booking[] => {
  const removed = new Set(bookings.filter(isGone));
  const kept = bookings.filter((b) => !removed.has(b));
  const cancelled = [...removed]
    .filter(isCancelledRegular)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const booking of cancelled) {
    if (!booking.studentId || creditTotal(booking.studentId, kept) >= 0) continue;
    removed.delete(booking);
    kept.push(booking);
  }
  return bookings.filter((b) => !removed.has(b));
};

/**
 * Ao excluir um horário, apaga só as sessões que ainda não aconteceram. O que
 * já passou fica como histórico e continua valendo no saldo de reposições:
 * aula desmarcada segue gerando crédito e reposição feita segue consumindo.
 * Uma reposição futura apagada devolve o crédito.
 */
export const removeUpcomingBookingsOfSlot = (bookings: Booking[], slotId: string, today: DateKey): Booking[] =>
  removeUnlessCreditUsed(bookings, (b) => b.slotId === slotId && isUpcoming(b, today));

/**
 * O aluno deixou estes horários fixos: a aula futura que ele tinha desmarcado
 * neles não existe mais, e o crédito dela sai junto.
 */
export const removeBookingsOfSlotsLeft = (
  bookings: Booking[],
  studentId: string,
  slotIds: string[],
  today: DateKey,
): Booking[] =>
  removeUnlessCreditUsed(
    bookings,
    (b) => b.studentId === studentId && isCancelledRegular(b) && slotIds.includes(b.slotId) && isUpcoming(b, today),
  );

type Period = Pick<BlockedPeriod, "startDate" | "endDate">;

const upcomingIn = (period: Period, bookings: Booking[], today: DateKey): Booking[] =>
  bookings.filter((b) => period.startDate <= b.date && b.date <= period.endDate && isUpcoming(b, today));

/**
 * As reposições do período que ainda não aconteceram: bloquear as datas as apaga,
 * e apagar uma reposição devolve o crédito.
 */
export const upcomingMakeupsIn = (period: Period, bookings: Booking[], today: DateKey): Booking[] =>
  upcomingIn(period, bookings, today).filter((b) => b.kind === "makeup");

/**
 * As visitas de quem não tem ficha (experimental, avulso) ainda marcadas no período.
 * O bloqueio só as esconde: é preciso avisar a pessoa.
 */
export const upcomingTrialsIn = (period: Period, bookings: Booking[], today: DateKey): Booking[] =>
  upcomingIn(period, bookings, today).filter((b) => b.kind === "trial" && b.status !== "cancelled");

/** As reposições e as visitas de quem não tem ficha ainda por vir neste horário: excluí-lo as apaga. */
export const upcomingVisitsOfSlot = (slotId: string, bookings: Booking[], today: DateKey): Booking[] =>
  bookings
    .filter((b) => b.slotId === slotId && b.kind !== "regular" && b.status !== "cancelled" && isUpcoming(b, today))
    .sort((a, b) => a.date.localeCompare(b.date));

/** "Caio em 05/01/2027, Rui em 12/01/2027", para avisar cada pessoa. */
export const whoAndWhen = (
  visits: Pick<Booking, "studentId" | "guestName" | "date">[],
  students: Pick<Student, "id" | "name">[],
  unknown: string,
): string =>
  visits
    .map((v) => `${v.guestName ?? students.find((s) => s.id === v.studentId)?.name ?? unknown} em ${formatDateBr(v.date)}`)
    .join(", ");

/**
 * Ao bloquear datas, apaga as reposições marcadas nelas (o crédito volta) e as aulas
 * que alguém já tinha desmarcado (o crédito sai): em dia bloqueado ninguém fica com
 * crédito, seja qual for a ordem.
 */
export const removeBookingsOfBlockedPeriod = (bookings: Booking[], period: Period, today: DateKey): Booking[] => {
  const gone = new Set(
    upcomingIn(period, bookings, today).filter((b) => b.kind === "makeup" || isCancelledRegular(b)),
  );
  return removeUnlessCreditUsed(bookings, (b) => gone.has(b));
};

/** Devolve a mensagem de erro, ou `null` se o período pode ser bloqueado. */
export const validateBlockedPeriod = (
  startDate: string,
  endDate: string,
): string | null => {
  if (!isValidDateKey(startDate) || !isValidDateKey(endDate))
    return "Informe a data inicial e a final.";
  if (endDate < startDate)
    return "A data final não pode ser antes da inicial.";
  return null;
};

export const sortBlockedPeriods = (periods: BlockedPeriod[]): BlockedPeriod[] =>
  [...periods].sort((a, b) => a.startDate.localeCompare(b.startDate));
