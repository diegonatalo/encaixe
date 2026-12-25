"use client";

import { useTheme } from "@/hooks/use-theme";
import { STORAGE_KEYS } from "@/lib/storage-keys";
import { THEME_COLORS } from "@/lib/theme-colors";

/**
 * Alterna claro/escuro; sem escolha salva, acompanha o sistema. É um botão de alternância
 * ("Tema escuro", pressionado ou não), para o leitor de tela dizer qual tema está ativo.
 */
export const ThemeToggle = () => {
  const { theme, toggle } = useTheme(STORAGE_KEYS.theme, THEME_COLORS);

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Tema escuro"
      aria-pressed={theme === "dark"}
      className="inline-flex size-11 items-center justify-center rounded-full border border-line bg-surface text-fg hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {/* O ícone troca só por CSS, então não depende de estado no cliente. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5 dark:hidden"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="hidden size-5 dark:block"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    </button>
  );
};
