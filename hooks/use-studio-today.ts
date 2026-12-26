import { useCallback, useSyncExternalStore } from "react";
import { minutesNow, todayKey } from "@/lib/dates";

const subscribe = (onChange: () => void) => {
  // O dia pode virar com o app aberto.
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
};

/**
 * Data de hoje no fuso do estúdio (das configurações), no formato "AAAA-MM-DD",
 * e não no fuso do aparelho. Vazia no servidor e na hidratação: a data só é
 * calculada no navegador (sem `new Date()` no render).
 */
export const useStudioToday = (timeZone: string): string => {
  const snapshot = useCallback(() => todayKey(timeZone), [timeZone]);
  return useSyncExternalStore(subscribe, snapshot, () => "");
};

/** Minutos desde a meia-noite no fuso do estúdio, atualizados a cada minuto. */
export const useStudioMinutes = (timeZone: string): number => {
  const snapshot = useCallback(() => minutesNow(timeZone), [timeZone]);
  return useSyncExternalStore(subscribe, snapshot, () => 0);
};
