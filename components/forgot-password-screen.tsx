"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AuthField, useHydrated } from "@/components/auth-form";
import { AUTH_BUTTON, AuthError, AuthNotice, AuthShell, BackToSignIn } from "@/components/auth-shell";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage, hasErrors, validateEmail } from "@/lib/auth-form";
import { paths } from "@/lib/paths";

/** "Esqueci minha senha": pede o e-mail e manda o link para escolher uma senha nova. */
export const ForgotPasswordScreen = () => {
  const id = useId();
  const hydrated = useHydrated();
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);

  // o aviso toma o lugar do formulário (e do botão focado): o foco vai para ele
  useEffect(() => {
    if (sentTo) noticeRef.current?.focus();
  }, [sentTo]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const found = validateEmail({ email });
    setFieldError(found.email);
    setFormError(null);
    if (hasErrors(found)) {
      document.getElementById(`${id}-email`)?.focus();
      return;
    }
    setPending(true);
    const address = email.trim();
    try {
      const { error } = await authClient.requestPasswordReset({ email: address, redirectTo: paths.resetPassword });
      if (error) setFormError(authErrorMessage(error));
      else setSentTo(address);
    } catch {
      setFormError(authErrorMessage(null));
    }
    setPending(false);
  };

  return (
    <AuthShell
      title="Esqueci minha senha"
      lead="Informe o e-mail da sua conta. Enviamos um link para você escolher uma senha nova."
    >
      {sentTo ? (
        // a mesma resposta com ou sem conta, para a tela não revelar quem tem conta
        <AuthNotice ref={noticeRef}>
          Se existir uma conta com <strong>{sentTo}</strong>, o link já está a caminho. Ele vale por 1 hora. Não
          chegou? Veja a caixa de spam.
        </AuthNotice>
      ) : (
        <form method="post" noValidate onSubmit={submit} className="flex flex-col gap-4">
          <AuthField
            id={`${id}-email`}
            label="E-mail"
            error={fieldError}
            input={{
              type: "email",
              autoComplete: "email",
              inputMode: "email",
              value: email,
              onChange: (value) => {
                setEmail(value);
                if (fieldError) setFieldError(undefined);
              },
            }}
          />
          {formError && <AuthError>{formError}</AuthError>}
          <button type="submit" disabled={!hydrated} aria-disabled={pending || undefined} className={AUTH_BUTTON}>
            {pending ? "Enviando…" : "Enviar link"}
          </button>
        </form>
      )}
      <BackToSignIn />
    </AuthShell>
  );
};
