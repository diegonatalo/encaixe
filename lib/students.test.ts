import { describe, expect, it } from "vitest";
import {
  createEmptyStudent,
  initialsOf,
  removeSlotFromStudents,
  slotHasVacancy,
  sortStudents,
  studentsInSlot,
  validateNote,
  validateStudent,
  whatsappLink,
} from "@/lib/students";
import { LIMITS } from "@/lib/limits";
import type { Student } from "@/types/pilates";

const student = (id: string, overrides: Partial<Student> = {}): Student => ({
  ...createEmptyStudent(id, "2026-01-01"),
  name: `Aluno ${id}`,
  ...overrides,
});

describe("createEmptyStudent", () => {
  it("começa ativo, sem horários e com a data de início", () => {
    const created = createEmptyStudent("x", "2026-05-10");
    expect(created).toMatchObject({
      id: "x",
      active: true,
      slotIds: [],
      startedAt: "2026-05-10",
      monthlyFee: null,
    });
  });
});

describe("validateNote", () => {
  it("aceita nota até o limite e recusa a maior ou a que passa do número de notas", () => {
    expect(validateNote("x".repeat(LIMITS.noteText), 0)).toBeNull();
    expect(validateNote("x".repeat(LIMITS.noteText + 1), 0)).toMatch(/caracteres/);
    expect(validateNote("ok", LIMITS.evolutionNotes - 1)).toBeNull();
    expect(validateNote("ok", LIMITS.evolutionNotes)).toMatch(/limite de 300 notas/);
  });
});

describe("validateStudent", () => {
  const plans = [{ id: "p1", name: "2x", weeklyClasses: 2, amount: 280 }];

  it("ficha salva antes dos limites de hoje: aceita editar e encurtar, recusa crescer", () => {
    const saved = student("a", { goals: "x".repeat(3000) });
    expect(validateStudent({ ...saved, phone: "11 99999-0000" }, plans, saved)).toBeNull();
    expect(validateStudent({ ...saved, goals: "x".repeat(2500) }, plans, saved)).toBeNull();
    expect(validateStudent({ ...saved, goals: "x".repeat(3001) }, plans, saved)).toMatch(/caracteres/);
    expect(validateStudent({ ...saved, attention: "x".repeat(LIMITS.longText + 1) }, plans, saved)).toMatch(
      /caracteres/,
    );
  });

  it("recusa com mensagem clara a ficha acima dos limites de tamanho", () => {
    const long = "x".repeat(LIMITS.longText + 1);
    expect(validateStudent(student("a", { goals: long }), plans)).toMatch(/2\.000 caracteres/);
    expect(validateStudent(student("a", { name: "x".repeat(LIMITS.shortText + 1) }), plans)).toMatch(/nome/);
    const notes = Array.from({ length: LIMITS.evolutionNotes + 1 }, (_, i) => ({
      id: `n${i}`,
      date: "2026-01-01",
      text: "ok",
    }));
    expect(validateStudent(student("a", { evolution: notes }), plans)).toMatch(/notas de evolução/);
  });

  it("exige nome", () => {
    expect(validateStudent(student("a", { name: "  " }), plans)).toMatch(/nome/);
  });

  it("aceita aluno sem mensalidade", () => {
    expect(validateStudent(student("a"), plans)).toBeNull();
  });

  it("valida o valor e o dia de vencimento", () => {
    const withFee = (amount: number, dueDay: number) =>
      student("a", { monthlyFee: { planId: null, customAmount: amount, dueDay } });
    expect(validateStudent(withFee(200, 5), plans)).toBeNull();
    expect(validateStudent(withFee(Number.NaN, 5), plans)).toMatch(/valor/);
    expect(validateStudent(withFee(-1, 5), plans)).toMatch(/valor/);
    expect(validateStudent(withFee(200, 0), plans)).toMatch(/vencimento/);
    expect(validateStudent(withFee(200, 32), plans)).toMatch(/vencimento/);
    expect(validateStudent(withFee(200, 1.5), plans)).toMatch(/vencimento/);
  });

  it("aceita plano existente e recusa plano excluído ou mensalidade sem valor", () => {
    const withPlan = (planId: string | null) =>
      student("a", { monthlyFee: { planId, customAmount: null, dueDay: 5 } });
    expect(validateStudent(withPlan("p1"), plans)).toBeNull();
    expect(validateStudent(withPlan("sumiu"), plans)).toMatch(/plano/);
    expect(validateStudent(withPlan(null), plans)).toMatch(/plano ou informe o valor/);
  });
});

describe("vagas por horário", () => {
  const students = [
    student("a", { slotIds: ["s1"] }),
    student("b", { slotIds: ["s1"] }),
    student("c", { slotIds: ["s1"], active: false }),
    student("d", { slotIds: ["s2"] }),
  ];

  it("conta só alunos ativos matriculados", () => {
    expect(studentsInSlot("s1", students).map((s) => s.id)).toEqual(["a", "b"]);
  });

  it("tem vaga abaixo de 3 alunos e não tem com 3", () => {
    expect(slotHasVacancy("s1", students)).toBe(true);
    const full = [...students, student("e", { slotIds: ["s1"] })];
    expect(slotHasVacancy("s1", full)).toBe(false);
  });
});

describe("sortStudents", () => {
  it("ordena por nome sem diferenciar acento", () => {
    const sorted = sortStudents([
      student("1", { name: "Zélia" }),
      student("2", { name: "Ana" }),
      student("3", { name: "Álvaro" }),
    ]);
    expect(sorted.map((s) => s.name)).toEqual(["Álvaro", "Ana", "Zélia"]);
  });
});

describe("removeSlotFromStudents", () => {
  it("tira o horário só de quem o tinha", () => {
    const result = removeSlotFromStudents(
      [student("a", { slotIds: ["s1", "s2"] }), student("b", { slotIds: ["s2"] })],
      "s1",
    );
    expect(result.map((s) => s.slotIds)).toEqual([["s2"], ["s2"]]);
  });
});

describe("whatsappLink", () => {
  it("adiciona o código do Brasil e ignora a pontuação", () => {
    expect(whatsappLink("(11) 91234-5678")).toBe("https://wa.me/5511912345678");
  });

  it("mantém o 55 quando já informado", () => {
    expect(whatsappLink("+55 11 91234-5678")).toBe("https://wa.me/5511912345678");
  });

  it("devolve null para telefone curto ou vazio", () => {
    expect(whatsappLink("")).toBeNull();
    expect(whatsappLink("1234")).toBeNull();
  });
});

describe("initialsOf", () => {
  it("usa a primeira e a última palavra do nome", () => {
    expect(initialsOf("Ana Beatriz de Albuquerque Montenegro")).toBe("AM");
    expect(initialsOf("maria silva")).toBe("MS");
  });

  it("nome de uma palavra tem uma inicial", () => {
    expect(initialsOf("Ana")).toBe("A");
  });

  it("ignora espaços sobrando e cobre nome vazio", () => {
    expect(initialsOf("  Ana   Lima ")).toBe("AL");
    expect(initialsOf("   ")).toBe("?");
  });
});
