import { useEffectEvent, useLayoutEffect, useRef } from "react";

/**
 * Ref de um campo controlado que já vem no HTML do servidor. Quem digita antes de a página
 * terminar de carregar escreve num campo que o React ainda não acompanha: o estado continua
 * vazio, e o texto some assim que outro campo muda. Ao carregar, este hook passa para o estado
 * o que já foi digitado.
 */
export const useTypedBeforeLoad = (value: string, onChange: (value: string) => void) => {
  const input = useRef<HTMLInputElement>(null);
  const adopt = useEffectEvent((typed: string) => {
    if (typed !== value) onChange(typed);
  });
  useLayoutEffect(() => {
    if (input.current) adopt(input.current.value);
  }, []);
  return input;
};
