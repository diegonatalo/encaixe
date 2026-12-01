import { describe, expect, it } from "vitest";
import { LIMITS } from "@/lib/limits";
import { createEmptyStudent } from "@/lib/students";
import { isBlocked, isBooking, isPlan, isSettings, isStudent } from "@/lib/studio-validation";
import type { Booking } from "@/types/pilates";

describe("isSettings", () => {
  const ok = { businessType: "pilates", sessionMinutes: 50, breakMinutes: 10, capacity: 3 };

  it("aceita o que a tela aceita", () => {
    expect(isSettings(ok)).toBe(true);
  });

  it("recusa duração, intervalo e vagas fora dos limites da tela", () => {
    expect(isSettings({ ...ok, sessionMinutes: 10 })).toBe(false);
    expect(isSettings({ ...ok, sessionMinutes: 181 })).toBe(false);
    expect(isSettings({ ...ok, sessionMinutes: 52 })).toBe(false);
    expect(isSettings({ ...ok, breakMinutes: 61 })).toBe(false);
    expect(isSettings({ ...ok, capacity: 31 })).toBe(false);
    expect(isSettings({ ...ok, capacity: 1000 })).toBe(false);
  });
});

describe("isPlan", () => {
  const ok = { id: "p1", name: "2x", weeklyClasses: 2, amount: 280 };

  it("aceita o que a tela aceita", () => {
    expect(isPlan(ok)).toBe(true);
  });

  it("recusa nome vazio, frequência fora de 1 a 7 e valor zero", () => {
    expect(isPlan({ ...ok, name: "  " })).toBe(false);
    expect(isPlan({ ...ok, weeklyClasses: 0 })).toBe(false);
    expect(isPlan({ ...ok, weeklyClasses: 8 })).toBe(false);
    expect(isPlan({ ...ok, amount: 0 })).toBe(false);
  });
});

describe("isBlocked", () => {
  it("recusa um bloqueio que termina antes de começar", () => {
    const period = { id: "b1", startDate: "2026-12-20", endDate: "2026-12-31", reason: "" };
    expect(isBlocked(period)).toBe(true);
    expect(isBlocked({ ...period, endDate: "2026-12-19" })).toBe(false);
  });
});

describe("isBooking", () => {
  const regular: Booking = {
    id: "k1",
    slotId: "s1",
    date: "2026-12-01",
    kind: "regular",
    status: "present",
    studentId: "a1",
    guestName: null,
  };
  const trial: Booking = { ...regular, kind: "trial", studentId: null, guestName: "Visitante" };

  it("aceita os registros que a tela cria", () => {
    expect(isBooking(regular)).toBe(true);
    expect(isBooking({ ...regular, kind: "makeup" })).toBe(true);
    expect(isBooking(trial)).toBe(true);
  });

  it("exige o aluno na presença e na reposição", () => {
    expect(isBooking({ ...regular, studentId: null })).toBe(false);
    expect(isBooking({ ...regular, kind: "makeup", studentId: null })).toBe(false);
    expect(isBooking({ ...regular, guestName: "Outra" })).toBe(false);
  });

  it("exige o nome na aula experimental, sem aluno", () => {
    expect(isBooking({ ...trial, guestName: null })).toBe(false);
    expect(isBooking({ ...trial, guestName: "   " })).toBe(false);
    expect(isBooking({ ...trial, studentId: "a1" })).toBe(false);
  });
});

describe("isStudent", () => {
  const ok = { ...createEmptyStudent("a1", "2026-01-01"), name: "Ana" };

  it("aceita a ficha que a tela salva", () => {
    expect(isStudent(ok)).toBe(true);
  });

  it("recusa a ficha sem nome ou sem plano nem valor", () => {
    expect(isStudent({ ...ok, name: " " })).toBe(false);
    expect(isStudent({ ...ok, monthlyFee: { planId: null, customAmount: null, dueDay: 5 } })).toBe(false);
  });

  it("recusa textos e notas acima dos limites", () => {
    expect(isStudent({ ...ok, goals: "x".repeat(LIMITS.longText + 1) })).toBe(false);
    const note = (text: string) => ({ id: "n1", date: "2026-01-01", text });
    expect(isStudent({ ...ok, evolution: [note("x".repeat(LIMITS.noteText))] })).toBe(true);
    expect(isStudent({ ...ok, evolution: [note("x".repeat(LIMITS.noteText + 1))] })).toBe(false);
    const many = Array.from({ length: LIMITS.evolutionNotes + 1 }, (_, i) => ({ ...note("x"), id: `n${i}` }));
    expect(isStudent({ ...ok, evolution: many })).toBe(false);
  });
});
