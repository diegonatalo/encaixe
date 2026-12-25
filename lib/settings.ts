import { formatSlotShort, timeToMinutes, type SlotTiming } from "@/lib/slots";
import type { ClassSlot, StudioSettings } from "@/types/pilates";

export const SESSION_MINUTES_RANGE = { min: 15, max: 180, step: 5 } as const;
export const BREAK_MINUTES_OPTIONS = [0, 5, 10, 15, 20, 30] as const;
export const CAPACITY_RANGE = { min: 1, max: 30 } as const;

/** Os quatro fusos do Brasil, sem horário de verão desde 2019. */
export const TIME_ZONE_OPTIONS = [
  { value: "America/Noronha", label: "Fernando de Noronha (UTC−2)" },
  { value: "America/Sao_Paulo", label: "Horário de Brasília (UTC−3)" },
  { value: "America/Manaus", label: "Amazonas, Mato Grosso e Mato Grosso do Sul (UTC−4)" },
  { value: "America/Rio_Branco", label: "Acre (UTC−5)" },
] as const;

export const isTimeZoneOption = (value: unknown): value is string =>
  TIME_ZONE_OPTIONS.some((option) => option.value === value);

/**
 * Cada par de horários do mesmo dia mais próximos que a duração mais o intervalo.
 * Ordena por dia e início e compara cada horário só com os seguintes que ainda
 * cabem na janela: O(n log n) mais o número de pares, em vez de todos com todos.
 */
const forEachOverlap = (
  slots: ClassSlot[],
  timing: SlotTiming,
  visit: (a: ClassSlot, b: ClassSlot) => boolean | void,
) => {
  const window = timing.sessionMinutes + timing.breakMinutes;
  const sorted = slots
    .map((slot) => ({ slot, minutes: timeToMinutes(slot.startTime) }))
    .sort((a, b) => a.slot.weekday - b.slot.weekday || a.minutes - b.minutes);
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i];
      const b = sorted[j];
      if (b.slot.weekday !== a.slot.weekday || b.minutes - a.minutes >= window) break;
      if (visit(a.slot, b.slot) === true) return;
    }
  }
};

/** Primeiro par de horários que passaria a se sobrepor, ou `null`. */
export const findOverlap = (
  slots: ClassSlot[],
  settings: SlotTiming,
): [ClassSlot, ClassSlot] | null => {
  let found: [ClassSlot, ClassSlot] | null = null;
  forEachOverlap(slots, settings, (a, b) => {
    found = [a, b];
    return true;
  });
  return found;
};

type Ranges = Pick<StudioSettings, "sessionMinutes" | "breakMinutes" | "capacity"> &
  Partial<Pick<StudioSettings, "timeZone">>;

/**
 * Confere só os limites de duração, intervalo e vagas, sem olhar a grade. Um
 * valor que já estava salvo assim (`saved`) continua aceito enquanto não muda.
 */
export const validateSettingsRanges = (
  settings: Ranges,
  saved?: Ranges,
): string | null => {
  const { sessionMinutes, breakMinutes, capacity } = settings;
  const kept = (key: keyof Ranges) => saved !== undefined && saved[key] === settings[key];
  const { min, max, step } = SESSION_MINUTES_RANGE;
  if (
    !kept("sessionMinutes") &&
    (!Number.isInteger(sessionMinutes) ||
    sessionMinutes < min ||
    sessionMinutes > max ||
    sessionMinutes % step !== 0)
  )
    return `A duração deve ficar entre ${min} e ${max} minutos, de ${step} em ${step}.`;
  if (
    !kept("breakMinutes") &&
    (!Number.isInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > 60)
  )
    return "O intervalo deve ficar entre 0 e 60 minutos.";
  if (
    !kept("capacity") &&
    (!Number.isInteger(capacity) ||
      capacity < CAPACITY_RANGE.min ||
      capacity > CAPACITY_RANGE.max)
  )
    return `As vagas por horário devem ficar entre ${CAPACITY_RANGE.min} e ${CAPACITY_RANGE.max}.`;
  // Uma aba aberta antes do fuso existir manda as configurações sem ele: o salvo continua.
  if (settings.timeZone !== undefined && !kept("timeZone") && !isTimeZoneOption(settings.timeZone))
    return "Escolha um dos fusos da lista.";
  return null;
};

/**
 * Cada par de horários sobrepostos, identificado pelos dois horários como estão
 * (id, dia e início): mover um deles conta como um par novo.
 */
export const overlappingPairs = (slots: ClassSlot[], settings: SlotTiming): Set<string> => {
  const keyOf = (slot: ClassSlot) => `${slot.id}@${slot.weekday}-${slot.startTime}`;
  const pairs = new Set<string>();
  forEachOverlap(slots, settings, (a, b) => {
    pairs.add([keyOf(a), keyOf(b)].sort().join("|"));
  });
  return pairs;
};

/** Devolve a mensagem de erro, ou `null` se as configurações podem ser salvas. */
export const validateSettings = (
  settings: StudioSettings,
  slots: ClassSlot[],
  saved?: StudioSettings,
): string | null => {
  const rangeError = validateSettingsRanges(settings, saved);
  if (rangeError) return rangeError;
  // a grade só muda com a duração ou o intervalo
  if (
    saved &&
    saved.sessionMinutes === settings.sessionMinutes &&
    saved.breakMinutes === settings.breakMinutes
  )
    return null;
  const overlap = findOverlap(slots, settings);
  if (overlap)
    return `Com essa duração, os horários ${formatSlotShort(overlap[0])} e ${formatSlotShort(overlap[1])} ficariam sobrepostos. Remova um deles antes.`;
  return null;
};

/** Por exemplo `50 min` ou `1h30`. */
export const formatMinutes = (total: number): string => {
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return minutes === 0 ? `${hours}h` : `${hours}h${String(minutes).padStart(2, "0")}`;
};
