import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Props = {
  /** Nome do grupo de opções. */
  name: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
  detail?: ReactNode;
};

/** Uma opção de escolha única em cartão, com um detalhe à direita. */
export const Option = ({ name, checked, disabled, onChange, label, detail }: Props) => (
  <label
    className={cn(
      "flex min-h-12 items-center gap-3 rounded-xl border px-3.5 py-2 has-focus-visible:outline-2 has-focus-visible:outline-primary",
      disabled ? "border-line bg-surface-2 text-muted" : "cursor-pointer",
      !disabled && (checked ? "border-primary bg-primary-soft text-primary-soft-fg" : "border-line bg-surface hover:bg-surface-2"),
    )}
  >
    <input
      type="radio"
      name={name}
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      className="size-4 shrink-0 accent-[var(--primary)]"
    />
    <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
      <span className="min-w-0 font-semibold wrap-break-word">{label}</span>{" "}
      {detail ? <span className="text-sm">{detail}</span> : null}
    </span>
  </label>
);
