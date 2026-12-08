"use client";

import { AUTH_BUTTON, AuthError, AuthNotice, AuthShell, BackToSignIn } from "@/components/auth-shell";
import { useSearchParams } from "@/hooks/use-search-params";
import { paths } from "@/lib/paths";

/**
 * Para onde o link de confirmação leva. Com o link válido, o Better Auth já
 * confirmou o e-mail e abriu a sessão; com o link vencido, volta com `?error=`.
 */
export const ConfirmEmailScreen = () => {
  const params = useSearchParams();
  const failed = Boolean(params?.get("error"));

  return (
    <AuthShell title={params === null ? "Confirmar e-mail" : failed ? "Link vencido" : "E-mail confirmado"}>
      {params === null ? null : failed ? (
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
