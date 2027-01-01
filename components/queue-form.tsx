"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/components/field";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, INPUT_CLASS } from "@/components/form-styles";
import { ServicePicker } from "@/components/service-picker";
import { useWho, WhoPicker } from "@/components/who-picker";
import { useKeptState, type QueueDraft } from "@/hooks/use-studio";
import { cn } from "@/lib/cn";
import type { Professional, Service, Student } from "@/types/pilates";

type Props = {
  professionals: Professional[];
  services: Service[];
  students: Student[];
  /** A espera de quem entrar agora com esta escolha, em texto. */
  waitFor: (choice: Pick<QueueDraft, "serviceId" | "professionalId">) => string;
  /** Devolve a mensagem de erro, ou `null` quando entrou. */
  onSave: (draft: QueueDraft) => string | null;
  onCancel: () => void;
};

/** Põe na fila quem chegou sem hora, já dizendo quanto vai esperar. */
export const QueueForm = ({ professionals, services, students, waitFor, onSave, onCancel }: Props) => {
  const who = useWho(students);
  const [picked, setPicked] = useKeptState("appointment", "serviceId", services[0].id);
  const [professionalId, setProfessionalId] = useKeptState("appointment", "professionalId", "");
  const [error, setError] = useState<string | null>(null);
  /** O erro é do nome do avulso, e aparece junto dele. */
  const [onName, setOnName] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const guestRef = useRef<HTMLInputElement>(null);
  const serviceId = (services.find((s) => s.id === picked) ?? services[0]).id;
  const choice = { serviceId, professionalId: professionalId || null };

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = who.problem ?? onSave({ ...choice, ...who.person });
    if (!problem) return;
    flushSync(() => {
      setError(problem);
      setOnName(who.problem !== null);
    });
    if (who.problem) guestRef.current?.focus();
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-2xl flex-col gap-5" noValidate>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold focus:outline-none">
            Adicionar à fila
          </h1>
          <p className="text-muted">Para quem chegou sem hora marcada.</p>
        </div>
        <button type="button" className={BUTTON_SECONDARY} onClick={onCancel}>
          Voltar
        </button>
      </div>

      <WhoPicker who={who} error={onName ? error : null} guestRef={guestRef} />
      <ServicePicker services={services} value={serviceId} onChange={setPicked} />
      <div className={`${CARD} flex flex-col gap-3 p-4 sm:p-5`}>
        <Field label="Com quem">
          <select className={INPUT_CLASS} value={professionalId} onChange={(e) => setProfessionalId(e.target.value)}>
            <option value="">Quem estiver livre primeiro</option>
            {professionals.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <p role="status" className="font-semibold">
          {waitFor(choice)}
        </p>
      </div>

      <p role="alert" className="text-sm font-medium text-danger empty:hidden">
        {error && !onName ? error : ""}
      </p>
      <button type="submit" className={cn(BUTTON_PRIMARY, "min-h-12")}>
        Colocar na fila
      </button>
    </form>
  );
};
