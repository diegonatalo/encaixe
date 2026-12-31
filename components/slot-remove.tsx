"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  BUTTON_DANGER,
  BUTTON_SECONDARY,
} from "@/components/form-styles";
import { WEEKDAY_LABELS } from "@/lib/slots";
import type { ClassSlot } from "@/types/pilates";
import { useStudio } from "@/hooks/use-studio";
import { countOf } from "@/lib/business";
import { todayKey } from "@/lib/dates";
import { upcomingVisitsOfSlot, whoAndWhen } from "@/lib/schedule";

type Props = {
  slot: ClassSlot;
  /** Alunos fixos que perdem o horário ao remover. */
  enrolled: number;
  onRemove: (slotId: string) => void;
};

/**
 * Botão "Remover" que pede confirmação antes. Ao abrir a pergunta, o foco vai para
 * "Confirmar remoção"; ao cancelar (ou Esc), volta para "Remover". Depois de remover,
 * quem chamou decide para onde o foco vai.
 */
export const SlotRemove = ({ slot, enrolled, onRemove }: Props) => {
  const id = useId();
  const { business, bookings, students, settings } = useStudio();
  const [confirming, setConfirming] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const ask = () => {
    flushSync(() => setConfirming(true));
    confirmRef.current?.focus();
  };

  const cancel = () => {
    flushSync(() => setConfirming(false));
    triggerRef.current?.focus();
  };

  if (!confirming) {
    return (
      <button
        ref={triggerRef}
        type="button"
        className={BUTTON_SECONDARY}
        onClick={ask}
      >
        Remover{" "}
        <span className="sr-only">
          horário de {WEEKDAY_LABELS[slot.weekday]} às {slot.startTime}
        </span>
      </button>
    );
  }

  const visits = upcomingVisitsOfSlot(slot.id, bookings, todayKey(settings.timeZone));
  const makeups = visits.filter((b) => b.kind === "makeup");
  const trials = visits.filter((b) => b.kind === "trial");

  return (
    <div
      className="flex min-w-0 flex-col gap-2"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        cancel();
      }}
    >
      <div id={`${id}-question`} className="flex flex-col gap-2 text-sm wrap-anywhere">
        <p>
          {enrolled > 0
            ? `Remover o horário e desvincular ${countOf(enrolled, business.client)}?`
            : "Remover este horário?"}
        </p>
        {visits.length > 0 ? (
          <p className="rounded-lg bg-warn-soft px-3 py-2 text-warn-soft-fg">
            Estas marcações também saem da agenda. Avise cada pessoa antes.
            {makeups.length > 0
              ? ` Reposição, com o crédito de volta: ${whoAndWhen(makeups, students, business.client.One)}.`
              : ""}
            {trials.length > 0
              ? ` ${business.oneOff.label} a remarcar: ${whoAndWhen(trials, students, business.client.One)}.`
              : ""}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          ref={confirmRef}
          type="button"
          aria-describedby={`${id}-question`}
          className={BUTTON_DANGER}
          onClick={() => onRemove(slot.id)}
        >
          Confirmar remoção
        </button>
        <button
          type="button"
          className={BUTTON_SECONDARY}
          onClick={cancel}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
};
