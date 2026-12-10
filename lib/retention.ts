import { addDays } from "@/lib/dates";
import type { Booking, DateKey, Student } from "@/types/pilates";

/*
 * Retenção dos dados de clientes (LGPD, art. 15 e 16). A ficha é do profissional, que
 * decide quando apagar: o app só avisa sobre quem saiu há muito tempo. O nome de quem
 * veio uma vez (aula experimental, avulso) não tem ficha e some sozinho depois de um prazo.
 */

/** Depois de quantos meses sem vir um cliente inativo aparece no aviso para apagar a ficha. */
export const INACTIVE_MONTHS = 12;
/** Por quantos dias o nome de quem veio uma vez (experimental, avulso) fica na agenda. */
export const GUEST_NAME_DAYS = 90;
/** O que fica no lugar do nome depois do prazo. */
export const ANONYMOUS_GUEST = "Anônimo";

/** A data mais antiga em que um nome de experimental ainda fica guardado. */
export const guestNameCutoff = (today: DateKey): DateKey => addDays(today, -GUEST_NAME_DAYS);

/** A última vez que o cliente veio (presença marcada), ou a data de início se nunca veio. */
export const lastVisitOf = (student: Pick<Student, "id" | "startedAt">, bookings: Booking[]): DateKey =>
  bookings.reduce(
    (last, b) => (b.studentId === student.id && b.status === "present" && b.date > last ? b.date : last),
    student.startedAt,
  );

/** `YYYY-MM-DD` de `months` meses antes (um dia que não existe no mês vira o último dia dele). */
const monthsBefore = (key: DateKey, months: number): DateKey => {
  const [year, month, day] = key.split("-").map(Number);
  const total = year * 12 + (month - 1) - months;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
};

export type InactiveStudent = { student: Student; lastVisit: DateKey };

/**
 * Clientes marcados como inativos que não vêm há mais de `INACTIVE_MONTHS` meses,
 * do que saiu há mais tempo para o mais recente.
 */
export const inactiveStudents = (students: Student[], bookings: Booking[], today: DateKey): InactiveStudent[] => {
  const limit = monthsBefore(today, INACTIVE_MONTHS);
  return students
    .filter((student) => !student.active)
    .map((student) => ({ student, lastVisit: lastVisitOf(student, bookings) }))
    .filter(({ lastVisit }) => lastVisit < limit)
    .sort((a, b) => a.lastVisit.localeCompare(b.lastVisit));
};
