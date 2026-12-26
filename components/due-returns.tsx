"use client";

import { useId, useState } from "react";
import { BUTTON_SECONDARY, CARD, LINK_BUTTON } from "@/components/form-styles";
import { countOf, type BusinessConfig } from "@/lib/business";
import { dueReturnText, type DueReturn } from "@/lib/returns";
import { whatsappLink } from "@/lib/students";

/** Quantos aparecem antes do "Ver todos". */
const FIRST = 3;

type Props = { due: DueReturn[]; business: BusinessConfig; onOpen: (studentId: string) => void };

/** Quem passou do prazo de voltar e não tem nada marcado, com o atalho para chamar a pessoa. */
export const DueReturns = ({ due, business, onOpen }: Props) => {
  const id = useId();
  const [all, setAll] = useState(false);
  return (
    <section aria-labelledby={`${id}-title`} className={`${CARD} flex flex-col gap-3 p-4 sm:p-5`}>
      <div>
        <h2 id={`${id}-title`} className="font-display text-lg font-semibold">
          Hora de voltar
        </h2>
        <p className="text-sm text-muted">
          {countOf(due.length, business.client)} {due.length === 1 ? "passou" : "passaram"} do prazo do serviço, sem nada marcado.
        </p>
      </div>
      <ul className="flex flex-col divide-y divide-line">
        {(all ? due : due.slice(0, FIRST)).map((item) => {
          const { student } = item;
          const chat = whatsappLink(student.phone);
          return (
            <li key={student.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <p className="font-semibold wrap-anywhere">{student.name}</p>
                <p className="text-sm text-muted wrap-anywhere">{dueReturnText(item)}</p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
                {chat ? (
                  <a href={chat} target="_blank" rel="noopener noreferrer" className={`${LINK_BUTTON} inline-flex min-h-11 items-center`}>
                    Chamar no WhatsApp <span className="sr-only">{student.name}</span>
                  </a>
                ) : null}
                <button type="button" className={BUTTON_SECONDARY} onClick={() => onOpen(student.id)}>
                  Abrir ficha <span className="sr-only">de {student.name}</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {due.length > FIRST ? (
        <div>
          <button type="button" aria-expanded={all} className={BUTTON_SECONDARY} onClick={() => setAll(!all)}>
            {all ? "Ver menos" : `Ver todos (${due.length})`}
          </button>
        </div>
      ) : null}
    </section>
  );
};
