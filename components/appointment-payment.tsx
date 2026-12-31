"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { BUTTON_DANGER, BUTTON_PRIMARY, BUTTON_SECONDARY, CARD } from "@/components/form-styles";
import { Option } from "@/components/option";
import { PaymentFields, paymentFieldOf, toAmount } from "@/components/payment-fields";
import { useStudio } from "@/hooks/use-studio";
import { clubOf, formatVisitPayment, METHOD_LABELS } from "@/lib/cash";
import { formatDateBr } from "@/lib/dates";
import { formatCurrency, formatMonth, monthOf } from "@/lib/payments";
import type { Appointment, DateKey, PaymentMethod, Student } from "@/types/pilates";

type Props = { appointment: Appointment; student: Student | null; today: DateKey };

/** O recebimento de um atendimento: Pix, cartão, dinheiro ou clube. */
export const AppointmentPayment = ({ appointment, student, today }: Props) => {
  const id = useId();
  const { plans, appointments, payAppointment, undoPayment } = useStudio();
  const month = monthOf(appointment.date);
  const club = clubOf(student, plans, month, appointments, appointment.id);
  const included = club !== null && club.club.serviceId === appointment.serviceId;
  const [picked, setPicked] = useState<PaymentMethod | null>(null);
  const [amount, setAmount] = useState(String(appointment.price));
  // quem lança o dia atrasado recebeu no dia do atendimento
  const [paidAt, setPaidAt] = useState(appointment.date < today ? appointment.date : today);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorField = paymentFieldOf(error);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const paidAtRef = useRef<HTMLInputElement>(null);
  const method = picked ?? (included && club.left > 0 ? "club" : "pix");
  const { payment } = appointment;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = payAppointment(appointment, {
      method,
      amount: toAmount(amount),
      paidAt,
    });
    flushSync(() => setError(problem));
    const field = paymentFieldOf(problem);
    if (field) (field === "amount" ? amountRef : paidAtRef).current?.focus();
    // o formulário some: o foco vai para o título, e o leitor de tela lê o que ficou
    else if (!problem) titleRef.current?.focus();
  };

  const stay = () => {
    flushSync(() => setConfirming(false));
    undoRef.current?.focus();
  };

  const TITLE = (
    <h2 ref={titleRef} id={`${id}-title`} tabIndex={-1} className="text-lg font-semibold focus:outline-none">
      {payment ? "Pago" : "Recebimento"}
    </h2>
  );
  const SECTION = `${CARD} flex flex-col gap-3 p-4 sm:p-5`;

  if (payment) {
    return (
      <section aria-labelledby={`${id}-title`} className={SECTION}>
        {TITLE}
        <p>
          {formatVisitPayment(payment)}, em {formatDateBr(payment.paidAt)}
        </p>
        {confirming ? (
          <div
            className="flex flex-wrap items-center gap-2"
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              stay();
            }}
          >
            <p className="text-sm">Desfazer? O valor e a data saem do caixa.</p>
            <button
              ref={confirmRef}
              type="button"
              className={BUTTON_DANGER}
              onClick={() => {
                flushSync(() => {
                  setConfirming(false);
                  undoPayment(appointment.id);
                });
                titleRef.current?.focus();
              }}
            >
              Confirmar e desfazer
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={stay}>
              Cancelar
            </button>
          </div>
        ) : (
          <div>
            <button
              ref={undoRef}
              type="button"
              className={BUTTON_SECONDARY}
              onClick={() => {
                flushSync(() => setConfirming(true));
                confirmRef.current?.focus();
              }}
            >
              Desfazer recebimento
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <form onSubmit={handleSubmit} aria-labelledby={`${id}-title`} className={SECTION} noValidate>
      {TITLE}
      <fieldset className="grid gap-2 sm:grid-cols-3">
        <legend className="sr-only">Forma de pagamento</legend>
        {included ? (
          <div className="sm:col-span-3">
            <Option
              name={`${id}-method`}
              checked={method === "club"}
              disabled={club.left === 0}
              onChange={() => setPicked("club")}
              label={club.plan.name}
              detail={`${club.used} de ${club.club.visits} usados em ${formatMonth(month).split(" ")[0]}`}
            />
          </div>
        ) : null}
        {(["pix", "card", "cash"] as const).map((value) => (
          <Option
            key={value}
            name={`${id}-method`}
            checked={method === value}
            onChange={() => setPicked(value)}
            label={METHOD_LABELS[value]}
          />
        ))}
      </fieldset>
      <PaymentFields
        amount={amount}
        onAmountChange={setAmount}
        withAmount={method !== "club"}
        paidAt={paidAt}
        onPaidAtChange={setPaidAt}
        today={today}
        error={error}
        amountRef={amountRef}
        paidAtRef={paidAtRef}
      />
      <p role="alert" className="text-sm font-medium text-danger empty:hidden">
        {error && !errorField ? error : ""}
      </p>
      <button type="submit" className={BUTTON_PRIMARY}>
        {method === "club" ? "Usar o clube" : amount.trim() ? `Receber ${formatCurrency(Number(amount))}` : "Receber"}
      </button>
    </form>
  );
};
