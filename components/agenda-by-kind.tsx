"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AgendaScreen } from "@/components/agenda-screen";
import { EmptyState } from "@/components/empty-state";
import { LINK_BUTTON } from "@/components/form-styles";
import { ServiceAgendaScreen } from "@/components/service-agenda-screen";
import { useStudio } from "@/hooks/use-studio";

/** A agenda da conta: a grade com vagas ou a de cada profissional. */
export const AgendaByKind = () =>
  useStudio().settings.agenda === "service" ? <ServiceAgendaScreen /> : <AgendaScreen />;

/** O Caixa, que só existe na agenda por serviço. */
export const ServiceOnly = ({ title, children }: { title: string; children: ReactNode }) => {
  if (useStudio().settings.agenda === "service") return children;
  return (
    <main className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <EmptyState title="A sua agenda não usa esta tela">
        As mensalidades ficam na aba{" "}
        <Link href="/app/alunos" className={LINK_BUTTON}>
          das fichas
        </Link>
        .
      </EmptyState>
    </main>
  );
};

/** Telas da grade (Horários e Planos), que saem do menu na agenda por serviço. */
export const GridOnly = ({ title, children }: { title: string; children: ReactNode }) => {
  if (useStudio().settings.agenda === "grid") return children;
  return (
    <main className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <EmptyState title="A sua agenda não usa esta tela">
        A duração, os preços, a equipe e os dias fechados ficam na aba{" "}
        <Link href="/app/servicos" className={LINK_BUTTON}>
          Serviços
        </Link>
        .
      </EmptyState>
    </main>
  );
};
