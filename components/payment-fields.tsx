import type { RefObject } from "react";
import { Field } from "@/components/field";
import { INPUT_CLASS } from "@/components/form-styles";
import { fieldOfError } from "@/lib/field-error";
import type { DateKey } from "@/types/pilates";

/** Campo de cada erro de um recebimento, para o erro aparecer junto dele. */
const ERROR_FIELDS = {
  amount: ["Informe o valor recebido", "O valor recebido passou"],
  paidAt: ["Informe a data do recebimento", "A data do recebimento"],
} as const;

/** Qual dos dois campos um erro aponta, ou `null` se nenhum. */
export const paymentFieldOf = (error: string | null) => fieldOfError(error, ERROR_FIELDS);

/** O valor digitado; vazio não é zero. */
export const toAmount = (text: string): number => (text.trim() === "" ? Number.NaN : Number(text));

type Props = {
  amount: string;
  onAmountChange: (amount: string) => void;
  /** No clube não há valor a informar. */
  withAmount?: boolean;
  paidAt: string;
  onPaidAtChange: (paidAt: string) => void;
  today: DateKey;
  error: string | null;
  amountRef: RefObject<HTMLInputElement | null>;
  paidAtRef: RefObject<HTMLInputElement | null>;
};

/** Valor e data de um recebimento: o do atendimento e o da mensalidade. */
export const PaymentFields = ({
  amount,
  onAmountChange,
  withAmount = true,
  paidAt,
  onPaidAtChange,
  today,
  error,
  amountRef,
  paidAtRef,
}: Props) => {
  const errorField = paymentFieldOf(error);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {withAmount ? (
        <Field label="Valor (R$)" required error={errorField === "amount" ? error : null}>
          <input
            ref={amountRef}
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            className={INPUT_CLASS}
            value={amount}
            onChange={(e) => onAmountChange(e.target.value)}
          />
        </Field>
      ) : null}
      <Field label="Data" required error={errorField === "paidAt" ? error : null}>
        <input
          ref={paidAtRef}
          type="date"
          max={today}
          className={INPUT_CLASS}
          value={paidAt}
          onChange={(e) => onPaidAtChange(e.target.value)}
        />
      </Field>
    </div>
  );
};
