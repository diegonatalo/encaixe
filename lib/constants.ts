import type { StudioSettings } from "@/types/pilates";

/** Fuso de quem não escolheu outro: horário de Brasília. */
export const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

/** Configuração de uma conta nova, antes de escolher o ramo. */
export const DEFAULT_SETTINGS: StudioSettings = {
  businessType: null,
  agenda: "grid",
  sessionMinutes: 60,
  breakMinutes: 0,
  capacity: 3,
  timeZone: DEFAULT_TIME_ZONE,
};
