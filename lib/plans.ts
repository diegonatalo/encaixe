import { hasCents, LIMITS } from "@/lib/limits";
import type { MonthlyFee, Plan, Student } from "@/types/pilates";

export type PlanDraft = Pick<Plan, "name" | "weeklyClasses" | "amount" | "club">;

/** Quantos atendimentos por mês um clube pode incluir. */
export const CLUB_VISITS = { min: 1, max: 31 } as const;

/** Erro de um valor acima do teto, no plano e no valor combinado da ficha. */
export const AMOUNT_TOO_HIGH = `O valor da mensalidade passou de R$ ${LIMITS.amount.toLocaleString("pt-BR")}.`;

/** Erro de um valor com fração de centavo, no plano e no valor combinado da ficha. */
export const AMOUNT_DECIMALS = "Informe um valor de mensalidade com até duas casas.";

/**
 * Confere os campos do plano, sem comparar com os outros planos. Um valor que
 * já estava salvo assim (`saved`) continua aceito enquanto não muda.
 */
export const validatePlanFields = (draft: PlanDraft, saved?: PlanDraft): string | null => {
  const kept = (key: keyof PlanDraft) => saved !== undefined && saved[key] === draft[key];
  if (!kept("name") && !draft.name.trim()) return "Informe o nome do plano.";
  if (
    !kept("weeklyClasses") &&
    (!Number.isInteger(draft.weeklyClasses) ||
      draft.weeklyClasses < 1 ||
      draft.weeklyClasses > 7)
  )
    return "A frequência deve ficar entre 1 e 7 vezes por semana.";
  if (!kept("amount") && (!Number.isFinite(draft.amount) || draft.amount <= 0))
    return "Informe um valor de mensalidade maior que zero.";
  if (!kept("amount") && draft.amount > LIMITS.amount) return AMOUNT_TOO_HIGH;
  if (!kept("amount") && !hasCents(draft.amount)) return AMOUNT_DECIMALS;
  if (draft.club) {
    const { serviceId, visits } = draft.club;
    if (!serviceId) return "Escolha o serviço do clube.";
    if (!Number.isInteger(visits) || visits < CLUB_VISITS.min || visits > CLUB_VISITS.max)
      return `Os atendimentos por mês devem ficar entre ${CLUB_VISITS.min} e ${CLUB_VISITS.max}.`;
  }
  return null;
};

/** Devolve a mensagem de erro, ou `null` se o plano pode ser salvo. */
export const validatePlan = (
  draft: PlanDraft,
  plans: Plan[],
  editingId: string | null = null,
): string | null => {
  const name = draft.name.trim();
  if (!name) return "Informe o nome do plano.";
  const saved = plans.find((p) => p.id === editingId);
  // um nome repetido que já estava salvo não impede de mudar o resto
  const duplicated = saved?.name.trim() !== name && plans.some(
    (p) =>
      p.id !== editingId &&
      p.name.trim().toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"),
  );
  if (duplicated) return "Já existe um plano com esse nome.";
  return validatePlanFields(draft, saved);
};

/** Do plano com menos aulas para o com mais; empate pelo valor. */
export const sortPlans = (plans: Plan[]): Plan[] =>
  [...plans].sort(
    (a, b) => a.weeklyClasses - b.weeklyClasses || a.amount - b.amount,
  );

export const findPlan = (
  planId: string | null,
  plans: Plan[],
): Plan | null => plans.find((p) => p.id === planId) ?? null;

/** Valor cobrado do aluno hoje, ou `null` se não há como saber. */
export const feeAmount = (fee: MonthlyFee, plans: Plan[]): number | null =>
  fee.customAmount ?? findPlan(fee.planId, plans)?.amount ?? null;

/** Alunos que usam o plano, ativos ou não. */
export const studentsOnPlan = (planId: string, students: Student[]): Student[] =>
  students.filter((s) => s.monthlyFee?.planId === planId);

/**
 * Quantos horários fixos o aluno tem além do que o plano permite
 * (0 quando está dentro do plano ou não tem plano).
 */
export const slotsOverPlan = (student: Student, plans: Plan[]): number => {
  const plan = findPlan(student.monthlyFee?.planId ?? null, plans);
  if (!plan) return 0;
  return Math.max(0, student.slotIds.length - plan.weeklyClasses);
};

/** Por exemplo `2x por semana`. */
export const formatWeeklyClasses = (count: number): string =>
  `${count}x por semana`;
