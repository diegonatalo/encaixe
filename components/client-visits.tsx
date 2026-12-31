"use client";

import { useId } from "react";
import { CARD } from "@/components/form-styles";
import { useStudio } from "@/hooks/use-studio";
import { useStudioToday } from "@/hooks/use-studio-today";
import { clubOf, formatVisitPayment } from "@/lib/cash";
import { formatDateBr } from "@/lib/dates";
import { formatMonth, monthOf } from "@/lib/payments";
import type { Student } from "@/types/pilates";

const LATEST = 5;

/** Na ficha: o uso do clube no mês e os últimos atendimentos. */
export const ClientVisits = ({ student }: { student: Student }) => {
  const id = useId();
  const { appointments, plans, settings } = useStudio();
  const today = useStudioToday(settings.timeZone);
  if (!today) return null;
  const club = clubOf(student, plans, monthOf(today), appointments);
  const visits = appointments
    .filter((a) => a.studentId === student.id && (a.status === "present" || a.payment))
    .sort((a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start))
    .slice(0, LATEST);
  if (!club && visits.length === 0) return null;
  return (
    <section aria-labelledby={`${id}-title`} className={`${CARD} flex flex-col gap-3 p-4 sm:p-5`}>
      <h2 id={`${id}-title`} className="font-display text-lg font-semibold">
        Últimos atendimentos
      </h2>
      {club ? (
        <p>
          {club.plan.name}: {club.used} de {club.club.visits} usados em {formatMonth(monthOf(today)).split(" ")[0]}
        </p>
      ) : null}
      {visits.length > 0 ? (
        <ul className="flex flex-col divide-y divide-line text-sm">
          {visits.map((a) => (
            <li key={a.id} className="flex flex-wrap justify-between gap-x-3 py-2">
              <span className="wrap-anywhere">
                {formatDateBr(a.date)}, {a.serviceName}
              </span>
              <span className="text-muted">{a.payment ? formatVisitPayment(a.payment) : a.price > 0 ? "Falta receber" : "Cortesia"}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
};
