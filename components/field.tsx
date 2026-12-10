import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";

type ControlProps = {
  id?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  "aria-required"?: boolean;
};

type Props = {
  label: string;
  hint?: string;
  /** Mensagem de erro do campo: aparece embaixo dele e fica ligada a ele (`aria-describedby`). */
  error?: string | null;
  /** Mostra "(obrigatório)" no rótulo e marca o campo com `aria-required`. */
  required?: boolean;
  /** O campo (`input`, `select` ou `textarea`), que recebe os `aria-*` da dica e do erro. */
  children: ReactNode;
};

/**
 * Rótulo, dica e erro de um campo. Só o rótulo fica no `<label>`: a dica e o erro entram
 * pelo `aria-describedby`, e o nome do campo continua sendo só o rótulo.
 */
export const Field = ({ label, hint, error, required, children }: Props) => {
  const id = useId();
  const element = isValidElement(children) ? (children as ReactElement<ControlProps>) : null;
  const controlId = element?.props.id ?? `${id}-control`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const control = element
    ? cloneElement(element, {
        id: controlId,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy,
        "aria-required": required || undefined,
      })
    : children;

  return (
    <div className="flex flex-col gap-1.5 text-sm font-medium">
      <span className="flex flex-wrap gap-x-1">
        <label htmlFor={controlId}>{label}</label>
        {/* fora do rótulo: o leitor de tela já ouve "obrigatório" pelo aria-required */}
        {required ? <span aria-hidden="true" className="font-normal text-muted">(obrigatório)</span> : null}
      </span>
      {control}
      {hint ? (
        <span id={hintId} className="text-xs font-normal text-muted">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={errorId} className="text-sm font-medium text-danger">
          {error}
        </span>
      ) : null}
    </div>
  );
};
