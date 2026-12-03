import { describe, expect, it } from "vitest";
import { newReferences } from "@/lib/references";
import { emptyChanges } from "@/lib/studio-changes";
import { createEmptyStudent } from "@/lib/students";
import type { Booking } from "@/types/pilates";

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
    expect(newReferences(changes)).toEqual({ studentIds: ["a"], slotIds: ["s1"] });
  });

  it("não confere o que a presença já apontava antes", () => {
    const changes = emptyChanges();
    changes.before.bookings.push(booking({ status: "scheduled" }));
    changes.upsert.bookings.push(booking());
    expect(newReferences(changes)).toEqual({ studentIds: [], slotIds: [] });
  });

  it("aula experimental não aponta para aluno", () => {
    const changes = emptyChanges();
    changes.upsert.bookings.push(booking({ kind: "trial", studentId: null, guestName: "Bia" }));
    expect(newReferences(changes)).toEqual({ studentIds: [], slotIds: ["s1"] });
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
    expect(newReferences(changes)).toEqual({ studentIds: [], slotIds: [] });
  });
});
