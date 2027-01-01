"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Field } from "@/components/field";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, INPUT_CLASS } from "@/components/form-styles";
import { PlanChange } from "@/components/plan-change";
import { focusRecord, RecordList } from "@/components/record-list";
import { useHoldReload, useKeptState, useStudio } from "@/hooks/use-studio";
import { countOf } from "@/lib/business";
import { fieldOfError } from "@/lib/field-error";
import { LIMITS } from "@/lib/limits";
import { formatCurrency } from "@/lib/payments";
import { CLUB_VISITS, studentsOnPlan } from "@/lib/plans";
import type { Plan } from "@/types/pilates";

const EMPTY = { name: "", serviceId: "", visits: "4", amount: "" };

/** Campo de cada erro de `savePlan`, para o erro aparecer junto dele. */
const ERROR_FIELDS = {
  name: ["Informe o nome do plano", "Já existe um plano"],
  serviceId: ["Escolha o serviço do clube"],
  visits: ["Os atendimentos por mês"],
  amount: ["Informe um valor de mensalidade", "O valor da mensalidade passou"],
} as const;

const toNumber = (text: string) => (text.trim() === "" ? Number.NaN : Number(text));

/** Clube: uma mensalidade que inclui alguns atendimentos por mês. */
export const ClubSection = () => {
  const id = useId();
  const { plans, services, students, business, savePlan, removePlan } = useStudio();
  const [draft, setDraft] = useKeptState("club", "draft", EMPTY);
  /** `null`: formulário fechado; `"new"`: cadastro; senão, o plano em edição. */
  const [formId, setFormId] = useKeptState<string | null>("club", "formId", null);
  useHoldReload("club", formId !== null);
  const [error, setError] = useState<string | null>(null);
  /** Por que um plano da lista não foi excluído. */
  const [listError, setListError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const errorField = fieldOfError(error, ERROR_FIELDS);
  const errorOf = (field: keyof typeof ERROR_FIELDS) => (errorField === field ? error : null);
  const editingId = formId === "new" ? null : formId;

  const focusField = (field: keyof typeof ERROR_FIELDS) =>
    formRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus();

  const openForm = (target: string, initial: typeof EMPTY) => {
    flushSync(() => {
      setDraft(initial);
      setFormId(target);
      setError(null);
    });
    focusField("name");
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
    const problem = savePlan(
      {
        name: draft.name,
        amount: toNumber(draft.amount),
        // a frequência semanal é dos planos da grade; aqui vale o clube
        weeklyClasses: 1,
        club: { serviceId: draft.serviceId, visits: toNumber(draft.visits) },
      },
      editingId,
    );
    if (problem) {
      flushSync(() => setError(problem));
      const field = fieldOfError(problem, ERROR_FIELDS);
      if (field) focusField(field);
      return;
    }
    setNotice("Plano do clube salvo.");
    close();
  };

  const startEditing = (planId: string) => {
    const plan = plans.find((p) => p.id === planId);
    if (!plan) return;
    openForm(planId, {
      name: plan.name,
      serviceId: plan.club?.serviceId ?? "",
      visits: String(plan.club?.visits ?? 4),
      amount: String(plan.amount),
    });
  };

  const handleRemove = (planId: string) => {
    const problem = removePlan(planId);
    if (!problem && formId === planId) setFormId(null);
    setListError(problem);
    setNotice(problem ? "" : "Plano excluído.");
    return problem === null;
  };

  const detailOf = (plan: Plan) => {
    const service = services.find((s) => s.id === plan.club?.serviceId)?.name;
    return [
      plan.club ? `${plan.club.visits}x ${service ?? "serviço"} por mês` : null,
      formatCurrency(plan.amount),
      countOf(studentsOnPlan(plan.id, students).length, business.client),
    ]
      .filter(Boolean)
      .join(" · ");
  };

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="text-2xl font-semibold focus:outline-none">
            Clube
          </h2>
          <p className="text-muted">Mensalidade que inclui atendimentos. Escolha o plano na ficha do {business.client.one}.</p>
        </div>
        {formId === null && services.length > 0 ? (
          <button
            ref={addRef}
            type="button"
            className={BUTTON_SECONDARY}
            onClick={() => openForm("new", { ...EMPTY, serviceId: services[0].id })}
          >
            Adicionar plano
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
            {editingId ? "Editar plano" : "Novo plano"}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome do plano" required error={errorOf("name")}>
              <input
                data-field="name"
                className={INPUT_CLASS}
                value={draft.name}
                maxLength={LIMITS.shortText}
                placeholder="Ex.: Clube do corte"
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                autoComplete="off"
              />
            </Field>
            <Field label="Serviço incluído" error={errorOf("serviceId")}>
              <select
                data-field="serviceId"
                className={INPUT_CLASS}
                value={draft.serviceId}
                onChange={(e) => setDraft({ ...draft, serviceId: e.target.value })}
              >
                {services.some((s) => s.id === draft.serviceId) ? null : <option value="">Escolha</option>}
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Atendimentos por mês" required error={errorOf("visits")}>
              <input
                data-field="visits"
                type="number"
                min={CLUB_VISITS.min}
                max={CLUB_VISITS.max}
                inputMode="numeric"
                className={INPUT_CLASS}
                value={draft.visits}
                onChange={(e) => setDraft({ ...draft, visits: e.target.value })}
              />
            </Field>
            <Field label="Mensalidade (R$)" required error={errorOf("amount")}>
              <input
                data-field="amount"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                className={INPUT_CLASS}
                value={draft.amount}
                onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
              />
            </Field>
          </div>
          <PlanChange planId={editingId} amount={draft.amount} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={BUTTON_PRIMARY}>
              Salvar plano
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={close}>
              Cancelar
            </button>
          </div>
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

      {plans.length > 0 ? (
        <RecordList
          noun="plano"
          items={plans.map((p) => ({ id: p.id, name: p.name, detail: detailOf(p) }))}
          onEdit={startEditing}
          onRemove={handleRemove}
          headingRef={headingRef}
          listRef={listRef}
        />
      ) : null}
    </section>
  );
};
