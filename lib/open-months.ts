import { isValidDateKey } from "@/lib/dates";
import { exitOf } from "@/lib/pauses";
import { addMonths, billingDueDate, formatCurrency, formatMonth, monthOf } from "@/lib/payments";
import { feeAmount, studentsOnPlan } from "@/lib/plans";
import { listText } from "@/lib/text";
import type { DateKey, MonthKey, MonthlyPayment, Plan, Student } from "@/types/pilates";

/*
 * O que uma mudança de preço, vencimento ou mensalidade faz com os meses ainda sem pagamento.
 * O valor em aberto é sempre o de hoje (veja `summarizeMonth`), então a mudança vale também
 * para eles: a tela diz quais, antes de salvar.
 */

/** Um mês cobrado e ainda não pago, até o mês atual. */
export type OpenMonth = { month: MonthKey; amount: number };

const PEOPLE_SHOWN = 5;

const paidKeys = (payments: MonthlyPayment[]): ReadonlySet<string> =>
  new Set(payments.filter((p) => p.paid).map((p) => `${p.studentId}|${p.month}`));

const openMonths = (student: Student, plans: Plan[], paid: ReadonlySet<string>, today: DateKey): OpenMonth[] => {
  const fee = student.monthlyFee;
  const amount = fee ? feeAmount(fee, plans) : null;
  if (amount === null) return [];
  const months: OpenMonth[] = [];
  const first = monthOf(student.startedAt);
  for (let month = monthOf(today); month >= first; month = addMonths(month, -1))
    if (!paid.has(`${student.id}|${month}`) && billingDueDate(student, month) !== null) months.unshift({ month, amount });
  return months;
};

const isSameYear = (a: MonthKey, b: MonthKey | undefined) => a.slice(0, 4) === b?.slice(0, 4);
const monthName = (month: MonthKey) => formatMonth(month).split(" ")[0];

/** "janeiro a março e maio de 2026": três ou mais seguidos viram um período, e o ano não se repete. */
export const formatMonths = (months: MonthKey[]): string => {
  const runs: MonthKey[][] = [];
  for (const month of months) {
    const run = runs.at(-1);
    if (run && addMonths(run[run.length - 1], 1) === month) run.push(month);
    else runs.push([month]);
  }
  const spans = runs.flatMap((run) => (run.length > 2 ? [[run[0], run[run.length - 1]]] : run.map((month) => [month])));
  return listText(
    spans.map((span, i) => {
      const last = span[span.length - 1];
      const end = isSameYear(last, spans[i + 1]?.[0]) ? monthName(last) : formatMonth(last);
      if (span.length === 1) return end;
      return `${isSameYear(span[0], last) ? monthName(span[0]) : formatMonth(span[0])} a ${end}`;
    }),
  );
};

const isComplete = ({ monthlyFee: fee, startedAt }: Student, plans: Plan[]) =>
  // o ano sendo digitado passa por 0002, 0020 e 0202
  isValidDateKey(startedAt) &&
  (fee === null ||
    (Number.isFinite(feeAmount(fee, plans) ?? Number.NaN) &&
      Number.isInteger(fee.dueDay) &&
      fee.dueDay >= 1 &&
      fee.dueDay <= 31));

/** A saída ainda sem data, ou com o ano pela metade: salvar assim é recusado. */
const isLeaving = (saved: Student, draft: Student) => {
  const exit = exitOf(draft);
  if (draft.active || (!saved.active && exit === exitOf(saved))) return false;
  return exit === null || !isValidDateKey(exit);
};

/**
 * O que muda nos meses em aberto se a ficha `saved` virar `draft`, ou `null` se nada muda (ou
 * se um campo ainda está pela metade).
 */
export const recordChangeText = (
  saved: Student,
  draft: Student,
  plans: Plan[],
  payments: MonthlyPayment[],
  today: DateKey,
): string | null => {
  if (!isComplete(draft, plans) || isLeaving(saved, draft)) return null;
  const paid = paidKeys(payments);
  const before = openMonths(saved, plans, paid, today);
  const after = openMonths(draft, plans, paid, today);
  const was = new Map(before.map((o) => [o.month, o.amount]));
  const will = new Map(after.map((o) => [o.month, o.amount]));
  const repriced = after.filter((o) => was.has(o.month) && was.get(o.month) !== o.amount);
  const stopped = before.filter((o) => !will.has(o.month));
  const started = after.filter((o) => !was.has(o.month));
  const say = (list: OpenMonth[], one: string, many: string, rest: string) =>
    list.length > 0 ? [`${formatMonths(list.map((o) => o.month))} ${list.length === 1 ? one : many} ${rest}`] : [];
  const parts = [
    ...say(
      repriced,
      "passa",
      "passam",
      `de ${formatCurrency(before[0]?.amount ?? 0)} para ${formatCurrency(after[0]?.amount ?? 0)}`,
    ),
    ...say(stopped, "deixa", "deixam", "de ser cobrado".concat(stopped.length === 1 ? "" : "s")),
    ...say(started, "passa", "passam", "a ser cobrado".concat(started.length === 1 ? "" : "s")),
  ];
  return parts.length > 0 ? `Ao salvar, a mudança altera meses ainda não pagos: ${parts.join("; ")}.` : null;
};

/**
 * Os meses que uma ficha nova já nasce devendo, quando a data de início é de um mês que já
 * passou, ou `null`. Só o mês atual não avisa: é o que se espera de quem começa agora.
 */
export const newRecordText = (draft: Student, plans: Plan[], today: DateKey): string | null => {
  if (!isComplete(draft, plans)) return null;
  const months = openMonths(draft, plans, new Set(), today).map((o) => o.month);
  if (!months.length || months[0] >= monthOf(today)) return null;
  return `Ao salvar, ${formatMonths(months)} ${months.length === 1 ? "passa a ser cobrado" : "passam a ser cobrados"}, pela data de início. Depois de salvar, marque como pagos os que você já recebeu.`;
};

/** De quem são os meses em aberto que o valor novo do plano altera, ou `null` se nenhum. */
export const planChangeText = (
  plan: Plan | undefined,
  amount: number,
  students: Student[],
  plans: Plan[],
  payments: MonthlyPayment[],
  today: DateKey,
): string | null => {
  if (!plan || !Number.isFinite(amount) || amount <= 0 || amount === plan.amount) return null;
  const paid = paidKeys(payments);
  const people = studentsOnPlan(plan.id, students)
    .filter((student) => student.monthlyFee?.customAmount === null)
    .map((student) => ({ name: student.name, months: openMonths(student, plans, paid, today).map((o) => o.month) }))
    .filter(({ months }) => months.length > 0);
  if (people.length === 0) return null;
  return `Ao salvar, passam de ${formatCurrency(plan.amount)} para ${formatCurrency(amount)} os meses ainda não pagos de ${listText(
    people.map(({ name, months }) => `${name} (${formatMonths(months)})`),
    PEOPLE_SHOWN,
  )}.`;
};
