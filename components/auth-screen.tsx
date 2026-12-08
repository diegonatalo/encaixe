"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthForm, type AuthMode } from "@/components/auth-form";
import { AUTH_LINK } from "@/components/auth-shell";
import { CheckEmail } from "@/components/check-email";
import { CARD } from "@/components/form-styles";
import { PublicShell } from "@/components/landing/public-shell";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage, safeRedirect, type SignUpInput } from "@/lib/auth-form";
import { RETURN_PARAM, paths } from "@/lib/paths";

const COPY = {
  "sign-in": {
    title: "Entrar",
    lead: "A sua agenda, as fichas e as mensalidades em qualquer aparelho.",
    switchText: "Ainda não tem conta?",
    switchLabel: "Criar conta",
    switchHref: paths.signUp,
  },
  "sign-up": {
    title: "Criar conta",
    lead: "Grátis. Os seus dados ficam salvos na sua conta.",
    switchText: "Já tem conta?",
    switchLabel: "Entrar",
    switchHref: paths.signIn,
  },
} as const;

/** Lido só no envio, para a página não depender da URL ao renderizar. */
const returnTo = () => safeRedirect(new URLSearchParams(window.location.search).get(RETURN_PARAM));

type Pending = { email: string; reason: "sign-up" | "unverified" };

/**
 * Envia o formulário. Devolve a mensagem de erro, ou null quando a tela muda:
 * entrou (navega para o app) ou falta confirmar o e-mail (`onPending`).
 */
const send = async (mode: AuthMode, values: SignUpInput, onPending: (pending: Pending) => void) => {
  // o link do e-mail de confirmação volta para /confirmar-email, já com a sessão aberta
  const callbackURL = paths.confirmEmail;
  if (mode === "sign-up") {
    // com a confirmação obrigatória, o cadastro não abre sessão (e responde igual se o
    // e-mail já tiver conta: o aviso vai por e-mail)
    const { error } = await authClient.signUp.email({ ...values, callbackURL });
    if (error) return authErrorMessage(error);
    onPending({ email: values.email, reason: "sign-up" });
    return null;
  }
  const { error } = await authClient.signIn.email({ email: values.email, password: values.password, callbackURL });
  if (error?.code === "EMAIL_NOT_VERIFIED") {
    onPending({ email: values.email, reason: "unverified" });
    return null;
  }
  if (error) return authErrorMessage(error);
  // navegação completa: o app abre do zero, já com os dados da conta
  window.location.assign(returnTo());
  return null;
};

export const AuthScreen = ({ mode }: { mode: AuthMode }) => {
  const copy = COPY[mode];
  const [pending, setPending] = useState<Pending | null>(null);
  return (
    <PublicShell>
      <main id="conteudo" className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-10 sm:py-16">
        <div className={`${CARD} p-5 sm:p-7`}>
          {pending ? (
            <CheckEmail email={pending.email} reason={pending.reason} />
          ) : (
            <>
              <h1 className="font-display text-2xl font-semibold tracking-tight">{copy.title}</h1>
              <p className="mb-6 mt-1 text-sm text-pretty text-muted">{copy.lead}</p>
              <AuthForm
                mode={mode}
                onSubmit={(values) => send(mode, values, setPending).catch(() => authErrorMessage(null))}
              />
              {mode === "sign-in" && (
                <p className="mt-4 text-right text-sm">
                  <Link href={paths.forgotPassword} className={AUTH_LINK}>
                    Esqueci minha senha
                  </Link>
                </p>
              )}
            </>
          )}
        </div>
        {!pending && (
          <p className="mt-6 text-center text-sm text-muted">
            {copy.switchText}{" "}
            <Link href={copy.switchHref} className={AUTH_LINK}>
              {copy.switchLabel}
            </Link>
          </p>
        )}
      </main>
    </PublicShell>
  );
};
