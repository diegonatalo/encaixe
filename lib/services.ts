import { LIMITS } from "@/lib/limits";
import { formatCurrency } from "@/lib/payments";
import type { Service } from "@/types/pilates";

export type ServiceDraft = Pick<Service, "name" | "minutes" | "price">;

/** Duração de um serviço, em minutos: de um retoque a um dia de trabalho. */
export const SERVICE_MINUTES = { min: 5, max: 600 } as const;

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
  return null;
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

/** Por exemplo `40 min · R$ 50,00`. */
export const formatService = ({ minutes, price }: Pick<Service, "minutes" | "price">): string =>
  `${minutes} min · ${formatCurrency(price)}`;
