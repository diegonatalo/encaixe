import { describe, expect, it } from "vitest";
import { createEmptyStudent } from "@/lib/students";
import type { Booking, MonthlyPayment, Student } from "@/types/pilates";
import { guestNameCutoff, inactiveStudents, lastVisitOf } from "./retention";

const student = (id: string, startedAt: string, active = false): Student => ({
  ...createEmptyStudent(id, startedAt),
  name: id,
  active,
});

const visit = (studentId: string, date: string, status: Booking["status"] = "present"): Booking => ({
  id: `${studentId}-${date}`,
  slotId: "s1",
  date,
  kind: "regular",
  status,
  studentId,
  guestName: null,
});

describe("guestNameCutoff", () => {
  it("é 90 dias antes de hoje", () => {
    expect(guestNameCutoff("2026-12-10")).toBe("2026-09-11");
  });
});

describe("lastVisitOf", () => {
  it("é a última presença marcada; faltas e desmarcações não contam", () => {
    const bookings = [visit("a", "2025-03-01"), visit("a", "2025-06-01", "absent"), visit("b", "2026-01-01")];
    expect(lastVisitOf(student("a", "2024-01-01"), bookings)).toBe("2025-03-01");
  });

  it("sem presença marcada, não afirma visita nenhuma", () => {
    expect(lastVisitOf(student("a", "2024-01-01"), [])).toBeNull();
  });
});

describe("inactiveStudents", () => {
  const today = "2026-12-10";

  it("lista só quem está inativo e sem registro há mais de 12 meses, do mais antigo ao mais recente", () => {
    const students = [
      student("recente", "2026-01-01"),
      student("antigo", "2023-05-01"),
      student("ativo", "2020-01-01", true),
      student("veio-em-2025", "2020-01-01"),
    ];
    const bookings = [visit("veio-em-2025", "2025-11-01")];
    expect(inactiveStudents(students, bookings, [], today).map(({ student, lastVisit }) => [student.id, lastVisit])).toEqual([
      ["antigo", null],
      ["veio-em-2025", "2025-11-01"],
    ]);
  });

  it("quem pagou há menos de 12 meses não entra, mesmo sem presença marcada", () => {
    const paid = (paidAt: string | null, month: string): MonthlyPayment => ({
      studentId: "a", month, paid: true, paidAt, amount: 100,
    });
    const ana = student("a", "2024-03-01");
    expect(inactiveStudents([ana], [], [paid("2026-11-05", "2026-11")], today)).toEqual([]);
    expect(inactiveStudents([ana], [], [paid(null, "2026-11")], today)).toEqual([]);
    expect(inactiveStudents([ana], [], [paid("2025-01-05", "2025-01")], today)).toHaveLength(1);
  });

  it("quem saiu há menos de 12 meses não entra, mesmo sem outro registro", () => {
    const left = (from: string) => ({ ...student("a", "2020-01-01"), pauses: [{ from, to: null }] });
    expect(inactiveStudents([left("2026-06-01")], [], [], today)).toEqual([]);
    expect(inactiveStudents([left("2025-06-01")], [], [], today)).toHaveLength(1);
  });

  it("exatamente 12 meses ainda não entra", () => {
    expect(inactiveStudents([student("a", "2025-12-10")], [], [], today)).toEqual([]);
    expect(inactiveStudents([student("a", "2025-12-09")], [], [], today)).toHaveLength(1);
  });

  it("29 de fevereiro vira 28 de fevereiro do ano anterior", () => {
    expect(inactiveStudents([student("a", "2024-02-28")], [], [], "2025-02-28")).toEqual([]);
    expect(inactiveStudents([student("a", "2023-02-27")], [], [], "2024-02-29")).toHaveLength(1);
  });
});
