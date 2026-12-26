"use client";

import Link from "next/link";
import { useState } from "react";
import { AgendaHeader } from "@/components/agenda-header";
import { LINK_BUTTON } from "@/components/form-styles";
import { EmptyState } from "@/components/empty-state";
import { SessionCard } from "@/components/session-card";
import { useStudio } from "@/hooks/use-studio";
import { useStudioToday } from "@/hooks/use-studio-today";
import { sessionsForDate } from "@/lib/schedule";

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
      <AgendaHeader
        subtitle="Presença e vagas por horário."
        selected={selected}
        today={today}
        countFor={(date) => sessionsOf(date).length}
        onPick={setPicked}
      />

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
