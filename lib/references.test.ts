import { describe, expect, it } from "vitest";
import { newReferences } from "@/lib/references";
import { emptyChanges } from "@/lib/studio-changes";
import { createEmptyStudent } from "@/lib/students";
import type { Appointment, Booking, Standing } from "@/types/pilates";

const booking = (overrides: Partial<Booking> = {}): Booking => ({
  id: "b1",
  slotId: "s1",
  date: "2026-11-09",
  kind: "regular",
  status: "present",
  studentId: "a",
  guestName: null,
  ...overrides,
});

describe("newReferences", () => {
  it("confere o aluno e o horário de uma presença nova", () => {
    const changes = emptyChanges();
    changes.upsert.bookings.push(booking());
    expect(newReferences(changes)).toMatchObject({ studentIds: ["a"], slotIds: ["s1"] });
  });

  it("não confere o que a presença já apontava antes", () => {
    const changes = emptyChanges();
    changes.before.bookings.push(booking({ status: "scheduled" }));
    changes.upsert.bookings.push(booking());
    expect(newReferences(changes)).toMatchObject({ studentIds: [], slotIds: [] });
  });

  it("aula experimental não aponta para aluno", () => {
    const changes = emptyChanges();
    changes.upsert.bookings.push(booking({ kind: "trial", studentId: null, guestName: "Bia" }));
    expect(newReferences(changes)).toMatchObject({ studentIds: [], slotIds: ["s1"] });
  });

  it("confere o aluno de um pagamento novo, não o de um pagamento editado", () => {
    const changes = emptyChanges();
    const paid = { studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-09", amount: 100 } as const;
    changes.before.payments.push({ ...paid, paid: false, paidAt: null });
    changes.upsert.payments.push(paid, { ...paid, studentId: "b" });
    expect(newReferences(changes).studentIds).toEqual(["b"]);
  });

  it("confere só os horários acrescentados à ficha", () => {
    const changes = emptyChanges();
    const student = { ...createEmptyStudent("a", "2026-01-01"), slotIds: ["s1"] };
    changes.before.students.push(student);
    changes.upsert.students.push({ ...student, slotIds: ["s1", "s2"] });
    expect(newReferences(changes).slotIds).toEqual(["s2"]);
  });

  it("não confere o que o próprio lote cria", () => {
    const changes = emptyChanges();
    changes.upsert.students.push({ ...createEmptyStudent("a", "2026-01-01"), slotIds: ["s9"] });
    changes.upsert.slots.push({ id: "s9", weekday: 1, startTime: "08:00" });
    changes.upsert.bookings.push(booking({ slotId: "s9" }));
    expect(newReferences(changes)).toMatchObject({ studentIds: [], slotIds: [] });
  });

  it("confere profissional, serviço e cliente fixo da agenda por serviço, só os novos", () => {
    const changes = emptyChanges();
    const standing: Standing = {
      id: "f", studentId: "a", professionalId: "p", serviceId: "s", minutes: 40, weekday: 5, start: "10:00", since: "2027-01-01",
    };
    const visit: Appointment = {
      id: "f:2027-01-08", date: "2027-01-08", start: "10:00", minutes: 40, professionalId: "p", serviceId: "s",
      serviceName: "Corte", price: 50, studentId: "a", guestName: null, status: "present", standingId: "f",
    };
    changes.upsert.appointments.push(visit);
    // o serviço do atendimento pode já ter sido excluído: o nome e o preço vão nele
    const from = { studentIds: ["a"], slotIds: [], professionalIds: ["p"], serviceIds: [], standingIds: ["f"] };
    expect(newReferences(changes)).toEqual(from);
    changes.upsert.standings.push(standing);
    expect(newReferences(changes)).toEqual({ ...from, serviceIds: ["s"], standingIds: [] });
    changes.before.standings.push(standing);
    changes.before.appointments.push({ ...visit, status: "scheduled" });
    expect(newReferences(changes)).toEqual({ ...from, studentIds: [], professionalIds: [], standingIds: [] });
  });
});
