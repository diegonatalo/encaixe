import { describe, expect, it } from "vitest";
import { LIMITS } from "@/lib/limits";
import { createEmptyStudent } from "@/lib/students";
import { emptyChanges } from "@/lib/studio-changes";
import { isAppointment, isBlocked, isBooking, isPayment, isPlan, isProfessional, isService, isSettings, isStudent, parseChanges } from "@/lib/schema";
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
    expect(isSettings({ ...ok, timeZone: "America/Manaus" })).toBe(true);
    expect(isSettings({ ...ok, timeZone: "Europe/Lisbon" })).toBe(false);
    expect(isSettings({ ...ok, timeZone: 3 })).toBe(false);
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

describe("parseChanges com registros salvos antes dos limites de hoje", () => {
  const legacyStudent = {
    ...createEmptyStudent("a1", "2020-01-01"),
    name: "Ana",
    goals: "x".repeat(3000),
    evolution: Array.from({ length: 400 }, (_, i) => ({ id: `n${i}`, date: "2020-01-01", text: "y".repeat(800) })),
  };
  const edit = (list: "students" | "blockedPeriods" | "bookings" | "plans", next: unknown, saved?: unknown) => {
    const changes = emptyChanges();
    (changes.upsert[list] as unknown[]).push(next);
    if (saved) (changes.before[list] as unknown[]).push(saved);
    return parseChanges(changes);
  };

  it("ficha antiga acima do limite salva ao editar outro campo", () => {
    expect(edit("students", { ...legacyStudent, phone: "11 99999-0000" }, legacyStudent)).not.toBeNull();
  });

  it("encurtar um texto antigo pode, mesmo ainda acima do limite", () => {
    const shorter = { ...legacyStudent, goals: "x".repeat(2500) };
    expect(edit("students", shorter, legacyStudent)).not.toBeNull();
  });

  it("crescer acima do limite não pode", () => {
    expect(edit("students", { ...legacyStudent, goals: "x".repeat(3001) }, legacyStudent)).toBeNull();
    const longerNote = {
      ...legacyStudent,
      evolution: [{ ...legacyStudent.evolution[0], text: "y".repeat(801) }, ...legacyStudent.evolution.slice(1)],
    };
    expect(edit("students", longerNote, legacyStudent)).toBeNull();
    const moreNotes = {
      ...legacyStudent,
      evolution: [...legacyStudent.evolution, { id: "novo", date: "2026-01-01", text: "ok" }],
    };
    expect(edit("students", moreNotes, legacyStudent)).toBeNull();
  });

  it("ficha nova segue os limites de hoje", () => {
    expect(edit("students", { ...legacyStudent, id: "novo" })).toBeNull();
    expect(edit("students", { ...legacyStudent, id: "novo" }, legacyStudent)).toBeNull();
  });

  it("bloqueio antigo invertido aceita mudar o motivo, mas mexer nas datas exige deixá-lo válido", () => {
    const inverted = { id: "b1", startDate: "2026-12-31", endDate: "2026-12-01", reason: "" };
    expect(edit("blockedPeriods", { ...inverted, reason: "Férias" }, inverted)).not.toBeNull();
    expect(edit("blockedPeriods", { ...inverted, endDate: "2026-12-02" }, inverted)).toBeNull();
    expect(edit("blockedPeriods", { ...inverted, endDate: "2027-01-05" }, inverted)).not.toBeNull();
  });

  it("presença antiga sem aluno aceita mudar o status, mas não outro registro incoerente", () => {
    const orphan: Booking = {
      id: "k1",
      slotId: "s1",
      date: "2026-01-05",
      kind: "regular",
      status: "scheduled",
      studentId: null,
      guestName: null,
    };
    expect(edit("bookings", { ...orphan, status: "present" }, orphan)).not.toBeNull();
    expect(edit("bookings", { ...orphan, kind: "trial" }, orphan)).toBeNull();
  });

  it("plano antigo fora das regras aceita mudar outro campo", () => {
    const legacyPlan = { id: "p1", name: "Livre", weeklyClasses: 0, amount: 200 };
    expect(edit("plans", { ...legacyPlan, amount: 220 }, legacyPlan)).not.toBeNull();
    expect(edit("plans", { ...legacyPlan, weeklyClasses: 9 }, legacyPlan)).toBeNull();
  });

  it("configurações antigas fora da faixa aceitam mudar outro campo", () => {
    const legacy = { businessType: null, sessionMinutes: 50, breakMinutes: 0, capacity: 40 };
    const save = (next: object) => {
      const changes = emptyChanges();
      changes.settings = next as never;
      changes.before.settings = legacy as never;
      return parseChanges(changes);
    };
    expect(save({ ...legacy, businessType: "pilates" })).not.toBeNull();
    expect(save({ ...legacy, capacity: 35 })).toBeNull();
    expect(save({ ...legacy, capacity: 30 })).not.toBeNull();
  });
});

describe("serviços e equipe", () => {
  const service = { id: "s1", name: "Corte", minutes: 40, price: 50 };
  const caio = { id: "p1", name: "Caio", weekdays: [2, 3], start: "09:00", end: "19:00", pause: { start: "13:20", end: "14:00" } };

  it("aceita o que a tela cria", () => {
    expect(isService(service)).toBe(true);
    expect(isService({ ...service, price: 0 })).toBe(true);
    expect(isProfessional(caio)).toBe(true);
    expect(isProfessional({ ...caio, pause: null })).toBe(true);
  });

  it("recusa serviço fora das regras", () => {
    for (const bad of [{ name: " " }, { minutes: 0 }, { minutes: 12.5 }, { minutes: "40" }, { price: -1 }, { price: null }])
      expect(isService({ ...service, ...bad }), JSON.stringify(bad)).toBe(false);
  });

  it("recusa profissional fora das regras", () => {
    for (const bad of [
      { name: "" },
      { weekdays: [] },
      { weekdays: [2, 2] },
      { weekdays: [7] },
      { start: "9h" },
      { end: "08:00" },
      { pause: { start: "20:00", end: "21:00" } },
      { pause: undefined },
    ])
      expect(isProfessional({ ...caio, ...bad }), JSON.stringify(bad)).toBe(false);
  });

  it("aceita o lote de uma aba aberta antes de as duas listas existirem", () => {
    const { before, upsert, remove } = emptyChanges();
    const old = <T extends object>(lists: T) =>
      Object.fromEntries(Object.entries(lists).filter(([key]) => !["services", "professionals", "appointments", "standings", "queue"].includes(key)));
    upsert.slots.push({ id: "s1", weekday: 1, startTime: "08:00" });
    const parsed = parseChanges({ before: old(before), upsert: old(upsert), remove: old(remove) });
    expect(parsed).toEqual({ before, upsert, remove });
  });

  it("uma lista antiga que falta continua sendo erro", () => {
    const { before, upsert, remove } = emptyChanges();
    expect(parseChanges({ before, upsert: { ...upsert, plans: undefined }, remove })).toBeNull();
  });
});

describe("dinheiro com fração de centavo", () => {
  // o banco guardaria 33,33, e a alteração seguinte pareceria um conflito com outro aparelho
  const plan = { id: "p1", name: "2x", weeklyClasses: 2, amount: 33.33 };
  const service = { id: "s1", name: "Corte", minutes: 40, price: 33.33 };
  const receipt = { studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-05", amount: 33.33 };
  const visit = {
    id: "v", date: "2027-01-08", start: "10:00", minutes: 40, professionalId: "caio", serviceId: "s1", serviceName: "Corte",
    price: 33.33, studentId: null, guestName: "Rui", status: "present", standingId: null,
    payment: { method: "pix", amount: 33.33, paidAt: "2027-01-08", commission: 50 },
  };
  const record = (customAmount: number) => ({
    ...createEmptyStudent("a", "2026-01-01"), name: "Ana", monthlyFee: { planId: null, customAmount, dueDay: 5 },
  });

  it("aceita até duas casas", () => {
    expect([isPlan(plan), isService(service), isPayment(receipt), isAppointment(visit), isStudent(record(33.33))]).not.toContain(false);
    expect([0.01, 0.07, 0.29, 1.1, 19.99, 4.35, 999_999.99].every((amount) => isPayment({ ...receipt, amount }))).toBe(true);
  });

  it("recusa a terceira casa em todo valor", () => {
    expect([
      isPlan({ ...plan, amount: 33.333 }),
      isService({ ...service, price: 33.333 }),
      isPayment({ ...receipt, amount: 33.333 }),
      isAppointment({ ...visit, price: 33.333 }),
      isAppointment({ ...visit, payment: { ...visit.payment, amount: 33.333 } }),
      isStudent(record(33.333)),
    ]).not.toContain(true);
  });

  it("uma ficha antiga com fração continua salvando o resto", () => {
    expect(isStudent({ ...record(33.333), goals: "Postura" }, record(33.333))).toBe(true);
  });
});
