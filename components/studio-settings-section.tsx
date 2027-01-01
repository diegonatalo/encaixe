"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/components/field";
import { BUTTON_PRIMARY, CARD, INPUT_CLASS } from "@/components/form-styles";
import {
  BREAK_MINUTES_OPTIONS,
  CAPACITY_RANGE,
  SESSION_MINUTES_RANGE,
  TIME_ZONE_OPTIONS,
} from "@/lib/settings";
import { useHoldReload, useKeptState } from "@/hooks/use-studio";
import { businessOf } from "@/lib/business";
import { fieldOfError } from "@/lib/field-error";
import type { StudioSettings } from "@/types/pilates";

type Props = {
  /** Configurações atuais; o formulário parte delas e as segue enquanto ninguém digita. */
  settings: StudioSettings;
  /** Devolve a mensagem de erro, ou `null` quando salvou. */
  onSave: (settings: StudioSettings) => string | null;
};

type Draft = Record<Exclude<keyof StudioSettings, "businessType" | "agenda">, string>;

const toDraft = (settings: StudioSettings): Draft => ({
  sessionMinutes: String(settings.sessionMinutes),
  breakMinutes: String(settings.breakMinutes),
  capacity: String(settings.capacity),
  timeZone: settings.timeZone,
});

/** Campo de cada erro, para o erro aparecer junto dele e o foco ir até ele. */
const ERROR_FIELDS = {
  sessionMinutes: ["A duração deve", "Com essa duração"],
  breakMinutes: ["O intervalo deve"],
  capacity: ["As vagas por horário"],
  timeZone: ["Escolha um dos fusos"],
} as const;

type ErrorField = keyof typeof ERROR_FIELDS;

/** Campo numérico vazio vira `NaN`, que a validação recusa. */
const toNumber = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));

export const StudioSettingsSection = ({ settings, onSave }: Props) => {
  const id = useId();
  const [draft, setDraft] = useKeptState<Draft>("settings", "draft", () => toDraft(settings));
  const [shown, setShown] = useKeptState("settings", "shown", settings);
  // outro aparelho mudou as configurações: sem isso, salvar aqui voltaria as antigas
  if (shown !== settings) {
    setShown(settings);
    setDraft(toDraft(settings));
  }
  useHoldReload("settings", JSON.stringify(draft) !== JSON.stringify(toDraft(settings)));
  const business = businessOf(settings);
  /** Na agenda por serviço, a duração vem de cada serviço e não há vagas: sobra o fuso. */
  const grid = settings.agenda === "grid";
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const errorField = fieldOfError(error, ERROR_FIELDS);
  const errorOf = (field: ErrorField) => (errorField === field ? error : null);
  const sessionMinutesRef = useRef<HTMLInputElement>(null);
  const breakMinutesRef = useRef<HTMLSelectElement>(null);
  const capacityRef = useRef<HTMLInputElement>(null);
  const timeZoneRef = useRef<HTMLSelectElement>(null);
  /** O campo de um erro, para levar o foco até ele (só fora do render). */
  const fieldElement = (field: ErrorField): HTMLElement | null =>
    ({
      sessionMinutes: sessionMinutesRef,
      breakMinutes: breakMinutesRef,
      capacity: capacityRef,
      timeZone: timeZoneRef,
    })[field].current;

  const change = (key: keyof Draft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = onSave({
      businessType: settings.businessType,
      agenda: settings.agenda,
      sessionMinutes: toNumber(draft.sessionMinutes),
      breakMinutes: toNumber(draft.breakMinutes),
      capacity: toNumber(draft.capacity),
      timeZone: draft.timeZone,
    });
    flushSync(() => {
      setError(problem);
      setSaved(problem === null);
    });
    const field = fieldOfError(problem, ERROR_FIELDS);
    if (field) fieldElement(field)?.focus();
  };

  return (
    <section aria-labelledby={`${id}-studio-title`} className={`${CARD} flex flex-col gap-4 p-4 sm:p-5`}>
      <div>
        <h2 id={`${id}-studio-title`} className="text-lg font-semibold">
          Funcionamento
        </h2>
        <p className="text-sm text-muted">
          {grid ? "Valem para todos os horários, na agenda e nas fichas." : "Vale para a agenda e as fichas."}
        </p>
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        {grid ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={`Duração de cada ${business.session.one} (min)`} error={errorOf("sessionMinutes")}>
              <input
                ref={sessionMinutesRef}
                type="number"
                inputMode="numeric"
                min={SESSION_MINUTES_RANGE.min}
                max={SESSION_MINUTES_RANGE.max}
                step={SESSION_MINUTES_RANGE.step}
                className={INPUT_CLASS}
                value={draft.sessionMinutes}
                onChange={(e) => change("sessionMinutes", e.target.value)}
              />
            </Field>
            <Field label={`Intervalo entre ${business.session.many}`} error={errorOf("breakMinutes")}>
              <select
                ref={breakMinutesRef}
                className={INPUT_CLASS}
                value={draft.breakMinutes}
                onChange={(e) => change("breakMinutes", e.target.value)}
              >
                {BREAK_MINUTES_OPTIONS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes === 0 ? "Sem intervalo" : `${minutes} min`}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`${business.client.Many} por horário`} error={errorOf("capacity")}>
              <input
                ref={capacityRef}
                type="number"
                inputMode="numeric"
                min={CAPACITY_RANGE.min}
                max={CAPACITY_RANGE.max}
                className={INPUT_CLASS}
                value={draft.capacity}
                onChange={(e) => change("capacity", e.target.value)}
              />
            </Field>
          </div>
        ) : null}
        <div className="sm:max-w-sm">
          <Field label="Fuso horário" hint="Define o dia de hoje na agenda, nas mensalidades e nas anotações, em qualquer aparelho."
            error={errorOf("timeZone")}
          >
            <select
              ref={timeZoneRef}
              className={INPUT_CLASS}
              value={draft.timeZone}
              onChange={(e) => change("timeZone", e.target.value)}
            >
              {TIME_ZONE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={BUTTON_PRIMARY}>
            Salvar configurações
          </button>
          {/* a região existe antes do aviso, para o leitor de tela ler quando ele aparece */}
          <p role="status" className="text-sm font-medium text-primary">
            {saved ? "Configurações salvas." : ""}
          </p>
        </div>
        {error && !errorField ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
      </form>
    </section>
  );
};
