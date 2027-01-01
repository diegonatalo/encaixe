import { describe, expect, it } from "vitest";
import {
  appointmentsOn,
  busyRanges,
  cancelledOn,
  clashOfAppointment,
  clashOfStanding,
  doubleBooked,
  fitText,
  formatStanding,
  freeRanges,
  occurrenceId,
  openingOf,
  openingsFor,
  upcomingOf,
  validateAppointment,
  weeklyLabel,
  withoutStanding,
  workingRanges,
  type AgendaData,
} from "@/lib/appointments";
import type { Appointment, Professional, Service, Standing } from "@/types/pilates";

// 08/01/2027 é sexta
const FRIDAY = "2027-01-08";
const corte: Service = { id: "corte", name: "Corte", minutes: 40, price: 50 };
const barba: Service = { id: "barba", name: "Barba", minutes: 30, price: 40 };
const combo: Service = { id: "combo", name: "Corte + barba", minutes: 60, price: 80 };
const caio: Professional = {
  id: "caio", name: "Caio", weekdays: [5], start: "09:00", end: "18:00", pause: { start: "12:00", end: "13:00" },
};
const duda: Professional = { ...caio, id: "duda", name: "Duda", start: "10:00", pause: null };

const visit = (id: string, start: string, more: Partial<Appointment> = {}): Appointment => ({
  id, date: FRIDAY, start, minutes: 40, professionalId: "caio", serviceId: "corte", serviceName: "Corte", price: 50,
  studentId: null, guestName: "Rui", status: "scheduled", standingId: null, ...more,
});
const igor: Standing = {
  id: "f", studentId: "igor", professionalId: "caio", serviceId: "combo", minutes: 60, weekday: 5, start: "10:40", since: "2027-01-01",
};
const occurrence = (more: Partial<Appointment> = {}) =>
  visit(occurrenceId("f", FRIDAY), "10:40", { minutes: 60, studentId: "igor", guestName: null, standingId: "f", ...more });
const agenda = (more: Partial<AgendaData> = {}): AgendaData => ({
  appointments: [], standings: [igor], services: [corte, barba, combo], students: [{ id: "igor", active: true }],
  blockedPeriods: [], ...more,
});

describe("dia da agenda", () => {
  it("junta os marcados e os fixos, em ordem", () => {
    const items = appointmentsOn(FRIDAY, agenda({ appointments: [visit("v", "14:00"), visit("w", "09:00")] }));
    expect(items.map((a) => [a.start, a.serviceName])).toEqual([["09:00", "Corte"], ["10:40", "Corte + barba"], ["14:00", "Corte"]]);
    expect(items[1]).toMatchObject({ id: `f:${FRIDAY}`, price: 80, studentId: "igor" });
  });

  it("o fixo só vem no dia dele, a partir do início e com a ficha ativa", () => {
    expect(appointmentsOn("2027-01-07", agenda())).toEqual([]);
    expect(appointmentsOn("2026-12-25", agenda())).toEqual([]);
    expect(appointmentsOn(FRIDAY, agenda({ students: [{ id: "igor", active: false }] }))).toEqual([]);
  });

  it("o dia que já virou registro não aparece duas vezes, e o desmarcado sai", () => {
    const present = occurrence({ status: "present" });
    expect(appointmentsOn(FRIDAY, agenda({ appointments: [present] }))).toEqual([present]);
    const off = occurrence({ status: "cancelled" });
    expect(appointmentsOn(FRIDAY, agenda({ appointments: [off] }))).toEqual([]);
    expect(cancelledOn(FRIDAY, [off])).toEqual([off]);
  });

  it("num dia bloqueado, o fixo não vem e o marcado continua", () => {
    const blockedPeriods = [{ id: "b", startDate: FRIDAY, endDate: FRIDAY, reason: "" }];
    expect(appointmentsOn(FRIDAY, agenda({ blockedPeriods, appointments: [visit("v", "14:00")] })).map((a) => a.id)).toEqual(["v"]);
  });
});

describe("tempo livre", () => {
  it("tira a pausa e os atendimentos do expediente", () => {
    expect(workingRanges(caio, FRIDAY)).toEqual([{ start: 540, end: 720 }, { start: 780, end: 1080 }]);
    expect(workingRanges(caio, "2027-01-07")).toEqual([]);
    expect(freeRanges(caio, FRIDAY, appointmentsOn(FRIDAY, agenda()))).toEqual([
      { start: 540, end: 640 }, { start: 700, end: 720 }, { start: 780, end: 1080 },
    ]);
  });

  it("hoje, começa da hora de agora, de 5 em 5 minutos", () => {
    expect(freeRanges(caio, FRIDAY, [], 601)[0]).toEqual({ start: 605, end: 720 });
  });

  it("diz os serviços que cabem", () => {
    expect(fitText(60, [corte, barba, combo])).toBe("Cabe corte + barba ou corte");
    expect(fitText(30, [corte, barba, combo])).toBe("Cabe barba");
    expect(fitText(20, [corte, barba, combo])).toBeNull();
  });

  it("acha onde o serviço cabe, do mais cedo ao mais tarde", () => {
    const found = openingsFor(combo, FRIDAY, [caio, duda], appointmentsOn(FRIDAY, agenda()));
    expect(found.map((o) => [o.professional.id, o.start, o.rest])).toEqual([["caio", 540, 40], ["duda", 600, 420], ["caio", 780, 240]]);
  });
});

describe("sobreposição", () => {
  it("seguidos não esbarram; em cima, sim; outro profissional, não", () => {
    const data = agenda({ standings: [], appointments: [visit("v", "10:00")] });
    expect(clashOfAppointment(visit("n", "10:40"), data)).toBeNull();
    expect(clashOfAppointment(visit("n", "10:20"), data)).toMatchObject({ guestName: "Rui", start: 600, date: FRIDAY });
    expect(clashOfAppointment(visit("n", "10:20", { professionalId: "duda" }), data)).toBeNull();
  });

  it("o fixo ocupa a semana toda, menos o dia desmarcado", () => {
    expect(clashOfAppointment(visit("n", "11:00"), agenda())).toMatchObject({ studentId: "igor", date: null });
    expect(clashOfAppointment(visit("n", "11:00", { date: "2026-12-25" }), agenda())).toBeNull();
    const off = agenda({ appointments: [occurrence({ status: "cancelled" })] });
    expect(clashOfAppointment(visit("n", "11:00"), off)).toBeNull();
  });

  it("um fixo novo esbarra no que já está marcado mais para a frente e em outro fixo", () => {
    const next: Standing = { ...igor, id: "g", studentId: "x", start: "15:00" };
    const later = visit("v", "15:30", { date: "2027-02-05" });
    expect(clashOfStanding(next, agenda({ appointments: [later] }))).toMatchObject({ date: "2027-02-05" });
    expect(clashOfStanding({ ...next, start: "11:00" }, agenda())).toMatchObject({ studentId: "igor" });
    expect(clashOfStanding(next, agenda())).toBeNull();
  });

  it("marcar de novo o dia do fixo não esbarra na própria regra", () => {
    const off = occurrence({ status: "cancelled" });
    expect(clashOfAppointment({ ...off, status: "scheduled" }, agenda({ appointments: [off] }))).toBeNull();
  });

  it("conta cada par uma vez, e o registro do fixo não esbarra na regra", () => {
    expect(doubleBooked(agenda({ appointments: [occurrence({ status: "present" })] })).size).toBe(0);
    expect(doubleBooked(agenda({ appointments: [visit("a", "11:00"), visit("b", "11:30")] })).size).toBe(3);
  });

  it("um atendimento longo esbarra em todos os que estão dentro dele", () => {
    const long = visit("l", "13:00", { minutes: 180 });
    const data = agenda({ standings: [], appointments: [long, visit("a", "13:30"), visit("b", "15:00")] });
    expect(doubleBooked(data).size).toBe(2);
  });
});

describe("validação", () => {
  it("aceita avulso, ficha e o dia de um fixo", () => {
    expect(validateAppointment(visit("v", "10:00"))).toBeNull();
    expect(validateAppointment(occurrence({ status: "cancelled" }))).toBeNull();
  });

  it.each([
    [visit("v", "")],
    [visit("v", "23:40")],
    [visit("v", "10:00", { guestName: " " })],
    [visit("v", "10:00", { studentId: "igor" })],
    [visit("v", "10:00", { status: "cancelled" })],
    [occurrence({ id: "outro" })],
  ])("recusa %j", (a) => {
    expect(validateAppointment(a)).toEqual(expect.any(String));
  });
});

describe("encerrar e excluir", () => {
  it("encerrar mantém as presenças e o passado, e tira o que viria", () => {
    const past = occurrence({ id: "f:2027-01-01", date: "2027-01-01", status: "cancelled" });
    const seen = occurrence({ status: "present" });
    const next = occurrence({ id: "f:2027-01-15", date: "2027-01-15", status: "cancelled" });
    expect(withoutStanding([past, seen, next, visit("v", "09:00")], "f", FRIDAY).map((a) => a.id)).toEqual([past.id, seen.id, "v"]);
  });

  it("conta o que o profissional ainda tem pela frente", () => {
    expect(upcomingOf("caio", agenda({ appointments: [visit("v", "09:00")] }), FRIDAY)).toBe(2);
    expect(upcomingOf("caio", agenda({ standings: [], appointments: [visit("v", "09:00")] }), "2027-01-09")).toBe(0);
  });
});

it("escreve o horário fixo por extenso", () => {
  expect(formatStanding(igor, [caio], [combo])).toBe("Toda sexta às 10:40 com Caio, corte + barba");
  expect([weeklyLabel(6), weeklyLabel(0)]).toEqual(["Todo sábado", "Todo domingo"]);
});

describe("pausa no meio do serviço", () => {
  // 14:00 às 16:00, com a cor agindo das 14:40 às 15:15
  const gap = { after: 40, minutes: 35 };
  const color: Service = { id: "cor", name: "Coloração", minutes: 120, price: 180, gap };
  const renata = visit("renata", "14:00", { minutes: 120, guestName: "Renata", gap });
  const data = agenda({ standings: [], appointments: [renata] });

  it("ocupa só as duas partes, e a pausa aparece como tempo livre", () => {
    expect(busyRanges(renata)).toEqual([{ start: 840, end: 880 }, { start: 915, end: 960 }]);
    expect(freeRanges(caio, FRIDAY, [renata])).toEqual([
      { start: 540, end: 720 }, { start: 780, end: 840 }, { start: 880, end: 915 }, { start: 960, end: 1080 },
    ]);
  });

  it("outra pessoa cabe na pausa; passando dela, esbarra na parte certa", () => {
    expect(clashOfAppointment(visit("n", "14:40", { minutes: 35 }), data)).toBeNull();
    expect(clashOfAppointment(visit("n", "14:40"), data)).toMatchObject({ guestName: "Renata", start: 915, end: 960 });
    expect(clashOfAppointment(visit("n", "14:30", { minutes: 30 }), data)).toMatchObject({ start: 840, end: 880 });
    expect(doubleBooked({ ...data, appointments: [renata, visit("n", "14:40", { minutes: 35 })] }).size).toBe(0);
    expect(doubleBooked({ ...data, appointments: [renata, visit("n", "14:40")] }).size).toBe(1);
  });

  it("duas colorações se intercalam quando as partes não se encontram", () => {
    const short = { minutes: 60, gap: { after: 20, minutes: 20 } };
    const first = visit("a", "14:00", short);
    expect(clashOfAppointment(visit("b", "14:20", short), { ...data, appointments: [first] })).toBeNull();
    expect(clashOfAppointment(visit("b", "14:10", short), { ...data, appointments: [first] })).toMatchObject({ start: 840, end: 860 });
  });

  it("o cliente fixo leva a pausa combinada para cada dia", () => {
    const weekly = { ...igor, minutes: 120, gap };
    expect(appointmentsOn(FRIDAY, agenda({ standings: [weekly] }))[0].gap).toEqual(gap);
    expect(clashOfStanding(weekly, agenda({ standings: [], appointments: [visit("v", "11:20", { minutes: 35 })] }))).toBeNull();
  });

  it("acha lugar deixando alguém já marcado (ou o almoço) dentro da pausa", () => {
    const lunch = { ...caio, pause: { start: "12:00", end: "12:30" } };
    // 09:00 às 18:00 ocupados, menos 11:20 às 12:00 e 12:30 às 13:20
    const busy = [visit("m", "09:00", { minutes: 140 }), visit("t", "13:20", { minutes: 280 })];
    expect(openingsFor(color, FRIDAY, [lunch], busy)).toEqual([{ professional: lunch, start: 680, rest: 0 }]);
    expect(openingsFor({ minutes: 120 }, FRIDAY, [lunch], busy)).toEqual([]);
  });

  it("começa mais tarde quando só assim a segunda parte cabe", () => {
    // a segunda parte só cabe a partir de 11:00: o começo é 75 minutos antes
    const found = openingsFor(color, FRIDAY, [caio], [visit("v", "10:25", { minutes: 35 })]);
    expect(found[0]).toEqual({ professional: caio, start: 660 - 75, rest: 0 });
  });

  it("recusa a pausa que não cabe no atendimento", () => {
    expect(validateAppointment(renata)).toBeNull();
    expect(validateAppointment({ ...renata, minutes: 60 })).toMatch(/A pausa/);
  });
});

describe("o lugar de quem já estava escolhido", () => {
  const open = (professional: Professional, start: number) => ({ professional, start, rest: 0 });
  const openings = [open(duda, 600), open(caio, 605), open(duda, 800), open(caio, 900)];

  it("fica no mesmo começo ou no próximo dele, nunca com outro", () => {
    expect(openingOf({ professionalId: "duda", start: 600 }, openings)).toBe(openings[0]);
    expect(openingOf({ professionalId: "caio", start: 600 }, openings)).toBe(openings[1]);
    expect(openingOf({ professionalId: "caio", start: 606 }, openings)).toBe(openings[3]);
    expect(openingOf({ professionalId: "caio", start: 1000 }, openings)).toBe(openings[1]);
    expect(openingOf({ professionalId: "caio", start: 600 }, [openings[0]])).toBeUndefined();
  });
});
