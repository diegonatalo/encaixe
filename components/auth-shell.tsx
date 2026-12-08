import Link from "next/link";
import type { ReactNode } from "react";
import { BUTTON_PRIMARY, CARD } from "@/components/form-styles";
import { PublicShell } from "@/components/landing/public-shell";
import { cn } from "@/lib/cn";
import { paths } from "@/lib/paths";

/** Botão principal das telas da conta (o mesmo do formulário de entrar). */
export const AUTH_BUTTON = cn(BUTTON_PRIMARY, "mt-1 w-full text-base");

/** Link de texto das telas da conta. */
export const AUTH_LINK = "rounded font-semibold text-primary underline underline-offset-2";

/** Título e texto de abertura do cartão das telas da conta. */
export const AuthHeading = ({ title, lead }: { title: string; lead?: ReactNode }) => (
  <>
    <h1 className={cn("font-display text-2xl font-semibold tracking-tight", !lead && "mb-5")}>{title}</h1>
    {lead && <p className="mb-6 mt-1 text-sm text-pretty text-muted">{lead}</p>}
  </>
);

/**
 * Moldura das telas da conta fora do formulário de entrar: recuperar a senha,
 * escolher uma senha nova e confirmar o e-mail. O mesmo cartão da tela de entrar.
 */
export const AuthShell = ({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) => (
  <PublicShell appLink={false}>
    <main id="conteudo" className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-10 sm:py-16">
      <div className={`${CARD} p-5 sm:p-7`}>
        <AuthHeading title={title} lead={lead} />
        {children}
      </div>
    </main>
  </PublicShell>
);

/** Aviso de que deu certo (ou do que fazer agora), lido pelo leitor de tela. */
export const AuthNotice = ({ children }: { children: ReactNode }) => (
  <p role="status" className="rounded-lg bg-primary-soft px-3 py-2.5 text-sm font-medium text-primary-soft-fg">
    {children}
  </p>
);

/** Erro de envio, no mesmo estilo do formulário de entrar. */
export const AuthError = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger-soft-fg">
    {children}
  </p>
);

export const BackToSignIn = ({ label = "Voltar para entrar" }: { label?: string }) => (
  <p className="mt-6 text-center text-sm text-muted">
    <Link href={paths.signIn} className={AUTH_LINK}>
      {label}
    </Link>
  </p>
);
