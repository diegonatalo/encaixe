"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Avatar } from "@/components/avatar";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD } from "@/components/form-styles";
import { PlacePicker, usePlace } from "@/components/place-picker";
import { ServicePicker } from "@/components/service-picker";
import { useWho, WhoPicker } from "@/components/who-picker";
import { useKeptState, type AppointmentDraft } from "@/hooks/use-studio";
import { openingsFor, weeklyLabel } from "@/lib/appointments";
import { cn } from "@/lib/cn";
import { formatDateBr, weekdayOf } from "@/lib/dates";
import { fieldOfError } from "@/lib/field-error";
import { arrivedAt } from "@/lib/queue";
import { isValidTime, minutesToTime, timeToMinutes, WEEKDAY_LABELS } from "@/lib/slots";
import type { Appointment, DateKey, Professional, QueueEntry, Service, Student } from "@/types/pilates";

type Props = {
  date: DateKey;
  /** De onde veio o toque num espaço livre; `null` pelo botão "Novo atendimento". */
  from: { professionalId: string; start: number } | null;
  items: Appointment[];
  professionals: Professional[];
  services: Service[];
  students: Student[];
  /** Minutos de agora quando o dia é hoje: não oferece hora que já passou. */
  now: number | null;
  /** Quem está sendo encaixado da fila: a pessoa já vem escolhida. */
  queued?: { entry: QueueEntry; name: string };
  /** Devolve a mensagem de erro, ou `null` quando marcou. */
  onSave: (draft: AppointmentDraft) => string | null;
  onCancel: () => void;
};

/** Campo de cada erro, para o erro aparecer junto dele e o foco ir até ele. */
const ERROR_FIELDS = {
  guest: ["Informe o nome de quem vem"],
  start: ["Informe a hora", "O atendimento precisa terminar"],
} as const;

/** Marca um atendimento: quem vem, o serviço e um dos lugares em que ele cabe no dia. */
export const AppointmentForm = ({
  date,
  from,
  items,
  professionals,
  services,
  students,
  now,
  queued,
  onSave,
  onCancel,
}: Props) => {
  const who = useWho(students);
  // veio de um espaço livre: começa por um serviço que cabe nele
  const [serviceId, setServiceId] = useKeptState("appointment", "serviceId", () => {
    if (queued) return queued.entry.serviceId;
    if (!from) return services[0].id;
    const fits = (s: Service) =>
      openingsFor(s, date, professionals, items, now ?? 0).some(
        (o) => o.professional.id === from.professionalId && o.start === from.start,
      );
    return (services.find(fits) ?? services[0]).id;
  });
  const [weekly, setWeekly] = useKeptState("appointment", "weekly", false);
  const [error, setError] = useState<string | null>(null);
  const errorField = fieldOfError(error, ERROR_FIELDS);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const guestRef = useRef<HTMLInputElement>(null);
  const startRef = useRef<HTMLInputElement>(null);

  // o formulário toma o lugar da agenda: o foco vai para o título dele
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const service = services.find((s) => s.id === serviceId) ?? services[0];
  const place = usePlace({ duration: service, date, items, professionals, now, from });
  const { professionalId, start } = place;
  const day = WEEKDAY_LABELS[weekdayOf(date)];

  const showError = (problem: string) => {
    flushSync(() => setError(problem));
    const field = fieldOfError(problem, ERROR_FIELDS);
    if (field) (field === "guest" ? guestRef : startRef).current?.focus();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem =
      (queued ? null : who.problem) ??
      place.problem ??
      onSave({
        date,
        start,
        professionalId,
        serviceId: service.id,
        ...(queued ? { studentId: queued.entry.studentId, guestName: queued.entry.guestName } : who.person),
        weekly: weekly && !queued && !who.guest,
      });
    if (problem) showError(problem);
  };

  const end = isValidTime(start) ? minutesToTime(timeToMinutes(start) + service.minutes) : null;
  const professional = professionals.find((p) => p.id === professionalId);
  const withWhom = professional ? ` com ${professional.name}` : "";

  return (
    <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-2xl flex-col gap-5" noValidate>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold focus:outline-none">
            {queued ? "Encaixar da fila" : "Novo atendimento"}
          </h1>
          <p className="text-muted">
            {day}, {formatDateBr(date)}
          </p>
        </div>
        <button type="button" className={BUTTON_SECONDARY} onClick={onCancel}>
          Voltar
        </button>
      </div>

      {queued ? (
        <div className={`${CARD} flex items-center gap-3 p-4 sm:p-5`}>
          <Avatar name={queued.name} />
          <div className="min-w-0">
            <p className="font-semibold wrap-anywhere">{queued.name}</p>
            <p className="text-sm text-muted">Chegou às {arrivedAt(queued.entry)}</p>
          </div>
        </div>
      ) : (
        <WhoPicker who={who} error={errorField === "guest" ? error : null} guestRef={guestRef} />
      )}
      <ServicePicker services={services} value={service.id} onChange={setServiceId} />
      <PlacePicker place={place} error={errorField === "start" ? error : null} startRef={startRef} />

      {queued || who.guest ? null : (
        <label className="flex items-start gap-3 text-sm font-medium">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            checked={weekly}
            onChange={(e) => setWeekly(e.target.checked)}
          />
          <span>
            Repetir {weeklyLabel(weekdayOf(date)).toLowerCase()}
            <span className="block font-normal text-muted">
              Vira horário fixo: aparece marcado em todas as semanas, a partir deste dia.
            </span>
          </span>
        </label>
      )}

      {/* o erro de um campo aparece junto dele; aqui ficam o horário ocupado e os limites */}
      <p role="alert" className="text-sm font-medium text-danger empty:hidden">
        {error && !errorField ? error : ""}
      </p>
      <button type="submit" className={cn(BUTTON_PRIMARY, "min-h-12")}>
        {end && queued
          ? `Encaixar às ${start}${withWhom}`
          : end
            ? `Marcar das ${start} às ${end}${withWhom}`
            : queued
              ? "Encaixar"
              : "Marcar atendimento"}
      </button>
    </form>
  );
};
