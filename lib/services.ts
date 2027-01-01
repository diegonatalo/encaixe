import { hasCents, LIMITS } from "@/lib/limits";
import { formatCurrency } from "@/lib/payments";
import { formatMinutes } from "@/lib/settings";
import type { Service, ServiceGap } from "@/types/pilates";

export type ServiceDraft = Omit<Service, "id">;

/** Duração de um serviço, em minutos: de um retoque a um dia de trabalho. */
export const SERVICE_MINUTES = { min: 5, max: 600 } as const;

/** Prazo para voltar, em dias: até um ano. */
export const RETURN_DAYS = { min: 1, max: 365 } as const;

/** A pausa fica no meio: sobra serviço antes e depois dela. Vale também para o que foi marcado. */
export const validateGap = (gap: ServiceGap, minutes: number): string | null => {
  const { min } = SERVICE_MINUTES;
  if (!Number.isInteger(gap.after) || gap.after < min) return `A pausa deve começar pelo menos ${min} minutos depois do início.`;
  if (!Number.isInteger(gap.minutes) || gap.minutes < min) return `A pausa deve durar pelo menos ${min} minutos.`;
  if (gap.after + gap.minutes > minutes - min)
    return `A pausa deve durar menos: ela precisa acabar pelo menos ${min} minutos antes do fim do serviço.`;
  return null;
};

/** Confere os campos do serviço, sem comparar com os outros. */
export const validateServiceFields = (draft: ServiceDraft): string | null => {
  if (!draft.name.trim()) return "Informe o nome do serviço.";
  if (
    !Number.isInteger(draft.minutes) ||
    draft.minutes < SERVICE_MINUTES.min ||
    draft.minutes > SERVICE_MINUTES.max
  )
    return `A duração deve ficar entre ${SERVICE_MINUTES.min} e ${SERVICE_MINUTES.max} minutos.`;
  // zero vale: avaliação ou retoque de cortesia
  if (!Number.isFinite(draft.price) || draft.price < 0) return "Informe o preço, ou 0 se for cortesia.";
  if (draft.price > LIMITS.amount) return `O preço passou de R$ ${LIMITS.amount.toLocaleString("pt-BR")}.`;
  if (!hasCents(draft.price)) return "Informe o preço com até duas casas.";
  if (
    draft.returnDays !== undefined &&
    (!Number.isInteger(draft.returnDays) || draft.returnDays < RETURN_DAYS.min || draft.returnDays > RETURN_DAYS.max)
  )
    return `O prazo para voltar deve ficar entre ${RETURN_DAYS.min} e ${RETURN_DAYS.max} dias.`;
  return draft.gap ? validateGap(draft.gap, draft.minutes) : null;
};

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");

/** Devolve a mensagem de erro, ou `null` se o serviço pode ser salvo. */
export const validateService = (
  draft: ServiceDraft,
  services: Service[],
  editingId: string | null = null,
): string | null => {
  const duplicated = services.some((s) => s.id !== editingId && sameName(s.name, draft.name));
  if (duplicated) return "Já existe um serviço com esse nome.";
  return validateServiceFields(draft);
};

export const sortServices = (services: Service[]): Service[] =>
  [...services].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

/** Por exemplo `40 min · R$ 50,00` ou `120 min · R$ 180,00 · pausa de 35 min`. */
export const formatService = ({ minutes, price, gap }: Pick<Service, "minutes" | "price" | "gap">): string =>
  `${minutes} min · ${formatCurrency(price)}${gap ? ` · pausa de ${formatMinutes(gap.minutes)}` : ""}`;

/** "21 dias", "1 dia". */
export const formatDays = (days: number): string => `${days} ${days === 1 ? "dia" : "dias"}`;
