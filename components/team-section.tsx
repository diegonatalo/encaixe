"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, INPUT_CLASS } from "@/components/form-styles";
import { focusRecord, RecordList } from "@/components/record-list";
import { WeekdayPicker } from "@/components/weekday-picker";
import { useHoldReload, useKeptState, useStudio } from "@/hooks/use-studio";
import { fieldOfError } from "@/lib/field-error";
import { LIMITS } from "@/lib/limits";
import { formatProfessional, type ProfessionalDraft } from "@/lib/team";

const PAUSE_DEFAULT = { start: "12:00", end: "13:00" };

const EMPTY: ProfessionalDraft = {
  name: "",
  weekdays: [1, 2, 3, 4, 5],
  start: "09:00",
  end: "18:00",
  pause: PAUSE_DEFAULT,
  commission: 0,
};

/** Campo de cada erro de `saveProfessional`, para o erro aparecer junto dele. */
const ERROR_FIELDS = {
  name: ["Informe o nome do profissional"],
  commission: ["A comissão deve"],
  weekdays: ["Escolha pelo menos um dia"],
  end: ["Informe o início e o fim do expediente", "O fim do expediente"],
  pause: ["Informe o início e o fim da pausa", "O fim da pausa", "A pausa deve"],
} as const;

export const TeamSection = () => {
  const id = useId();
  const { professionals, saveProfessional, removeProfessional } = useStudio();
  const [draft, setDraft] = useKeptState("professional", "draft", EMPTY);
  /** `null`: formulário fechado; `"new"`: cadastro; senão, o profissional em edição. */
  const [formId, setFormId] = useKeptState<string | null>("professional", "formId", null);
  useHoldReload("professional", formId !== null);
  const [error, setError] = useState<string | null>(null);
  /** Por que um profissional da lista não foi excluído. */
  const [listError, setListError] = useState<string | null>(null);
  /** Aviso do que acabou de acontecer, lido pelo leitor de tela. */
  const [notice, setNotice] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const errorField = fieldOfError(error, ERROR_FIELDS);
  const editingId = formId === "new" ? null : formId;

  const focusField = (field: keyof typeof ERROR_FIELDS) =>
    formRef.current?.querySelector<HTMLElement>(`input[data-field="${field}"], [data-field="${field}"] button`)?.focus();

  const openForm = (target: string, initial: ProfessionalDraft) => {
    flushSync(() => {
      setDraft(initial);
      setFormId(target);
      setError(null);
    });
    focusField("name");
  };

  const startEditing = (professionalId: string) => {
    const found = professionals.find((p) => p.id === professionalId);
    if (!found) return;
    const { name, weekdays, start, end, pause, commission = 0 } = found;
    openForm(professionalId, { name, weekdays, start, end, pause, commission });
  };

  /** Fecha o formulário e devolve o foco a quem o abriu. */
  const close = () => {
    flushSync(() => {
      setFormId(null);
      setError(null);
    });
    if (editingId) focusRecord(listRef.current, editingId, "edit");
    else addRef.current?.focus();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = saveProfessional(draft, editingId);
    if (problem) {
      flushSync(() => setError(problem));
      const field = fieldOfError(problem, ERROR_FIELDS);
      if (field) focusField(field);
      return;
    }
    setNotice(editingId ? "Profissional salvo." : "Profissional adicionado.");
    close();
  };

  const handleRemove = (professionalId: string) => {
    const problem = removeProfessional(professionalId);
    if (!problem && formId === professionalId) setFormId(null);
    setListError(problem);
    setNotice(problem ? "" : "Profissional excluído.");
    return problem === null;
  };

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="text-2xl font-semibold focus:outline-none">
          Equipe
        </h2>
        {formId === null ? (
          <button ref={addRef} type="button" className={BUTTON_SECONDARY} onClick={() => openForm("new", EMPTY)}>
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
            Adicionar profissional
          </button>
        ) : null}
      </div>

      {formId !== null ? (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          aria-labelledby={`${id}-form-title`}
          className={`${CARD} flex flex-col gap-4 p-4 sm:p-5`}
          noValidate
        >
          <h3 id={`${id}-form-title`} className="text-lg font-semibold">
            {editingId ? "Editar profissional" : "Novo profissional"}
          </h3>
          <Field label="Nome do profissional" required error={errorField === "name" ? error : null}>
            <input
              data-field="name"
              className={INPUT_CLASS}
              value={draft.name}
              maxLength={LIMITS.shortText}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              autoComplete="off"
            />
          </Field>
          <div data-field="weekdays">
            <WeekdayPicker
              legend="Dias de trabalho"
              value={draft.weekdays}
              error={errorField === "weekdays" ? error : null}
              onChange={(weekdays) => setDraft({ ...draft, weekdays })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4 sm:max-w-sm">
            <Field label="Começa às">
              <input
                type="time"
                className={INPUT_CLASS}
                value={draft.start}
                onChange={(e) => setDraft({ ...draft, start: e.target.value })}
              />
            </Field>
            <Field label="Termina às" error={errorField === "end" ? error : null}>
              <input
                type="time"
                data-field="end"
                className={INPUT_CLASS}
                value={draft.end}
                onChange={(e) => setDraft({ ...draft, end: e.target.value })}
              />
            </Field>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={draft.pause !== null}
              onChange={(e) => setDraft({ ...draft, pause: e.target.checked ? PAUSE_DEFAULT : null })}
            />
            Pausa (almoço)
          </label>
          {draft.pause ? (
            <div className="grid grid-cols-2 gap-4 sm:max-w-sm">
              <Field label="Pausa das">
                <input
                  type="time"
                  className={INPUT_CLASS}
                  value={draft.pause.start}
                  onChange={(e) => setDraft({ ...draft, pause: { ...(draft.pause ?? PAUSE_DEFAULT), start: e.target.value } })}
                />
              </Field>
              <Field label="Até" error={errorField === "pause" ? error : null}>
                <input
                  type="time"
                  data-field="pause"
                  className={INPUT_CLASS}
                  value={draft.pause.end}
                  onChange={(e) => setDraft({ ...draft, pause: { ...(draft.pause ?? PAUSE_DEFAULT), end: e.target.value } })}
                />
              </Field>
            </div>
          ) : null}
          <div className="sm:max-w-sm">
            <Field
              label="Comissão (%)"
              hint="Parte de cada atendimento que fica com o profissional. Deixe 0 se não houver."
              error={errorField === "commission" ? error : null}
            >
              <input
                type="number"
                data-field="commission"
                min="0"
                max="100"
                step="0.01"
                inputMode="decimal"
                className={INPUT_CLASS}
                value={Number.isNaN(draft.commission) ? "" : draft.commission}
                onChange={(e) => setDraft({ ...draft, commission: e.target.valueAsNumber })}
              />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={BUTTON_PRIMARY}>
              Salvar profissional
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={close}>
              Cancelar
            </button>
          </div>
          {/* o erro de um campo aparece junto dele; aqui fica o limite da conta */}
          <p role="alert" className="text-sm font-medium text-danger empty:hidden">
            {error && !errorField ? error : ""}
          </p>
        </form>
      ) : null}

      <p role="status" className="sr-only">
        {notice}
      </p>

      <p role="alert" className="text-sm font-medium text-danger empty:hidden">
        {listError ?? ""}
      </p>

      {professionals.length === 0 ? (
        formId === null ? (
          <EmptyState title="Nenhum profissional cadastrado ainda.">
            Cadastre quem atende, mesmo que seja só você, com os dias e o horário de trabalho.
          </EmptyState>
        ) : null
      ) : (
        <RecordList
          noun="profissional"
          items={professionals.map((p) => ({ id: p.id, name: p.name, detail: formatProfessional(p) }))}
          onEdit={startEditing}
          onRemove={handleRemove}
          headingRef={headingRef}
          listRef={listRef}
        />
      )}
    </section>
  );
};
