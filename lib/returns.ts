import { diffDays } from "@/lib/dates";
import { formatDays } from "@/lib/services";
import type { Appointment, DateKey, Service, Standing, Student } from "@/types/pilates";

/*
 * Retorno, na agenda por serviço: cada serviço pode ter um prazo para a pessoa voltar, e
 * quem passou dele sem nada marcado aparece no aviso.
 */

export type DueReturn = {
  student: Student;
  serviceName: string;
  /** Dias desde o último atendimento com prazo. */
  days: number;
  /** O prazo do serviço, em dias. */
  returnDays: number;
};

type Data = { students: Student[]; appointments: Appointment[]; standings: Standing[]; services: Service[] };

/**
 * Quem passou do prazo de voltar, de quem passou há menos tempo para quem passou há mais. Vale
 * o atendimento mais recente entre os serviços com prazo. Marcar presença é opcional: o que já
 * passou sem marcação conta como feito, e só a falta não conta.
 */
export const dueReturns = ({ students, appointments, standings, services }: Data, today: DateKey): DueReturn[] => {
  const limits = new Map(services.flatMap((s) => (s.returnDays ? [[s.id, s.returnDays] as const] : [])));
  if (limits.size === 0) return [];
  const expected = new Set<string | null>(standings.map((s) => s.studentId));
  const last = new Map<string, Appointment>();
  for (const a of appointments) {
    if (a.status === "scheduled" && a.date >= today) expected.add(a.studentId);
    const came = a.status === "present" || (a.status === "scheduled" && a.date < today);
    const limit = limits.get(a.serviceId);
    if (!came || !limit || !a.studentId) continue;
    const known = last.get(a.studentId);
    // dois no mesmo dia: vale o prazo mais curto
    if (!known || a.date > known.date || (a.date === known.date && limit < limits.get(known.serviceId)!))
      last.set(a.studentId, a);
  }
  return students
    .flatMap((student) => {
      const visit = last.get(student.id);
      if (!student.active || !visit || expected.has(student.id)) return [];
      const returnDays = limits.get(visit.serviceId)!;
      const days = diffDays(visit.date, today);
      return days > returnDays ? [{ student, serviceName: visit.serviceName, days, returnDays }] : [];
    })
    .sort((a, b) => a.days - a.returnDays - (b.days - b.returnDays) || a.student.name.localeCompare(b.student.name, "pt-BR"));
};

/** "24 dias desde o último atendimento (Manutenção). O prazo é de 21 dias." */
export const dueReturnText = ({ serviceName, days, returnDays }: Omit<DueReturn, "student">): string =>
  `${formatDays(days)} desde o último atendimento (${serviceName}). O prazo é de ${formatDays(returnDays)}.`;
