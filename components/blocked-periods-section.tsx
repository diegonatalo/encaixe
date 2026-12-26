"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/components/field";
import {
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  CARD,
  INPUT_CLASS,
} from "@/components/form-styles";
import { useBusiness, useStudio } from "@/hooks/use-studio";
import { hasModule } from "@/lib/business";
import { formatDateBr, todayKey } from "@/lib/dates";
import { fieldOfError } from "@/lib/field-error";
import { LIMITS } from "@/lib/limits";
import { isUpcoming, upcomingMakeupsIn, upcomingTrialsIn } from "@/lib/schedule";

/** Campo de cada erro, para o erro aparecer junto dele e o foco ir até ele. */
const ERROR_FIELDS = {
  startDate: ["Informe a data inicial"],
  endDate: ["A data final não pode"],
} as const;

export const BlockedPeriodsSection = () => {
  const id = useId();
  const { ready, appointments, blockedPeriods, bookings, students, settings, addBlockedPeriod, removeBlockedPeriod } =
    useStudio();
  const business = useBusiness();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** Aviso do que acabou de acontecer, lido pelo leitor de tela. */
  const [notice, setNotice] = useState("");
  /** De quem eram as reposições que o último bloqueio cancelou, para avisar a pessoa. */
  const [cancelled, setCancelled] = useState("");
  /** Quem vem uma vez e estava marcado nas datas: o bloqueio esconde a visita, e é preciso remarcar. */
  const [trials, setTrials] = useState("");
  const errorField = fieldOfError(error, ERROR_FIELDS);
  const startRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const period = { startDate, endDate: endDate || startDate };
    const today = todayKey(settings.timeZone);
    const makeups = upcomingMakeupsIn(period, bookings, today);
    const visits = upcomingTrialsIn(period, bookings, today);
    const marked = appointments.filter(
      (a) => period.startDate <= a.date && a.date <= period.endDate && a.status === "scheduled" && isUpcoming(a, today),
    );
    const problem = addBlockedPeriod(period.startDate, period.endDate, reason);
    flushSync(() => setError(problem));
    const field = fieldOfError(problem, ERROR_FIELDS);
    if (field) (field === "startDate" ? startRef : endRef).current?.focus();
    if (!problem) {
      setStartDate("");
      setEndDate("");
      setReason("");
      setNotice("Datas bloqueadas.");
      setCancelled(
        makeups
          .map((b) => `${students.find((s) => s.id === b.studentId)?.name ?? business.client.One} em ${formatDateBr(b.date)}`)
          .join(", "),
      );
      setTrials(
        [...visits, ...marked]
          .map((b) => `${b.guestName ?? students.find((s) => s.id === b.studentId)?.name ?? business.client.One} em ${formatDateBr(b.date)}`)
          .join(", "),
      );
    }
  };

  /** O botão some com o bloqueio: o foco vai para o "Remover" seguinte (ou o título da seção). */
  const handleRemove = (periodId: string) => {
    const index = blockedPeriods.findIndex((period) => period.id === periodId);
    flushSync(() => {
      removeBlockedPeriod(periodId);
      setNotice("Bloqueio removido.");
      setCancelled("");
      setTrials("");
    });
    const buttons = listRef.current?.querySelectorAll<HTMLElement>("button") ?? [];
    (buttons[Math.min(index, buttons.length - 1)] ?? titleRef.current)?.focus();
  };

  return (
    <section aria-labelledby={`${id}-blocked-title`} className="flex flex-col gap-4">
      <div>
        <h2 ref={titleRef} id={`${id}-blocked-title`} tabIndex={-1} className="text-2xl font-semibold focus:outline-none">
          Datas bloqueadas
        </h2>
        <p className="text-muted">
          {hasModule(business, "makeup")
            ? `Feriados e férias. Nesses dias não há ${business.session.many}, e ninguém ganha crédito de reposição. Uma reposição já marcada é cancelada, e o crédito volta. Quem já tinha desmarcado nesses dias perde o crédito, se ainda não usou.`
            : "Feriados e férias. Nesses dias, quem tem horário fixo não aparece na agenda. Quem já estava marcado continua lá, para você avisar."}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className={`${CARD} flex flex-col gap-4 p-4 sm:p-5`}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="De" required error={errorField === "startDate" ? error : null}>
            <input
              ref={startRef}
              type="date"
              className={INPUT_CLASS}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </Field>
          <Field label="Até" hint="Deixe vazio para bloquear só um dia." error={errorField === "endDate" ? error : null}>
            <input
              ref={endRef}
              type="date"
              className={INPUT_CLASS}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Motivo">
          <input
            className={INPUT_CLASS}
            value={reason}
            maxLength={LIMITS.shortText}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Feriado, férias..."
          />
        </Field>
        <div>
          <button type="submit" className={BUTTON_PRIMARY}>
            Bloquear datas
          </button>
        </div>
      </form>

      {error && !errorField ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
      <p
        role="status"
        className={cancelled || trials ? "rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn-soft-fg" : "sr-only"}
      >
        {notice}
        {cancelled ? ` Reposição cancelada, com o crédito de volta: ${cancelled}.` : ""}
        {trials ? ` ${settings.agenda === "service" ? "Marcados nesses dias, para avisar" : `${business.oneOff.label} a remarcar`}: ${trials}.` : ""}
      </p>

      {!ready ? null : blockedPeriods.length === 0 ? (
        <p className="text-muted">Nenhuma data bloqueada.</p>
      ) : (
        <ul ref={listRef} className="flex flex-col gap-3">
          {blockedPeriods.map((period) => (
            <li
              key={period.id}
              className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-4`}
            >
              <div>
                <p className="font-semibold">
                  {period.startDate === period.endDate
                    ? formatDateBr(period.startDate)
                    : `${formatDateBr(period.startDate)} a ${formatDateBr(period.endDate)}`}
                </p>
                <p className="text-sm text-muted">{period.reason || `Sem ${business.session.many}`}</p>
              </div>
              <button
                type="button"
                className={BUTTON_SECONDARY}
                onClick={() => handleRemove(period.id)}
              >
                Remover{" "}
                <span className="sr-only">bloqueio de {period.reason || formatDateBr(period.startDate)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
