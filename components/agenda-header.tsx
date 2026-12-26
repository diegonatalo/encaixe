import type { ReactNode, RefObject } from "react";
import { BUTTON_SECONDARY, LINK_BUTTON } from "@/components/form-styles";
import { WeekStrip } from "@/components/week-strip";
import { addDays, formatDateBr, weekdayOf } from "@/lib/dates";
import { WEEKDAY_LABELS } from "@/lib/slots";
import type { DateKey } from "@/types/pilates";

type Props = {
  subtitle: string;
  selected: DateKey;
  today: DateKey;
  countFor: (date: DateKey) => number;
  /** `null` volta para hoje. */
  onPick: (date: DateKey | null) => void;
  /** Botão ao lado da data (por exemplo, "Novo atendimento"). */
  action?: ReactNode;
  /** O título do dia, para receber o foco quando algo some da agenda. */
  dayRef?: RefObject<HTMLHeadingElement | null>;
};

/** Topo das duas agendas: título, semana e o dia escolhido. */
export const AgendaHeader = ({ subtitle, selected, today, countFor, onPick, action, dayRef }: Props) => (
  <>
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-semibold">Agenda</h1>
        <p className="text-muted">{subtitle}</p>
      </div>
      <div className="flex gap-2">
        <button type="button" className={BUTTON_SECONDARY} onClick={() => onPick(addDays(selected, -7))}>
          Semana anterior
        </button>
        <button type="button" className={BUTTON_SECONDARY} onClick={() => onPick(addDays(selected, 7))}>
          Próxima semana
        </button>
      </div>
    </header>

    <WeekStrip selected={selected} today={today} countFor={countFor} onSelect={onPick} />

    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 ref={dayRef} tabIndex={dayRef ? -1 : undefined} className="text-2xl font-semibold focus:outline-none">
        {WEEKDAY_LABELS[weekdayOf(selected)]}, {formatDateBr(selected)}
        {selected === today ? " (hoje)" : ""}
      </h2>
      {selected !== today || action ? (
        <div className="flex flex-wrap items-center gap-4">
          {selected !== today ? (
            <button type="button" className={LINK_BUTTON} onClick={() => onPick(null)}>
              Ir para hoje
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  </>
);
