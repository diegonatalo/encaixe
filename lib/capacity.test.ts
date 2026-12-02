import { describe, expect, it } from "vitest";
import { exceedsCapacity, isEmptyTouch, touchedBy, type CapacityData } from "@/lib/capacity";
import { createEmptyStudent } from "@/lib/students";
import type { Booking, Student } from "@/types/pilates";

// 2026-11-02 é uma segunda-feira, o dia do horário "s1".
const DATE = "2026-11-02";
const SLOT = { id: "s1", weekday: 1 as const, startTime: "08:00" };

const student = (id: string, slotIds: string[] = []): Student => ({
  ...createEmptyStudent(id, "2026-01-01"),
  name: id,
  slotIds,
});

let counter = 0;
const booking = (overrides: Partial<Booking>): Booking => ({
  id: `b${++counter}`,
  slotId: "s1",
  date: DATE,
  kind: "trial",
  status: "scheduled",
  studentId: null,
  guestName: "Visita",
  ...overrides,
});

const data = (overrides: Partial<CapacityData> = {}): CapacityData => ({
  students: [],
  bookings: [],
  blockedPeriods: [],
  slots: [SLOT],
  capacity: 2,
  ...overrides,
});

describe("exceedsCapacity", () => {
  it("aceita encaixar até a última vaga", () => {
    const fixed = [student("a", ["s1"])];
    const trial = booking({});
    const before = data({ students: fixed });
    const after = data({ students: fixed, bookings: [trial] });
    expect(exceedsCapacity(before, after, touchedBy([trial], []))).toBe(false);
  });

  it("recusa o segundo aparelho que encaixa na mesma última vaga", () => {
    const fixed = [student("a", ["s1"])];
    const first = booking({ guestName: "Bia" });
    const second = booking({ guestName: "Caio" });
    // o primeiro aparelho já gravou; o segundo chega depois
    const before = data({ students: fixed, bookings: [first] });
    const after = data({ students: fixed, bookings: [first, second] });
    expect(exceedsCapacity(before, after, touchedBy([second], []))).toBe(true);
  });

  it("não conta quem desmarcou", () => {
    const fixed = [student("a", ["s1"]), student("b", ["s1"])];
    const cancelled = booking({ kind: "regular", studentId: "b", guestName: null, status: "cancelled" });
    const trial = booking({});
    const before = data({ students: fixed, bookings: [cancelled] });
    const after = data({ students: fixed, bookings: [cancelled, trial] });
    expect(exceedsCapacity(before, after, touchedBy([trial], []))).toBe(false);
  });

  it("não trava o que já estava acima antes, se o lote não piorou", () => {
    // a capacidade caiu de 3 para 2 com três alunos fixos no horário
    const fixed = [student("a", ["s1"]), student("b", ["s1"]), student("c", ["s1"])];
    const present = booking({ kind: "regular", studentId: "a", guestName: null, status: "present" });
    const before = data({ students: fixed });
    const after = data({ students: fixed, bookings: [present] });
    expect(exceedsCapacity(before, after, touchedBy([present], []))).toBe(false);
  });

  it("recusa um aluno fixo a mais num horário lotado", () => {
    const others = [student("a", ["s1"]), student("b", ["s1"])];
    const novo = student("c", ["s1"]);
    const before = data({ students: others });
    const after = data({ students: [...others, novo] });
    expect(exceedsCapacity(before, after, touchedBy([], [novo]))).toBe(true);
    expect(exceedsCapacity(before, data({ students: others }), touchedBy([], [others[0]]))).toBe(false);
  });

  it("recusa a reposição sem crédito e aceita a que tem", () => {
    const cancelled = booking({ kind: "regular", studentId: "a", guestName: null, status: "cancelled", date: "2026-10-26" });
    const first = booking({ kind: "makeup", studentId: "a", guestName: null, date: "2026-11-09" });
    const second = booking({ kind: "makeup", studentId: "a", guestName: null, date: "2026-11-16" });
    const students = [student("a")];
    expect(
      exceedsCapacity(data({ students, bookings: [cancelled] }), data({ students, bookings: [cancelled, first] }), touchedBy([first], [])),
    ).toBe(false);
    // dois aparelhos usam o mesmo crédito em sessões diferentes
    expect(
      exceedsCapacity(
        data({ students, bookings: [cancelled, first] }),
        data({ students, bookings: [cancelled, first, second] }),
        touchedBy([second], []),
      ),
    ).toBe(true);
  });
});

describe("touchedBy", () => {
  it("ignora presenças desmarcadas e alunos inativos", () => {
    const cancelled = booking({ status: "cancelled" });
    const inactive = { ...student("a", ["s1"]), active: false };
    expect(isEmptyTouch(touchedBy([cancelled], [inactive]))).toBe(true);
  });

  it("lista sessões, horários e alunos com reposição", () => {
    const makeup = booking({ kind: "makeup", studentId: "a", guestName: null });
    expect(touchedBy([makeup], [student("b", ["s1", "s2"])])).toEqual({
      sessions: [{ slotId: "s1", date: DATE }],
      slotIds: ["s1", "s2"],
      creditStudentIds: ["a"],
    });
  });
});

describe("reativar uma aula fixa desmarcada", () => {
  // capacidade 2, dois alunos fixos; "a" desmarcou e "b2" repôs na vaga dela
  const fixed = [student("a", ["s1"]), student("b", ["s1"])];
  const cancelled = booking({ id: "cancel-a", kind: "regular", studentId: "a", guestName: null, status: "cancelled" });
  const makeupOther = booking({ kind: "makeup", studentId: "c", guestName: null });
  const before = data({ students: fixed, bookings: [cancelled, makeupOther] });

  it("recusa voltar para agendado (o registro é apagado) quando a vaga foi ocupada", () => {
    const after = data({ students: fixed, bookings: [makeupOther] });
    expect(exceedsCapacity(before, after, touchedBy([], [], [cancelled]))).toBe(true);
  });

  it("recusa marcar presente quando a vaga foi ocupada", () => {
    const present = { ...cancelled, status: "present" as const };
    const after = data({ students: fixed, bookings: [present, makeupOther] });
    expect(exceedsCapacity(before, after, touchedBy([present], [], [], [cancelled]))).toBe(true);
  });

  it("aceita quando ainda há vaga e crédito", () => {
    const free = data({ students: fixed, bookings: [cancelled] });
    expect(exceedsCapacity(free, data({ students: fixed, bookings: [] }), touchedBy([], [], [cancelled]))).toBe(false);
  });

  it("recusa quando o crédito daquela aula já foi usado numa reposição", () => {
    // um horário com vaga sobrando: só o crédito impede
    const roomy = (bookings: Booking[]) => data({ students: [student("a", ["s1"])], bookings, capacity: 5 });
    const ownMakeup = booking({ kind: "makeup", studentId: "a", guestName: null, date: "2026-11-09" });
    const touch = touchedBy([], [], [cancelled]);
    expect(touch.creditStudentIds).toEqual(["a"]);
    expect(exceedsCapacity(roomy([cancelled, ownMakeup]), roomy([ownMakeup]), touch)).toBe(true);
  });

  it("apagar uma presença comum não entra na checagem", () => {
    const present = booking({ kind: "regular", studentId: "a", guestName: null, status: "present" });
    expect(isEmptyTouch(touchedBy([], [], [present]))).toBe(true);
  });
});
