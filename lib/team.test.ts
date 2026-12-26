import { describe, expect, it } from "vitest";
import { formatWeekdays, formatWorkHours, sortWeekdays, validateProfessional, type ProfessionalDraft } from "@/lib/team";

const caio: ProfessionalDraft = {
  name: "Caio",
  weekdays: [2, 3, 4, 5, 6],
  start: "09:00",
  end: "19:00",
  pause: { start: "13:20", end: "14:00" },
};

describe("validateProfessional", () => {
  it("aceita com e sem pausa", () => {
    expect(validateProfessional(caio)).toBeNull();
    expect(validateProfessional({ ...caio, pause: null })).toBeNull();
  });

  it("recusa sem nome, sem dia, com fim antes do início ou pausa fora do expediente", () => {
    expect(validateProfessional({ ...caio, name: " " })).toMatch(/nome/);
    expect(validateProfessional({ ...caio, weekdays: [] })).toMatch(/dia/);
    expect(validateProfessional({ ...caio, end: "08:00" })).toMatch(/fim do expediente/);
    expect(validateProfessional({ ...caio, pause: { start: "18:30", end: "19:30" } })).toMatch(/dentro do expediente/);
  });
});

describe("dias de trabalho", () => {
  it("grava de segunda a domingo, em qualquer ordem de clique", () => {
    expect(sortWeekdays([0, 5, 1])).toEqual([1, 5, 0]);
  });

  it.each([
    [[6, 2, 3, 4, 5], "Ter a sáb"],
    [[1, 3, 5], "Seg, qua e sex"],
    [[6, 0], "Sáb e dom"],
    [[4], "Qui"],
    [[0, 1, 2, 3, 4, 5, 6], "Todos os dias"],
  ] as const)("%j vira %s", (days, text) => {
    expect(formatWeekdays([...days])).toBe(text);
  });

  it("resume o expediente com a pausa", () => {
    expect(formatWorkHours(caio)).toBe("Ter a sáb, 09:00 às 19:00 · pausa das 13:20 às 14:00");
    expect(formatWorkHours({ ...caio, pause: null })).toBe("Ter a sáb, 09:00 às 19:00");
  });
});
