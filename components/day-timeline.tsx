"use client";

import { useState } from "react";
import { CARD, FOCUS_RING } from "@/components/form-styles";
import {
  busyRanges,
  fitText,
  formatRange,
  freeRanges,
  freeText,
  gapRange,
  rangeOf,
  servicesThatFit,
  subtract,
  weeklyLabel,
  workingRanges,
  type Range,
} from "@/lib/appointments";
import { cn } from "@/lib/cn";
import { weekdayOf } from "@/lib/dates";
import { minutesToTime } from "@/lib/slots";
import type { Appointment, DateKey, Professional, Service } from "@/types/pilates";

/** Altura de um minuto: um serviço de 15 minutos ainda cabe numa linha de texto. */
const PX = 2.3;
/** Abaixo disso o cartão só tem altura para uma linha. */
const ONE_LINE_MINUTES = 30;

type Props = {
  date: DateKey;
  /** Atendimentos do dia, em ordem. */
  items: Appointment[];
  professionals: Professional[];
  services: Service[];
  nameOf: (appointment: Appointment) => string;
  /** Minutos de agora quando o dia é hoje; senão, `null`. */
  now: number | null;
  past: boolean;
  /** Dia que já passou ou bloqueado: sem espaço para marcar. */
  closed: boolean;
  onOpen: (appointment: Appointment) => void;
  onFree: (professionalId: string, start: number) => void;
};

type Column = { id: string; name: string; professional: Professional | null };

const placed = ({ start, end }: Range, from: number) => ({
  top: Math.round((start - from) * PX) + 2,
  height: Math.max(24, Math.round((end - start) * PX) - 4),
});

const BLOCK = `absolute inset-x-1 overflow-hidden rounded-[10px] px-2.5 text-left text-xs`;

/** Um atendimento, ou uma das duas partes dele quando o serviço tem pausa no meio. */
const Visit = ({
  item,
  range,
  from,
  now,
  past,
  name,
  onOpen,
}: {
  item: Appointment;
  range: Range;
  from: number;
  now: number | null;
  past: boolean;
  name: string;
  onOpen: () => void;
}) => {
  const first = range.start === rangeOf(item).start;
  const current = now !== null && range.start <= now && now < range.end && item.status !== "absent";
  const done = !current && (item.status !== "scheduled" || past || (now !== null && range.end <= now));
  const mark =
    item.status === "absent"
      ? "Faltou"
      : item.payment
        ? item.payment.method === "club"
          ? "Clube"
          : "Pago"
        : item.status === "present"
          ? "Presente"
          : current
            ? "Agora"
            : null;
  const oneLine = range.end - range.start < ONE_LINE_MINUTES;
  return (
    <button
      type="button"
      // o foco volta para a primeira parte
      data-appointment={first ? item.id : undefined}
      onClick={onOpen}
      style={placed(range, from)}
      className={cn(
        BLOCK,
        FOCUS_RING,
        "border",
        oneLine ? "flex items-center gap-2 whitespace-nowrap" : "flex flex-col py-1",
        current
          ? "border-primary bg-primary-soft text-primary-soft-fg"
          : done
            ? "border-line bg-surface-2 text-muted"
            : "border-line-strong bg-surface text-muted hover:bg-surface-2",
      )}
    >
      <span className={cn("flex justify-between gap-1.5", !oneLine && "w-full")}>
        <span>{oneLine ? minutesToTime(range.start) : formatRange(range)}</span>
        {mark && !oneLine ? <span className="font-semibold">{mark}</span> : null}
      </span>{" "}
      <span className={cn("truncate text-sm font-semibold", !oneLine && "w-full", !current && !done && "text-fg")}>
        {name}
      </span>{" "}
      <span className={cn("flex min-w-0 justify-between gap-1.5", !oneLine && "w-full")}>
        <span className="truncate">{first ? item.serviceName : `Depois da pausa, ${item.serviceName}`}</span>{" "}
        {mark && oneLine ? <span className="font-semibold">{mark}</span> : null}
        {item.standingId && !oneLine ? (
          <span className="shrink-0 font-semibold">{weeklyLabel(weekdayOf(item.date))}</span>
        ) : null}
      </span>
    </button>
  );
};

/** Por que o profissional não atende neste trecho. */
const offText = (range: Range, working: Range[]) => {
  if (working.length === 0) return "Não atende";
  if (range.end <= working[0].start) return `Começa às ${minutesToTime(working[0].start)}`;
  const last = working[working.length - 1];
  if (range.start >= last.end) return `Encerra às ${minutesToTime(last.end)}`;
  return "Pausa";
};

/**
 * O dia em linha do tempo: uma coluna por profissional a partir de `md`, e um por vez no
 * celular. O tempo livre é um botão que já abre a marcação naquele ponto.
 */
export const DayTimeline = ({
  date,
  items,
  professionals,
  services,
  nameOf,
  now,
  past,
  closed,
  onOpen,
  onFree,
}: Props) => {
  const [picked, setPicked] = useState<string | null>(null);

  const columns: Column[] = professionals
    .filter((p) => workingRanges(p, date).length > 0 || items.some((a) => a.professionalId === p.id))
    .map((professional) => ({ id: professional.id, name: professional.name, professional }));
  // o histórico continua à vista depois que o profissional sai da equipe
  for (const item of items)
    if (!columns.some((c) => c.id === item.professionalId))
      columns.push({ id: item.professionalId, name: "Fora da equipe", professional: null });
  if (columns.length === 0) return null;

  const shown = columns.find((c) => c.id === picked) ?? columns[0];
  const spans = [
    ...items.map(rangeOf),
    ...columns.flatMap((c) => (c.professional ? workingRanges(c.professional, date) : [])),
  ];
  const from = Math.floor(Math.min(...spans.map((r) => r.start)) / 60) * 60;
  const to = Math.ceil(Math.max(...spans.map((r) => r.end)) / 60) * 60;
  const height = Math.round((to - from) * PX);
  const hours = Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60);
  const line = now !== null && now >= from && now <= to ? now : null;
  const topOf = (minutes: number) => Math.round((minutes - from) * PX);

  return (
    <div className="flex flex-col gap-3">
      {columns.length > 1 ? (
        <div role="group" aria-label="Profissional" className="flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1 md:hidden">
          {columns.map((column) => (
            <button
              key={column.id}
              type="button"
              aria-pressed={column.id === shown.id}
              onClick={() => setPicked(column.id)}
              className={cn(
                "min-h-11 min-w-0 flex-1 truncate rounded-lg px-3 text-sm font-medium",
                FOCUS_RING,
                column.id === shown.id ? "bg-primary text-primary-fg" : "text-muted hover:text-fg",
              )}
            >
              {column.name}
            </button>
          ))}
        </div>
      ) : null}

      <div className={cn(CARD, "flex overflow-x-auto px-2 pt-3 pb-5 sm:px-4")}>
        <div aria-hidden="true" className="w-12 shrink-0 text-xs text-muted">
          <div className="h-12" />
          <div className="relative" style={{ height }}>
            {hours
              .filter((hour) => line === null || Math.abs(hour - line) > 8)
              .map((hour) => (
                <span key={hour} className="absolute -translate-y-1/2" style={{ top: topOf(hour) }}>
                  {hour === 1440 ? "24:00" : minutesToTime(hour)}
                </span>
              ))}
            {line !== null ? (
              <span className="absolute -translate-y-1/2 font-semibold text-danger" style={{ top: topOf(line) }}>
                {minutesToTime(line)}
              </span>
            ) : null}
          </div>
        </div>
        {columns.map(({ id, name, professional }) => {
          const own = items.filter((a) => a.professionalId === id);
          const working = professional ? workingRanges(professional, date) : [];
          const free = professional && !closed ? freeRanges(professional, date, own, now ?? 0) : [];
          const total = free.reduce((sum, r) => sum + r.end - r.start, 0);
          const off = professional ? subtract([{ start: from, end: to }], [...working, ...own.map(rangeOf)]) : [];
          const blocks = [
            ...own.flatMap((item) => busyRanges(item).map((range) => ({ kind: "visit" as const, start: range.start, range, item }))),
            ...free.map((range) => ({ kind: "free" as const, start: range.start, range })),
            ...off.map((range) => ({ kind: "off" as const, start: range.start, range })),
          ].sort((a, b) => a.start - b.start);
          return (
            <section
              key={id}
              aria-label={`Horários de ${name}`}
              className={cn("min-w-0 flex-1 md:min-w-48", id !== shown.id && "max-md:hidden")}
            >
              <div className="h-12 px-2">
                <h3 className="truncate font-semibold">{name}</h3>
                {closed || !professional ? null : (
                  <p className="text-xs text-muted">{total > 0 ? freeText(total) : "Sem tempo livre"}</p>
                )}
              </div>
              <ul className="relative border-l border-line" style={{ height }}>
                {blocks.map((block) => {
                  if (block.kind === "visit")
                    return (
                      <li key={`${block.item.id}/${block.start}`}>
                        <Visit
                          item={block.item}
                          range={block.range}
                          from={from}
                          now={now}
                          past={past}
                          name={nameOf(block.item)}
                          onOpen={() => onOpen(block.item)}
                        />
                      </li>
                    );
                  const { range } = block;
                  const minutes = range.end - range.start;
                  if (block.kind === "off")
                    return minutes < 15 ? null : (
                      <li
                        key={`off-${range.start}`}
                        style={placed(range, from)}
                        className={cn(BLOCK, "grid place-items-center bg-surface-2 text-muted")}
                      >
                        {offText(range, working)}
                      </li>
                    );
                  const fits = servicesThatFit(minutes, services).length > 0;
                  if (!fits && minutes < 15) return null;
                  const oneLine = minutes < ONE_LINE_MINUTES;
                  // livre porque a cor de alguém está agindo
                  const host = own.find((a) => {
                    const gap = gapRange(a);
                    return gap && gap.start <= range.start && range.end <= gap.end;
                  });
                  return (
                    <li key={`free-${range.start}`}>
                      {fits ? (
                        <button
                          type="button"
                          onClick={() => onFree(id, range.start)}
                          style={placed(range, from)}
                          className={cn(
                            BLOCK,
                            FOCUS_RING,
                            "flex justify-between gap-2 border-[1.5px] border-dashed border-primary hover:bg-surface-2",
                            // num espaço longo o texto fica no topo, perto de onde a marcação começa
                            minutes > 120 ? "items-start pt-2" : "items-center",
                          )}
                        >
                          <span className={cn("min-w-0", oneLine && "flex items-baseline gap-2 whitespace-nowrap")}>
                            <span className="block text-sm font-semibold text-primary">{freeText(minutes)}</span>{" "}
                            <span className="block truncate text-muted">{fitText(minutes, services)}</span>
                            {host ? (
                              <span className={oneLine ? "sr-only" : "block truncate text-muted"}>Pausa de {nameOf(host)}</span>
                            ) : null}
                            <span className="sr-only">
                              , {formatRange(range)}. Marcar com {name}
                            </span>
                          </span>
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            className="size-4 shrink-0 text-primary"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          >
                            <path d="M12 5v14M5 12h14" />
                          </svg>
                        </button>
                      ) : (
                        <span
                          style={placed(range, from)}
                          className={cn(BLOCK, "grid place-items-center border border-dashed border-line-strong text-muted")}
                        >
                          {freeText(minutes)}
                        </span>
                      )}
                    </li>
                  );
                })}
                {line !== null ? (
                  <li
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 h-0.5 bg-danger"
                    style={{ top: topOf(line) - 1 }}
                  />
                ) : null}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
};
