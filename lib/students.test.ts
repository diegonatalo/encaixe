import { describe, expect, it } from "vitest";
import {
  createEmptyStudent,
  hasHealthData,
  initialsOf,
  removeSlotFromStudents,
  slotHasVacancy,
  sortStudents,
  studentsInSlot,
  validateNote,
  validateStudent,
  whatsappLink,
  withoutHealthData,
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

  it("recusa data vazia ou fora do calendário e aceita nascimento em branco", () => {
    expect(validateStudent(student("a", { startedAt: "" }), plans)).toMatch(/data de início/);
    expect(validateStudent(student("a", { startedAt: "2026-02-31" }), plans)).toMatch(/data de início/);
    expect(validateStudent(student("a", { birthDate: "0085-03-10" }), plans)).toMatch(/data de nascimento/);
    expect(validateStudent(student("a", { birthDate: null }), plans)).toBeNull();
    expect(validateStudent(student("a", { birthDate: "1985-03-10" }), plans)).toBeNull();
  });

  it("recusa valor combinado acima do teto", () => {
    const withAmount = (customAmount: number) =>
      student("a", { monthlyFee: { planId: null, customAmount, dueDay: 5 } });
    expect(validateStudent(withAmount(LIMITS.amount), plans)).toBeNull();
    expect(validateStudent(withAmount(LIMITS.amount + 0.01), plans)).toMatch(/passou de R\$ 1\.000\.000/);
  });

  it("data ou valor já salvo fora da regra só é cobrado quando muda", () => {
    const saved = student("a", {
      startedAt: "",
      birthDate: "0085-03-10",
      monthlyFee: { planId: null, customAmount: LIMITS.amount + 1, dueDay: 5 },
    });
    expect(validateStudent({ ...saved, phone: "11 99999-0000" }, plans, saved)).toBeNull();
    expect(validateStudent({ ...saved, startedAt: "0026-01-01" }, plans, saved)).toMatch(/data de início/);
    expect(validateStudent({ ...saved, birthDate: "0086-03-10" }, plans, saved)).toMatch(/data de nascimento/);
    expect(
      validateStudent({ ...saved, monthlyFee: { ...saved.monthlyFee!, customAmount: LIMITS.amount + 2 } }, plans, saved),
    ).toMatch(/valor da mensalidade/);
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

describe("consentimento para os dados de saúde", () => {
  const health = (changes: Partial<Student["health"]>) => ({ ...createEmptyStudent("x", "2026-01-01").health, ...changes });
  const CONSENT = /autorizou guardar os dados de saúde/;

  it("ficha nova começa sem consentimento e sem dado de saúde", () => {
    const created = createEmptyStudent("x", "2026-01-01");
    expect(created.healthConsentAt).toBeNull();
    expect(hasHealthData(created)).toBe(false);
  });

  it("sem o consentimento, não grava dado de saúde novo (nem a liberação médica)", () => {
    expect(validateStudent(student("1", { health: health({ injuries: "joelho" }) }), [])).toMatch(CONSENT);
    expect(validateStudent(student("1", { health: health({ medicalClearance: true }) }), [])).toMatch(CONSENT);
  });

  it("com o consentimento, grava", () => {
    const consented = student("1", { health: health({ injuries: "joelho" }), healthConsentAt: "2026-01-02" });
    expect(validateStudent(consented, [])).toBeNull();
  });

  it("o contato de emergência não depende do consentimento", () => {
    expect(validateStudent(student("1", { health: health({ emergencyContact: "Rui" }) }), [])).toBeNull();
  });

  it("ficha de antes do consentimento: o que já estava salvo fica, e pode ser apagado", () => {
    const saved = student("1", { health: health({ injuries: "joelho", surgeries: "ombro" }) });
    expect(validateStudent({ ...saved, name: "Outro nome" }, [], saved)).toBeNull();
    expect(validateStudent({ ...saved, health: { ...saved.health, injuries: "" } }, [], saved)).toBeNull();
    expect(validateStudent({ ...saved, health: { ...saved.health, injuries: "joelho e quadril" } }, [], saved)).toMatch(
      CONSENT,
    );
  });

  it("revogar apaga os dados de saúde e a data, e deixa o contato de emergência", () => {
    const consented = student("1", {
      health: health({ injuries: "joelho", restrictions: "x", medicalClearance: true, emergencyContact: "Rui" }),
      healthConsentAt: "2026-01-02",
    });
    const revoked = withoutHealthData(consented);
    expect(revoked.healthConsentAt).toBeNull();
    expect(hasHealthData(revoked)).toBe(false);
    expect(revoked.health.emergencyContact).toBe("Rui");
    expect(validateStudent(revoked, [], consented)).toBeNull();
  });
});
