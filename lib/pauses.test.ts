import { describe, expect, it } from "vitest";
import { activePeriods, exitOf, withActive, withExit } from "@/lib/pauses";
import { createEmptyStudent } from "@/lib/students";

const active = createEmptyStudent("a", "2026-01-10");
const left = { ...active, active: false, pauses: [{ from: "2026-03-01", to: null }] };
/** Inativada antes de a data de saída existir. */
const unknown = { ...active, active: false };

describe("withActive", () => {
  it("sair começa uma pausa hoje, e voltar a termina", () => {
    expect(withActive(active, false, "2026-03-01", active)).toEqual(left);
    expect(withActive(left, true, "2026-06-01", left)).toEqual({ ...active, pauses: [{ from: "2026-03-01", to: "2026-06-01" }] });
  });

  it("voltar atrás antes de salvar deixa a ficha como estava", () => {
    expect(withActive(withActive(active, false, "2026-03-01", active), true, "2026-03-01", active)).toEqual(active);
    expect(withActive(withActive(left, true, "2026-06-01", left), false, "2026-06-01", left)).toEqual(left);
    expect(withActive(withActive(active, false, "2026-03-01"), true, "2026-03-01")).toEqual(active);
  });

  it("a volta de quem não tem a data de saída conta como parado até hoje", () => {
    expect(withActive(unknown, true, "2026-06-01", unknown).pauses).toEqual([{ from: "2026-01-10", to: "2026-06-01" }]);
  });

  it("a volta usa a data de saída corrigida na mesma edição", () => {
    const fixed = withExit(unknown, "2026-04-15");
    expect(withActive(fixed, true, "2026-06-01", unknown).pauses).toEqual([{ from: "2026-04-15", to: "2026-06-01" }]);
  });

  it("sair e voltar no mesmo dia não deixa uma pausa", () => {
    expect(withActive(left, true, "2026-03-01", left)).toEqual(active);
  });
});

describe("withExit", () => {
  it("troca só a saída em aberto", () => {
    const twice = { ...left, pauses: [{ from: "2026-02-01", to: "2026-02-10" }, ...left.pauses] };
    expect(withExit(twice, "2026-03-05").pauses).toEqual([
      { from: "2026-02-01", to: "2026-02-10" },
      { from: "2026-03-05", to: null },
    ]);
    expect(exitOf(withExit(twice, null))).toBeNull();
  });
});

describe("activePeriods", () => {
  it("vai do início até hoje, até a saída ou é vazio sem a data dela", () => {
    expect(activePeriods(active)).toEqual([{ start: "2026-01-10", end: null }]);
    expect(activePeriods(left)).toEqual([{ start: "2026-01-10", end: "2026-03-01" }]);
    expect(activePeriods(unknown)).toEqual([]);
  });

  it("uma pausa de antes do início não conta", () => {
    expect(activePeriods({ ...active, pauses: [{ from: "2025-01-01", to: "2025-06-01" }] })).toEqual([
      { start: "2026-01-10", end: null },
    ]);
  });
});
