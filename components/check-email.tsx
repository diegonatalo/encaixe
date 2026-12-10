"use client";

import { useEffect, useRef, useState } from "react";
import { AUTH_BUTTON, AuthError, AuthHeading, AuthNotice, BackToSignIn } from "@/components/auth-shell";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-form";
import { paths } from "@/lib/paths";
import { SITE_NAME } from "@/lib/site";

type Props = {
  email: string;
  /** `sign-up`: conta recém-criada. `unverified`: tentou entrar sem confirmar. */
  reason: "sign-up" | "unverified";
};

/**
 * Depois do cadastro (ou de entrar sem confirmar): o link está no e-mail. A tela troca
 * sem navegar, então ela mesma leva o foco ao título (o leitor de tela lê "Confira seu
 * e-mail") e ajusta o `<title>` da aba.
 */
export const CheckEmail = ({ email, reason }: Props) => {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
    const previous = document.title;
    document.title = `Confira seu e-mail | ${SITE_NAME}`;
    return () => {
      document.title = previous;
    };
  }, []);

  const resend = async () => {
    // aria-disabled, não disabled: o botão continua focado enquanto envia
    if (state === "sending") return;
    setState("sending");
    setError(null);
    try {
      const { error: failure } = await authClient.sendVerificationEmail({ email, callbackURL: paths.confirmEmail });
      if (!failure) return setState("sent");
      setError(authErrorMessage(failure));
    } catch {
      setError(authErrorMessage(null));
    }
    setState("idle");
  };

  return (
    <>
      <AuthHeading
        ref={headingRef}
        title="Confira seu e-mail"
        lead={
          <>
            {reason === "sign-up"
              ? "Enviamos um link de confirmação para "
              : "Sua conta ainda não foi confirmada. Enviamos um link novo para "}
            <strong className="text-fg">{email}</strong>. Abra o e-mail e toque em &quot;Confirmar e-mail&quot; para
            entrar. O link vale por 24 horas.
          </>
        }
      />
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">Não chegou? Veja a caixa de spam ou peça outro.</p>
        {/* a região de status existe antes do aviso, para o leitor de tela ler quando ele chega */}
        <AuthNotice>{state === "sent" ? "Enviamos outro link. Ele pode levar alguns minutos para chegar." : null}</AuthNotice>
        {error && <AuthError>{error}</AuthError>}
        <button type="button" onClick={resend} aria-disabled={state === "sending"} className={AUTH_BUTTON}>
          {state === "sending" ? "Enviando…" : "Reenviar e-mail"}
        </button>
      </div>
      <BackToSignIn />
    </>
  );
};
