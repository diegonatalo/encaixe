"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { BUTTON_DANGER, BUTTON_SECONDARY } from "@/components/form-styles";
import type { BusinessConfig } from "@/lib/business";
import { countOf } from "@/lib/business";
import { formatDateBr } from "@/lib/dates";
import { INACTIVE_MONTHS, type InactiveStudent } from "@/lib/retention";

type Props = {
  inactive: InactiveStudent[];
  business: BusinessConfig;
  /** O que a exclusão apaga junto, para a pergunta. */
  deletionText: (studentId: string) => string;
  onOpen: (studentId: string) => void;
  onDelete: (studentId: string) => void;
};

/**
 * Aviso dos inativos sem registro há mais de `INACTIVE_MONTHS` meses, com o botão para apagar a ficha.
 * O app não apaga sozinho: guardar ou não é decisão do profissional.
 */
export const InactiveStudents = ({ inactive, business, deletionText, onOpen, onDelete }: Props) => {
  const id = useId();
  const [confirming, setConfirming] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { client } = business;

  /** Botão de uma linha, achado pelo `data-*` (só fora do render). */
  const button = (studentId: string, action: "ask" | "confirm") =>
    listRef.current?.querySelector<HTMLElement>(`[data-${action}="${studentId}"]`);

  const ask = (studentId: string) => {
    flushSync(() => setConfirming(studentId));
    button(studentId, "confirm")?.focus();
  };

  const cancel = () => {
    const studentId = confirming;
    flushSync(() => setConfirming(null));
    if (studentId) button(studentId, "ask")?.focus();
  };

  /** A linha some: o foco vai para a próxima (ou a anterior), ou para o título se a lista acabou. */
  const remove = (studentId: string) => {
    const index = inactive.findIndex((item) => item.student.id === studentId);
    const neighbor = inactive[index + 1] ?? inactive[index - 1];
    flushSync(() => {
      setConfirming(null);
      onDelete(studentId);
    });
    (neighbor ? button(neighbor.student.id, "ask") : headingRef.current)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    cancel();
  };

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-3 rounded-xl bg-warn-soft p-4 text-sm text-warn-soft-fg"
    >
      <h2 ref={headingRef} id={`${id}-title`} tabIndex={-1} className="font-display text-lg font-semibold focus:outline-none">
        {inactive.length === 0
          ? `Nenhum ${client.one} inativo sem registro há mais de ${INACTIVE_MONTHS} meses`
          : `${countOf(inactive.length, client)} inativo${inactive.length === 1 ? "" : "s"} sem registro há mais de ${INACTIVE_MONTHS} meses`}
      </h2>
      {inactive.length > 0 ? (
        <>
          <p>
            A LGPD pede para não guardar dados além do necessário. Se eles não vão voltar, apague a ficha (a
            agenda e os pagamentos saem junto). Se combinou um prazo no termo de consentimento, siga o prazo.
          </p>
          <ul ref={listRef} className="flex flex-col gap-3">
            {inactive.map(({ student, lastVisit }) => (
              <li key={student.id} className="flex flex-col gap-2 border-t border-warn-soft-fg/20 pt-3 first:border-t-0 first:pt-0">
                <p className="min-w-0 wrap-break-word">
                  <span className="font-semibold">{student.name}</span>,{" "}
                  {lastVisit
                    ? `última presença em ${formatDateBr(lastVisit)}`
                    : `sem presença marcada, ${client.one} desde ${formatDateBr(student.startedAt)}`}
                </p>
                {confirming === student.id ? (
                  <div className="flex flex-wrap gap-2" onKeyDown={onKeyDown}>
                    <p id={`${id}-deletion`} className="w-full">
                      {deletionText(student.id)}
                    </p>
                    <button
                      type="button"
                      data-confirm={student.id}
                      aria-describedby={`${id}-deletion`}
                      className={BUTTON_DANGER}
                      onClick={() => remove(student.id)}
                    >
                      Confirmar exclusão{" "}
                      <span className="sr-only">da ficha de {student.name}</span>
                    </button>
                    <button type="button" className={BUTTON_SECONDARY} onClick={cancel}>
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={BUTTON_SECONDARY} onClick={() => onOpen(student.id)}>
                      Abrir ficha{" "}
                      <span className="sr-only">de {student.name}</span>
                    </button>
                    <button
                      type="button"
                      data-ask={student.id}
                      className={BUTTON_SECONDARY}
                      onClick={() => ask(student.id)}
                    >
                      Excluir ficha{" "}
                      <span className="sr-only">de {student.name}</span>
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>Todas as fichas antigas foram apagadas.</p>
      )}
    </section>
  );
};
