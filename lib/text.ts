/** Minúsculas e sem acento, para comparar textos: "JOSÉ" e "jose" ficam iguais. */
export const foldText = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const LIST = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/** "Ana, Bia e Caio"; com `limit`, "Ana, Bia e mais 3". */
export const listText = (items: string[], limit = items.length): string =>
  items.length > limit ? `${items.slice(0, limit).join(", ")} e mais ${items.length - limit}` : LIST.format(items);
