"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AuthField, PasswordToggle } from "@/components/auth-form";
import { AUTH_BUTTON, AUTH_LINK, AuthError, AuthNotice, AuthShell, BackToSignIn } from "@/components/auth-shell";
import { useSearchParams } from "@/hooks/use-search-params";
import { authClient } from "@/lib/auth-client";
import { PASSWORD_MIN, authErrorMessage, hasErrors, validateNewPassword } from "@/lib/auth-form";
import { paths } from "@/lib/paths";

const EXPIRED = "Esse link venceu ou já foi usado.";

/**
 * Aberta pelo link do e-mail: o Better Auth confere o link e volta para cá com
 * `?token=` (válido) ou `?error=INVALID_TOKEN`.
 */
export const ResetPasswordScreen = () => {
  const params = useSearchParams();
  const token = params?.get("token") ?? null;
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState(false);
  const messageRef = useRef<HTMLParagraphElement>(null);

  // o aviso toma o lugar do formulário (e do botão focado) depois do envio: o foco vai para ele
  useEffect(() => {
    if (done || expired) messageRef.current?.focus();
  }, [done, expired]);

  const body = () => {
    if (params === null) return null; // antes de hidratar, ainda sem a URL
    if (done)
      return (
        <>
          <AuthNotice ref={messageRef}>Senha alterada. Os outros aparelhos saíram da conta; entre com a senha nova.</AuthNotice>
          <BackToSignIn label="Entrar" />
        </>
      );
    if (!token || expired)
      return (
        <>
          <AuthError ref={messageRef}>{EXPIRED}</AuthError>
          <p className="mt-6 text-center text-sm text-muted">
            <Link href={paths.forgotPassword} className={AUTH_LINK}>
              Pedir um link novo
            </Link>
          </p>
        </>
      );
    return <NewPasswordForm token={token} onDone={() => setDone(true)} onExpired={() => setExpired(true)} />;
  };

  return (
    <AuthShell title="Senha nova" lead="Escolha a senha que você vai usar para entrar.">
      {body()}
    </AuthShell>
  );
};

type FormProps = { token: string; onDone: () => void; onExpired: () => void };

const NewPasswordForm = ({ token, onDone, onExpired }: FormProps) => {
  const id = useId();
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const found = validateNewPassword({ password });
    setFieldError(found.password);
    setFormError(null);
    if (hasErrors(found)) {
      document.getElementById(`${id}-password`)?.focus();
      return;
    }
    setPending(true);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token });
      if (!error) return onDone();
      if (error.code === "INVALID_TOKEN") return onExpired();
      setFormError(authErrorMessage(error));
    } catch {
      setFormError(authErrorMessage(null));
    }
    setPending(false);
  };

  // só aparece depois de hidratar (precisa do token da URL), então o envio nativo não acontece
  return (
    <form method="post" noValidate onSubmit={submit} className="flex flex-col gap-4">
      <AuthField
        id={`${id}-password`}
        label="Senha nova"
        hint={`Pelo menos ${PASSWORD_MIN} caracteres.`}
        error={fieldError}
        input={{
          type: shown ? "text" : "password",
          autoComplete: "new-password",
          value: password,
          onChange: (value) => {
            setPassword(value);
            if (fieldError) setFieldError(undefined);
          },
        }}
        trailing={<PasswordToggle shown={shown} onToggle={() => setShown((v) => !v)} />}
      />
      {formError && <AuthError>{formError}</AuthError>}
      <button type="submit" aria-disabled={pending || undefined} className={AUTH_BUTTON}>
        {pending ? "Salvando…" : "Salvar senha"}
      </button>
    </form>
  );
};
