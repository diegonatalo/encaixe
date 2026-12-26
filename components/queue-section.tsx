"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Avatar } from "@/components/avatar";
import { BUTTON_DANGER, BUTTON_PRIMARY, BUTTON_SECONDARY, CARD } from "@/components/form-styles";
import { arrivedAt, waitText, type Estimate } from "@/lib/queue";
import { minutesToTime } from "@/lib/slots";
import type { QueueEntry, Service } from "@/types/pilates";

type Props = {
  entries: QueueEntry[];
  estimates: Map<string, Estimate | null>;
  services: Service[];
  nameOf: (entry: QueueEntry) => string;
  onAdd: () => void;
  onSeat: (entry: QueueEntry) => void;
  onRemove: (entry: QueueEntry) => void;
};

/** Quem chegou sem hora marcada, com a espera de cada um. */
export const QueueSection = ({ entries, estimates, services, nameOf, onAdd, onSeat, onRemove }: Props) => {
  const id = useId();
  const [confirming, setConfirming] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const focus = (entryId: string, action: "remove" | "confirm") =>
    listRef.current
      ?.querySelector<HTMLElement>(`[data-entry="${CSS.escape(entryId)}"] [data-action="${action}"]`)
      ?.focus();

  const stay = (entryId: string) => {
    flushSync(() => setConfirming(null));
    focus(entryId, "remove");
  };

  return (
    <section aria-labelledby={`${id}-title`} className={`${CARD} flex flex-col gap-2 p-4 sm:p-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h3 ref={headingRef} id={`${id}-title`} tabIndex={-1} className="text-lg font-semibold focus:outline-none">
            Na fila
          </h3>
          <p className="text-sm text-muted">
            {entries.length === 0
              ? "ninguém esperando"
              : `${entries.length} ${entries.length === 1 ? "pessoa" : "pessoas"} sem hora marcada`}
          </p>
        </div>
        <button type="button" className={BUTTON_SECONDARY} onClick={onAdd}>
          Adicionar à fila
        </button>
      </div>
      {entries.length > 0 ? (
        <ul ref={listRef} className="flex flex-col divide-y divide-line">
          {entries.map((entry, index) => {
            const name = nameOf(entry);
            const estimate = estimates.get(entry.id) ?? null;
            const service = services.find((s) => s.id === entry.serviceId);
            return (
              <li key={entry.id} data-entry={entry.id} className="flex flex-wrap items-center gap-3 py-3">
                <Avatar name={name} />
                <div className="min-w-0 flex-[1_1_180px]">
                  <p className="font-semibold wrap-anywhere">{name}</p>
                  <p className="text-sm text-muted wrap-anywhere">
                    {service?.name ?? "Serviço excluído"}, chegou às {arrivedAt(entry)}
                  </p>
                </div>
                {confirming === entry.id ? (
                  <div
                    className="flex flex-wrap items-center gap-2"
                    onKeyDown={(event) => {
                      if (event.key !== "Escape") return;
                      event.preventDefault();
                      stay(entry.id);
                    }}
                  >
                    <button
                      type="button"
                      data-action="confirm"
                      className={BUTTON_DANGER}
                      onClick={() => {
                        flushSync(() => {
                          setConfirming(null);
                          onRemove(entry);
                        });
                        headingRef.current?.focus();
                      }}
                    >
                      Confirmar e tirar <span className="sr-only">{name} da fila</span>
                    </button>
                    <button type="button" className={BUTTON_SECONDARY} onClick={() => stay(entry.id)}>
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="text-sm font-medium">{waitText(estimate)}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className={index === 0 ? BUTTON_PRIMARY : BUTTON_SECONDARY}
                        onClick={() => onSeat(entry)}
                      >
                        {estimate ? `Encaixar às ${minutesToTime(estimate.start)}` : "Encaixar"}{" "}
                        <span className="sr-only">{name}</span>
                      </button>
                      <button
                        type="button"
                        data-action="remove"
                        className={BUTTON_SECONDARY}
                        onClick={() => {
                          flushSync(() => setConfirming(entry.id));
                          focus(entry.id, "confirm");
                        }}
                      >
                        Tirar <span className="sr-only">{name} da fila</span>
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
};
