"use client";

import { useStudio } from "@/hooks/use-studio";
import { useStudioToday } from "@/hooks/use-studio-today";
import { planChangeText } from "@/lib/open-months";

type Props = {
  /** O plano em edição, ou `null` num plano novo. */
  planId: string | null;
  /** O valor como está digitado. */
  amount: string;
};

/** Avisa, antes de salvar, quais meses ainda não pagos mudam com o valor novo do plano. */
export const PlanChange = ({ planId, amount }: Props) => {
  const { plans, students, payments, settings } = useStudio();
  const today = useStudioToday(settings.timeZone);
  const text =
    today && planId
      ? planChangeText(plans.find((p) => p.id === planId), Number(amount), students, plans, payments, today)
      : null;
  return (
    <p
      role="status"
      className={text ? "rounded-lg bg-warn-soft px-3 py-2 text-sm wrap-anywhere text-warn-soft-fg" : "sr-only"}
    >
      {text ?? ""}
    </p>
  );
};
