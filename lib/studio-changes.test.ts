import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { parseChanges } from "@/lib/schema";
import { countChanges, diffStudio, emptyChanges, type StudioState } from "@/lib/studio-changes";
import { LIMITS } from "@/lib/limits";
import { createEmptyStudent } from "@/lib/students";

const base: StudioState = {
  settings: DEFAULT_SETTINGS,
  plans: [{ id: "p1", name: "1x", weeklyClasses: 1, amount: 200 }],
  slots: [
    { id: "s1", weekday: 1, startTime: "08:00" },
    { id: "s2", weekday: 2, startTime: "09:00" },
  ],
  students: [{ ...createEmptyStudent("a", "2026-01-01"), name: "Ana", slotIds: ["s1"] }],
  bookings: [],
  blockedPeriods: [],
  payments: [{ studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-05", amount: 200 }],
  services: [],
  professionals: [],
  appointments: [],
  standings: [],
  queue: [],
};

describe("diffStudio", () => {
  it("sem mudança, não manda nada", () => {
    expect(countChanges(diffStudio(base, { ...base }))).toBe(0);
  });

  it("manda só as linhas novas, editadas e removidas", () => {
    const next: StudioState = {
      ...base,
      slots: [{ ...base.slots[0], startTime: "08:30" }, { id: "s3", weekday: 3, startTime: "10:00" }],
    };
    const changes = diffStudio(base, next);
    expect(changes.upsert.slots.map((s) => s.id)).toEqual(["s1", "s3"]);
    expect(changes.remove.slots).toEqual(["s2"]);
    expect(countChanges(changes)).toBe(3);
  });

  it("uma cópia igual não conta como edição", () => {
    const next = { ...base, students: base.students.map((s) => ({ ...s })) };
    expect(countChanges(diffStudio(base, next))).toBe(0);
  });

  it("manda como o registro removido era, para o servidor não apagar o que outro aparelho editou", () => {
    const changes = diffStudio(base, { ...base, slots: [base.slots[0]], students: [], payments: [] });
    expect(changes.before.slots).toEqual([base.slots[1]]);
    expect(changes.before.students).toEqual(base.students);
    expect(changes.before.payments).toEqual(base.payments);
    expect(parseChanges(changes)).not.toBeNull();
  });

  it("pagamentos são identificados pelo aluno e pelo mês", () => {
    const changes = diffStudio(base, { ...base, payments: [] });
    expect(changes.remove.payments).toEqual([{ studentId: "a", month: "2026-11" }]);
  });

  it("manda como a ficha editada era antes, e nada disso para a ficha nova", () => {
    const edited = { ...base.students[0], goals: "costas" };
    const created = { ...base.students[0], id: "b" };
    const changes = diffStudio(base, { ...base, students: [edited, created] });
    expect(changes.upsert.students).toEqual([edited, created]);
    expect(changes.before.students).toEqual(base.students);
  });

  it("remover um horário envia só a exclusão, mesmo com 30 fichas cheias nele", () => {
    const students = Array.from({ length: 30 }, (_, i) => ({
      ...base.students[0],
      id: `a${i}`,
      slotIds: ["s2", "s1"],
      attention: "x".repeat(LIMITS.longText),
      evolution: Array.from({ length: LIMITS.evolutionNotes }, (_, n) => ({
        id: `n${n}`, date: "2026-01-01", text: "x".repeat(LIMITS.noteText),
      })),
    }));
    const prev = { ...base, students };
    const next = {
      ...prev,
      slots: prev.slots.filter((s) => s.id !== "s1"),
      students: students.map((s) => ({ ...s, slotIds: ["s2"] })),
    };
    const changes = diffStudio(prev, next);
    expect(changes.remove.slots).toEqual(["s1"]);
    expect(countChanges(changes)).toBe(1);
    expect(JSON.stringify(changes).length).toBeLessThan(1000);
  });

  it("tirar da ficha um horário que continua na grade é uma edição", () => {
    const changes = diffStudio(base, { ...base, students: [{ ...base.students[0], slotIds: [] }] });
    expect(changes.upsert.students).toHaveLength(1);
  });

  it("inclui as configurações só quando mudam", () => {
    const changes = diffStudio(base, { ...base, settings: { ...DEFAULT_SETTINGS, capacity: 5 } });
    expect(changes.settings?.capacity).toBe(5);
    expect(changes.before.settings).toEqual(DEFAULT_SETTINGS);
    expect(diffStudio(base, base).settings).toBeUndefined();
  });
});

describe("parseChanges", () => {
  it("aceita o que o diff produz", () => {
    const changes = diffStudio({ ...base, slots: [], students: [] }, base);
    expect(parseChanges(JSON.parse(JSON.stringify(changes)))).toEqual(changes);
  });

  it("recusa formato inválido", () => {
    expect(parseChanges(null)).toBeNull();
    expect(parseChanges({ upsert: {}, remove: {} })).toBeNull();
    const bad = emptyChanges();
    (bad.upsert.slots as unknown[]).push({ id: "x", weekday: 9, startTime: "08:00" });
    expect(parseChanges(bad)).toBeNull();
  });

  it("recusa a versão anterior ausente, inválida ou sem edição", () => {
    const changes = emptyChanges();
    expect(parseChanges({ ...changes, before: undefined })).toBeNull();
    expect(parseChanges({ ...changes, before: { ...changes.before, students: base.students } })).toBeNull();
    changes.upsert.students.push(base.students[0]);
    expect(parseChanges({ ...changes, before: { ...changes.before, students: [{ id: "a" }] } })).toBeNull();
  });

  it("recusa texto longo demais e lotes grandes demais", () => {
    const long = emptyChanges();
    long.upsert.students.push({ ...base.students[0], name: "x".repeat(LIMITS.shortText + 1) });
    expect(parseChanges(long)).toBeNull();

    const huge = emptyChanges();
    huge.remove.bookings = Array.from({ length: LIMITS.recordsPerSave + 1 }, (_, i) => `b${i}`);
    expect(parseChanges(huge)).toBeNull();
  });

  it("recusa configurações fora do formato", () => {
    expect(parseChanges({ ...emptyChanges(), settings: { capacity: "3" } })).toBeNull();
    const changes = { ...emptyChanges(), settings: DEFAULT_SETTINGS };
    expect(parseChanges(changes)).toBeNull();
    expect(parseChanges({ ...changes, before: { ...changes.before, settings: DEFAULT_SETTINGS } })).not.toBeNull();
  });
});
