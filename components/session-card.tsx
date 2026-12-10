import { AddToSession } from "@/components/add-to-session";
import { Avatar } from "@/components/avatar";
import {
  BADGE_NEUTRAL,
  BADGE_PRIMARY,
  CARD,
  FOCUS_RING,
  LINK_BUTTON,
} from "@/components/form-styles";
import { occupancyText } from "@/lib/business";
import { cn } from "@/lib/cn";
import type { Attendee, ReactivationBlock, Session } from "@/lib/schedule";
import { endTime } from "@/lib/slots";
import type { Booking, BookingStatus, Student } from "@/types/pilates";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useBusiness } from "@/hooks/use-studio";

type Props = {
  session: Session;
  sessionMinutes: number;
  students: Student[];
  bookings: Booking[];
  /** Devolve por que não marcou (desfazer o "Desmarcou" sem vaga ou sem crédito). */
  onSetStatus: (attendee: Attendee, status: BookingStatus) => ReactivationBlock | null | void;
  /** Tira da sessão uma reposição, uma aula experimental ou a presença de quem foi excluído. */
  onRemove: (attendee: Attendee) => void;
  onBookMakeup: (studentId: string) => void;
  onBookTrial: (guestName: string) => void;
};

type Action = "present" | "absent" | "cancelled";


const ACTIONS: Record<Action, { label: string; tone: string }> = {
  present: { label: "Presente", tone: "bg-primary text-primary-fg shadow-xs" },
  absent: { label: "Faltou", tone: "bg-danger text-danger-fg shadow-xs" },
  cancelled: {
    label: "Desmarcou",
    // anel de 3:1 ou mais: o fundo branco sozinho quase não se distingue do cinza em volta
    tone: "bg-surface text-fg shadow-xs ring-2 ring-muted",
  },
};

/**
 * Aluno fixo pode desmarcar; reposição e experimental são removidas. A presença
 * fixa de quem já foi excluído (gravada por outro aparelho) só pode ser removida.
 */
const actionsFor = (attendee: Attendee): Action[] =>
  attendee.kind === "regular"
    ? ["present", "absent", "cancelled"]
    : ["present", "absent"];

/** Uma bolinha por vaga: cheia se ocupada. Decorativo; o texto diz o mesmo. */
const Pips = ({ occupied, capacity }: { occupied: number; capacity: number }) => (
  <span aria-hidden="true" className="flex gap-1">
    {Array.from({ length: capacity }, (_, i) => (
      <span
        key={i}
        className={cn(
          "h-1.5 w-4 rounded-full",
          i < occupied ? "bg-primary" : "bg-line-strong",
        )}
      />
    ))}
  </span>
);

export const SessionCard = ({
  session,
  sessionMinutes,
  students,
  bookings,
  onSetStatus,
  onRemove,
  onBookMakeup,
  onBookTrial,
}: Props) => {
  const business = useBusiness();
  const { slot, blockedBy, attendees, occupied, capacity } = session;
  const titleId = `session-${slot.id}`;
  /** O título do cartão recebe o foco quando o botão focado some (remover alguém, sessão lotou). */
  const titleRef = useRef<HTMLHeadingElement>(null);
  const focusTitle = () => titleRef.current?.focus();
  const remove = (attendee: Attendee) => {
    flushSync(() => onRemove(attendee));
    focusTitle();
  };
  /** O aviso de quem não pôde voltar, ao lado dos botões dele. */
  const [blocked, setBlocked] = useState<{ key: string; reason: ReactivationBlock } | null>(null);
  const setStatus = (attendee: Attendee, status: BookingStatus) => {
    const reason = onSetStatus(attendee, status);
    setBlocked(reason ? { key: attendee.key, reason } : null);
  };
  const blockedText = (reason: ReactivationBlock, name: string) =>
    reason === "full"
      ? `Não há vaga para ${name} voltar neste horário: ela já foi ocupada. Cancele uma reposição ou ${business.oneOff.label.toLowerCase()} antes.`
      : `${name} já usou numa reposição o crédito de quando desmarcou. Cancele a reposição antes de desfazer o "Desmarcou".`;

  return (
    <section
      aria-labelledby={titleId}
      className={cn(CARD, "flex flex-col gap-4 p-4 sm:p-5", blockedBy && "bg-surface-2 shadow-none")}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 ref={titleRef} id={titleId} tabIndex={-1} className="font-display text-lg font-semibold focus:outline-none">
          {slot.startTime} às {endTime(slot.startTime, sessionMinutes)}
        </h3>
        {blockedBy ? null : (
          <div className="flex items-center gap-2">
            <Pips occupied={occupied} capacity={capacity} />
            <p className="text-sm text-muted">
              {occupancyText(occupied, capacity, business)}
            </p>
          </div>
        )}
      </header>

      {blockedBy ? (
        <p className="text-sm font-medium text-muted">
          Sem {business.session.one}
          {blockedBy.reason ? `: ${blockedBy.reason}` : ""}
        </p>
      ) : (
        <>
          {attendees.length === 0 ? (
            <p className="text-sm text-muted">Nenhum {business.client.one} neste horário.</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {attendees.map((attendee) => {
                const name =
                  attendee.student?.name ??
                  attendee.guestName ??
                  `${business.client.One} excluído`;
                const kindLabel = { regular: null, makeup: "Reposição", trial: business.oneOff.badge }[attendee.kind];
                const attention = attendee.student?.attention.trim();
                const canMark = attendee.kind !== "regular" || attendee.student;
                return (
                  <li
                    key={attendee.key}
                    className="flex flex-col gap-3 border-t border-line pt-4 first:border-t-0 first:pt-0"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar name={name} />
                      <p className="flex min-w-0 flex-wrap items-center gap-2 font-semibold">
                        <span className="break-words">{name}</span>
                        {kindLabel ? (
                          <span
                            className={
                              attendee.kind === "makeup"
                                ? BADGE_PRIMARY
                                : BADGE_NEUTRAL
                            }
                          >
                            {kindLabel}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    {attention ? (
                      <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn-soft-fg">
                        <strong>Atenção:</strong> {attention}
                      </p>
                    ) : null}
                    {canMark ? (
                      <div className="flex gap-1 rounded-xl bg-surface-2 p-1">
                        {actionsFor(attendee).map((action) => {
                          const pressed = attendee.status === action;
                          return (
                            <button
                              key={action}
                              type="button"
                              aria-pressed={pressed}
                              className={cn(
                                "inline-flex min-h-10 flex-1 items-center justify-center rounded-lg px-3 text-sm font-medium",
                                FOCUS_RING,
                                pressed
                                  ? ACTIONS[action].tone
                                  : "text-muted hover:bg-surface hover:text-fg",
                              )}
                              // Clicar de novo no estado ativo volta para "agendado".
                              onClick={() =>
                                setStatus(
                                  attendee,
                                  pressed ? "scheduled" : action,
                                )
                              }
                            >
                              {ACTIONS[action].label}{" "}
                              <span className="sr-only">— {name}</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                    {blocked?.key === attendee.key ? (
                      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-soft-fg">
                        {blockedText(blocked.reason, name)}
                      </p>
                    ) : null}
                    {attendee.kind !== "regular" || !attendee.student ? (
                      <div>
                        <button
                          type="button"
                          className={LINK_BUTTON}
                          onClick={() => remove(attendee)}
                        >
                          {attendee.kind === "makeup"
                            ? "Cancelar reposição"
                            : attendee.kind === "trial"
                              ? `Remover ${business.oneOff.label.toLowerCase()}`
                              : "Remover da sessão"}{" "}
                          <span className="sr-only">— {name}</span>
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          <AddToSession
            session={session}
            students={students}
            bookings={bookings}
            onBookMakeup={onBookMakeup}
            onBookTrial={onBookTrial}
            onFocusLost={focusTitle}
          />
        </>
      )}
    </section>
  );
};
