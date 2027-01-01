import { isValidDateKey } from "@/lib/dates";
import { hasCents, LIMITS } from "@/lib/limits";
import { activePeriods } from "@/lib/pauses";
import { feeAmount } from "@/lib/plans";
import type {
  DateKey,
  MonthKey,
  MonthlyPayment,
  Plan,
  Student,
} from "@/types/pilates";

const MONTH_NAMES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export type PaymentStatus = "not-billed" | "paid" | "pending" | "overdue";

export const findPayment = (
  payments: MonthlyPayment[],
  studentId: string,
  month: MonthKey,
): MonthlyPayment | null =>
  payments.find(
    (p) => p.studentId === studentId && p.month === month && p.paid,
  ) ?? null;

export const monthOf = (date: DateKey): MonthKey => date.slice(0, 7);

export const addMonths = (month: MonthKey, delta: number): MonthKey => {
  const [year, number] = month.split("-").map(Number);
  const index = year * 12 + (number - 1) + delta;
  const newYear = Math.floor(index / 12);
  return `${newYear}-${String((index % 12) + 1).padStart(2, "0")}`;
};

/** Por exemplo `novembro de 2026`. */
export const formatMonth = (month: MonthKey): string => {
  const [year, number] = month.split("-").map(Number);
  return `${MONTH_NAMES[number - 1]} de ${year}`;
};

export const formatCurrency = (value: number): string =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    value,
  );

/** Vencimento no mês; dia 31 em mês curto cai no último dia. */
export const dueDateOf = (month: MonthKey, dueDay: number): DateKey => {
  const [year, number] = month.split("-").map(Number);
  const lastDay = new Date(year, number, 0).getDate();
  return `${month}-${String(Math.min(dueDay, lastDay)).padStart(2, "0")}`;
};

/**
 * O vencimento da mensalidade daquele mês, ou `null` se ele não é cobrado. Cobra-se quem tem
 * mensalidade e estava ativo no dia do vencimento: a dívida de antes da saída continua, e os
 * meses parados ficam de fora. Quem começa ou volta depois do dia de vencer paga até o fim
 * daquele mês: esse é o vencimento dele, e quem sai antes também não deve aquele mês.
 */
export const billingDueDate = (student: Student, month: MonthKey): DateKey | null => {
  if (!student.monthlyFee) return null;
  const due = dueDateOf(month, student.monthlyFee.dueDay);
  for (const { start, end } of activePeriods(student)) {
    const ownDue = monthOf(start) === month && start > due ? dueDateOf(month, 31) : due;
    if (start <= ownDue && (end === null || ownDue <= end)) return ownDue;
  }
  return null;
};

export const isBilledIn = (student: Student, month: MonthKey): boolean => billingDueDate(student, month) !== null;

export const paymentStatus = (
  student: Student,
  month: MonthKey,
  payments: MonthlyPayment[],
  today: DateKey,
): PaymentStatus => {
  // o que foi pago continua pago, mesmo que a pessoa não seja mais cobrada
  if (findPayment(payments, student.id, month)) return "paid";
  const due = billingDueDate(student, month);
  if (due === null) return "not-billed";
  return today > due ? "overdue" : "pending";
};

export type MonthSummary = {
  /** Quem pagou o mês mais quem ainda é cobrado nele. */
  billed: number;
  paid: number;
  overdue: number;
  /** O que já foi recebido mais a mensalidade atual de quem falta pagar. */
  expected: number;
  /** Soma dos valores gravados nos pagamentos do mês. */
  received: number;
};

/**
 * Todo pagamento gravado no mês conta como recebido, mesmo que a pessoa tenha
 * ficado inativa ou perdido a mensalidade depois.
 */
export const summarizeMonth = (
  students: Student[],
  plans: Plan[],
  month: MonthKey,
  payments: MonthlyPayment[],
  today: DateKey,
): MonthSummary => {
  const paid = payments.filter((p) => p.month === month && p.paid);
  const received = paid.reduce((total, p) => total + p.amount, 0);
  const summary: MonthSummary = {
    billed: paid.length,
    paid: paid.length,
    overdue: 0,
    expected: received,
    received,
  };
  for (const student of students) {
    const status = paymentStatus(student, month, payments, today);
    if (status === "not-billed" || status === "paid" || !student.monthlyFee) continue;
    summary.billed += 1;
    summary.expected += feeAmount(student.monthlyFee, plans) ?? 0;
    if (status === "overdue") summary.overdue += 1;
  }
  return summary;
};

/** Quanto entrou, e quando. */
export type Receipt = { amount: number; paidAt: DateKey };

/** Confere o valor e a data de um recebimento, da mensalidade ou de um atendimento. */
export const validateReceipt = ({ amount, paidAt }: Receipt): string | null => {
  if (!Number.isFinite(amount) || amount < 0) return "Informe o valor recebido, ou 0 se foi cortesia.";
  if (amount > LIMITS.amount) return `O valor recebido passou de R$ ${LIMITS.amount.toLocaleString("pt-BR")}.`;
  if (!hasCents(amount)) return "Informe o valor recebido com até duas casas.";
  return isValidDateKey(paidAt) ? null : "Informe a data do recebimento.";
};

/** O dinheiro que ainda não entrou não vai para o caixa. */
export const FUTURE_RECEIPT = "A data do recebimento não pode ser depois de hoje.";

/** Marcar como pago grava a data e o valor; sem `receipt`, apaga o registro. */
export const setPayment = (
  payments: MonthlyPayment[],
  studentId: string,
  month: MonthKey,
  receipt: Receipt | null,
): MonthlyPayment[] => {
  const others = payments.filter(
    (p) => !(p.studentId === studentId && p.month === month),
  );
  return receipt ? [...others, { studentId, month, paid: true, ...receipt }] : others;
};

export const removePaymentsOfStudent = (
  payments: MonthlyPayment[],
  studentId: string,
): MonthlyPayment[] => payments.filter((p) => p.studentId !== studentId);
