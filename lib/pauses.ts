import type { DateKey, Student } from "@/types/pilates";

/*
 * As saídas e voltas de um cliente. A cobrança precisa delas para manter a dívida de antes
 * da saída e não cobrar os meses em que a pessoa ficou parada (veja `lib/payments.ts`).
 */

type Paused = Pick<Student, "startedAt" | "active" | "pauses">;

/** Quando quem está inativo saiu, ou `null` se a ficha não diz (inativada antes de a data existir). */
export const exitOf = (student: Pick<Student, "pauses">): DateKey | null =>
  student.pauses.find((pause) => pause.to === null)?.from ?? null;

/**
 * O último dia aceito como saída: a pessoa some da agenda na hora, e uma saída no futuro
 * continuaria cobrando. Quem ainda vai começar só pode sair no dia do início.
 */
export const latestExit = (student: Pick<Student, "startedAt">, today: DateKey): DateKey =>
  student.startedAt > today ? student.startedAt : today;

const past = (student: Pick<Student, "pauses">) => student.pauses.filter((pause) => pause.to !== null);

/** Muda a data de saída de quem está inativo; `null` tira a data. */
export const withExit = <S extends Paused>(student: S, exit: DateKey | null): S => ({
  ...student,
  pauses: exit === null ? past(student) : [...past(student), { from: exit, to: null }],
});

/**
 * Marca ou desmarca "ativo". Sair começa uma pausa hoje, e voltar a termina; a volta de quem
 * não tem a data de saída conta como parado até hoje, e nada de antes é cobrado. `saved` é a
 * ficha como estava salva: voltar atrás antes de salvar não deixa uma pausa.
 */
export const withActive = <S extends Paused>(student: S, active: boolean, today: DateKey, saved?: Paused): S => {
  const before = saved ?? { startedAt: student.startedAt, active: true, pauses: [] };
  if (active === before.active) return { ...student, active, pauses: before.pauses };
  if (!active) return { ...withExit(student, today), active };
  const from = exitOf(student) ?? student.startedAt;
  return { ...student, active, pauses: from < today ? [...past(student), { from, to: today }] : past(student) };
};

export type ActivePeriod = { start: DateKey; end: DateKey | null };

/** Os períodos em que a pessoa esteve ativa, em ordem. Vazio para quem saiu sem data. */
export const activePeriods = (student: Paused): ActivePeriod[] => {
  if (!student.active && exitOf(student) === null) return [];
  const pauses = student.active ? past(student) : student.pauses;
  const periods: ActivePeriod[] = [];
  let start: DateKey | null = student.startedAt;
  for (const { from, to } of [...pauses].sort((a, b) => a.from.localeCompare(b.from))) {
    if (start === null) break;
    if (from > start) periods.push({ start, end: from });
    start = to === null ? null : to > start ? to : start;
  }
  return start === null ? periods : [...periods, { start, end: null }];
};
