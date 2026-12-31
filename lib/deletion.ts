import { countOf, type BusinessConfig } from "@/lib/business";
import { formatCurrency } from "@/lib/payments";
import { listText } from "@/lib/text";
import type { Appointment, Booking, MonthlyPayment } from "@/types/pilates";

type Records = { payments: MonthlyPayment[]; bookings: Booking[]; appointments: Appointment[] };

const total = (amounts: number[]) => formatCurrency(amounts.reduce((sum, amount) => sum + amount, 0));

/** O que sai junto com uma ficha excluída, com números, para a pergunta de confirmação. */
export const deletionText = (
  studentId: string,
  { payments, bookings, appointments }: Records,
  business: Pick<BusinessConfig, "session">,
): string => {
  const months = payments.filter((p) => p.studentId === studentId && p.paid);
  const visits = [...bookings, ...appointments].filter((v) => v.studentId === studentId && v.status !== "cancelled");
  // o atendimento do clube já foi recebido na mensalidade
  const received = appointments.flatMap((a) =>
    a.studentId === studentId && a.payment && a.payment.method !== "club" ? [a.payment.amount] : [],
  );
  const gone = [
    ...(months.length > 0
      ? [`${months.length} ${months.length === 1 ? "mensalidade paga" : "mensalidades pagas"} (${total(months.map((p) => p.amount))})`]
      : []),
    ...(visits.length > 0
      ? [`${countOf(visits.length, business.session)}${received.length > 0 ? ` (${total(received)} recebidos)` : ""}`]
      : []),
  ];
  if (gone.length === 0) return "A ficha é apagada, e não dá para desfazer.";
  const cash = months.length + received.length > 0 ? " O total recebido nos meses passados diminui." : "";
  return `Com a ficha, também ${months.length + visits.length === 1 ? "é apagado" : "são apagados"}: ${listText(gone)}.${cash} Não dá para desfazer.`;
};
