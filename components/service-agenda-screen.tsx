"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AgendaHeader } from "@/components/agenda-header";
import { AppointmentDetails } from "@/components/appointment-details";
import { AppointmentForm } from "@/components/appointment-form";
import { AppointmentMove } from "@/components/appointment-move";
import { DayTimeline } from "@/components/day-timeline";
import { EmptyState } from "@/components/empty-state";
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, LINK_BUTTON } from "@/components/form-styles";
import { QueueForm } from "@/components/queue-form";
import { QueueSection } from "@/components/queue-section";
import { useForget, useHoldReload, useKeptState, useStudio } from "@/hooks/use-studio";
import { useStudioMinutes, useStudioToday } from "@/hooks/use-studio-today";
import { appointmentsOn, blockOn, cancelledOn, formatRange, freeRanges, gapRange, rangeOf, servicesThatFit, workingRanges } from "@/lib/appointments";
import { hasModule } from "@/lib/business";
import { estimateQueue, queueOn, waitText } from "@/lib/queue";
import type { Appointment, QueueEntry } from "@/types/pilates";

type Opened =
  | { view: "new"; from: { professionalId: string; start: number } | null }
  /** Só o id: a presença marcada em outro aparelho aparece aqui também. */
  | { view: "visit" | "move"; id: string }
  | { view: "queue" }
  /** Encaixar da fila: o lugar previsto na hora do toque já vem escolhido. */
  | { view: "seat"; id: string; from: { professionalId: string; start: number } | null };

/** Agenda por serviço: o dia de cada profissional, com o tempo livre à vista. */
export const ServiceAgendaScreen = () => {
  const studio = useStudio();
  const { students, services, professionals, appointments, standings, queue, blockedPeriods, settings, business } = studio;
  const today = useStudioToday(settings.timeZone);
  const minutes = useStudioMinutes(settings.timeZone);
  const [picked, setPicked] = useKeptState<string | null>("agenda", "picked", null);
  const [opened, showOpened] = useKeptState<Opened | null>("appointment", "opened", null);
  const forgetForm = useForget("appointment");
  /** Troca a tela aberta: o que foi digitado na anterior não passa para ela. */
  const setOpened = (next: Opened | null) => {
    forgetForm();
    showOpened(next);
  };
  /** Aviso do que acabou de acontecer, lido pelo leitor de tela. */
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const dayRef = useRef<HTMLHeadingElement>(null);
  const selected = picked ?? today;
  const data = { appointments, standings, services, students, blockedPeriods };
  const items = selected ? appointmentsOn(selected, data) : [];
  const ready = services.length > 0 && professionals.length > 0;
  const waiting = today ? queueOn(today, queue) : [];
  const visit = opened?.view === "visit" || opened?.view === "move" ? items.find((a) => a.id === opened.id) : undefined;
  const seat = opened?.view === "seat" && ready ? waiting.find((q) => q.id === opened.id) : undefined;
  // pelo que está na tela: o atendimento aberto pode ter sumido (o horário fixo encerrado na
  // ficha, por exemplo), e aí a agenda volta a receber o que os outros aparelhos gravam
  useHoldReload("appointment", Boolean(visit ?? seat) || (ready && (opened?.view === "new" || opened?.view === "queue")));

  if (!selected || !today) {
    return (
      <main>
        <h1 className="text-3xl font-semibold">Agenda</h1>
      </main>
    );
  }

  const cancelled = cancelledOn(selected, appointments);
  const block = blockOn(selected, blockedPeriods);
  const now = selected === today ? minutes : null;
  const past = selected < today;
  const nameOf = (a: Appointment) =>
    a.guestName ?? students.find((s) => s.id === a.studentId)?.name ?? business.client.One;

  const day = { date: today, professionals, services, items: appointmentsOn(today, data), now: minutes };
  const queueName = (q: QueueEntry) =>
    q.guestName ?? students.find((s) => s.id === q.studentId)?.name ?? business.client.One;

  /** Volta para a agenda: o foco vai para o atendimento que estava aberto ou para o título do dia. */
  const close = (message = "", focusId: string | null = null) => {
    flushSync(() => {
      setOpened(null);
      setNotice(message);
      setError(null);
    });
    const target = focusId ? document.querySelector<HTMLElement>(`[data-appointment="${CSS.escape(focusId)}"]`) : null;
    // no celular a coluna dele pode estar escondida
    if (target?.offsetParent) target.focus();
    else dayRef.current?.focus();
  };

  const pickDate = (date: string | null) => {
    setPicked(date);
    setNotice("");
    setError(null);
  };

  // a região existe nas três telas, para o aviso ser lido ao voltar
  const status = (
    <p role="status" className="sr-only">
      {notice}
    </p>
  );

  if (opened?.view === "new" && ready) {
    return (
      <main>
        {status}
        <AppointmentForm
          date={selected}
          from={opened.from}
          items={items}
          professionals={professionals}
          services={services}
          students={students}
          now={now}
          onSave={(draft) => {
            const problem = studio.addAppointment(draft);
            if (!problem) close("Atendimento marcado.");
            return problem;
          }}
          onCancel={() => close()}
        />
      </main>
    );
  }

  if (opened?.view === "queue" && ready) {
    return (
      <main>
        {status}
        <QueueForm
          professionals={professionals}
          services={services}
          students={students}
          waitFor={(choice) => waitText(estimateQueue([...waiting, { id: "new", ...choice }], day).get("new") ?? null)}
          onSave={(draft) => {
            const problem = studio.joinQueue(draft);
            if (!problem) close("Entrou na fila.");
            return problem;
          }}
          onCancel={() => close()}
        />
      </main>
    );
  }

  if (seat && opened?.view === "seat") {
    return (
      <main>
        {status}
        <AppointmentForm
          date={today}
          from={opened.from}
          items={day.items}
          professionals={professionals}
          services={services}
          students={students}
          now={minutes}
          queued={{ entry: seat, name: queueName(seat) }}
          onSave={(draft) => {
            const problem = studio.addAppointment(draft, seat.id);
            if (!problem) close(`${queueName(seat)} encaixado às ${draft.start}.`, seat.id);
            return problem;
          }}
          onCancel={() => close()}
        />
      </main>
    );
  }

  if (visit && opened?.view === "move") {
    return (
      <main>
        {status}
        <AppointmentMove
          appointment={visit}
          name={nameOf(visit)}
          weekly={standings.some((s) => s.id === visit.standingId)}
          today={today}
          minutesNow={minutes}
          onMoved={(date) => {
            setPicked(date);
            close(`Horário de ${nameOf(visit)} mudado.`);
          }}
          onCancel={() => setOpened({ view: "visit", id: visit.id })}
        />
      </main>
    );
  }

  if (visit) {
    // o tempo livre dentro da pausa: outra pessoa pode já estar nela, ou a hora ter passado
    const gap = gapRange(visit);
    const professional = professionals.find((p) => p.id === visit.professionalId);
    const spot =
      gap && professional && !past && !block
        ? freeRanges(professional, selected, items, now ?? 0).find(
            (r) => gap.start <= r.start && r.end <= gap.end && servicesThatFit(r.end - r.start, services).length > 0,
          )
        : undefined;
    return (
      <main>
        {status}
        <AppointmentDetails
          appointment={visit}
          name={nameOf(visit)}
          professionalName={professional?.name ?? "quem saiu da equipe"}
          student={students.find((s) => s.id === visit.studentId) ?? null}
          weekly={standings.some((s) => s.id === visit.standingId)}
          today={today}
          onFillGap={
            spot && professional
              ? () => setOpened({ view: "new", from: { professionalId: professional.id, start: spot.start } })
              : null
          }
          onMove={() => setOpened({ view: "move", id: visit.id })}
          onStatus={(next) => studio.markAppointment(visit, next)}
          onCancelVisit={() => {
            studio.cancelAppointment(visit);
            close(`${nameOf(visit)} desmarcado.`);
          }}
          onEndWeekly={() => {
            if (visit.standingId) studio.endStanding(visit.standingId);
            close(`Horário fixo de ${nameOf(visit)} encerrado.`);
          }}
          onClose={() => close("", visit.id)}
        />
      </main>
    );
  }

  const working = items.length > 0 || professionals.some((p) => workingRanges(p, selected).length > 0);

  return (
    <main className="flex flex-col gap-6">
      {status}
      <AgendaHeader
        subtitle="O dia de cada profissional e o tempo que sobra."
        selected={selected}
        today={today}
        countFor={(date) => appointmentsOn(date, data).length}
        onPick={pickDate}
        dayRef={dayRef}
        action={
          ready && !block ? (
            <button type="button" className={BUTTON_PRIMARY} onClick={() => setOpened({ view: "new", from: null })}>
              Novo atendimento
            </button>
          ) : null
        }
      />

      {block ? (
        <p className="rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn-soft-fg">
          Dia bloqueado{block.reason ? `: ${block.reason}` : ""}. Quem tem horário fixo não aparece
          {items.length > 0 ? ", e quem já estava marcado precisa ser avisado" : ""}.
        </p>
      ) : null}
      {past && standings.length > 0 ? (
        <p className="text-sm text-muted">
          De quem tem horário fixo, só a presença, a falta ou o recebimento fica no histórico. Quem ficou sem marcar aparece
          aqui enquanto o horário fixo existir.
        </p>
      ) : null}

      {hasModule(business, "queue") && selected === today && ready && !block && (working || waiting.length > 0) ? (
        <QueueSection
          entries={waiting}
          estimates={estimateQueue(waiting, day)}
          services={services}
          nameOf={queueName}
          onAdd={() => setOpened({ view: "queue" })}
          onSeat={(entry) => {
            const place = estimateQueue(waiting, day).get(entry.id);
            setOpened({
              view: "seat",
              id: entry.id,
              from: place ? { professionalId: place.professional.id, start: place.start } : null,
            });
          }}
          onRemove={(entry) => {
            studio.leaveQueue(entry.id);
            setNotice(`${queueName(entry)} saiu da fila.`);
          }}
        />
      ) : null}

      {!ready && items.length === 0 ? (
        <EmptyState title="Falta pouco para abrir a agenda">
          Cadastre os serviços, com a duração de cada um, e quem atende na aba{" "}
          <Link href="/app/servicos" className={LINK_BUTTON}>
            Serviços
          </Link>
          .
        </EmptyState>
      ) : !working || (block && items.length === 0) ? (
        <EmptyState title={block ? "Sem atendimentos neste dia" : "Ninguém atende neste dia"}>
          Aproveite para descansar.
        </EmptyState>
      ) : (
        <DayTimeline
          date={selected}
          items={items}
          professionals={professionals}
          services={services}
          nameOf={nameOf}
          now={now}
          past={past}
          closed={past || block !== null}
          onOpen={(a) => setOpened({ view: "visit", id: a.id })}
          onFree={(professionalId, start) => setOpened({ view: "new", from: { professionalId, start } })}
        />
      )}

      {cancelled.length > 0 ? (
        <section aria-label="Desmarcados neste dia" className={`${CARD} flex flex-col gap-2 p-4 sm:p-5`}>
          <h3 className="text-lg font-semibold">Desmarcados neste dia</h3>
          <ul className="flex flex-col divide-y divide-line">
            {cancelled.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <p className="min-w-0 wrap-break-word">
                  <span className="font-semibold">{nameOf(a)}</span>{" "}
                  <span className="text-sm text-muted">
                    {formatRange(rangeOf(a))}, {a.serviceName}
                  </span>
                </p>
                <button
                  type="button"
                  className={BUTTON_SECONDARY}
                  onClick={() => {
                    const problem = studio.restoreAppointment(a);
                    if (problem) setError(problem);
                    else close(`${nameOf(a)} marcado de novo.`, a.id);
                  }}
                >
                  Marcar de novo <span className="sr-only">{nameOf(a)}</span>
                </button>
              </li>
            ))}
          </ul>
          <p role="alert" className="text-sm font-medium text-danger empty:hidden">
            {error ?? ""}
          </p>
        </section>
      ) : null}
    </main>
  );
};
