"use client";

import Link from "next/link";
import { useState } from "react";
import { BUTTON_SECONDARY, LINK_BUTTON } from "@/components/form-styles";
import { EmptyState } from "@/components/empty-state";
import { SessionCard } from "@/components/session-card";
import { WeekStrip } from "@/components/week-strip";
import { useStudio } from "@/hooks/use-studio";
import { useStudioToday } from "@/hooks/use-studio-today";
import { addDays, formatDateBr, weekdayOf } from "@/lib/dates";
import { sessionsForDate } from "@/lib/schedule";
import { WEEKDAY_LABELS } from "@/lib/slots";

export const AgendaScreen = () => {
  const {
    ready,
    slots,
    students,
    bookings,
    blockedPeriods,
    markAttendance,
    markBooking,
    cancelBooking,
    bookMakeup,
    bookTrial,
    settings,
    business,
  } = useStudio();
  const today = useStudioToday(settings.timeZone);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? today;

  if (!ready || !selected || !today) {
    return (
      <main>
        <h1 className="text-3xl font-semibold">Agenda</h1>
      </main>
    );
  }

  const sessionsOf = (date: string) =>
    sessionsForDate(
      date,
      slots,
      students,
      bookings,
      blockedPeriods,
      settings.capacity,
    );
  const sessions = sessionsOf(selected);

  return (
    <main className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Agenda</h1>
          <p className="text-muted">Presença e vagas por horário.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className={BUTTON_SECONDARY}
            onClick={() => setPicked(addDays(selected, -7))}
          >
            Semana anterior
          </button>
          <button
            type="button"
            className={BUTTON_SECONDARY}
            onClick={() => setPicked(addDays(selected, 7))}
          >
            Próxima semana
          </button>
        </div>
      </header>

      <WeekStrip
        selected={selected}
        today={today}
        countFor={(date) => sessionsOf(date).length}
        onSelect={setPicked}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold">
          {WEEKDAY_LABELS[weekdayOf(selected)]}, {formatDateBr(selected)}
          {selected === today ? " (hoje)" : ""}
        </h2>
        {selected !== today ? (
          <button
            type="button"
            className={LINK_BUTTON}
            onClick={() => setPicked(null)}
          >
            Ir para hoje
          </button>
        ) : null}
      </div>

      {selected < today && slots.length > 0 ? (
        <p className="text-sm text-muted">
          Só a presença marcada fica no histórico. Quem ficou sem marcar aparece aqui conforme a ficha de hoje: se o
          horário fixo mudou ou a pessoa ficou inativa, ela não aparece.
        </p>
      ) : null}

      {slots.length === 0 ? (
        <EmptyState title="Sua agenda está vazia">
          Cadastre os horários na aba{" "}
          <Link href="/app/horarios" className={LINK_BUTTON}>
            Horários
          </Link>{" "}
          para ver a agenda.
        </EmptyState>
      ) : sessions.length === 0 ? (
        <EmptyState title={`Sem ${business.session.many} neste dia`}>
          Aproveite para descansar.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {sessions.map((session) => (
            <SessionCard
              key={session.slot.id}
              session={session}
              sessionMinutes={settings.sessionMinutes}
              students={students}
              bookings={bookings}
              onSetStatus={(attendee, status) => {
                if (attendee.kind === "regular" && attendee.student) {
                  return markAttendance(
                    {
                      slotId: session.slot.id,
                      date: session.date,
                      studentId: attendee.student.id,
                    },
                    status,
                  );
                } else if (attendee.bookingId) {
                  markBooking(attendee.bookingId, status);
                }
              }}
              onRemove={(attendee) => {
                if (attendee.bookingId) cancelBooking(attendee.bookingId);
              }}
              onBookMakeup={(studentId) =>
                bookMakeup({
                  slotId: session.slot.id,
                  date: session.date,
                  studentId,
                })
              }
              onBookTrial={(guestName) =>
                bookTrial({
                  slotId: session.slot.id,
                  date: session.date,
                  guestName,
                })
              }
            />
          ))}
        </div>
      )}
    </main>
  );
};
