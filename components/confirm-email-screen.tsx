"use client";

import { useEffect, useState } from "react";
import { AUTH_BUTTON, AuthError, AuthNotice, AuthShell, BackToSignIn } from "@/components/auth-shell";
import { useSearchParams } from "@/hooks/use-search-params";
import { authClient } from "@/lib/auth-client";
import { paths } from "@/lib/paths";

/**
 * Para onde o link de confirmação leva. Com o link válido, o Better Auth já
 * confirmou o e-mail e abriu a sessão; com o link vencido, volta com `?error=`.
 * O endereço também abre sem o link (digitado, recarregado depois de sair): sem sessão
 * não dá para dizer que a conta está confirmada, e a tela só manda entrar.
 */
export const ConfirmEmailScreen = () => {
  const params = useSearchParams();
  const failed = Boolean(params?.get("error"));
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    authClient
      .getSession()
      .catch(() => ({ data: null }))
      .then(({ data }) => {
        if (!cancelled) setSignedIn(data !== null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (params !== null && !failed && signedIn === false)
    return (
      <AuthShell title="Já está com o e-mail confirmado?">
        <p className="text-sm text-pretty text-muted">
          Entre para continuar. Se a conta ainda não estiver confirmada, enviamos um link novo.
        </p>
        <BackToSignIn label="Entrar" />
      </AuthShell>
    );

  const checking = params === null || (!failed && signedIn === null);
  return (
    <AuthShell title={checking ? "Confirmar e-mail" : failed ? "Link vencido" : "E-mail confirmado"}>
      {checking ? null : failed ? (
        <>
          <AuthError>Esse link venceu ou já foi usado.</AuthError>
          <p className="mt-4 text-sm text-pretty text-muted">
            Entre com seu e-mail e senha: se a conta ainda não estiver confirmada, enviamos um link novo.
          </p>
          <BackToSignIn label="Entrar" />
        </>
      ) : (
        <div className="flex flex-col gap-4">
          <AuthNotice>Tudo certo! Sua conta está confirmada.</AuthNotice>
          {/* navegação completa: o app abre do zero, já com a sessão nova */}
          <a href={paths.home} className={AUTH_BUTTON}>
            Abrir o app
          </a>
        </div>
      )}
    </AuthShell>
  );
};
