import { validateWorkHours, type WorkHours } from "@/lib/slot-generator";
import { WEEKDAY_LABELS, WEEKDAY_ORDER } from "@/lib/slots";
import type { Professional, Weekday } from "@/types/pilates";

export type ProfessionalDraft = WorkHours & Pick<Professional, "name">;

/** Devolve a mensagem de erro, ou `null` se o profissional pode ser salvo. */
export const validateProfessional = (draft: ProfessionalDraft): string | null =>
  draft.name.trim() ? validateWorkHours(draft) : "Informe o nome do profissional.";

/** Os dias de segunda a domingo: a mesma escolha é sempre gravada igual. */
export const sortWeekdays = (days: Weekday[]): Weekday[] => WEEKDAY_ORDER.filter((day) => days.includes(day));

export const sortTeam = (team: Professional[]): Professional[] =>
  [...team].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

/** "Ter a sáb", "Seg, qua e sex", "Todos os dias". */
export const formatWeekdays = (days: Weekday[]): string => {
  const sorted = sortWeekdays(days);
  if (sorted.length === WEEKDAY_ORDER.length) return "Todos os dias";
  const names = sorted.map((day, i) => {
    const short = WEEKDAY_LABELS[day].slice(0, 3);
    return i === 0 ? short : short.toLocaleLowerCase("pt-BR");
  });
  const first = WEEKDAY_ORDER.indexOf(sorted[0]);
  const inARow = sorted.every((day, i) => WEEKDAY_ORDER[first + i] === day);
  if (inARow && names.length > 2) return `${names[0]} a ${names[names.length - 1]}`;
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}` : (names[0] ?? "");
};

/** Por exemplo `Ter a sáb, 09:00 às 19:00 · pausa das 13:20 às 14:00`. */
export const formatWorkHours = ({ weekdays, start, end, pause }: WorkHours): string =>
  `${formatWeekdays(weekdays)}, ${start} às ${end}${pause ? ` · pausa das ${pause.start} às ${pause.end}` : ""}`;
