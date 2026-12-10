"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { BUTTON_PRIMARY, BUTTON_SECONDARY } from "@/components/form-styles";

export type ExportFile = { name: string; content: string; type: string };

type Props = {
  /** Texto do botão, por exemplo "Baixar meus dados". */
  label: string;
  /** O aviso confirmado antes de baixar (o arquivo pode ter dados de saúde). */
  warning: ReactNode;
  /** Monta o arquivo na hora do clique, com os dados mais recentes. */
  makeFile: () => ExportFile;
};

/** Salva o texto como arquivo pelo navegador, sem passar por nenhum servidor. */
const download = ({ name, content, type }: ExportFile) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // depois do clique: o navegador ainda lê o endereço para começar o download
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

/**
 * Botão de exportar com um aviso confirmado antes: o arquivo sai do app sem senha e
 * pode ter dados sensíveis (AGENTS.md, Privacidade).
 */
export const ExportButton = ({ label, warning, makeFile }: Props) => {
  const id = useId();
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState("");
  const openRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const open = () => {
    flushSync(() => {
      setConfirming(true);
      setStatus("");
    });
    confirmRef.current?.focus();
  };

  const close = (message = "") => {
    flushSync(() => {
      setConfirming(false);
      setStatus(message);
    });
    openRef.current?.focus();
  };

  const confirm = () => {
    const file = makeFile();
    download(file);
    close(`Arquivo ${file.name} baixado.`);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    close();
  };

  return (
    <div className="flex flex-col gap-3">
      {confirming ? (
        <div
          role="group"
          aria-labelledby={`${id}-title`}
          onKeyDown={onKeyDown}
          className="flex flex-col gap-3 rounded-xl bg-warn-soft p-4 text-sm text-warn-soft-fg"
        >
          <p id={`${id}-title`} className="font-semibold">
            {label}?
          </p>
          <div className="flex flex-col gap-2">{warning}</div>
          <div className="flex flex-wrap gap-2">
            <button ref={confirmRef} type="button" className={BUTTON_PRIMARY} onClick={confirm}>
              Baixar o arquivo
            </button>
            <button type="button" className={BUTTON_SECONDARY} onClick={() => close()}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div>
          <button ref={openRef} type="button" className={BUTTON_SECONDARY} onClick={open}>
            {label}
          </button>
        </div>
      )}
      <p role="status" className="sr-only">
        {status}
      </p>
    </div>
  );
};
