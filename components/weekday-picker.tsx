import { useId } from "react";
import { FOCUS_RING } from "@/components/form-styles";
import { cn } from "@/lib/cn";
import { WEEKDAY_LABELS, WEEKDAY_ORDER } from "@/lib/slots";
import type { Weekday } from "@/types/pilates";

type Props = {
  legend: string;
  value: Weekday[];
  onChange: (days: Weekday[]) => void;
  /** Mensagem de erro, embaixo dos dias e ligada ao grupo. */
  error?: string | null;
};

/** Dias da semana como botões que ligam e desligam. */
export const WeekdayPicker = ({ legend, value, onChange, error }: Props) => {
  const errorId = `${useId()}-error`;
  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error ? errorId : undefined}>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {WEEKDAY_ORDER.map((day) => {
          const on = value.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((d) => d !== day) : [...value, day])}
              className={cn(
                "min-h-11 min-w-14 rounded-lg border px-3 text-sm font-medium",
                FOCUS_RING,
                on ? "border-fg bg-fg text-bg" : "border-line bg-surface text-muted hover:text-fg",
              )}
            >
              <span aria-hidden="true">{WEEKDAY_LABELS[day].slice(0, 3)}</span>
              <span className="sr-only">{WEEKDAY_LABELS[day]}</span>
            </button>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
};
