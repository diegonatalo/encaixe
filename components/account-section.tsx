"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { BUTTON_DANGER, BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, INPUT_CLASS } from "@/components/form-styles";
import { useAccount } from "@/hooks/use-account";
import { authClient } from "@/lib/auth-client";
import { ACCOUNT_HEADER, deleteErrorMessage, NAME_MAX } from "@/lib/auth-form";
import { PRIVACY_EMAIL } from "@/lib/site";

/**
 * Navegação completa de propósito, não `router.push`: descarta o store e o
 * cache do roteador, para nada da conta ficar na memória da aba depois de sair.
 */
const leave = () => window.location.assign(new URL("/", window.location.origin));

export const AccountSection = () => {
  const id = useId();
  const account = useAccount();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [password, setPassword] = useState("");
  const deleteRef = useRef<HTMLButtonElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  /** O nome que aparece: muda na hora ao salvar, sem recarregar a página. */
  const [name, setName] = useState(account.name);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const editNameRef = useRef<HTMLButtonElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const openName = () => {
    if (pending) return;
    flushSync(() => {
      setEditingName(true);
      setNameDraft(name);
      setNameError(null);
      setStatus("");
    });
    nameRef.current?.focus();
  };

  /** Fecha o campo do nome e devolve o foco a "Mudar o nome". */
  const closeName = (message = "") => {
    flushSync(() => {
      setEditingName(false);
      setNameError(null);
      setStatus(message);
    });
    editNameRef.current?.focus();
  };

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const next = nameDraft.trim();
    const problem = !next
      ? "Informe seu nome."
      : next.length > NAME_MAX
        ? `O nome pode ter no máximo ${NAME_MAX} caracteres.`
        : null;
    if (problem) {
      flushSync(() => setNameError(problem));
      nameRef.current?.focus();
      return;
    }
    setPending(true);
    const { error } = await authClient.updateUser({ name: next }).catch(() => ({ error: true }));
    setPending(false);
    if (error) {
      flushSync(() => setNameError("Não foi possível salvar o nome. Verifique sua conexão e tente de novo."));
      nameRef.current?.focus();
      return;
    }
    setName(next);
    closeName("Nome salvo.");
  };

  const openDelete = () => {
    if (pending) return;
    flushSync(() => setConfirmingDelete(true));
    passwordRef.current?.focus();
  };

  /** Fecha a caixa da senha e devolve o foco a "Excluir conta". */
  const closeDelete = () => {
    flushSync(() => {
      setConfirmingDelete(false);
      setPassword("");
    });
    deleteRef.current?.focus();
  };

  /**
   * Sai da conta. `everywhere` encerra antes as sessões dos outros aparelhos (o computador
   * do estúdio, um celular perdido), que saem na hora: a sessão é conferida no banco a cada pedido.
   */
  const signOut = async (everywhere = false) => {
    if (pending) return;
    setPending(true);
    setError(null);
    const others = everywhere ? await authClient.revokeOtherSessions().catch(() => ({ error: true })) : { error: null };
    const { error } = others.error ? others : await authClient.signOut().catch(() => ({ error: true }));
    if (error) {
      setPending(false);
      setError("Não foi possível sair. Verifique sua conexão e tente de novo.");
      return;
    }
    leave();
  };

  const deleteAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || pending) return;
    setPending(true);
    setError(null);
    const { error } = await authClient
      .deleteUser({ password, fetchOptions: { headers: { [ACCOUNT_HEADER]: account.id } } })
      .catch(() => ({ error: { code: "NETWORK" } }));
    if (error) {
      setPending(false);
      setError(deleteErrorMessage(error.code));
      closeDelete();
      return;
    }
    leave();
  };

  return (
    <section aria-labelledby={`${id}-account-title`} className={`${CARD} flex flex-col gap-4 p-4 sm:p-5`}>
      <h2 id={`${id}-account-title`} className="text-2xl font-semibold">
        Sua conta
      </h2>
      <div className="min-w-0">
        <p className="truncate font-semibold">{name}</p>
        <p className="truncate text-sm text-muted">{account.email}</p>
      </div>
      {editingName ? (
        <form
          aria-labelledby={`${id}-name-title`}
          onSubmit={saveName}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || pending) return;
            event.preventDefault();
            closeName();
          }}
          noValidate
          className="flex flex-col gap-3 rounded-xl bg-surface-2 p-4"
        >
          <p id={`${id}-name-title`} className="font-semibold">
            Mudar o nome
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-name`} className="text-sm font-medium">
              Nome
            </label>
            <input
              ref={nameRef}
              id={`${id}-name`}
              autoComplete="name"
              value={nameDraft}
              maxLength={NAME_MAX}
              onChange={(event) => setNameDraft(event.target.value)}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? `${id}-name-error` : undefined}
              className={INPUT_CLASS}
            />
            {nameError ? (
              <p id={`${id}-name-error`} className="text-sm font-medium text-danger">
                {nameError}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" aria-disabled={pending} className={BUTTON_PRIMARY}>
              Salvar nome
            </button>
            <button type="button" onClick={() => !pending && closeName()} aria-disabled={pending} className={BUTTON_SECONDARY}>
              Cancelar
            </button>
          </div>
        </form>
      ) : null}
      <p className="text-sm text-muted">
        Para trocar o e-mail da conta, escreva para{" "}
        <a href={`mailto:${PRIVACY_EMAIL}`} className="font-medium wrap-anywhere text-fg underline underline-offset-2">
          {PRIVACY_EMAIL}
        </a>
        .
      </p>
      <div className="flex flex-wrap gap-2">
        {/* aria-disabled, não disabled: o botão pode estar com o foco quando o pedido termina */}
        {!editingName && (
          <button ref={editNameRef} type="button" onClick={openName} aria-disabled={pending} className={BUTTON_SECONDARY}>
            Mudar o nome
          </button>
        )}
        <button type="button" onClick={() => signOut()} aria-disabled={pending} className={BUTTON_SECONDARY}>
          Sair
        </button>
        <button type="button" onClick={() => signOut(true)} aria-disabled={pending} className={BUTTON_SECONDARY}>
          Sair de todos os aparelhos
        </button>
        {!confirmingDelete && (
          <button
            ref={deleteRef}
            type="button"
            onClick={openDelete}
            aria-disabled={pending}
            className={`${BUTTON_SECONDARY} text-danger`}
          >
            Excluir conta
          </button>
        )}
      </div>
      {confirmingDelete && (
        <form
          role="group"
          aria-labelledby={`${id}-delete-title`}
          onSubmit={deleteAccount}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || pending) return;
            event.preventDefault();
            closeDelete();
          }}
          className="flex flex-col gap-3 rounded-xl bg-danger-soft p-4 text-danger-soft-fg"
        >
          <p id={`${id}-delete-title`} className="font-semibold">
            Excluir a conta e todos os dados?
          </p>
          <p className="text-sm">
            Fichas, horários, agenda, planos e pagamentos são apagados para sempre. Essa ação não
            pode ser desfeita.
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-delete-password`} className="text-sm font-medium">
              Sua senha
            </label>
            <input
              ref={passwordRef}
              id={`${id}-delete-password`}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" aria-disabled={pending || !password} className={BUTTON_DANGER}>
              Excluir para sempre
            </button>
            <button
              type="button"
              onClick={() => !pending && closeDelete()}
              aria-disabled={pending}
              className={BUTTON_SECONDARY}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <p role="status" className="sr-only">
        {status}
      </p>
    </section>
  );
};
