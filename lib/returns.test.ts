import { describe, expect, it } from "vitest";
import { dueReturns, dueReturnText } from "@/lib/returns";
import { createEmptyStudent } from "@/lib/students";
import type { Appointment, Service, Standing } from "@/types/pilates";

const TODAY = "2027-01-08";
const care: Service = { id: "m", name: "Manutenção", minutes: 80, price: 120, returnDays: 21 };
const polish: Service = { id: "e", name: "Esmaltação", minutes: 40, price: 40, returnDays: 10 };
const repair: Service = { id: "r", name: "Conserto", minutes: 15, price: 10 };
const leticia = { ...createEmptyStudent("l", "2026-01-01"), name: "Letícia" };
const bia = { ...createEmptyStudent("b", "2026-01-01"), name: "Bia" };

const visit = (date: string, more: Partial<Appointment> = {}): Appointment => ({
  id: `${date}${more.serviceId ?? ""}`, date, start: "10:00", minutes: 80, professionalId: "p", serviceId: "m",
  serviceName: "Manutenção", price: 120, studentId: "l", guestName: null, status: "present", standingId: null, ...more,
});
const due = (appointments: Appointment[], more: { students?: typeof leticia[]; standings?: Standing[]; services?: Service[] } = {}) =>
  dueReturns({ students: [leticia, bia], standings: [], services: [care, polish, repair], appointments, ...more }, TODAY);

describe("dueReturns", () => {
  it("avisa depois do prazo, e não no dia em que ele vence", () => {
    expect(due([visit("2026-12-18")])).toEqual([]);
    expect(due([visit("2026-12-15")])).toEqual([{ student: leticia, serviceName: "Manutenção", days: 24, returnDays: 21 }]);
  });

  it("vale o atendimento mais recente com prazo; o sem prazo não conta", () => {
    expect(due([visit("2026-10-01"), visit("2026-12-20")])).toEqual([]);
    expect(due([visit("2026-12-15"), visit("2027-01-05", { serviceId: "r" })])).toHaveLength(1);
    const sameDay = [visit("2026-12-20"), visit("2026-12-20", { serviceId: "e", serviceName: "Esmaltação" })];
    expect(due(sameDay)[0]).toMatchObject({ serviceName: "Esmaltação", days: 19, returnDays: 10 });
  });

  it("o que passou sem presença marcada conta como feito; a falta e o desmarcado, não", () => {
    expect(due([visit("2026-12-15", { status: "scheduled" })])).toHaveLength(1);
    expect(due([visit("2026-12-15", { status: "absent" })])).toEqual([]);
    expect(due([visit("2026-12-15"), visit("2027-01-02", { status: "cancelled" })])).toHaveLength(1);
  });

  it("some quem já tem algo marcado, horário fixo ou ficha inativa", () => {
    const old = visit("2026-12-15");
    expect(due([old, visit("2027-01-20", { status: "scheduled", serviceId: "r" })])).toEqual([]);
    expect(due([old, visit(TODAY, { status: "scheduled" })])).toEqual([]);
    const weekly: Standing = {
      id: "f", studentId: "l", professionalId: "p", serviceId: "m", minutes: 80, weekday: 5, start: "10:00", since: "2027-01-01",
    };
    expect(due([old], { standings: [weekly] })).toEqual([]);
    expect(due([old], { students: [{ ...leticia, active: false }] })).toEqual([]);
  });

  it("quem passou há menos tempo vem primeiro, e o avulso sem ficha fica de fora", () => {
    const list = due([visit("2026-06-01"), visit("2026-12-15", { studentId: "b" }), visit("2026-12-01", { studentId: null, guestName: "Rui" })]);
    expect(list.map((d) => d.student.name)).toEqual(["Bia", "Letícia"]);
  });
});

it("diz há quantos dias foi e qual é o prazo", () => {
  expect(dueReturnText({ serviceName: "Manutenção", days: 24, returnDays: 21 })).toBe(
    "24 dias desde o último atendimento (Manutenção). O prazo é de 21 dias.",
  );
});
