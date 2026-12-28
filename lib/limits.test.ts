import { describe, expect, it } from "vitest";
import {
  ACCOUNT_LIMITS,
  ACTION_BODY_BYTES,
  exceedsAccountLimits,
  LIMITS,
  SAVE_RATE,
  saveLimitKey,
  yearsOf,
} from "@/lib/limits";
import { parseChanges } from "@/lib/schema";
import { emptyChanges } from "@/lib/studio-changes";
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
  pauses: Array.from({ length: LIMITS.pauses }, () => ({ from: "2025-01-01", to: "2025-02-01" })),
  slotIds: Array.from({ length: LIMITS.slotsPerStudent }, (_, i) => id("slot", i)),
  health: {
    injuries: text(LIMITS.longText),
    surgeries: text(LIMITS.longText),
    restrictions: text(LIMITS.longText),
    medicalClearance: true,
    emergencyContact: text(LIMITS.shortText),
  },
  healthConsentAt: "2020-01-01",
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

describe("exceedsAccountLimits", () => {
  const cap = ACCOUNT_LIMITS.students;

  it("aceita até o teto e recusa o registro novo que passa dele", () => {
    expect(exceedsAccountLimits({ students: cap - 1 }, { students: cap })).toBe(false);
    expect(exceedsAccountLimits({ students: cap }, { students: cap + 1 })).toBe(true);
  });

  it("conta já acima do teto continua editando e excluindo", () => {
    // dados salvos antes do teto: editar não muda a contagem, excluir diminui
    expect(exceedsAccountLimits({ students: cap + 5 }, { students: cap + 5 })).toBe(false);
    expect(exceedsAccountLimits({ students: cap + 5 }, { students: cap + 4 })).toBe(false);
    expect(exceedsAccountLimits({ students: cap + 5 }, { students: cap + 6 })).toBe(true);
  });

  it("confere presenças e pagamentos por ano", () => {
    const full = ACCOUNT_LIMITS.bookingsPerYear;
    expect(
      exceedsAccountLimits({ bookingsByYear: { "2026": full } }, { bookingsByYear: { "2026": full + 1 } }),
    ).toBe(true);
    // um ano cheio não impede o ano seguinte
    expect(
      exceedsAccountLimits({ bookingsByYear: { "2027": 0 } }, { bookingsByYear: { "2027": 1 } }),
    ).toBe(false);
    expect(
      exceedsAccountLimits(
        { paymentsByYear: {} },
        { paymentsByYear: { "2026": ACCOUNT_LIMITS.paymentsPerYear + 1 } },
      ),
    ).toBe(true);
  });

  it("separa os anos das datas e dos meses", () => {
    expect(yearsOf(["2026-01-02", "2026-12", "2027-01-01"])).toEqual(["2026", "2027"]);
  });
});

describe("SAVE_RATE", () => {
  it("deixa marcar uma turma inteira em sequência: pelo menos uma gravação por segundo", () => {
    expect(SAVE_RATE.max / (SAVE_RATE.windowMs / 1000)).toBeGreaterThanOrEqual(1);
  });

  it("o contador da conta tem chave própria em rate_limit (as do Better Auth começam pelo IP)", () => {
    expect(saveLimitKey("u1")).toBe("save-changes:u1");
  });
});
