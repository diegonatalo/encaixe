"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ExportButton, type ExportFile } from "@/components/export-button";
import { Field } from "@/components/field";
import {
  BUTTON_DANGER,
  BUTTON_PRIMARY,
  BUTTON_SECONDARY,
  CARD,
  FOCUS_RING,
  INPUT_CLASS,
  LINK_BUTTON,
} from "@/components/form-styles";
import { businessOf, hasModule, recordFieldsOf } from "@/lib/business";
import { useKeptState } from "@/hooks/use-studio";
import { fieldOfError } from "@/lib/field-error";
import { todayKey } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { LIMITS } from "@/lib/limits";
import { exitOf, latestExit, withActive, withExit } from "@/lib/pauses";
import { formatCurrency } from "@/lib/payments";
import { findPlan, formatWeeklyClasses, slotsOverPlan } from "@/lib/plans";
import { formatSlot } from "@/lib/slots";
import {
  hasHealthData,
  studentsInSlot,
  validateNote,
  validateStudent,
  whatsappLink,
  withoutHealthData,
} from "@/lib/students";
import { listText } from "@/lib/text";
import type {
  ClassSlot,
  MonthlyFee,
  Plan,
  Student,
  StudioSettings,
} from "@/types/pilates";

type Props = {
  initial: Student;
  isNew: boolean;
  slots: ClassSlot[];
  plans: Plan[];
  settings: StudioSettings;
  /** Todos os alunos cadastrados, para calcular as vagas dos horários. */
  students: Student[];
  /** Horários fixos da agenda por serviço, já em texto; `undefined` na grade. */
  weekly?: { id: string; text: string }[];
  /** Encerra um deles na hora, sem esperar "Salvar": vale também para quem está inativo. */
  onEndWeekly?: (standingId: string) => void;
  /** O que continua na agenda se a pessoa ficar inativa. */
  marked?: string[];
  /** O que o rascunho muda nos meses ainda não pagos, ou `null`. */
  changeText?: (draft: Student) => string | null;
  /** O que a exclusão apaga junto, para a pergunta. */
  deletionText?: string;
  /** Diz se há algo digitado que fechar a aba perderia. */
  onDraft?: (dirty: boolean) => void;
  /** Aviso no alto da ficha, como o prazo de voltar que já passou. */
  notice?: { title: string; text: string } | null;
  /** Últimos atendimentos e uso do clube, na agenda por serviço. */
  history?: ReactNode;
  /** Saldo de reposições do aluno. */
  credits: number;
  /** Devolve a mensagem de erro se um horário fixo não tem vaga, ou `null` quando salvou. */
  onSave: (student: Student) => string | null;
  onCancel: () => void;
  onDelete: (studentId: string) => void;
  /** A ficha salva em texto, para entregar ao cliente (direito de acesso). */
  exportRecord: (student: Student) => ExportFile;
};

/** Campo de cada erro da ficha, para o erro aparecer junto dele e o foco ir até ele. */
const ERROR_FIELDS = {
  name: ["Informe o nome.", "O nome passou"],
  consent: ["Marque que o cliente autorizou"],
  phone: ["O telefone passou"],
  birthDate: ["Informe uma data de nascimento"],
  startedAt: ["Informe uma data de início"],
  exit: ["Informe a data de saída", "Informe uma data de saída", "A data de saída"],
  emergencyContact: ["O contato de emergência passou"],
  slots: ["O horário de "],
  plan: ["O plano escolhido não existe"],
  amount: ["Escolha um plano ou informe o valor", "Informe um valor de mensalidade", "O valor da mensalidade passou"],
  dueDay: ["O dia de vencimento"],
  note: ["A nota passou", "A ficha chegou ao limite"],
} as const;

type ErrorField = keyof typeof ERROR_FIELDS;

const SECTION = `${CARD} flex flex-col gap-4 p-4 sm:p-5`;
const LEGEND = "px-1 font-display text-lg font-semibold";
const WARNING = "rounded-lg bg-warn-soft px-3 py-2 text-sm wrap-anywhere text-warn-soft-fg";
const TEXTAREA = `${INPUT_CLASS} min-h-20`;

export const StudentForm = ({
  initial,
  isNew,
  slots,
  plans,
  settings,
  students,
  weekly,
  onEndWeekly,
  marked = [],
  changeText,
  deletionText = "A ficha é apagada, e não dá para desfazer.",
  onDraft,
  notice = null,
  history,
  credits,
  onSave,
  onCancel,
  onDelete,
  exportRecord,
}: Props) => {
  const id = useId();
  const [draft, setDraft] = useKeptState<Student>("record", `draft/${initial.id}`, initial);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [noteText, setNoteText] = useKeptState("record", `note/${initial.id}`, "");
  /** Há algo digitado que "Voltar" (ou recarregar a página) perderia. */
  const dirty = noteText.trim() !== "" || JSON.stringify(draft) !== JSON.stringify(initial);
  useEffect(() => onDraft?.(dirty), [onDraft, dirty]);
  const errorField = fieldOfError(error, ERROR_FIELDS);
  /** O erro do campo `field`, para o `Field` dele. */
  const errorOf = (field: ErrorField) => (errorField === field ? error : null);
  /** O horário fixo que a pessoa pediu para encerrar. */
  const [ending, setEnding] = useState<string | null>(null);
  const endRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const confirmLeaveRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const confirmDeleteRef = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const birthDateRef = useRef<HTMLInputElement>(null);
  const startedAtRef = useRef<HTMLInputElement>(null);
  const exitRef = useRef<HTMLInputElement>(null);
  const emergencyContactRef = useRef<HTMLInputElement>(null);
  const slotsRef = useRef<HTMLFieldSetElement>(null);
  const planRef = useRef<HTMLSelectElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const dueDayRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  /** O campo de um erro, para levar o foco até ele (só fora do render). */
  const fieldElement = (field: ErrorField): HTMLElement | null =>
    ({
      name: nameRef,
      consent: consentRef,
      phone: phoneRef,
      birthDate: birthDateRef,
      startedAt: startedAtRef,
      exit: exitRef,
      emergencyContact: emergencyContactRef,
      slots: slotsRef,
      plan: planRef,
      amount: amountRef,
      dueDay: dueDayRef,
      note: noteRef,
    })[field].current;

  // A ficha toma o lugar da lista: o foco vai para o título dela, e o leitor de tela lê qual ficha abriu.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  /** Mostra o erro e leva o foco ao campo dele (ou deixa onde está, se não for de um campo). */
  const showError = (problem: string) => {
    flushSync(() => setError(problem));
    const field = fieldOfError(problem, ERROR_FIELDS);
    if (field) fieldElement(field)?.focus();
  };

  /** "Voltar" fecha direto quando nada mudou; senão, pergunta antes. */
  const askLeave = () => {
    // uma data pela metade ainda não está no rascunho: só o campo sabe
    if (!dirty && !birthDateRef.current?.validity.badInput && !exitRef.current?.validity.badInput) return onCancel();
    flushSync(() => setConfirmingLeave(true));
    confirmLeaveRef.current?.focus();
  };

  const stay = () => {
    flushSync(() => setConfirmingLeave(false));
    backRef.current?.focus();
  };

  const askDelete = () => {
    flushSync(() => setConfirmingDelete(true));
    confirmDeleteRef.current?.focus();
  };

  const cancelDelete = () => {
    flushSync(() => setConfirmingDelete(false));
    deleteRef.current?.focus();
  };

  const askEnd = (standingId: string) => {
    flushSync(() => setEnding(standingId));
    endRef.current?.focus();
  };

  const cancelEnd = () => {
    const standingId = ending;
    flushSync(() => setEnding(null));
    slotsRef.current?.querySelector<HTMLElement>(`[data-standing="${standingId}"]`)?.focus();
  };

  /** A linha some com o botão: o foco vai para a seção. */
  const confirmEnd = (standingId: string) => {
    flushSync(() => {
      setEnding(null);
      onEndWeekly?.(standingId);
    });
    slotsRef.current?.focus();
  };
  /** A ficha como estava salva; a nova não tem. */
  const saved = isNew ? undefined : initial;
  const today = todayKey(settings.timeZone);
  /**
   * Fichas antigas podem ter textos acima do limite de hoje: o campo não corta o
   * que já existe, só não deixa crescer.
   */
  const lengthLimit = (limit: number, pick: (s: Student) => string) =>
    Math.max(limit, saved ? pick(saved).length : 0);
  const business = businessOf(settings);
  const { client } = business;
  // pela ficha salva: um campo de outro ramo não some enquanto a pessoa o esvazia
  const { record, emergencyContact, goals } = recordFieldsOf(business, initial);

  const setField = <K extends keyof Student>(key: K, value: Student[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const setHealth = <K extends keyof Student["health"]>(
    key: K,
    value: Student["health"][K],
  ) =>
    setDraft((current) => ({
      ...current,
      health: { ...current.health, [key]: value },
    }));

  /**
   * Marcar registra a data do consentimento; desmarcar revoga e apaga os dados de saúde
   * da ficha (só ao salvar: "Voltar" desfaz).
   */
  const setConsent = (consented: boolean) =>
    setDraft((current) =>
      consented ? { ...current, healthConsentAt: todayKey(settings.timeZone) } : withoutHealthData(current),
    );
  const consented = draft.healthConsentAt !== null;
  /** Apaga os dados de saúde de uma ficha antiga; o botão some, e o foco vai para a caixa. */
  const eraseHealth = () => {
    flushSync(() => setDraft((current) => withoutHealthData(current)));
    consentRef.current?.focus();
  };
  /** Ficha de antes do consentimento: os dados ficam como estão, sem edição, até marcar a caixa. */
  const unconsentedData = !consented && hasHealthData(draft);

  const fee = draft.monthlyFee;
  const selectedPlan = findPlan(fee?.planId ?? null, plans);
  const overPlan = slotsOverPlan(draft, plans);

  const setFee = (changes: Partial<MonthlyFee>) =>
    setDraft((current) =>
      current.monthlyFee
        ? { ...current, monthlyFee: { ...current.monthlyFee, ...changes } }
        : current,
    );

  const toggleSlot = (slotId: string) =>
    setField(
      "slotIds",
      draft.slotIds.includes(slotId)
        ? draft.slotIds.filter((id) => id !== slotId)
        : [...draft.slotIds, slotId],
    );

  /** A evolução com a nota nova, datada de hoje. */
  const withNote = (text: string): Student["evolution"] => [
    ...draft.evolution,
    { id: newId(), date: todayKey(settings.timeZone), text },
  ];

  const addNote = () => {
    const text = noteText.trim();
    if (!text) return;
    const problem = validateNote(text, draft.evolution.length);
    if (problem) {
      showError(problem);
      return;
    }
    setError(null);
    setField("evolution", withNote(text));
    setNoteText("");
  };

  const removeNote = (noteId: string) =>
    setField(
      "evolution",
      draft.evolution.filter((note) => note.id !== noteId),
    );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const candidate = { ...draft, name: draft.name.trim() };
    // a nota digitada e ainda não adicionada entra na ficha, com as regras do botão
    const note = noteText.trim();
    // uma data pela metade chega vazia, igual a "sem data": só o campo sabe que há algo digitado
    const halfTyped = birthDateRef.current?.validity.badInput
      ? "Informe uma data de nascimento válida."
      : exitRef.current?.validity.badInput
        ? "Informe uma data de saída válida."
        : null;
    const problem =
      validateStudent(candidate, plans, saved, today) ??
      halfTyped ??
      (note ? validateNote(note, draft.evolution.length) : null);
    if (problem) {
      showError(problem);
      return;
    }
    const refusal = onSave(note ? { ...candidate, evolution: withNote(note) } : candidate);
    if (refusal) showError(refusal);
  };

  /** Esc cancela a confirmação aberta (excluir ou sair sem salvar). */
  const onEscape = (event: KeyboardEvent, cancel: () => void) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    cancel();
  };

  const chatLink = whatsappLink(draft.phone);
  const feeChange = changeText?.(draft) ?? null;
  const stillMarked = !draft.active && marked.length > 0;
  const others = students.filter((s) => s.id !== draft.id);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
      <div className="flex items-center justify-between gap-3">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold focus:outline-none">
          {isNew ? `Novo ${client.one}` : draft.name || client.One}
        </h1>
        {confirmingLeave ? null : (
          <button ref={backRef} type="button" className={BUTTON_SECONDARY} onClick={askLeave}>
            Voltar
          </button>
        )}
      </div>
      {confirmingLeave ? (
        <div
          role="group"
          aria-labelledby={`${id}-leave-title`}
          className="flex flex-col gap-3 rounded-xl bg-warn-soft p-4 text-sm text-warn-soft-fg"
          onKeyDown={(event) => onEscape(event, stay)}
        >
          <p id={`${id}-leave-title`}>Sair sem salvar? O que você mudou nesta ficha será perdido.</p>
          <div className="flex flex-wrap gap-2">
            <button ref={confirmLeaveRef} type="button" className={BUTTON_DANGER} onClick={onCancel}>
              Sair sem salvar
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={stay}>
              Continuar editando
            </button>
          </div>
        </div>
      ) : null}

      {notice ? (
        <p className="rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm wrap-anywhere text-warn-soft-fg">
          <strong>{notice.title}:</strong> {notice.text}
        </p>
      ) : null}

      <fieldset className={SECTION}>
        <legend className={LEGEND}>Dados básicos</legend>
        <Field label="Nome" required error={errorOf("name")}>
          <input
            ref={nameRef}
            className={INPUT_CLASS}
            value={draft.name}
            maxLength={lengthLimit(LIMITS.shortText, (s) => s.name)}
            onChange={(e) => setField("name", e.target.value)}
            autoComplete="off"
          />
        </Field>
        <Field label="Telefone (com DDD)" error={errorOf("phone")}>
          <input
            ref={phoneRef}
            type="tel"
            className={INPUT_CLASS}
            value={draft.phone}
            maxLength={lengthLimit(LIMITS.phone, (s) => s.phone)}
            onChange={(e) => setField("phone", e.target.value)}
          />
        </Field>
        {chatLink ? (
          <a
            href={chatLink}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK_BUTTON}
          >
            Abrir conversa no WhatsApp
          </a>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Data de nascimento" error={errorOf("birthDate")}>
            <input
              ref={birthDateRef}
              type="date"
              className={INPUT_CLASS}
              value={draft.birthDate ?? ""}
              onChange={(e) => setField("birthDate", e.target.value || null)}
            />
          </Field>
          <Field label={`${client.One} desde`} error={errorOf("startedAt")}>
            <input
              ref={startedAtRef}
              type="date"
              className={INPUT_CLASS}
              value={draft.startedAt}
              onChange={(e) => setField("startedAt", e.target.value)}
            />
          </Field>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={draft.active}
            onChange={(e) => {
              const active = e.target.checked;
              setDraft((current) => withActive(current, active, todayKey(settings.timeZone), saved));
            }}
          />
          {client.One} ativo
        </label>
        {draft.active ? null : (
          <Field
            label="Saiu em"
            hint="As mensalidades que venceram até essa data continuam em aberto."
            error={errorOf("exit")}
          >
            <input
              ref={exitRef}
              type="date"
              max={latestExit(draft, today)}
              className={INPUT_CLASS}
              value={exitOf(draft) ?? ""}
              onChange={(e) => {
                const exit = e.target.value || null;
                setDraft((current) => withExit(current, exit));
              }}
            />
          </Field>
        )}
        <p role="status" className={stillMarked ? WARNING : "sr-only"}>
          {stillMarked ? `Continua na agenda: ${listText(marked)}. Se não vem mais, desmarque lá.` : ""}
        </p>
        {emergencyContact ? (
          <Field label={emergencyContact.label} error={errorOf("emergencyContact")}>
            <input
              ref={emergencyContactRef}
              className={INPUT_CLASS}
              value={draft.health.emergencyContact}
              maxLength={lengthLimit(LIMITS.shortText, (s) => s.health.emergencyContact)}
              onChange={(e) => setHealth("emergencyContact", e.target.value)}
            />
          </Field>
        ) : null}
      </fieldset>

      <fieldset
        ref={slotsRef}
        tabIndex={-1}
        aria-describedby={errorField === "slots" ? `${id}-slots-error` : undefined}
        className={`${SECTION} focus:outline-none`}
      >
        <legend className={LEGEND}>Horários fixos</legend>
        {errorField === "slots" ? (
          <p id={`${id}-slots-error`} className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
        {hasModule(business, "makeup") ? (
          <p className="text-sm">
            Créditos de reposição: <strong>{credits}</strong>
          </p>
        ) : null}
        {weekly ? (
          <>
            {weekly.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {weekly.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 wrap-anywhere">{item.text}</span>
                    {ending === item.id ? (
                      <div
                        role="group"
                        aria-labelledby={`${id}-end-title`}
                        className="flex w-full flex-wrap items-center gap-2 text-sm"
                        onKeyDown={(event) => onEscape(event, cancelEnd)}
                      >
                        <p id={`${id}-end-title`} className="w-full">
                          Encerrar este horário fixo? As próximas semanas ficam livres. Dos dias que já passaram, fica só o
                          que teve presença, falta ou recebimento.
                        </p>
                        <button ref={endRef} type="button" className={BUTTON_DANGER} onClick={() => confirmEnd(item.id)}>
                          Confirmar e encerrar
                        </button>
                        <button type="button" className={BUTTON_SECONDARY} onClick={cancelEnd}>
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-standing={item.id}
                        className={BUTTON_SECONDARY}
                        onClick={() => askEnd(item.id)}
                      >
                        Encerrar horário fixo <span className="sr-only">{item.text}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">
                Nenhum. Para criar, marque um atendimento na agenda com a opção de repetir toda semana.
              </p>
            )}
          </>
        ) : slots.length === 0 ? (
          <p className="text-sm text-muted">
            Cadastre horários na aba Horários para marcar os horários fixos do {client.one}.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {slots.map((slot) => {
              const checked = draft.slotIds.includes(slot.id);
              const taken = studentsInSlot(slot.id, others).length;
              const full = taken >= settings.capacity;
              return (
                <li key={slot.id}>
                  <label className="flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="size-5 accent-primary"
                      checked={checked}
                      disabled={full && !checked}
                      onChange={() => toggleSlot(slot.id)}
                    />
                    <span>
                      {formatSlot(slot, settings.sessionMinutes)}{" "}
                      <span className="text-muted">
                        ({full ? "lotado" : `${taken}/${settings.capacity}`})
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      {history}

      {record ? (
        <fieldset className={SECTION}>
          <legend className={LEGEND}>{record.legend}</legend>
          {hasModule(business, "healthRecord") ? null : (
            <p className="text-sm text-muted">
              Preenchidos quando a conta usava outro tipo de negócio. Continuam guardados até você apagar.
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <label className="flex items-start gap-3 text-sm font-medium">
              <input
                ref={consentRef}
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-primary"
                checked={consented}
                aria-describedby={
                  errorField === "consent" ? `${id}-consent-hint ${id}-consent-error` : `${id}-consent-hint`
                }
                aria-invalid={errorField === "consent" || undefined}
                onChange={(e) => setConsent(e.target.checked)}
              />
              O {client.one} autorizou guardar estes dados
            </label>
            <p id={`${id}-consent-hint`} className="pl-8 text-xs font-normal text-muted">
              São dados de saúde, sensíveis pela LGPD. Preencher é opcional; marque só com o{" "}
              <Link href="/termos/consentimento" className="underline underline-offset-2">
                termo de consentimento
              </Link>{" "}
              assinado. Desmarcar apaga os dados desta seção ao salvar.
              {consented && draft.healthConsentAt
                ? ` Autorização registrada em ${draft.healthConsentAt.split("-").reverse().join("/")}.`
                : ""}
            </p>
            {errorField === "consent" ? (
              <p id={`${id}-consent-error`} className="pl-8 text-sm font-medium text-danger">
                {error}
              </p>
            ) : null}
          </div>
          {unconsentedData ? (
            <div className="flex flex-col items-start gap-2 rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn-soft-fg">
              <p>
                Esta ficha tem dados de antes do registro da autorização. Eles continuam guardados, mas só podem ser
                editados depois de marcar a caixa.
              </p>
              <button type="button" className={`rounded font-medium underline underline-offset-4 ${FOCUS_RING}`} onClick={eraseHealth}>
                O {client.one} não autorizou: apagar estes dados
              </button>
            </div>
          ) : null}
          {(["injuries", "surgeries", "restrictions"] as const).map((key) => {
            const field = record[key];
            return field ? (
              <Field key={key} label={field.label}>
                <textarea
                  className={TEXTAREA}
                  value={draft.health[key]}
                  disabled={!consented}
                  maxLength={lengthLimit(LIMITS.longText, (s) => s.health[key])}
                  onChange={(e) => setHealth(key, e.target.value)}
                />
              </Field>
            ) : null;
          })}
          {record.clearance ? (
            <label className="flex items-center gap-3 text-sm font-medium">
              <input
                type="checkbox"
                className="size-5 accent-primary"
                checked={draft.health.medicalClearance}
                disabled={!consented}
                onChange={(e) => setHealth("medicalClearance", e.target.checked)}
              />
              {record.clearance}
            </label>
          ) : null}
        </fieldset>
      ) : null}

      <fieldset className={SECTION}>
        <legend className={LEGEND}>{business.attention.legend}</legend>
        <Field label={business.attention.label} hint={business.attention.hint}>
          <textarea
            className={TEXTAREA}
            value={draft.attention}
            maxLength={lengthLimit(LIMITS.longText, (s) => s.attention)}
            onChange={(e) => setField("attention", e.target.value)}
          />
        </Field>
        {goals ? (
          <Field label={goals.label}>
            <textarea
              className={TEXTAREA}
              value={draft.goals}
              maxLength={lengthLimit(LIMITS.longText, (s) => s.goals)}
              onChange={(e) => setField("goals", e.target.value)}
            />
          </Field>
        ) : null}
      </fieldset>

      <fieldset className={SECTION}>
        <legend className={LEGEND}>Mensalidade</legend>
        <label className="flex items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={fee !== null}
            onChange={(e) =>
              setField(
                "monthlyFee",
                e.target.checked
                  ? {
                      planId: plans[0]?.id ?? null,
                      customAmount: null,
                      dueDay: 5,
                    }
                  : null,
              )
            }
          />
          Cobrar mensalidade
        </label>
        {fee ? (
          <>
            {plans.length === 0 && weekly ? null : plans.length === 0 ? (
              <p className="text-sm text-muted">
                Nenhum plano cadastrado. Cadastre os planos na aba Planos ou
                informe um valor combinado abaixo.
              </p>
            ) : (
              <Field label="Plano" error={errorOf("plan")}>
                <select
                  ref={planRef}
                  className={INPUT_CLASS}
                  value={fee.planId ?? ""}
                  onChange={(e) =>
                    setFee({
                      planId: e.target.value || null,
                      customAmount: e.target.value ? null : fee.customAmount,
                    })
                  }
                >
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name} — {formatCurrency(plan.amount)}
                    </option>
                  ))}
                  <option value="">Sem plano (valor combinado)</option>
                </select>
              </Field>
            )}
            {selectedPlan ? (
              <label className="flex items-center gap-3 text-sm font-medium">
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  checked={fee.customAmount !== null}
                  onChange={(e) =>
                    setFee({
                      customAmount: e.target.checked ? selectedPlan.amount : null,
                    })
                  }
                />
                Valor diferente do plano (desconto ou valor combinado)
              </label>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              {fee.customAmount !== null || !selectedPlan ? (
                <Field label="Valor (R$)" error={errorOf("amount")}>
                  <input
                    ref={amountRef}
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    className={INPUT_CLASS}
                    value={
                      fee.customAmount === null || Number.isNaN(fee.customAmount)
                        ? ""
                        : fee.customAmount
                    }
                    onChange={(e) =>
                      setFee({ customAmount: e.target.valueAsNumber })
                    }
                  />
                </Field>
              ) : null}
              <Field label="Dia de vencimento" error={errorOf("dueDay")}>
                <input
                  ref={dueDayRef}
                  type="number"
                  min="1"
                  max="31"
                  inputMode="numeric"
                  className={INPUT_CLASS}
                  value={Number.isNaN(fee.dueDay) ? "" : fee.dueDay}
                  onChange={(e) => setFee({ dueDay: e.target.valueAsNumber })}
                />
              </Field>
            </div>
            {selectedPlan && overPlan > 0 ? (
              <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn-soft-fg">
                Este plano dá direito a{" "}
                {formatWeeklyClasses(selectedPlan.weeklyClasses)}, mas o {client.one}{" "}
                tem {draft.slotIds.length} horários fixos.
              </p>
            ) : null}
          </>
        ) : null}
        <p role="status" className={feeChange ? WARNING : "sr-only"}>
          {feeChange ?? ""}
        </p>
      </fieldset>

      <fieldset className={SECTION}>
        <legend className={LEGEND}>{business.evolution.legend}</legend>
        <Field label={business.evolution.label} error={errorOf("note")}>
          <textarea
            ref={noteRef}
            className={TEXTAREA}
            value={noteText}
            maxLength={LIMITS.noteText}
            onChange={(e) => setNoteText(e.target.value)}
          />
        </Field>
        <div>
          <button type="button" className={BUTTON_SECONDARY} onClick={addNote}>
            Adicionar nota
          </button>
        </div>
        {draft.evolution.length > 0 ? (
          <ul className="flex flex-col gap-3">
            {[...draft.evolution].reverse().map((note) => (
              <li
                key={note.id}
                className="flex items-start justify-between gap-3 border-t border-line pt-3 text-sm"
              >
                <div>
                  <p className="text-xs text-muted">
                    {note.date.split("-").reverse().join("/")}
                  </p>
                  <p className="whitespace-pre-wrap">{note.text}</p>
                </div>
                <button
                  type="button"
                  className={LINK_BUTTON}
                  onClick={() => removeNote(note.id)}
                >
                  Remover nota
                  <span className="sr-only">
                    {" "}
                    de {note.date.split("-").reverse().join("/")}: {note.text.slice(0, 40)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </fieldset>

      {!isNew ? (
        <section aria-labelledby={`${id}-export-title`} className={SECTION}>
          <h2 id={`${id}-export-title`} className={LEGEND}>
            Cópia da ficha
          </h2>
          <p className="text-sm text-muted">
            Para entregar ao {client.one} quando ele pedir os próprios dados. O arquivo leva a ficha como está salva.
          </p>
          <ExportButton
            label="Baixar ficha"
            makeFile={() => exportRecord(initial)}
            warning={
              <p>
                O arquivo pode ter dados de saúde e sai do app sem senha. Entregue só ao próprio {client.one} (ou
                ao responsável) e apague a cópia do aparelho depois.
              </p>
            }
          />
        </section>
      ) : null}

      {/* os erros de um campo aparecem junto dele; aqui ficam os outros (textos longos demais) */}
      {error && !errorField ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={BUTTON_PRIMARY}>
          Salvar {client.one}
        </button>
        {!isNew ? (
          confirmingDelete ? (
            <div className="flex w-full flex-wrap items-center gap-3" onKeyDown={(event) => onEscape(event, cancelDelete)}>
              <p id={`${id}-deletion`} className={`w-full ${WARNING}`}>
                {deletionText}
                {initial.active
                  ? ` Para guardar o histórico, cancele, desmarque “${client.One} ativo” e salve: a pessoa sai da agenda, e os registros ficam.`
                  : ""}
              </p>
              <button
                ref={confirmDeleteRef}
                type="button"
                aria-describedby={`${id}-deletion`}
                className={BUTTON_DANGER}
                onClick={() => onDelete(draft.id)}
              >
                Confirmar exclusão
              </button>
              <button
                type="button"
                className={BUTTON_SECONDARY}
                onClick={cancelDelete}
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              ref={deleteRef}
              type="button"
              className={BUTTON_SECONDARY}
              onClick={askDelete}
            >
              Excluir {client.one}
            </button>
          )
        ) : null}
      </div>
    </form>
  );
};
