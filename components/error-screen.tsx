"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/form-styles";

type ErrorScreenProps = {
  error: unknown;
  retry: () => void;
};

/**
 * Tela de erro. O elemento que tinha o foco some junto com a tela que quebrou, então o foco
 * vai para o título: o leitor de tela lê "Algo deu errado" e o Tab segue para os botões.
 */
export const ErrorScreen = ({ error, retry }: ErrorScreenProps) => {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    console.error(error);
  }, [error]);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <main id="conteudo" className="flex flex-col items-center gap-5 py-16 text-center">
      <LogoMark className="size-16" />
      <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-semibold focus:outline-none">
        Algo deu errado
      </h1>
      <p className="max-w-sm text-muted">
        Esta tela encontrou um erro inesperado. Tente de novo ou volte para o início.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => retry()} className={BUTTON_PRIMARY}>
          Tentar de novo
        </button>
        <Link href="/" className={BUTTON_SECONDARY}>
          Voltar para o início
        </Link>
      </div>
    </main>
  );
};
