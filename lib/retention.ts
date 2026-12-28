import { addDays } from "@/lib/dates";
import { exitOf } from "@/lib/pauses";
import type { Booking, DateKey, MonthlyPayment, Student } from "@/types/pilates";

/*
 * Retenção dos dados de clientes (LGPD, art. 15 e 16). A ficha é do profissional, que
 * decide quando apagar: o app só avisa sobre quem saiu há muito tempo. O nome de quem
 * veio uma vez (aula experimental, avulso) não tem ficha e some sozinho depois de um prazo.
 */

/** Depois de quantos meses sem registro um cliente inativo aparece no aviso para apagar a ficha. */
export const INACTIVE_MONTHS = 12;
/** Por quantos dias o nome de quem veio uma vez (experimental, avulso) fica na agenda. */
export const GUEST_NAME_DAYS = 90;
/** O que fica no lugar do nome depois do prazo. */
export const ANONYMOUS_GUEST = "Anônimo";

/** A data mais antiga em que um nome de experimental ainda fica guardado. */
export const guestNameCutoff = (today: DateKey): DateKey => addDays(today, -GUEST_NAME_DAYS);

const latest = (dates: DateKey[]): DateKey | null => dates.reduce<DateKey | null>((a, b) => (a && a > b ? a : b), null);

/** Uma presença da grade ou um atendimento da agenda por serviço. */
export type Visit = Pick<Booking, "studentId" | "status" | "date">;

/** A última presença marcada, ou `null`: marcar presença é opcional, então o app pode não saber. */
export const lastVisitOf = (student: Pick<Student, "id">, bookings: Visit[]): DateKey | null =>
  latest(bookings.filter((b) => b.studentId === student.id && b.status === "present").map((b) => b.date));

const lastPaymentOf = (student: Pick<Student, "id">, payments: MonthlyPayment[]): DateKey | null =>
  latest(payments.filter((p) => p.studentId === student.id && p.paid).map((p) => p.paidAt ?? `${p.month}-01`));

/** `YYYY-MM-DD` de `months` meses antes (um dia que não existe no mês vira o último dia dele). */
const monthsBefore = (key: DateKey, months: number): DateKey => {
  const [year, month, day] = key.split("-").map(Number);
  const total = year * 12 + (month - 1) - months;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
};

export type InactiveStudent = { student: Student; lastVisit: DateKey | null };

/**
 * Clientes marcados como inativos sem presença, pagamento, início nem saída nos últimos
 * `INACTIVE_MONTHS` meses, do registro mais antigo para o mais recente.
 */
export const inactiveStudents = (
  students: Student[],
  bookings: Visit[],
  payments: MonthlyPayment[],
  today: DateKey,
): InactiveStudent[] => {
  const limit = monthsBefore(today, INACTIVE_MONTHS);
  return students
    .filter((student) => !student.active)
    .map((student) => {
      const lastVisit = lastVisitOf(student, bookings);
      const lastRecord =
        latest([student.startedAt, exitOf(student) ?? "", lastVisit ?? "", lastPaymentOf(student, payments) ?? ""]) ?? "";
      return { student, lastVisit, lastRecord };
    })
    .filter(({ lastRecord }) => lastRecord < limit)
    .sort((a, b) => a.lastRecord.localeCompare(b.lastRecord))
    .map(({ student, lastVisit }) => ({ student, lastVisit }));
};
