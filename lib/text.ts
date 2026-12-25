/** Minúsculas e sem acento, para comparar textos: "JOSÉ" e "jose" ficam iguais. */
export const foldText = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
