import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Avatar } from "@/components/avatar";
import {
  BADGE_NEUTRAL,
  BADGE_PRIMARY,
  BADGE_WARN,
  BUTTON_DANGER,
  BUTTON_SECONDARY,
  FOCUS_RING,
} from "@/components/form-styles";
import { cn } from "@/lib/cn";
import { formatDateBr } from "@/lib/dates";
import { formatCurrency, type PaymentStatus } from "@/lib/payments";
import { feeAmount, findPlan } from "@/lib/plans";
import { formatSlotShort } from "@/lib/slots";
import type { ClassSlot, MonthlyPayment, Plan, Student } from "@/types/pilates";

type Props = {
  student: Student;
  slots: ClassSlot[];
  plans: Plan[];
  /** Horários fixos da agenda por serviço, já em texto; na grade, vêm de `slots`. */
  weekly?: string[];
  /** Passou do prazo de voltar e não tem nada marcado. */
  due?: boolean;
  credits: number;
  status: PaymentStatus;
  /** O pagamento do mês mostrado, se já foi pago. */
  payment: MonthlyPayment | null;
  onOpen: () => void;
  /** `null` quando a pessoa não é mais cobrada no mês: desfazer o pagamento apagaria o registro sem volta. */
  onTogglePaid: (() => void) | null;
};

const STATUS_LABEL = { paid: "Pago", pending: "Pendente", overdue: "Atrasado" };

/** Pílula de status; o botão em volta mantém a área de toque de 44px. */
const STATUS_TONE = {
  paid: "bg-primary-soft text-primary-soft-fg",
  pending: "bg-surface-2 text-muted group-hover:text-fg",
  overdue: "bg-danger-soft text-danger-soft-fg",
};

const STATUS_DOT = {
  paid: "bg-primary",
  pending: "bg-line-strong",
  overdue: "bg-danger",
};

/**
 * Um cliente na lista, com o selo da mensalidade. Marcar como pago é um toque só; desfazer
 * pede confirmação, porque apaga a data e o valor recebido.
 */
export const StudentRow = ({
  student,
  slots,
  plans,
  weekly,
  due = false,
  credits,
  status,
  payment,
  onOpen,
  onTogglePaid,
}: Props) => {
  /** O mês do pagamento em confirmação: trocar de mês fecha a pergunta. */
  const [undoing, setUndoing] = useState<string | null>(null);
  const confirming = onTogglePaid !== null && payment !== null && undoing === payment.month;
  const badgeRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const handleBadge = () => {
    if (!payment) return onTogglePaid?.();
    flushSync(() => setUndoing(payment.month));
    confirmRef.current?.focus();
  };

  /** Fecha a pergunta e devolve o foco ao selo; com `undo`, desfaz o pagamento. */
  const close = (undo: boolean) => {
    flushSync(() => {
      setUndoing(null);
      if (undo) onTogglePaid?.();
    });
    badgeRef.current?.focus();
  };

  const fixed = weekly ?? slots.filter((slot) => student.slotIds.includes(slot.id)).map(formatSlotShort);
  const fee = student.monthlyFee;
  const badge =
    status === "not-billed" ? null : (
      <span
        className={cn(
          "inline-flex min-w-24 items-center justify-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium",
          STATUS_TONE[status],
        )}
      >
        <span aria-hidden="true" className={cn("size-1.5 rounded-full", STATUS_DOT[status])} />
        {STATUS_LABEL[status]}
      </span>
    );

  return (
    <li className="flex flex-wrap items-center gap-2 pr-2">
      <button
        type="button"
        data-student={student.id}
        onClick={onOpen}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-3 rounded-lg p-3 text-left hover:bg-surface-2",
          FOCUS_RING,
        )}
      >
        <Avatar name={student.name} />
        <span className="flex min-w-0 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="break-words font-semibold">{student.name}</span>
            {!student.active ? <span className={BADGE_NEUTRAL}>Inativo</span> : null}
            {credits > 0 ? (
              <span className={BADGE_PRIMARY}>
                {credits} {credits === 1 ? "reposição" : "reposições"}
              </span>
            ) : null}
            {due ? <span className={BADGE_WARN}>Hora de voltar</span> : null}
            {student.attention.trim() ? (
              <span className={BADGE_WARN}>Atenção</span>
            ) : null}
          </span>
          <span className="text-sm text-muted">
            {fixed.length > 0 ? fixed.join(" · ") : "Sem horário fixo"}
          </span>
          {fee ? (
            <span className="text-sm text-muted">
              {[
                findPlan(fee.planId, plans)?.name ?? "Valor combinado",
                formatCurrency(feeAmount(fee, plans) ?? 0),
                `vence dia ${fee.dueDay}`,
              ].join(" · ")}
            </span>
          ) : null}
        </span>
      </button>
      {badge && onTogglePaid ? (
        <button
          ref={badgeRef}
          type="button"
          onClick={handleBadge}
          aria-expanded={payment ? confirming : undefined}
          className={cn(
            "group inline-flex min-h-11 items-center rounded-full",
            FOCUS_RING,
          )}
        >
          {badge}{" "}
          <span className="sr-only">
            {status === "paid"
              ? `— desfazer pagamento de ${student.name}`
              : `— marcar mensalidade de ${student.name} como paga`}
          </span>
        </button>
      ) : (
        badge
      )}
      {confirming ? (
        <div
          role="group"
          aria-label={`Desfazer pagamento de ${student.name}`}
          className="flex w-full flex-wrap items-center gap-2 px-3 pb-3"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            close(false);
          }}
        >
          <p className="text-sm">
            Desfazer o pagamento de {formatCurrency(payment.amount)}
            {payment.paidAt ? `, recebido em ${formatDateBr(payment.paidAt)}` : ""}? A data e o valor são apagados.
          </p>
          <button ref={confirmRef} type="button" className={BUTTON_DANGER} onClick={() => close(true)}>
            Desfazer pagamento
          </button>
          <button type="button" className={BUTTON_SECONDARY} onClick={() => close(false)}>
            Cancelar
          </button>
        </div>
      ) : null}
    </li>
  );
};
