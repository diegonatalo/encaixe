"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { StudioContext, useSyncStatus } from "@/hooks/use-studio";
import { AccountContext, type Account } from "@/hooks/use-account";
import { useLeaveWarning } from "@/hooks/use-leave-warning";
import type { StudioState } from "@/lib/studio-changes";
import {
  createStudioStore,
  type LoadStudio,
  type Refusal,
  type SaveChanges,
  type SaveFailure,
  type StudioStore,
} from "@/lib/studio-store";

type Props = {
  initialData: StudioState;
  account: Account;
  /** Onde cada mudança é gravada. No app, a Server Action; nos testes, um dublê. */
  save: SaveChanges;
  /** Lê de novo o que está salvo, ao voltar para a aba. Sem ela, a tela só muda ao recarregar. */
  load?: LoadStudio;
  children: ReactNode;
};

const noopSubscribe = () => () => {};

/**
 * Os dados chegam do servidor já carregados. As telas ainda são desenhadas só
 * no navegador porque várias dependem da data de hoje: no servidor (e na
 * hidratação) sai vazio, e o HTML sempre coincide.
 */
export const StudioProvider = ({ initialData, account: initialAccount, save, load, children }: Props) => {
  const [store] = useState(() => createStudioStore(initialData, save, load));
  // congelada junto com o store: os dados e o dono deles andam juntos
  const [account] = useState(initialAccount);
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  if (!isClient) return null;
  return (
    <AccountContext value={account}>
      <StudioContext value={store}>
        <SyncNotice store={store} />
        {children}
      </StudioContext>
    </AccountContext>
  );
};

/** O que dizer quando o servidor recusou a última mudança (nada dela foi salvo). */
const REFUSALS: Record<Refusal, string> = {
  conflict: "Este dado mudou em outro aparelho, e a sua última alteração não foi salva. Copie o que você escreveu.",
  full:
    "Não havia vaga, horário livre, crédito de reposição ou uso do clube para a sua última alteração, e ela não foi salva. A agenda pode ter mudado em outro aparelho.",
  limit:
    "A conta chegou ao limite de registros, e a sua última alteração não foi salva. Exclua o que não usa mais para liberar espaço.",
  invalid: "O servidor não aceitou a sua última alteração, e ela não foi salva. Copie o que você escreveu.",
};

/** O que dizer enquanto a mudança espera para ser enviada de novo (nada se perdeu). */
const FAILURES: Record<SaveFailure, string> = {
  network: "Não foi possível salvar: a conexão falhou. Suas alterações estão guardadas nesta aba e vão ser enviadas de novo.",
  busy: "Foram muitas alterações seguidas em pouco tempo. As últimas ainda não foram salvas e vão ser enviadas de novo em até um minuto.",
  "signed-out":
    "Não foi possível salvar: a sua sessão terminou ou outra conta entrou neste navegador. Entre de novo na sua conta em outra aba e volte aqui.",
};

const NOTICE =
  "fixed inset-x-3 top-3 z-40 mx-auto max-w-lg rounded-xl bg-danger px-4 py-3 text-sm font-medium text-danger-fg shadow-card";
const NOTICE_BUTTON =
  "rounded underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger-fg";

/** O aviso com o botão de tentar de novo, que some quando tudo foi salvo. */
const RetryNotice = ({ failed, stuck, onRetry }: { failed: SaveFailure; stuck: boolean; onRetry: () => void }) => {
  const buttonRef = useRef<HTMLButtonElement>(null);

  // salvou: o botão some, e o foco que estava nele vai para o conteúdo
  useLayoutEffect(() => {
    const button = buttonRef.current;
    return () => {
      if (button && document.activeElement === button) document.getElementById("conteudo")?.focus();
    };
  }, []);

  return (
    <div role="alert" className={NOTICE}>
      {FAILURES[failed]}
      {stuck ? " Se continuar assim, copie o que você escreveu e recarregue a página." : ""}{" "}
      <button ref={buttonRef} type="button" onClick={onRetry} className={NOTICE_BUTTON}>
        Tentar de novo
      </button>
    </div>
  );
};

/**
 * Avisa quando algo não foi salvo e segura a aba enquanto há mudança a caminho ou uma ficha pela metade. Tenta
 * salvar de novo quando a conexão volta e, ao voltar para a aba, traz o que os outros
 * aparelhos gravaram.
 */
const SyncNotice = ({ store }: { store: StudioStore }) => {
  const { saving, failed, stuck, refused } = useSyncStatus();
  // aqui, e não na ficha: o Next esconde ou descarta a tela de onde a pessoa saiu, e o rascunho continua no store
  const drafting = useSyncExternalStore(store.subscribe, store.hasDraft, store.hasDraft);
  useLeaveWarning(saving || drafting);

  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState !== "visible") return;
      if (store.getStatus().failed) store.retryNow();
      else void store.reload();
    };
    window.addEventListener("online", store.retryNow);
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("online", store.retryNow);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [store]);

  return (
    <>
      {/* Marca para os testes E2E esperarem o banco. */}
      {saving && <span data-saving hidden />}
      {/* o que ainda espera vem antes: recarregar agora perderia */}
      {failed ? (
        <RetryNotice failed={failed} stuck={stuck} onRetry={store.retryNow} />
      ) : refused ? (
        <div role="alert" className={NOTICE}>
          {REFUSALS[refused]}{" "}
          <button type="button" onClick={() => window.location.reload()} className={NOTICE_BUTTON}>
            Recarregue a página
          </button>
          .
        </div>
      ) : null}
    </>
  );
};
