import { useState, type KeyboardEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { BUTTON_DANGER, BUTTON_SECONDARY, CARD } from "@/components/form-styles";

type Item = { id: string; name: string; detail: string };

type Props = {
  items: Item[];
  /** O que cada linha é, para o leitor de tela e a pergunta: "serviço", "profissional". */
  noun: string;
  onEdit: (id: string) => void;
  /** Devolve `false` quando não excluiu: a linha continua, e o foco volta para ela. */
  onRemove: (id: string) => boolean;
  /** Recebe o foco quando a lista fica vazia. */
  headingRef: RefObject<HTMLElement | null>;
  listRef: RefObject<HTMLUListElement | null>;
};

/** Foca um botão de uma linha da lista, depois do render. */
export const focusRecord = (list: HTMLElement | null, id: string, action: "edit" | "delete" | "confirm") =>
  list?.querySelector<HTMLElement>(`[data-record="${id}"][data-action="${action}"]`)?.focus();

/** Lista de registros com editar e excluir; excluir pede confirmação na própria linha. */
export const RecordList = ({ items, noun, onEdit, onRemove, headingRef, listRef }: Props) => {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const askRemove = (id: string) => {
    flushSync(() => setConfirmingId(id));
    focusRecord(listRef.current, id, "confirm");
  };

  const cancelRemove = (id: string) => {
    flushSync(() => setConfirmingId(null));
    focusRecord(listRef.current, id, "delete");
  };

  const handleRemove = (id: string) => {
    const index = items.findIndex((item) => item.id === id);
    // o foco vai para a linha seguinte (ou a anterior, se era a última)
    const neighbor = items.filter((item) => item.id !== id)[Math.min(index, items.length - 2)];
    let removed = false;
    flushSync(() => {
      setConfirmingId(null);
      removed = onRemove(id);
    });
    if (!removed) focusRecord(listRef.current, id, "delete");
    else if (neighbor) focusRecord(listRef.current, neighbor.id, "edit");
    else headingRef.current?.focus();
  };

  /** Esc cancela a confirmação. */
  const onConfirmKeyDown = (event: KeyboardEvent, id: string) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    cancelRemove(id);
  };

  return (
    <ul ref={listRef} className={`${CARD} flex flex-col divide-y divide-line p-1.5`}>
      {items.map(({ id, name, detail }) => (
        <li key={id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-semibold break-words">{name}</p>
            <p className="text-sm text-muted">{detail}</p>
          </div>
          {confirmingId === id ? (
            <div className="flex flex-wrap items-center gap-2" onKeyDown={(event) => onConfirmKeyDown(event, id)}>
              <p className="text-sm">Excluir este {noun}?</p>
              <button
                type="button"
                data-record={id}
                data-action="confirm"
                className={BUTTON_DANGER}
                onClick={() => handleRemove(id)}
              >
                Confirmar exclusão
              </button>
              <button type="button" className={BUTTON_SECONDARY} onClick={() => cancelRemove(id)}>
                Cancelar
              </button>
            </div>
          ) : (
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                data-record={id}
                data-action="edit"
                className={BUTTON_SECONDARY}
                onClick={() => onEdit(id)}
              >
                Editar <span className="sr-only">{noun} {name}</span>
              </button>
              <button
                type="button"
                data-record={id}
                data-action="delete"
                className={BUTTON_SECONDARY}
                onClick={() => askRemove(id)}
              >
                Excluir <span className="sr-only">{noun} {name}</span>
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
};
