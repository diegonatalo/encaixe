"use client";

import { useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, INPUT_CLASS } from "@/components/form-styles";
import { focusRecord, RecordList } from "@/components/record-list";
import { hasModule } from "@/lib/business";
import { useHoldReload, useKeptState, useStudio } from "@/hooks/use-studio";
import { fieldOfError } from "@/lib/field-error";
import { LIMITS } from "@/lib/limits";
import { formatDays, formatService, RETURN_DAYS, SERVICE_MINUTES } from "@/lib/services";

const EMPTY = { name: "", minutes: "", price: "", hasGap: false, gapAfter: "", gapMinutes: "", returnDays: "" };

/** Campo de cada erro de `saveService`, para o erro aparecer junto dele. */
const ERROR_FIELDS = {
  name: ["Informe o nome do serviço", "Já existe um serviço"],
  minutes: ["A duração deve"],
  price: ["Informe o preço", "O preço passou"],
  gapAfter: ["A pausa deve começar"],
  gapMinutes: ["A pausa deve durar"],
  returnDays: ["O prazo para voltar"],
} as const;

const toNumber = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));

export const ServicesSection = () => {
  const { services, business, saveService, removeService } = useStudio();
  const [draft, setDraft] = useKeptState("service", "draft", EMPTY);
  const [editingId, setEditingId] = useKeptState<string | null>("service", "editingId", null);
  useHoldReload("service", editingId !== null);
  const [error, setError] = useState<string | null>(null);
  /** Por que um serviço da lista não foi excluído. */
  const [listError, setListError] = useState<string | null>(null);
  /** Aviso do que acabou de acontecer, lido pelo leitor de tela. */
  const [notice, setNotice] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const minutesRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const gapAfterRef = useRef<HTMLInputElement>(null);
  const gapMinutesRef = useRef<HTMLInputElement>(null);
  const returnRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const errorField = fieldOfError(error, ERROR_FIELDS);
  // o que foi preenchido em outro ramo continua à vista ao editar, para dar para mudar ou apagar
  const editing = services.find((s) => s.id === editingId);
  const showsGap = hasModule(business, "gap") || Boolean(editing?.gap);
  const showsReturn = hasModule(business, "return") || Boolean(editing?.returnDays);

  const reset = () => {
    setDraft(EMPTY);
    setEditingId(null);
    setError(null);
  };

  /** Sai da edição e devolve o foco ao "Editar" do serviço. */
  const finishEditing = () => {
    const id = editingId;
    flushSync(reset);
    if (id) focusRecord(listRef.current, id, "edit");
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = saveService(
      {
        name: draft.name,
        minutes: toNumber(draft.minutes),
        price: toNumber(draft.price),
        ...(draft.hasGap ? { gap: { after: toNumber(draft.gapAfter), minutes: toNumber(draft.gapMinutes) } } : {}),
        ...(draft.returnDays.trim() ? { returnDays: toNumber(draft.returnDays) } : {}),
      },
      editingId,
    );
    if (problem) {
      flushSync(() => setError(problem));
      const field = fieldOfError(problem, ERROR_FIELDS);
      const refs = {
        name: nameRef,
        minutes: minutesRef,
        price: priceRef,
        gapAfter: gapAfterRef,
        gapMinutes: gapMinutesRef,
        returnDays: returnRef,
      };
      if (field) refs[field].current?.focus();
      return;
    }
    setNotice(editingId ? "Serviço salvo." : "Serviço adicionado.");
    if (editingId) return finishEditing();
    flushSync(reset);
    // quem cadastra um serviço costuma cadastrar o próximo
    nameRef.current?.focus();
  };

  const startEditing = (id: string) => {
    const service = services.find((s) => s.id === id);
    if (!service) return;
    flushSync(() => {
      setDraft({
        name: service.name,
        minutes: String(service.minutes),
        price: String(service.price),
        hasGap: Boolean(service.gap),
        gapAfter: service.gap ? String(service.gap.after) : "",
        gapMinutes: service.gap ? String(service.gap.minutes) : "",
        returnDays: service.returnDays ? String(service.returnDays) : "",
      });
      setEditingId(id);
      setError(null);
    });
    // o formulário fica acima da lista: o foco sobe até ele
    nameRef.current?.focus();
  };

  const handleRemove = (id: string) => {
    const problem = removeService(id);
    if (!problem && editingId === id) reset();
    setListError(problem);
    setNotice(problem ? "" : "Serviço excluído.");
    return problem === null;
  };

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold focus:outline-none">
          Serviços
        </h1>
        <p className="text-muted">O que você faz, quanto dura e quanto custa.</p>
      </header>

      <form onSubmit={handleSubmit} className={`${CARD} flex flex-col gap-4 p-4 sm:p-5`} noValidate>
        <h2 className="text-lg font-semibold">{editingId ? "Editar serviço" : "Novo serviço"}</h2>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="Nome" required error={errorField === "name" ? error : null}>
            <input
              ref={nameRef}
              className={INPUT_CLASS}
              value={draft.name}
              maxLength={LIMITS.shortText}
              placeholder="Ex.: Corte"
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              autoComplete="off"
            />
          </Field>
          <Field label="Duração (min)" required error={errorField === "minutes" ? error : null}>
            <input
              ref={minutesRef}
              type="number"
              min={SERVICE_MINUTES.min}
              max={SERVICE_MINUTES.max}
              step="5"
              inputMode="numeric"
              className={INPUT_CLASS}
              value={draft.minutes}
              onChange={(e) => setDraft({ ...draft, minutes: e.target.value })}
            />
          </Field>
          <Field label="Preço (R$)" required error={errorField === "price" ? error : null}>
            <input
              ref={priceRef}
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              className={INPUT_CLASS}
              value={draft.price}
              onChange={(e) => setDraft({ ...draft, price: e.target.value })}
            />
          </Field>
        </div>
        {showsReturn ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Voltar em (dias)"
              hint="Opcional. Quem passar do prazo sem nada marcado aparece em Clientes."
              error={errorField === "returnDays" ? error : null}
            >
              <input
                ref={returnRef}
                type="number"
                min={RETURN_DAYS.min}
                max={RETURN_DAYS.max}
                step="1"
                inputMode="numeric"
                className={INPUT_CLASS}
                value={draft.returnDays}
                onChange={(e) => setDraft({ ...draft, returnDays: e.target.value })}
              />
            </Field>
          </div>
        ) : null}
        {showsGap ? (
          <div className="flex flex-col gap-4">
            <label className="flex items-start gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-primary"
                checked={draft.hasGap}
                onChange={(e) => setDraft({ ...draft, hasGap: e.target.checked })}
              />
              <span>
                Tem pausa no meio
                <span className="block font-normal text-muted">
                  Enquanto a cor age, o profissional fica livre para atender outra pessoa.
                </span>
              </span>
            </label>
            {draft.hasGap ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="A pausa começa depois de (min)" required error={errorField === "gapAfter" ? error : null}>
                  <input
                    ref={gapAfterRef}
                    type="number"
                    min={SERVICE_MINUTES.min}
                    step="5"
                    inputMode="numeric"
                    className={INPUT_CLASS}
                    value={draft.gapAfter}
                    onChange={(e) => setDraft({ ...draft, gapAfter: e.target.value })}
                  />
                </Field>
                <Field
                  label="Duração da pausa (min)"
                  hint="Já conta na duração do serviço."
                  required
                  error={errorField === "gapMinutes" ? error : null}
                >
                  <input
                    ref={gapMinutesRef}
                    type="number"
                    min={SERVICE_MINUTES.min}
                    step="5"
                    inputMode="numeric"
                    className={INPUT_CLASS}
                    value={draft.gapMinutes}
                    onChange={(e) => setDraft({ ...draft, gapMinutes: e.target.value })}
                  />
                </Field>
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={BUTTON_PRIMARY}>
            {editingId ? "Salvar serviço" : "Adicionar serviço"}
          </button>
          {editingId ? (
            <button type="button" className={BUTTON_SECONDARY} onClick={finishEditing}>
              Cancelar edição
            </button>
          ) : null}
        </div>
        {/* o erro de um campo aparece junto dele; aqui fica o limite da conta */}
        <p role="alert" className="text-sm font-medium text-danger empty:hidden">
          {error && !errorField ? error : ""}
        </p>
      </form>

      <p role="status" className="sr-only">
        {notice}
      </p>

      <p role="alert" className="text-sm font-medium text-danger empty:hidden">
        {listError ?? ""}
      </p>

      {services.length === 0 ? (
        <EmptyState title="Nenhum serviço cadastrado ainda.">
          Cadastre o que você faz, com a duração e o preço de cada um.
        </EmptyState>
      ) : (
        <RecordList
          noun="serviço"
          items={services.map((s) => ({ id: s.id, name: s.name, detail: `${formatService(s)}${s.returnDays ? ` · voltar em ${formatDays(s.returnDays)}` : ""}` }))}
          onEdit={startEditing}
          onRemove={handleRemove}
          headingRef={headingRef}
          listRef={listRef}
        />
      )}
    </div>
  );
};
