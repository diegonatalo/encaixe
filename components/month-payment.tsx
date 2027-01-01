import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/form-styles";
import { PaymentFields, paymentFieldOf, toAmount } from "@/components/payment-fields";
import { formatCurrency, formatMonth, type Receipt } from "@/lib/payments";
import type { DateKey, MonthKey } from "@/types/pilates";

type Props = {
  name: string;
  month: MonthKey;
  /** A mensalidade de hoje, que já vem preenchida. */
  amount: number;
  today: DateKey;
  /** Devolve a mensagem de erro, ou `null` quando gravou. */
  onPay: (receipt: Receipt) => string | null;
  onCancel: () => void;
};

/**
 * O recebimento de uma mensalidade. Abre com o valor e a data de hoje e o foco no botão:
 * quem só quer confirmar aperta Enter ou toca mais uma vez.
 */
export const MonthPayment = ({ name, month, amount: fee, today, onPay, onCancel }: Props) => {
  // um valor combinado antigo pode ter fração de centavo, que o recebimento não aceita
  const [amount, setAmount] = useState(String(Number(fee.toFixed(2))));
  const [paidAt, setPaidAt] = useState<string>(today);
  const [error, setError] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const paidAtRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    submitRef.current?.focus();
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const problem = onPay({ amount: toAmount(amount), paidAt });
    if (!problem) return;
    flushSync(() => setError(problem));
    const field = paymentFieldOf(problem);
    if (field) (field === "amount" ? amountRef : paidAtRef).current?.focus();
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={`Receber mensalidade de ${name}`}
      className="flex w-full flex-col gap-3 px-3 pb-3"
      noValidate
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        onCancel();
      }}
    >
      <p className="text-sm">Mensalidade de {formatMonth(month)}</p>
      <PaymentFields
        amount={amount}
        onAmountChange={setAmount}
        paidAt={paidAt}
        onPaidAtChange={setPaidAt}
        today={today}
        error={error}
        amountRef={amountRef}
        paidAtRef={paidAtRef}
      />
      <div className="flex flex-wrap gap-2">
        <button ref={submitRef} type="submit" className={BUTTON_PRIMARY}>
          {amount.trim() ? `Receber ${formatCurrency(Number(amount))}` : "Receber"}
        </button>
        <button type="button" className={BUTTON_SECONDARY} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
};
