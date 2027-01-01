"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/components/field";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, INPUT_CLASS } from "@/components/form-styles";
import { PlacePicker, usePlace } from "@/components/place-picker";
import { useKeptState, useStudio } from "@/hooks/use-studio";
import { appointmentsOn, blockOn, formatRange, rangeOf } from "@/lib/appointments";
import { formatDateBr, isValidDateKey, weekdayOf } from "@/lib/dates";
import { fieldOfError } from "@/lib/field-error";
import { timeToMinutes, WEEKDAY_LABELS } from "@/lib/slots";
import type { Appointment, DateKey } from "@/types/pilates";

type Props = {
  appointment: Appointment;
  name: string;
  weekly: boolean;
  today: DateKey;
  minutesNow: number;
  /** O dia para onde foi, para a agenda abrir nele. */
  onMoved: (date: DateKey) => void;
  onCancel: () => void;
};

const ERROR_FIELDS = {
  date: ["Escolha o dia", "Este dia está bloqueado"],
  start: ["Informe a hora", "O atendimento precisa terminar"],
} as const;

/** Muda o dia, a hora ou o profissional de um atendimento já marcado. */
export const AppointmentMove = ({ appointment, name, weekly, today, minutesNow, onMoved, onCancel }: Props) => {
  const studio = useStudio();
  const [date, setDate] = useKeptState("appointment", "date", appointment.date);
  const [error, setError] = useState<string | null>(null);
  const errorField = fieldOfError(error, ERROR_FIELDS);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const startRef = useRef<HTMLInputElement>(null);
  const valid = isValidDateKey(date);
  const place = usePlace({
    duration: appointment,
    date: valid ? date : appointment.date,
    // o lugar dele conta como livre: dá para adiantar ou atrasar um pouco
    items: valid ? appointmentsOn(date, studio).filter((a) => a.id !== appointment.id) : [],
    professionals: studio.professionals,
    now: date === today ? minutesNow : null,
    from: { professionalId: appointment.professionalId, start: timeToMinutes(appointment.start) },
  });

  const professional = studio.professionals.find((p) => p.id === place.professionalId);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = !valid
      ? "Escolha o dia do atendimento."
      : blockOn(date, studio.blockedPeriods)
        ? "Este dia está bloqueado."
        : (place.problem ??
          studio.moveAppointment(appointment, { date, start: place.start, professionalId: place.professionalId }));
    if (!problem) return onMoved(date);
    flushSync(() => setError(problem));
    const field = fieldOfError(problem, ERROR_FIELDS);
    if (field) (field === "date" ? dateRef : startRef).current?.focus();
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-2xl flex-col gap-5" noValidate>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold wrap-break-word focus:outline-none">
            Mudar horário de {name}
          </h1>
          <p className="text-muted">
            Está marcado para {WEEKDAY_LABELS[weekdayOf(appointment.date)].toLowerCase()}, {formatDateBr(appointment.date)},
            das {formatRange(rangeOf(appointment))}.
          </p>
        </div>
        <button type="button" className={BUTTON_SECONDARY} onClick={onCancel}>
          Voltar
        </button>
      </div>
      {weekly ? (
        <p className="rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn-soft-fg">
          Muda só esta semana. Para mudar todas, encerre o horário fixo e marque outro.
        </p>
      ) : null}
      <div className={`${CARD} p-4 sm:p-5`}>
        <Field label="Dia" required error={errorField === "date" ? error : null}>
          <input
            ref={dateRef}
            type="date"
            className={INPUT_CLASS}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
      </div>
      <PlacePicker place={place} error={errorField === "start" ? error : null} startRef={startRef} />
      <p role="alert" className="text-sm font-medium text-danger empty:hidden">
        {error && !errorField ? error : ""}
      </p>
      <button type="submit" className={`${BUTTON_PRIMARY} min-h-12`}>
        {valid && place.start
          ? `Mudar para ${formatDateBr(date).slice(0, 5)} às ${place.start}${professional ? ` com ${professional.name}` : ""}`
          : "Mudar horário"}
      </button>
    </form>
  );
};
