import { isValidDateKey } from "@/lib/dates";
import { LIMITS } from "@/lib/limits";
import { feeAmount, findPlan } from "@/lib/plans";
import { formatCurrency, monthOf } from "@/lib/payments";
import type {
  Appointment,
  ClubPlan,
  DateKey,
  MonthKey,
  MonthlyPayment,
  PaymentMethod,
  Plan,
  Student,
  VisitPayment,
} from "@/types/pilates";

/*
 * Caixa da agenda por serviço: o que cada atendimento rendeu e a comissão de quem atendeu.
 *
 * O dinheiro do clube entra na mensalidade. O atendimento pago com o clube não soma de novo
 * no recebido, mas tem valor para a comissão: a mensalidade dividida pelos atendimentos dela.
 */

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: "Pix",
  card: "Cartão",
  cash: "Dinheiro",
  club: "Clube",
};

const METHOD_PHRASES: Record<Exclude<PaymentMethod, "club">, string> = {
  pix: "em Pix",
  card: "no cartão",
  cash: "em dinheiro",
};

const cents = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const sum = (values: number[]) => cents(values.reduce((total, value) => total + value, 0));

/** Confere um recebimento. É o que o servidor também exige. */
export const validateVisitPayment = (
  payment: VisitPayment,
  visit: Pick<Appointment, "studentId" | "status">,
): string | null => {
  if (!Number.isFinite(payment.amount) || payment.amount < 0) return "Informe o valor recebido, ou 0 se foi cortesia.";
  if (payment.amount > LIMITS.amount) return `O valor recebido passou de R$ ${LIMITS.amount.toLocaleString("pt-BR")}.`;
  if (!isValidDateKey(payment.paidAt)) return "Informe a data do recebimento.";
  if (!isValidCommission(payment.commission)) return "A comissão deve ficar entre 0 e 100%, com até duas casas.";
  if (payment.method === "club" && visit.studentId === null) return "Só quem tem ficha usa o clube.";
  if (visit.status === "cancelled") return "Um atendimento desmarcado não tem recebimento.";
  return null;
};

/** De 0 a 100, com até duas casas, como no banco. */
export const isValidCommission = (value: number): boolean =>
  Number.isFinite(value) && value >= 0 && value <= 100 && Number(value.toFixed(2)) === value;

/** "R$ 50,00 em Pix", "Clube". */
export const formatVisitPayment = ({ method, amount }: VisitPayment): string =>
  method === "club" ? METHOD_LABELS.club : `${formatCurrency(amount)} ${METHOD_PHRASES[method]}`;

export const commissionOf = ({ amount, commission }: VisitPayment): number => cents((amount * commission) / 100);

/* ---------- Clube ---------- */

export type Club = { plan: Plan; club: ClubPlan; used: number; left: number; value: number };

/**
 * O clube de alguém no mês, com quantos atendimentos já usou, ou `null` se o plano dele não
 * é de clube. `exceptId`: o atendimento aberto, que não conta contra ele mesmo.
 */
export const clubOf = (
  student: Pick<Student, "id" | "monthlyFee"> | null,
  plans: Plan[],
  month: MonthKey,
  appointments: Appointment[],
  exceptId?: string,
): Club | null => {
  const fee = student?.monthlyFee;
  const plan = findPlan(fee?.planId ?? null, plans);
  if (!student || !fee || !plan?.club) return null;
  const used = appointments.filter(
    (a) =>
      a.studentId === student.id && a.id !== exceptId && a.payment?.method === "club" && monthOf(a.date) === month,
  ).length;
  return {
    plan,
    club: plan.club,
    used,
    left: Math.max(0, plan.club.visits - used),
    value: cents((feeAmount(fee, plans) ?? plan.amount) / plan.club.visits),
  };
};

/* ---------- Caixa ---------- */

export type PaidVisit = Appointment & { payment: VisitPayment };

export type CommissionLine = { professionalId: string; visits: number; base: number; commission: number };

export type CashSummary = {
  /** Atendimentos recebidos no período, por data e hora. */
  visits: PaidVisit[];
  /** Mensalidades recebidas no período. */
  monthly: MonthlyPayment[];
  received: number;
  byMethod: { method: Exclude<PaymentMethod, "club">; amount: number }[];
  monthlyTotal: number;
  commissions: CommissionLine[];
  /** Quem veio no período e ainda não pagou. */
  unpaid: Appointment[];
};

type Period = { start: DateKey; end: DateKey };

const byTime = (a: Appointment, b: Appointment) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start);

const isPaid = (a: Appointment): a is PaidVisit => a.payment != null;

/** O caixa de um período, pela data em que o dinheiro entrou. */
export const cashOf = (
  { start, end }: Period,
  appointments: Appointment[],
  payments: MonthlyPayment[],
): CashSummary => {
  const inside = (date: DateKey | null) => date !== null && start <= date && date <= end;
  const visits = appointments.filter(isPaid).filter((a) => inside(a.payment.paidAt)).sort(byTime);
  const monthly = payments.filter((p) => p.paid && inside(p.paidAt));
  const byMethod = (["pix", "card", "cash"] as const)
    .map((method) => ({
      method,
      amount: sum(visits.filter((a) => a.payment.method === method).map((a) => a.payment.amount)),
    }))
    .filter(({ amount }) => amount > 0);
  const monthlyTotal = sum(monthly.map((p) => p.amount));
  const commissions = [...new Set(visits.map((a) => a.professionalId))].map((professionalId) => {
    const own = visits.filter((a) => a.professionalId === professionalId);
    return {
      professionalId,
      visits: own.length,
      base: sum(own.map((a) => a.payment.amount)),
      commission: sum(own.map((a) => commissionOf(a.payment))),
    };
  });
  return {
    visits,
    monthly,
    received: sum([...byMethod.map((m) => m.amount), monthlyTotal]),
    byMethod,
    monthlyTotal,
    commissions,
    unpaid: appointments.filter((a) => a.status === "present" && !isPaid(a) && inside(a.date)).sort(byTime),
  };
};

/** "R$ 170,00 em Pix · R$ 50,00 no cartão · R$ 160,00 em mensalidades". */
export const formatBreakdown = ({ byMethod, monthlyTotal }: CashSummary): string =>
  [
    ...byMethod.map(({ method, amount }) => `${formatCurrency(amount)} ${METHOD_PHRASES[method]}`),
    ...(monthlyTotal > 0 ? [`${formatCurrency(monthlyTotal)} em mensalidades`] : []),
  ].join(" · ");

export type DayTotal = { date: DateKey; visits: number; received: number };

/** O recebido de cada dia do período, do mais recente ao mais antigo. */
export const cashByDay = ({ visits, monthly }: CashSummary): DayTotal[] => {
  const days = new Map<DateKey, DayTotal>();
  const add = (date: DateKey, count: number, amount: number) => {
    const day = days.get(date) ?? { date, visits: 0, received: 0 };
    days.set(date, { date, visits: day.visits + count, received: cents(day.received + amount) });
  };
  for (const { payment } of visits) add(payment.paidAt, 1, payment.method === "club" ? 0 : payment.amount);
  for (const { paidAt, amount } of monthly) if (paidAt) add(paidAt, 0, amount);
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
};
