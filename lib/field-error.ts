/**
 * Qual campo uma mensagem de validação aponta, pelo começo da mensagem. As validações
 * devolvem só o texto; a tela usa isto para mostrar o erro junto do campo e levar o foco
 * até ele. `null` quando a mensagem não é de um campo só (fica no fim do formulário).
 */
export const fieldOfError = <K extends string>(
  message: string | null,
  rules: Record<K, readonly string[]>,
): K | null => {
  if (!message) return null;
  const entries = Object.entries(rules) as [K, readonly string[]][];
  return entries.find(([, starts]) => starts.some((start) => message.startsWith(start)))?.[0] ?? null;
};
