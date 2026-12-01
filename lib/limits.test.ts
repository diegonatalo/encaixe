import { describe, expect, it } from "vitest";
import { ACTION_BODY_BYTES, LIMITS } from "@/lib/limits";
import { emptyChanges, parseChanges } from "@/lib/studio-changes";
import type { Student } from "@/types/pilates";

/** Text with accents: each character takes 2 bytes in UTF-8. */
const text = (length: number) => "ç".repeat(length);
const id = (prefix: string, i: number) => `${prefix}${i}`.padEnd(LIMITS.shortText, "x");

/** A record with every field at its limit. */
const fullStudent = (): Student => ({
  id: id("student", 0),
  name: text(LIMITS.shortText),
  phone: "9".repeat(LIMITS.phone),
  birthDate: "1990-01-01",
  startedAt: "2020-01-01",
  active: true,
  slotIds: Array.from({ length: LIMITS.slotsPerStudent }, (_, i) => id("slot", i)),
  health: {
    injuries: text(LIMITS.longText),
    surgeries: text(LIMITS.longText),
    restrictions: text(LIMITS.longText),
    medicalClearance: true,
    emergencyContact: text(LIMITS.shortText),
  },
  attention: text(LIMITS.longText),
  goals: text(LIMITS.longText),
  evolution: Array.from({ length: LIMITS.evolutionNotes }, (_, i) => ({
    id: id("note", i),
    date: "2026-01-01",
    text: text(LIMITS.noteText),
  })),
  monthlyFee: { planId: id("plan", 0), customAmount: LIMITS.amount, dueDay: 31 },
});

describe("LIMITS", () => {
  it("uma ficha cheia, mandada duas vezes num salvamento, cabe no corpo da Server Action com folga", () => {
    const student = fullStudent();
    const changes = emptyChanges();
    changes.upsert.students.push(student);
    changes.before.students.push({ ...student, goals: "" });
    expect(parseChanges(changes)).not.toBeNull();

    const bytes = new TextEncoder().encode(JSON.stringify(["owner-id", changes])).length;
    expect(bytes).toBeLessThan(ACTION_BODY_BYTES * 0.8);
  });
});
