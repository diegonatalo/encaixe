"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { AppointmentPayment } from "@/components/appointment-payment";
import { Avatar } from "@/components/avatar";
import { BADGE_PRIMARY, BUTTON_DANGER, BUTTON_SECONDARY, CARD, FOCUS_RING, LINK_BUTTON } from "@/components/form-styles";
import { formatRange, gapRange, rangeOf, weeklyLabel } from "@/lib/appointments";
import { cn } from "@/lib/cn";
import { formatDateBr, weekdayOf } from "@/lib/dates";
import { formatService } from "@/lib/services";
import { WEEKDAY_LABELS } from "@/lib/slots";
import { whatsappLink } from "@/lib/students";
import type { Appointment, BookingStatus, DateKey, Student } from "@/types/pilates";

type Props = {
  appointment: Appointment;
  name: string;
  professionalName: string;
  /** A ficha de quem vem, ou `null` para um avulso. */
  student: Student | null;
  /** O horário fixo ainda existe: dá para encerrar. */
  weekly: boolean;
  today: DateKey;
  /** Marca outra pessoa na pausa do serviço; `null` quando não há tempo livre nela. */
  onFillGap: (() => void) | null;
  onMove: () => void;
  onStatus: (status: BookingStatus) => void;
  /** Desmarca este atendimento (no fixo, só neste dia). */
  onCancelVisit: () => void;
  onEndWeekly: () => void;
  onClose: () => void;
};

type Question = "visit" | "weekly";

/** Um atendimento aberto a partir da agenda: presença, desmarcar e encerrar o horário fixo. */
export const AppointmentDetails = ({
  appointment,
  name,
  professionalName,
  student,
  weekly,
  today,
  onFillGap,
  onMove,
  onStatus,
  onCancelVisit,
  onEndWeekly,
  onClose,
}: Props) => {
  const [asking, setAsking] = useState<Question | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const visitRef = useRef<HTMLButtonElement>(null);
  const weeklyRef = useRef<HTMLButtonElement>(null);
  const day = weekdayOf(appointment.date);
  const gap = gapRange(appointment);
  const chat = student ? whatsappLink(student.phone) : null;

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const ask = (question: Question) => {
    flushSync(() => setAsking(question));
    confirmRef.current?.focus();
  };

  const stay = () => {
    const question = asking;
    flushSync(() => setAsking(null));
    (question === "weekly" ? weeklyRef : visitRef).current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    stay();
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={name} />
          <div className="min-w-0">
            <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold wrap-break-word focus:outline-none">
              {name}
            </h1>
            <p className="text-muted">
              {WEEKDAY_LABELS[day]}, {formatDateBr(appointment.date)}
            </p>
          </div>
        </div>
        <button type="button" className={BUTTON_SECONDARY} onClick={onClose}>
          Voltar
        </button>
      </div>

      <section aria-label="Atendimento" className={`${CARD} flex flex-col gap-2 p-4 sm:p-5`}>
        <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          {appointment.serviceName}
          {weekly ? <span className={BADGE_PRIMARY}>{weeklyLabel(day)}</span> : null}
        </p>
        <p>
          {formatRange(rangeOf(appointment))} com {professionalName}
        </p>
        <p className="text-sm text-muted">{formatService(appointment)}</p>
        {gap ? (
          <div className="flex flex-col items-start gap-3 rounded-lg border-[1.5px] border-dashed border-primary px-3 py-2.5 text-sm">
            <p>
              <span className="font-semibold">Pausa das {formatRange(gap)}.</span>{" "}
              {onFillGap ? "O profissional tem tempo livre nela." : "Sem tempo livre para encaixar alguém nela."}
            </p>
            {onFillGap ? (
              <button type="button" className={BUTTON_SECONDARY} onClick={onFillGap}>
                Encaixar alguém na pausa
              </button>
            ) : null}
          </div>
        ) : null}
        {student?.attention.trim() ? (
          <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm whitespace-pre-wrap text-warn-soft-fg">
            {student.attention}
          </p>
        ) : null}
        {chat ? (
          <p>
            <a href={chat} target="_blank" rel="noopener noreferrer" className={LINK_BUTTON}>
              Abrir conversa no WhatsApp
            </a>
          </p>
        ) : null}
      </section>

      <div role="group" aria-label="Presença" className="grid grid-cols-2 gap-2">
        {(
          [
            ["present", "Presente"],
            ["absent", "Faltou"],
          ] as const
        ).map(([status, label]) => {
          const pressed = appointment.status === status;
          return (
            <button
              key={status}
              type="button"
              aria-pressed={pressed}
              onClick={() => onStatus(pressed ? "scheduled" : status)}
              className={cn(
                "min-h-12 rounded-xl border text-sm font-medium",
                FOCUS_RING,
                !pressed
                  ? "border-line bg-surface hover:bg-surface-2"
                  : status === "present"
                    ? "border-primary bg-primary-soft text-primary-soft-fg"
                    : "border-danger bg-danger-soft text-danger-soft-fg",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      <AppointmentPayment appointment={appointment} student={student} today={today} />

      {asking ? (
        <div
          role="group"
          aria-label="Confirmar"
          onKeyDown={onKeyDown}
          className="flex flex-col gap-3 rounded-xl bg-warn-soft p-4 text-sm text-warn-soft-fg"
        >
          <p>
            {asking === "weekly"
              ? `Encerrar o horário fixo de ${name}? As próximas semanas ficam livres. Dos dias que já passaram, fica só o que teve presença, falta ou recebimento.`
              : `Desmarcar ${name}? O horário fica livre${weekly ? ", e as outras semanas continuam marcadas" : ""}.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              ref={confirmRef}
              type="button"
              className={BUTTON_DANGER}
              onClick={asking === "weekly" ? onEndWeekly : onCancelVisit}
            >
              {asking === "weekly" ? "Confirmar e encerrar" : "Confirmar e desmarcar"}
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={stay}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {appointment.payment ? (
            <p className="w-full text-sm text-muted">Para mudar ou desmarcar, desfaça o recebimento antes.</p>
          ) : (
            <>
              <button type="button" className={BUTTON_SECONDARY} onClick={onMove}>
                Mudar horário
              </button>
              <button ref={visitRef} type="button" className={BUTTON_SECONDARY} onClick={() => ask("visit")}>
                {weekly ? "Desmarcar só neste dia" : "Desmarcar atendimento"}
              </button>
            </>
          )}
          {weekly ? (
            <button ref={weeklyRef} type="button" className={BUTTON_SECONDARY} onClick={() => ask("weekly")}>
              Encerrar horário fixo
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
};
