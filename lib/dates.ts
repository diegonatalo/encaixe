import { DEFAULT_TIME_ZONE } from "@/lib/constants";
import type { DateKey, Weekday } from "@/types/pilates";

const pad = (value: number): string => String(value).padStart(2, "0");

/** Data local no formato `YYYY-MM-DD` (sem passar por UTC). */
export const toDateKey = (date: Date): DateKey =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const dayFormats = new Map<string, Intl.DateTimeFormat>();

const dayFormatOf = (timeZone: string): Intl.DateTimeFormat => {
  let format = dayFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    dayFormats.set(timeZone, format);
  }
  return format;
};

/**
 * "Hoje" no fuso do estúdio (das configurações), e não no do aparelho: um
 * notebook em UTC ou alguém viajando vê o mesmo dia que o estúdio. Serve a quem
 * grava uma data (anotação, aluno novo, horário excluído) e ao `useStudioToday`.
 * Um fuso que o navegador não conhece cai no padrão.
 */
export const todayKey = (timeZone: string = DEFAULT_TIME_ZONE, now: Date = new Date()): DateKey => {
  let format: Intl.DateTimeFormat;
  try {
    format = dayFormatOf(timeZone);
  } catch {
    format = dayFormatOf(DEFAULT_TIME_ZONE);
  }
  const parts = Object.fromEntries(format.formatToParts(now).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};

/** Minutos desde a meia-noite no fuso do estúdio, para a linha de "agora" da agenda. */
export const minutesNow = (timeZone: string = DEFAULT_TIME_ZONE, now: Date = new Date()): number => {
  const format = (zone: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  let time: string;
  try {
    time = format(timeZone);
  } catch {
    time = format(DEFAULT_TIME_ZONE);
  }
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

/** Segundos desde a meia-noite no fuso do estúdio (todo fuso tem os mesmos segundos). */
export const secondsNow = (timeZone: string = DEFAULT_TIME_ZONE, now: Date = new Date()): number =>
  minutesNow(timeZone, now) * 60 + now.getSeconds();

/** Data local à meia-noite. */
export const parseDateKey = (key: DateKey): Date => {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
};

/** Aceita só datas que existem no calendário (rejeita `2026-02-31`). */
export const isValidDateKey = (key: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(key) && toDateKey(parseDateKey(key)) === key;

export const addDays = (key: DateKey, days: number): DateKey => {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
};

/** Quantos dias de `from` até `to`. */
export const diffDays = (from: DateKey, to: DateKey): number =>
  // o arredondamento tira a hora a mais ou a menos do horário de verão
  Math.round((parseDateKey(to).getTime() - parseDateKey(from).getTime()) / (24 * 60 * 60 * 1000));

export const weekdayOf = (key: DateKey): Weekday =>
  parseDateKey(key).getDay() as Weekday;

/** Segunda-feira da semana da data. */
export const startOfWeek = (key: DateKey): DateKey =>
  addDays(key, -((weekdayOf(key) + 6) % 7));

/** `DD/MM/AAAA`. */
export const formatDateBr = (key: DateKey): string =>
  key.split("-").reverse().join("/");

/** `DD/MM`. */
export const formatDayMonth = (key: DateKey): string =>
  formatDateBr(key).slice(0, 5);
