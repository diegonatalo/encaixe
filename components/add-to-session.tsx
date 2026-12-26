"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/components/field";
import {
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  INPUT_CLASS,
} from "@/components/form-styles";
import {
  canAddToSession,
  eligibleForMakeup,
  validateGuestName,
  type Session,
} from "@/lib/schedule";
import { hasModule } from "@/lib/business";
import { LIMITS } from "@/lib/limits";
import type { Booking, Student } from "@/types/pilates";
import { useBusiness } from "@/hooks/use-studio";

type Props = {
  session: Session;
  students: Student[];
  bookings: Booking[];
  onBookMakeup: (studentId: string) => void;
  onBookTrial: (guestName: string) => void;
  /** Leva o foco ao cartão do horário quando o botão "Encaixar" não volta (a sessão lotou). */
  onFocusLost: () => void;
};

type Mode = "makeup" | "trial";

/**
 * Encaixa uma reposição ou uma aula experimental em uma vaga livre. Ao abrir, o foco vai
 * para a opção marcada; ao enviar, cancelar ou apertar Esc, volta para "Encaixar".
 */
export const AddToSession = ({
  session,
  students,
  bookings,
  onBookMakeup,
  onBookTrial,
  onFocusLost,
}: Props) => {
  const business = useBusiness();
  const [open, setOpen] = useState(false);
  const [chosenMode, setMode] = useState<Mode>("makeup");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const guestRef = useRef<HTMLInputElement>(null);

  if (!canAddToSession(session)) return null;

  // sem o módulo de reposição, só entra quem vem avulso, e não há o que escolher
  const withMakeup = hasModule(business, "makeup");
  const mode: Mode = withMakeup ? chosenMode : "trial";

  const eligible = eligibleForMakeup(session, students, bookings);
  const studentId =
    eligible.find((e) => e.student.id === chosenId)?.student.id ??
    eligible[0]?.student.id;
  const idBase = `add-${session.slot.id}`;

  const openForm = () => {
    flushSync(() => setOpen(true));
    if (withMakeup) formRef.current?.querySelector<HTMLInputElement>("input[type=radio]:checked")?.focus();
    else guestRef.current?.focus();
  };

  /** Fecha o formulário e devolve o foco a "Encaixar" (ou ao cartão, se a sessão lotou). */
  const close = () => {
    flushSync(() => {
      setOpen(false);
      setError(null);
      setGuestName("");
      setChosenId(null);
    });
    if (triggerRef.current) triggerRef.current.focus();
    else onFocusLost();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (mode === "makeup") {
      if (!studentId) return;
      onBookMakeup(studentId);
    } else {
      const problem = validateGuestName(guestName);
      if (problem) {
        flushSync(() => setError(problem));
        guestRef.current?.focus();
        return;
      }
      onBookTrial(guestName);
    }
    close();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    close();
  };

  if (!open) {
    return (
      <div>
        <button
          ref={triggerRef}
          type="button"
          className={BUTTON_SECONDARY}
          onClick={openForm}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
          Encaixar {business.client.one}{" "}
          <span className="sr-only">às {session.slot.startTime}</span>
        </button>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      aria-label={`Encaixar ${business.client.one} às ${session.slot.startTime}`}
      className="flex flex-col gap-4 rounded-xl bg-surface-2 p-4"
    >
      {withMakeup ? (
        <fieldset className="flex flex-wrap gap-x-5 gap-y-1">
          <legend className="mb-1 text-sm font-semibold">Quem vem</legend>
          {(
            [
              ["makeup", "Reposição"],
              ["trial", business.oneOff.label],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="radio"
                name={`${idBase}-mode`}
                className="size-5 accent-primary"
                checked={mode === value}
                onChange={() => {
                  setMode(value);
                  setError(null);
                }}
              />
              {label}
            </label>
          ))}
        </fieldset>
      ) : null}

      {mode === "makeup" ? (
        eligible.length === 0 ? (
          <p className="text-sm text-muted">
            Nenhum {business.client.one} com crédito de reposição.
          </p>
        ) : (
          <Field label={business.client.One}>
            <select
              className={INPUT_CLASS}
              value={studentId}
              onChange={(e) => setChosenId(e.target.value)}
            >
              {eligible.map(({ student, credits }) => (
                <option key={student.id} value={student.id}>
                  {student.name} ({credits}{" "}
                  {credits === 1 ? "crédito" : "créditos"})
                </option>
              ))}
            </select>
          </Field>
        )
      ) : (
        <Field label={business.oneOff.nameLabel} required error={error}>
          <input
            ref={guestRef}
            className={INPUT_CLASS}
            value={guestName}
            maxLength={LIMITS.shortText}
            onChange={(e) => setGuestName(e.target.value)}
            autoComplete="off"
          />
        </Field>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className={BUTTON_PRIMARY}
          disabled={mode === "makeup" && eligible.length === 0}
        >
          Encaixar
        </button>
        <button type="button" className={BUTTON_SECONDARY} onClick={close}>
          Cancelar
        </button>
      </div>
    </form>
  );
};
