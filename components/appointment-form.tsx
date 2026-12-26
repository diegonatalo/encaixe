"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/components/field";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, INPUT_CLASS } from "@/components/form-styles";
import { useBusiness, type AppointmentDraft } from "@/hooks/use-studio";
import { openingsFor, weeklyLabel } from "@/lib/appointments";
import { cn } from "@/lib/cn";
import { formatDateBr, weekdayOf } from "@/lib/dates";
import { fieldOfError } from "@/lib/field-error";
import { LIMITS } from "@/lib/limits";
import { validateGuestName } from "@/lib/schedule";
import { formatService } from "@/lib/services";
import { formatMinutes } from "@/lib/settings";
import { isValidTime, minutesToTime, timeToMinutes, WEEKDAY_LABELS } from "@/lib/slots";
import type { Appointment, DateKey, Professional, Service, Student } from "@/types/pilates";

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
  /** Devolve a mensagem de erro, ou `null` quando marcou. */
  onSave: (draft: AppointmentDraft) => string | null;
  onCancel: () => void;
};

const MAX_OPENINGS = 8;
const OTHER = "other";

/** Campo de cada erro, para o erro aparecer junto dele e o foco ir até ele. */
const ERROR_FIELDS = {
  guest: ["Informe o nome de quem vem"],
  start: ["Informe a hora", "O atendimento precisa terminar"],
} as const;

const Option = ({
  name,
  checked,
  onChange,
  label,
  detail,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  detail?: ReactNode;
}) => (
  <label
    className={cn(
      "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2 has-focus-visible:outline-2 has-focus-visible:outline-primary",
      checked ? "border-primary bg-primary-soft text-primary-soft-fg" : "border-line bg-surface hover:bg-surface-2",
    )}
  >
    <input
      type="radio"
      name={name}
      checked={checked}
      onChange={onChange}
      className="size-4 shrink-0 accent-[var(--primary)]"
    />
    <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
      <span className="min-w-0 font-semibold wrap-break-word">{label}</span>{" "}
      {detail ? <span className="text-sm">{detail}</span> : null}
    </span>
  </label>
);

/** Marca um atendimento: quem vem, o serviço e um dos lugares em que ele cabe no dia. */
export const AppointmentForm = ({
  date,
  from,
  items,
  professionals,
  services,
  students,
  now,
  onSave,
  onCancel,
}: Props) => {
  const id = useId();
  const { client, oneOff } = useBusiness();
  const active = students.filter((s) => s.active);
  const [guest, setGuest] = useState(active.length === 0);
  const [studentId, setStudentId] = useState(active[0]?.id ?? "");
  const [guestName, setGuestName] = useState("");
  // veio de um espaço livre: começa por um serviço que cabe nele
  const [serviceId, setServiceId] = useState(() => {
    if (!from) return services[0].id;
    const fits = (s: Service) =>
      openingsFor(s.minutes, date, professionals, items, now ?? 0).some(
        (o) => o.professional.id === from.professionalId && o.start === from.start,
      );
    return (services.find(fits) ?? services[0]).id;
  });
  const [place, setPlace] = useState<string | null>(from ? `${from.start}/${from.professionalId}` : null);
  const [otherPro, setOtherPro] = useState(from?.professionalId ?? professionals[0].id);
  const [otherStart, setOtherStart] = useState("");
  const [weekly, setWeekly] = useState(false);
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
  const openings = openingsFor(service.minutes, date, professionals, items, now ?? 0).map((o) => ({
    ...o,
    key: `${o.start}/${o.professional.id}`,
  }));
  const chosen = place === OTHER ? null : (openings.find((o) => o.key === place) ?? openings[0] ?? null);
  // o espaço tocado na agenda aparece mesmo que haja muitos antes dele
  const listed = openings.filter((o, index) => index < MAX_OPENINGS || o === chosen);
  const professionalId = chosen?.professional.id ?? otherPro;
  const start = chosen ? minutesToTime(chosen.start) : otherStart;
  const day = WEEKDAY_LABELS[weekdayOf(date)];

  /** Abre os campos já com o lugar que estava escolhido, para mudar só a hora. */
  const pickOther = () => {
    setPlace(OTHER);
    if (!chosen) return;
    setOtherPro(chosen.professional.id);
    setOtherStart(minutesToTime(chosen.start));
  };

  const showError = (problem: string) => {
    flushSync(() => setError(problem));
    const field = fieldOfError(problem, ERROR_FIELDS);
    if (field) (field === "guest" ? guestRef : startRef).current?.focus();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem =
      (guest ? validateGuestName(guestName) : null) ??
      onSave({
        date,
        start,
        professionalId,
        serviceId: service.id,
        studentId: guest ? null : studentId,
        guestName: guest ? guestName.trim() : null,
        weekly: weekly && !guest,
      });
    if (problem) showError(problem);
  };

  const end = isValidTime(start) ? minutesToTime(timeToMinutes(start) + service.minutes) : null;
  const SECTION = `${CARD} flex flex-col gap-3 p-4 sm:p-5`;

  return (
    <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-2xl flex-col gap-5" noValidate>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold focus:outline-none">
            Novo atendimento
          </h1>
          <p className="text-muted">
            {day}, {formatDateBr(date)}
          </p>
        </div>
        <button type="button" className={BUTTON_SECONDARY} onClick={onCancel}>
          Voltar
        </button>
      </div>

      <fieldset className={SECTION}>
        <legend className="px-1 font-display text-lg font-semibold">Quem vem</legend>
        {active.length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Option
              name={`${id}-who`}
              checked={!guest}
              onChange={() => setGuest(false)}
              label={`${client.One} com ficha`}
            />
            <Option name={`${id}-who`} checked={guest} onChange={() => setGuest(true)} label={oneOff.label} />
          </div>
        ) : null}
        {guest ? (
          <Field label={oneOff.nameLabel} required error={errorField === "guest" ? error : null}>
            <input
              ref={guestRef}
              className={INPUT_CLASS}
              value={guestName}
              maxLength={LIMITS.shortText}
              onChange={(e) => setGuestName(e.target.value)}
              autoComplete="off"
            />
          </Field>
        ) : (
          <Field label={client.One}>
            <select className={INPUT_CLASS} value={studentId} onChange={(e) => setStudentId(e.target.value)}>
              {active.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </fieldset>

      <fieldset className={SECTION}>
        <legend className="px-1 font-display text-lg font-semibold">Serviço</legend>
        {services.map((s) => (
          <Option
            key={s.id}
            name={`${id}-service`}
            checked={s.id === service.id}
            onChange={() => setServiceId(s.id)}
            label={s.name}
            detail={formatService(s)}
          />
        ))}
      </fieldset>

      <fieldset className={SECTION}>
        <legend className="px-1 font-display text-lg font-semibold">Onde cabe</legend>
        {openings.length === 0 ? (
          <p className="text-sm text-muted">
            Nenhum espaço livre de {formatMinutes(service.minutes)} neste dia. Dá para marcar fora do expediente
            informando a hora.
          </p>
        ) : null}
        {listed.map((o) => (
          <Option
            key={o.key}
            name={`${id}-place`}
            checked={o === chosen}
            onChange={() => setPlace(o.key)}
            label={`${minutesToTime(o.start)} com ${o.professional.name}`}
            detail={o.rest ? `sobram ${formatMinutes(o.rest)}` : "encaixe exato"}
          />
        ))}
        <Option name={`${id}-place`} checked={!chosen} onChange={pickOther} label="Outro horário" />
        {!chosen ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Profissional">
              <select className={INPUT_CLASS} value={otherPro} onChange={(e) => setOtherPro(e.target.value)}>
                {professionals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Hora" required error={errorField === "start" ? error : null}>
              <input
                ref={startRef}
                type="time"
                className={INPUT_CLASS}
                value={otherStart}
                onChange={(e) => setOtherStart(e.target.value)}
              />
            </Field>
          </div>
        ) : null}
      </fieldset>

      {guest ? null : (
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
        {end ? `Marcar das ${start} às ${end}` : "Marcar atendimento"}
      </button>
    </form>
  );
};
