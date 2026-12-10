"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  BUTTON_DANGER,
  BUTTON_SECONDARY,
} from "@/components/form-styles";
import { WEEKDAY_LABELS } from "@/lib/slots";
import type { ClassSlot } from "@/types/pilates";
import { useBusiness } from "@/hooks/use-studio";
import { countOf } from "@/lib/business";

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
  const business = useBusiness();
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

  return (
    <div
      className="flex flex-col gap-2"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        cancel();
      }}
    >
      <p className="text-sm">
        {enrolled > 0
          ? `Remover o horário e desvincular ${countOf(enrolled, business.client)}?`
          : "Remover este horário?"}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          ref={confirmRef}
          type="button"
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
