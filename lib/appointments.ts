import { validateVisitPayment } from "@/lib/cash";
import { formatDateBr, weekdayOf } from "@/lib/dates";
import { isUpcoming, validateGuestName } from "@/lib/schedule";
import { SERVICE_MINUTES, validateGap } from "@/lib/services";
import { formatMinutes } from "@/lib/settings";
import { isValidTime, minutesToTime, timeToMinutes, WEEKDAY_LABELS } from "@/lib/slots";
import type {
  Appointment,
  BlockedPeriod,
  Booking,
  DateKey,
  Professional,
  Service,
  Standing,
  Student,
  Weekday,
} from "@/types/pilates";

/*
 * Agenda por serviço: cada atendimento dura o que o serviço dura, e o tempo que sobra
 * no expediente de cada profissional aparece como espaço livre.
 *
 * O cliente fixo é uma regra (`Standing`), e não uma lista de atendimentos gravados: o
 * atendimento de cada dia é montado na hora, e só vira registro quando algo acontece
 * nele (presença, falta ou "desmarcar só neste dia").
 */

const DAY_MINUTES = 24 * 60;

/** Minutos desde a meia-noite, do início ao fim. */
export type Range = { start: number; end: number };

const overlaps = (a: Range, b: Range) => a.start < b.end && b.start < a.end;

export const rangeOf = ({ start, minutes }: Pick<Appointment, "start" | "minutes">): Range => {
  const from = timeToMinutes(start);
  return { start: from, end: from + minutes };
};

/** Quanto dura, e a pausa no meio, se tiver. */
export type Duration = Pick<Service, "minutes" | "gap">;

/** A pausa de um atendimento, ou `null` se ele não tem. */
export const gapRange = ({ start, gap }: Pick<Appointment, "start" | "gap">): Range | null => {
  if (!gap) return null;
  const from = timeToMinutes(start) + gap.after;
  return { start: from, end: from + gap.minutes };
};

/** Quando o profissional está de fato ocupado: o atendimento sem a pausa no meio. */
export const busyRanges = (timed: Pick<Appointment, "start" | "minutes" | "gap">): Range[] => {
  const gap = gapRange(timed);
  return subtract([rangeOf(timed)], gap ? [gap] : []);
};

export const formatRange = ({ start, end }: Range): string => `${minutesToTime(start)} às ${minutesToTime(end)}`;

/** "Toda sexta", "Todo sábado". */
export const weeklyLabel = (weekday: Weekday): string =>
  `${weekday === 0 || weekday === 6 ? "Todo" : "Toda"} ${WEEKDAY_LABELS[weekday].toLowerCase()}`;

/** "Toda sexta às 10:40 com Caio, corte", para a ficha e a lista de clientes. */
export const formatStanding = (standing: Standing, team: Professional[], services: Service[]): string => {
  const professional = team.find((p) => p.id === standing.professionalId);
  const service = services.find((s) => s.id === standing.serviceId);
  return `${weeklyLabel(standing.weekday)} às ${standing.start}${professional ? ` com ${professional.name}` : ""}${service ? `, ${lowerFirst(service.name)}` : ""}`;
};

/** O id do atendimento de um cliente fixo num dia: o mesmo em qualquer aparelho. */
export const occurrenceId = (standingId: string, date: DateKey): string => `${standingId}:${date}`;

/** O atendimento de um cliente fixo num dia, antes de acontecer algo nele. */
const occurrenceOf = (standing: Standing, date: DateKey, services: Service[]): Appointment => {
  const service = services.find((s) => s.id === standing.serviceId);
  return {
    id: occurrenceId(standing.id, date),
    date,
    start: standing.start,
    minutes: standing.minutes,
    ...(standing.gap ? { gap: standing.gap } : {}),
    professionalId: standing.professionalId,
    serviceId: standing.serviceId,
    serviceName: service?.name ?? "Serviço",
    price: service?.price ?? 0,
    studentId: standing.studentId,
    guestName: null,
    status: "scheduled",
    standingId: standing.id,
  };
};

export type AgendaData = {
  appointments: Appointment[];
  standings: Standing[];
  services: Service[];
  students: Pick<Student, "id" | "active">[];
  blockedPeriods: BlockedPeriod[];
};

export const blockOn = (date: DateKey, periods: BlockedPeriod[]): BlockedPeriod | null =>
  periods.find((p) => p.startDate <= date && date <= p.endDate) ?? null;

const byStart = (a: Appointment, b: Appointment) => timeToMinutes(a.start) - timeToMinutes(b.start);

/**
 * Os atendimentos de um dia, em ordem: os gravados e os dos clientes fixos ativos. Num
 * dia bloqueado os fixos não vêm, e o que já estava marcado continua à vista, para remarcar.
 */
export const appointmentsOn = (date: DateKey, data: AgendaData): Appointment[] => {
  const saved = data.appointments.filter((a) => a.date === date);
  const known = new Set(saved.map((a) => a.id));
  const active = new Set(data.students.filter((s) => s.active).map((s) => s.id));
  const fixed = blockOn(date, data.blockedPeriods)
    ? []
    : data.standings
        .filter((s) => s.weekday === weekdayOf(date) && s.since <= date && active.has(s.studentId))
        .map((s) => occurrenceOf(s, date, data.services))
        .filter((a) => !known.has(a.id));
  return [...saved.filter((a) => a.status !== "cancelled"), ...fixed].sort(byStart);
};

/** Os clientes fixos desmarcados só naquele dia. */
export const cancelledOn = (date: DateKey, appointments: Appointment[]): Appointment[] =>
  appointments.filter((a) => a.date === date && a.status === "cancelled").sort(byStart);

/* ---------- Sobreposição ---------- */

/** Um tempo ocupado: num dia (atendimento) ou toda semana (cliente fixo). */
type Busy = Range & {
  id: string;
  /** As partes de fato ocupadas: a pausa no meio do serviço fica de fora. */
  parts: Range[];
  professionalId: string;
  studentId: string | null;
  guestName: string | null;
  weekday: Weekday;
  /** O dia, ou `null` quando se repete a partir de `since`. */
  date: DateKey | null;
  since: DateKey;
};

const busyOfAppointment = (a: Appointment): Busy => ({
  ...rangeOf(a),
  parts: busyRanges(a),
  id: a.id,
  professionalId: a.professionalId,
  studentId: a.studentId,
  guestName: a.guestName,
  weekday: weekdayOf(a.date),
  date: a.date,
  since: a.date,
});

const busyOfStanding = (s: Standing): Busy => ({
  ...rangeOf(s),
  parts: busyRanges(s),
  id: s.id,
  professionalId: s.professionalId,
  studentId: s.studentId,
  guestName: null,
  weekday: s.weekday,
  date: null,
  since: s.since,
});

export type BusyData = Pick<AgendaData, "appointments" | "standings" | "students">;

/** A parte de `b` que cai em cima de `a`, ou `undefined`. */
const hit = (a: Busy, b: Busy): Range | undefined => b.parts.find((part) => a.parts.some((own) => overlaps(own, part)));

/** Se os dois ocupam o mesmo profissional ao mesmo tempo em algum dia. `known`: ids gravados. */
const clash = (a: Busy, b: Busy, known: ReadonlySet<string>): boolean => {
  if (a.professionalId !== b.professionalId || a.weekday !== b.weekday || !hit(a, b)) return false;
  if (a.date && b.date) return a.date === b.date;
  if (!a.date && !b.date) return true;
  const [day, weekly] = a.date ? [a, b] : [b, a];
  // o dia do fixo que já virou registro é conferido pelo registro (e o desmarcado não ocupa)
  return day.date! >= weekly.since && !known.has(occurrenceId(weekly.id, day.date!));
};

const busyList = ({ appointments, standings, students }: BusyData) => {
  const active = new Set(students.filter((s) => s.active).map((s) => s.id));
  return {
    known: new Set(appointments.map((a) => a.id)) as ReadonlySet<string>,
    list: [
      ...appointments.filter((a) => a.status !== "cancelled").map(busyOfAppointment),
      ...standings.filter((s) => active.has(s.studentId)).map(busyOfStanding),
    ],
  };
};

/**
 * Cada par que ocupa o mesmo profissional ao mesmo tempo, identificado pelos dois como
 * estão: mudar um deles de hora conta como um par novo. O servidor compara antes e depois.
 */
export const doubleBooked = (data: BusyData): Set<string> => {
  const { known, list } = busyList(data);
  const keyOf = (b: Busy) => `${b.id}@${b.professionalId}/${b.date ?? b.weekday}/${b.parts.map((p) => `${p.start}-${p.end}`).join("+")}`;
  const groups = new Map<string, Busy[]>();
  for (const item of list) {
    const key = `${item.professionalId}/${item.weekday}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const pairs = new Set<string>();
  for (const group of groups.values()) {
    group.sort((a, b) => a.start - b.start);
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length && group[j].start < group[i].end; j++)
        if (clash(group[i], group[j], known)) pairs.add([keyOf(group[i]), keyOf(group[j])].sort().join("|"));
  }
  return pairs;
};

export type Clash = Pick<Busy, "studentId" | "guestName" | "date"> & Range;

const firstClash = (candidate: Busy, data: BusyData): Clash | null => {
  const { known, list } = busyList(data);
  const found = list.find((b) => b.id !== candidate.id && clash(candidate, b, known));
  // a hora que aparece no aviso é a da parte que atrapalha, e não a do atendimento inteiro
  return found ? { ...found, ...hit(candidate, found) } : null;
};

/** Quem já ocupa o horário deste atendimento, ou `null` se está livre. */
export const clashOfAppointment = (appointment: Appointment, data: BusyData): Clash | null => {
  const { standingId } = appointment;
  // desfazer o "desmarcar só neste dia" não esbarra na própria regra
  const standings = standingId ? data.standings.filter((s) => s.id !== standingId) : data.standings;
  return firstClash(busyOfAppointment(appointment), { ...data, standings });
};

/** Quem ocuparia o horário deste cliente fixo em alguma semana, ou `null`. */
export const clashOfStanding = (standing: Standing, data: BusyData): Clash | null =>
  firstClash(busyOfStanding(standing), {
    ...data,
    appointments: data.appointments.filter((a) => a.standingId !== standing.id),
  });

/* ---------- Tempo livre ---------- */

/** Tira de `ranges` tudo o que está em `taken`. */
export const subtract = (ranges: Range[], taken: Range[]): Range[] =>
  taken.reduce<Range[]>(
    (free, t) =>
      free.flatMap((r) =>
        overlaps(r, t)
          ? [
              { start: r.start, end: t.start },
              { start: t.end, end: r.end },
            ].filter((part) => part.end > part.start)
          : [r],
      ),
    ranges,
  );

/** O expediente do profissional naquele dia, sem a pausa. Vazio quando ele não atende. */
export const workingRanges = (professional: Professional, date: DateKey): Range[] => {
  if (!professional.weekdays.includes(weekdayOf(date))) return [];
  const { start, end, pause } = professional;
  return subtract(
    [{ start: timeToMinutes(start), end: timeToMinutes(end) }],
    pause ? [{ start: timeToMinutes(pause.start), end: timeToMinutes(pause.end) }] : [],
  );
};

/** Próximo início "redondo", de 5 em 5 minutos: ninguém marca às 10:43. */
const roundUp = (minutes: number) => Math.ceil(minutes / 5) * 5;

/**
 * O tempo livre do profissional no dia. `from` corta o que já passou (hoje, a hora de
 * agora). `items` são os atendimentos do dia; os de outros profissionais são ignorados.
 */
export const freeRanges = (
  professional: Professional,
  date: DateKey,
  items: Appointment[],
  from = 0,
): Range[] =>
  subtract(
    workingRanges(professional, date),
    items.filter((a) => a.professionalId === professional.id).flatMap(busyRanges),
  )
    .map((r) => ({ start: Math.max(r.start, roundUp(from)), end: r.end }))
    .filter((r) => r.end > r.start);

/** Os serviços que cabem em `minutes`, do mais longo ao mais curto. */
export const servicesThatFit = (minutes: number, services: Service[]): Service[] =>
  services.filter((s) => s.minutes <= minutes).sort((a, b) => b.minutes - a.minutes);

const lowerFirst = (text: string) => text.charAt(0).toLocaleLowerCase("pt-BR") + text.slice(1);

/** "Cabe corte ou barba": os dois mais longos que cabem, ou `null` se nenhum cabe. */
export const fitText = (minutes: number, services: Service[]): string | null => {
  const names = servicesThatFit(minutes, services).slice(0, 2).map((s) => lowerFirst(s.name));
  return names.length ? `Cabe ${names.join(" ou ")}` : null;
};

/** "40 min livres", "1h20 livres". */
export const freeText = (minutes: number): string => `${formatMinutes(minutes)} livres`;

/** `rest`: quanto dá para atrasar o começo sem esbarrar em nada. */
export type Opening = { professional: Professional; start: number; rest: number };

/**
 * O primeiro começo dentro de `range` em que o serviço cabe. Com pausa, as duas partes
 * precisam de espaço livre, e o que já está marcado pode ficar no meio, durante a pausa.
 */
const openingIn = (range: Range, free: Range[], { minutes, gap }: Duration): Omit<Opening, "professional"> | null => {
  if (!gap) return range.end - range.start >= minutes ? { start: range.start, rest: range.end - range.start - minutes } : null;
  const back = gap.after + gap.minutes;
  // o mais cedo é o começo do espaço, ou o que faz a segunda parte começar junto com outro
  const starts = [range.start, ...free.map((f) => f.start - back).filter((start) => start > range.start)].sort((a, b) => a - b);
  for (const start of starts) {
    const end = free.find((f) => f.start <= start + back && start + minutes <= f.end)?.end;
    const rest = Math.min(range.end - start - gap.after, (end ?? 0) - start - minutes);
    if (end !== undefined && rest >= 0) return { start, rest };
  }
  return null;
};

/** Onde um serviço cabe no dia: o primeiro lugar de cada espaço livre, do mais cedo ao mais tarde. */
export const openingsFor = (
  duration: Duration,
  date: DateKey,
  team: Professional[],
  items: Appointment[],
  from = 0,
): Opening[] =>
  team
    .flatMap((professional) => {
      const free = freeRanges(professional, date, items, from);
      return free.flatMap((range) => {
        const opening = openingIn(range, free, duration);
        return opening ? [{ professional, ...opening }] : [];
      });
    })
    .sort((a, b) => a.start - b.start || a.rest - b.rest);

/**
 * A abertura de quem já estava escolhido: o mesmo começo ou o próximo dele (e, se não há
 * próximo, o primeiro). `undefined` se não cabe mais com ele: outro profissional nunca entra no lugar.
 */
export const openingOf = <T extends Opening>(
  { professionalId, start }: { professionalId: string; start: number },
  openings: T[],
): T | undefined => {
  const own = openings.filter((o) => o.professional.id === professionalId);
  return own.find((o) => o.start >= start) ?? own[0];
};

/* ---------- Validação ---------- */

type Timed = Pick<Appointment, "start" | "minutes" | "gap">;

const validateTime = ({ start, minutes, gap }: Timed): string | null => {
  if (!isValidTime(start)) return "Informe a hora do atendimento.";
  if (!Number.isInteger(minutes) || minutes < SERVICE_MINUTES.min || minutes > SERVICE_MINUTES.max)
    return "Escolha um serviço com duração válida.";
  if (timeToMinutes(start) + minutes > DAY_MINUTES) return "O atendimento precisa terminar até a meia-noite.";
  return gap ? validateGap(gap, minutes) : null;
};

/** Confere os campos de um atendimento, sem olhar a agenda. É o que o servidor também exige. */
export const validateAppointment = (a: Appointment): string | null => {
  const time = validateTime(a);
  if (time) return time;
  if (a.studentId === null) {
    const guest = validateGuestName(a.guestName ?? "");
    if (guest) return guest;
  } else if (a.guestName !== null) return "Escolha uma ficha ou informe um nome, não os dois.";
  if (a.standingId === null) {
    // sem a regra por trás, desmarcar é apagar
    if (a.status === "cancelled") return "Só o atendimento de um cliente fixo fica desmarcado.";
  } else if (a.studentId === null || a.id !== occurrenceId(a.standingId, a.date))
    return "Este atendimento não é do cliente fixo.";
  return a.payment ? validateVisitPayment(a.payment, a) : null;
};

export const validateStanding = (s: Standing): string | null => validateTime(s);

/** O que um cliente fixo encerrado deixa para trás: some o que ainda não aconteceu, fica o histórico. */
export const withoutStanding = (appointments: Appointment[], standingId: string, today: DateKey): Appointment[] =>
  appointments.filter(
    (a) => a.standingId !== standingId || a.date < today || a.status === "present" || a.status === "absent" || a.payment !== undefined,
  );

/**
 * O que continua marcado para alguém: reposições da grade e atendimentos avulsos, em texto. Os
 * horários fixos não entram, porque saem da agenda junto com a ficha inativa.
 */
export const upcomingTextOf = (
  studentId: string,
  { bookings, appointments }: { bookings: Booking[]; appointments: Appointment[] },
  today: DateKey,
): string[] =>
  [
    ...bookings
      .filter((b) => b.studentId === studentId && b.kind === "makeup" && b.status !== "cancelled" && isUpcoming(b, today))
      .map((b) => ({ at: b.date, text: `reposição em ${formatDateBr(b.date)}` })),
    ...appointments
      .filter((a) => a.studentId === studentId && a.status === "scheduled" && isUpcoming(a, today))
      .map((a) => ({
        at: `${a.date} ${a.start}`,
        text: `${lowerFirst(a.serviceName)} em ${formatDateBr(a.date)} às ${a.start}`,
      })),
  ]
    .sort((a, b) => a.at.localeCompare(b.at))
    .map(({ text }) => text);

/** Atendimentos ainda por acontecer deste profissional: os marcados e os fixos. */
export const upcomingOf = (professionalId: string, { appointments, standings }: BusyData, today: DateKey): number =>
  appointments.filter((a) => a.professionalId === professionalId && a.date >= today && a.status === "scheduled")
    .length + standings.filter((s) => s.professionalId === professionalId).length;
