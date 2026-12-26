"use client";

import { useId, useState } from "react";
import { BUTTON_SECONDARY, CARD, LINK_BUTTON } from "@/components/form-styles";
import { EmptyState } from "@/components/empty-state";
import { useStudio } from "@/hooks/use-studio";
import { useStudioToday } from "@/hooks/use-studio-today";
import { cashByDay, cashOf, formatBreakdown, METHOD_LABELS } from "@/lib/cash";
import { cn } from "@/lib/cn";
import { addDays, formatDateBr, formatDayMonth, weekdayOf } from "@/lib/dates";
import { addMonths, formatCurrency, formatMonth, monthOf } from "@/lib/payments";
import { WEEKDAY_LABELS } from "@/lib/slots";
import type { Appointment, DateKey } from "@/types/pilates";

const TH = "px-2 py-2.5 text-left text-sm font-normal text-muted sm:px-3";
const TD = "px-2 py-2.5 align-top sm:px-3";
const NUMBER = "text-right whitespace-nowrap tabular-nums";
const WIDE = "max-md:hidden";
const SECTION = `${CARD} flex flex-col gap-3 p-4 sm:p-5`;

/** Aba "Caixa": o que entrou no dia ou no mês, por atendimento, e a comissão de cada um. */
export const CashScreen = () => {
  const id = useId();
  const { appointments, payments, professionals, students, settings, business } = useStudio();
  const today = useStudioToday(settings.timeZone);
  const [picked, setPicked] = useState<DateKey | null>(null);
  const [monthly, setMonthly] = useState(false);
  const day = picked ?? today;

  if (!day) {
    return (
      <main>
        <h1 className="text-3xl font-semibold">Caixa</h1>
      </main>
    );
  }

  const month = monthOf(day);
  const cash = cashOf(monthly ? { start: `${month}-01`, end: `${month}-31` } : { start: day, end: day }, appointments, payments);
  const clientName = (studentId: string | null) =>
    students.find((s) => s.id === studentId)?.name ?? business.client.One;
  const nameOf = (a: Appointment) => a.guestName ?? clientName(a.studentId);
  const proOf = (professionalId: string) =>
    professionals.find((p) => p.id === professionalId)?.name ?? "Fora da equipe";
  const when = monthly
    ? `em ${formatMonth(month)}`
    : day === today
      ? "hoje"
      : `em ${formatDateBr(day)}`;
  const total = `${formatCurrency(cash.received)} recebidos ${when}`;
  const empty = cash.visits.length + cash.monthly.length === 0;
  const visits = cash.commissions.reduce((total, line) => total + line.visits, 0);
  const base = cash.commissions.reduce((total, line) => total + line.base, 0);
  const commission = cash.commissions.reduce((total, line) => total + line.commission, 0);

  /** Troca de mês mantendo a tela no mês; o dia vira o primeiro, ou hoje no mês atual. */
  const goToMonth = (delta: number) => {
    const next = addMonths(month, delta);
    setPicked(next === monthOf(today) ? null : `${next}-01`);
  };

  return (
    <main className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Caixa</h1>
          <p className="text-muted">O que entrou, por {business.session.one}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={BUTTON_SECONDARY}
            onClick={() => (monthly ? goToMonth(-1) : setPicked(addDays(day, -1)))}
          >
            {monthly ? "Mês anterior" : "Dia anterior"}
          </button>
          <button
            type="button"
            className={BUTTON_SECONDARY}
            onClick={() => (monthly ? goToMonth(1) : setPicked(addDays(day, 1)))}
          >
            {monthly ? "Próximo mês" : "Próximo dia"}
          </button>
          <button type="button" className={BUTTON_SECONDARY} onClick={() => setMonthly(!monthly)}>
            {monthly ? "Ver o dia" : "Ver o mês"}
          </button>
        </div>
      </header>

      {/* fora do título: dentro dele, o leitor de tela perderia o nome do título */}
      <p role="status" className="sr-only">
        {total}
      </p>

      <section aria-labelledby={`${id}-total`} className={SECTION}>
        <div>
          {!monthly || day !== today ? (
            <p className="flex flex-wrap items-center gap-x-4 text-sm text-muted">
              {monthly ? null : `${WEEKDAY_LABELS[weekdayOf(day)]}, ${formatDateBr(day)}`}
              {day !== today ? (
                <button type="button" className={LINK_BUTTON} onClick={() => setPicked(null)}>
                  {monthly ? "Ir para este mês" : "Ir para hoje"}
                </button>
              ) : null}
            </p>
          ) : null}
          <h2 id={`${id}-total`} className="text-2xl font-semibold">
            {total}
          </h2>
          <p className="text-sm text-muted">{formatBreakdown(cash)}</p>
        </div>

        {empty ? (
          <EmptyState title={`Nada recebido ${when}`}>
            Abra o {business.session.one} na agenda para registrar o pagamento.
          </EmptyState>
        ) : monthly ? (
          <table className="w-full">
            <caption className="sr-only">Recebido por dia</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={TH}>Dia</th>
                <th scope="col" className={cn(TH, NUMBER)}>Atendimentos</th>
                <th scope="col" className={cn(TH, NUMBER)}>Recebido</th>
              </tr>
            </thead>
            <tbody>
              {cashByDay(cash).map((line) => (
                <tr key={line.date} className="border-b border-line">
                  <th scope="row" className={cn(TD, "text-left font-semibold")}>
                    <button
                      type="button"
                      className={`${LINK_BUTTON} min-h-6`}
                      onClick={() => {
                        setPicked(line.date);
                        setMonthly(false);
                      }}
                    >
                      {WEEKDAY_LABELS[weekdayOf(line.date)].slice(0, 3)}, {formatDayMonth(line.date)}
                    </button>
                  </th>
                  <td className={cn(TD, NUMBER)}>{line.visits}</td>
                  <td className={cn(TD, NUMBER)}>{formatCurrency(line.received)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full">
            <caption className="sr-only">Recebimentos do dia</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={TH}>{business.client.One}</th>
                <th scope="col" className={cn(TH, WIDE)}>Hora</th>
                <th scope="col" className={cn(TH, WIDE)}>Serviço</th>
                <th scope="col" className={cn(TH, WIDE)}>Profissional</th>
                <th scope="col" className={TH}>Pagamento</th>
                <th scope="col" className={cn(TH, NUMBER)}>Valor</th>
              </tr>
            </thead>
            <tbody>
              {cash.visits.map((a) => {
                // recebido em outro dia: a hora sozinha enganaria
                const time = a.date === day ? a.start : `${formatDayMonth(a.date)} ${a.start}`;
                return (
                  <tr key={a.id} className="border-b border-line">
                    <th scope="row" className={cn(TD, "text-left font-semibold wrap-anywhere")}>
                      {nameOf(a)}
                      <span className="block text-sm font-normal text-muted md:hidden">
                        {time} · {a.serviceName} · {proOf(a.professionalId)}
                      </span>
                    </th>
                    <td className={cn(TD, WIDE)}>{time}</td>
                    <td className={cn(TD, WIDE, "wrap-anywhere")}>{a.serviceName}</td>
                    <td className={cn(TD, WIDE, "wrap-anywhere")}>{proOf(a.professionalId)}</td>
                    <td className={TD}>{METHOD_LABELS[a.payment.method]}</td>
                    <td className={cn(TD, NUMBER)}>
                      {a.payment.method === "club" ? (
                        <>
                          <span aria-hidden="true">–</span>
                          <span className="sr-only">incluído na mensalidade</span>
                        </>
                      ) : (
                        formatCurrency(a.payment.amount)
                      )}
                    </td>
                  </tr>
                );
              })}
              {cash.monthly.map((p) => (
                <tr key={`${p.studentId}|${p.month}`} className="border-b border-line">
                  <th scope="row" className={cn(TD, "text-left font-semibold wrap-anywhere")}>
                    {clientName(p.studentId)}
                    <span className="block text-sm font-normal text-muted md:hidden">{formatMonth(p.month)}</span>
                  </th>
                  <td className={cn(TD, WIDE)} />
                  <td className={cn(TD, WIDE)} colSpan={2}>
                    {formatMonth(p.month)}
                  </td>
                  <td className={TD}>Mensalidade</td>
                  <td className={cn(TD, NUMBER)}>{formatCurrency(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {commission > 0 ? (
        <section aria-labelledby={`${id}-commission`} className={SECTION}>
          <h2 id={`${id}-commission`} className="text-xl font-semibold">
            Comissão de {monthly ? formatMonth(month) : day === today ? "hoje" : formatDateBr(day)}
          </h2>
          <table className="w-full">
            <caption className="sr-only">Comissão por profissional</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className={TH}>Profissional</th>
                <th scope="col" className={cn(TH, NUMBER, WIDE)}>Atendimentos</th>
                <th scope="col" className={cn(TH, NUMBER)}>Base</th>
                <th scope="col" className={cn(TH, NUMBER)}>Comissão</th>
              </tr>
            </thead>
            <tbody>
              {cash.commissions.map((line) => (
                <tr key={line.professionalId} className="border-b border-line">
                  <th scope="row" className={cn(TD, "text-left font-semibold wrap-anywhere")}>
                    {proOf(line.professionalId)}
                  </th>
                  <td className={cn(TD, NUMBER, WIDE)}>{line.visits}</td>
                  <td className={cn(TD, NUMBER)}>{formatCurrency(line.base)}</td>
                  <td className={cn(TD, NUMBER)}>{formatCurrency(line.commission)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <th scope="row" className={cn(TD, "text-left")}>Total</th>
                <td className={cn(TD, NUMBER, WIDE)}>{visits}</td>
                <td className={cn(TD, NUMBER)}>{formatCurrency(base)}</td>
                <td className={cn(TD, NUMBER)}>{formatCurrency(commission)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="text-sm text-muted">
            No clube, a base é a mensalidade dividida pelos atendimentos que ela inclui.
          </p>
        </section>
      ) : null}

      {cash.unpaid.length > 0 ? (
        <section aria-labelledby={`${id}-unpaid`} className={SECTION}>
          <h2 id={`${id}-unpaid`} className="text-xl font-semibold">
            Falta receber {formatCurrency(cash.unpaid.reduce((total, a) => total + a.price, 0))}
          </h2>
          <ul className="flex flex-col divide-y divide-line">
            {cash.unpaid.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-x-3 py-2">
                <span className="min-w-0 wrap-anywhere">
                  <span className="font-semibold">{nameOf(a)}</span>{" "}
                  <span className="text-sm text-muted">
                    {formatDayMonth(a.date)} às {a.start}, {a.serviceName}
                  </span>
                </span>
                <span className="tabular-nums">{formatCurrency(a.price)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
};
