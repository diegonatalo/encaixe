"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { EmptyState } from "@/components/empty-state";
import { Field } from "@/components/field";
import {
  BUTTON_DANGER,
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  CARD,
  INPUT_CLASS,
} from "@/components/form-styles";
import { PlanChange } from "@/components/plan-change";
import { useHoldReload, useKeptState, useStudio } from "@/hooks/use-studio";
import { formatCurrency } from "@/lib/payments";
import { countOf } from "@/lib/business";
import { LIMITS } from "@/lib/limits";
import { fieldOfError } from "@/lib/field-error";
import { formatWeeklyClasses, studentsOnPlan } from "@/lib/plans";
import type { Plan } from "@/types/pilates";

type Draft = { name: string; weeklyClasses: string; amount: string };

const EMPTY: Draft = { name: "", weeklyClasses: "2", amount: "" };

/** Campo de cada erro de `savePlan`, para o erro aparecer junto dele. */
const ERROR_FIELDS = {
  name: ["Informe o nome do plano", "Já existe um plano com esse nome"],
  amount: ["Informe um valor de mensalidade", "O valor da mensalidade passou"],
} as const;

const toDraft = (plan: Plan): Draft => ({
  name: plan.name,
  weeklyClasses: String(plan.weeklyClasses),
  amount: String(plan.amount),
});

export const PlansScreen = () => {
  const { ready, plans, students, savePlan, removePlan, business } = useStudio();
  const [draft, setDraft] = useKeptState<Draft>("plan", "draft", EMPTY);
  const [editingId, setEditingId] = useKeptState<string | null>("plan", "editingId", null);
  useHoldReload("plan", editingId !== null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  /** Aviso do que acabou de acontecer, lido pelo leitor de tela. */
  const [notice, setNotice] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const errorField = fieldOfError(error, ERROR_FIELDS);

  /** Foca um botão de um plano da lista (`edit`, `delete` ou `confirm`), depois do render. */
  const focusPlanButton = (planId: string, action: "edit" | "delete" | "confirm") =>
    listRef.current?.querySelector<HTMLElement>(`[data-plan="${planId}"][data-action="${action}"]`)?.focus();

  const reset = () => {
    setDraft(EMPTY);
    setEditingId(null);
    setError(null);
  };

  /** Sai da edição e devolve o foco ao "Editar" do plano. */
  const finishEditing = () => {
    const planId = editingId;
    flushSync(reset);
    if (planId) focusPlanButton(planId, "edit");
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = savePlan(
      {
        name: draft.name,
        weeklyClasses: Number(draft.weeklyClasses),
        amount: draft.amount.trim() === "" ? Number.NaN : Number(draft.amount),
      },
      editingId,
    );
    if (problem) {
      flushSync(() => setError(problem));
      // o erro aparece junto do campo, e o foco vai até ele
      const field = fieldOfError(problem, ERROR_FIELDS);
      (field === "name" ? nameRef : field === "amount" ? amountRef : null)?.current?.focus();
      return;
    }
    setNotice(editingId ? "Plano salvo." : "Plano adicionado.");
    if (editingId) finishEditing();
    else reset();
  };

  const startEditing = (plan: Plan) => {
    flushSync(() => {
      setDraft(toDraft(plan));
      setEditingId(plan.id);
      setError(null);
      setConfirmingId(null);
    });
    // o formulário fica acima da lista: o foco sobe até ele
    nameRef.current?.focus();
  };

  const askRemove = (planId: string) => {
    flushSync(() => setConfirmingId(planId));
    focusPlanButton(planId, "confirm");
  };

  const cancelRemove = (planId: string) => {
    flushSync(() => setConfirmingId(null));
    focusPlanButton(planId, "delete");
  };

  const handleRemove = (planId: string) => {
    const index = plans.findIndex((plan) => plan.id === planId);
    const problem = removePlan(planId);
    flushSync(() => {
      setError(problem);
      setConfirmingId(null);
      if (!problem && editingId === planId) reset();
    });
    if (problem) return focusPlanButton(planId, "delete");
    setNotice("Plano excluído.");
    // o foco vai para o plano seguinte (ou o anterior, se era o último)
    const neighbor = plans.filter((plan) => plan.id !== planId)[Math.min(index, plans.length - 2)];
    if (neighbor) focusPlanButton(neighbor.id, "edit");
    else headingRef.current?.focus();
  };

  /** Esc cancela a confirmação. */
  const onConfirmKeyDown = (event: KeyboardEvent, planId: string) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    cancelRemove(planId);
  };

  return (
    <main className="flex flex-col gap-6">
      <header>
        <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold focus:outline-none">
          Planos
        </h1>
        <p className="text-muted">
          Os seus planos mensais. Na ficha de cada {business.client.one} você escolhe o plano, e
          o valor pago fica registrado em cada mês.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className={`${CARD} flex flex-col gap-4 p-4 sm:p-5`}
        noValidate
      >
        <h2 className="text-lg font-semibold">
          {editingId ? "Editar plano" : "Novo plano"}
        </h2>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="Nome" required error={errorField === "name" ? error : null}>
            <input
              ref={nameRef}
              className={INPUT_CLASS}
              value={draft.name}
              maxLength={LIMITS.shortText}
              placeholder="Ex.: 2x por semana"
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              autoComplete="off"
            />
          </Field>
          <Field label={`${business.session.Many} por semana`}>
            <select
              className={INPUT_CLASS}
              value={draft.weeklyClasses}
              onChange={(e) =>
                setDraft({ ...draft, weeklyClasses: e.target.value })
              }
            >
              {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                <option key={count} value={count}>
                  {count}x
                </option>
              ))}
            </select>
          </Field>
          <Field label="Mensalidade (R$)" required error={errorField === "amount" ? error : null}>
            <input
              ref={amountRef}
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
        {editingId ? (
          <p className="text-sm text-muted">
            O valor novo vale para todos os {business.client.many} do plano, também nos meses ainda não pagos. Os meses
            já pagos mantêm o valor que foi pago.
          </p>
        ) : null}
        <PlanChange planId={editingId} amount={draft.amount} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={BUTTON_PRIMARY}>
            {editingId ? "Salvar plano" : "Adicionar plano"}
          </button>
          {editingId ? (
            <button type="button" className={BUTTON_SECONDARY} onClick={finishEditing}>
              Cancelar edição
            </button>
          ) : null}
        </div>
      </form>

      {/* os erros de um campo aparecem junto dele; aqui ficam os outros (excluir um plano em uso) */}
      <p role="alert" className="text-sm font-medium text-danger empty:hidden">
        {error && !errorField ? error : ""}
      </p>
      <p role="status" className="sr-only">
        {notice}
      </p>

      {!ready ? null : plans.length === 0 ? (
        <EmptyState title="Nenhum plano cadastrado ainda.">
          Cadastre os planos que você oferece, como 1x, 2x ou 3x por
          semana.
        </EmptyState>
      ) : (
        <ul ref={listRef} className={`${CARD} flex flex-col divide-y divide-line p-1.5`}>
          {plans.map((plan) => {
            const enrolled = studentsOnPlan(plan.id, students).length;
            const confirming = confirmingId === plan.id;
            return (
              <li
                key={plan.id}
                className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-semibold break-words">{plan.name}</p>
                  <p className="text-sm text-muted">
                    {[
                      // O nome costuma já ser a frequência; não repete.
                      plan.name === formatWeeklyClasses(plan.weeklyClasses)
                        ? null
                        : formatWeeklyClasses(plan.weeklyClasses),
                      formatCurrency(plan.amount),
                      countOf(enrolled, business.client),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {confirming ? (
                  <div
                    className="flex flex-wrap items-center gap-2"
                    onKeyDown={(event) => onConfirmKeyDown(event, plan.id)}
                  >
                    <p className="text-sm">Excluir este plano?</p>
                    <button
                      type="button"
                      data-plan={plan.id}
                      data-action="confirm"
                      className={BUTTON_DANGER}
                      onClick={() => handleRemove(plan.id)}
                    >
                      Confirmar exclusão
                    </button>
                    <button
                      type="button"
                      className={BUTTON_SECONDARY}
                      onClick={() => cancelRemove(plan.id)}
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-plan={plan.id}
                      data-action="edit"
                      className={BUTTON_SECONDARY}
                      onClick={() => startEditing(plan)}
                    >
                      Editar <span className="sr-only">plano {plan.name}</span>
                    </button>
                    <button
                      type="button"
                      data-plan={plan.id}
                      data-action="delete"
                      className={BUTTON_SECONDARY}
                      onClick={() => askRemove(plan.id)}
                    >
                      Excluir <span className="sr-only">plano {plan.name}</span>
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
};
