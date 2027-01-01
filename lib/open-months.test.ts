import { describe, expect, it } from "vitest";
import { formatMonths, newRecordText, planChangeText, recordChangeText } from "@/lib/open-months";
import { createEmptyStudent } from "@/lib/students";
import type { MonthlyPayment, Plan, Student } from "@/types/pilates";

const TODAY = "2027-01-10";
const plan: Plan = { id: "p", name: "2x", weeklyClasses: 2, amount: 280 };
const ana: Student = {
  ...createEmptyStudent("a", "2026-10-01"),
  name: "Ana",
  monthlyFee: { planId: "p", customAmount: null, dueDay: 5 },
};
const october: MonthlyPayment = { studentId: "a", month: "2026-10", paid: true, paidAt: "2026-10-05", amount: 280 };
const plain = (text: string | null) => text?.replace(/\s/g, " ") ?? null;
const change = (draft: Partial<Student>) =>
  plain(recordChangeText(ana, { ...ana, ...draft }, [plan], [october], TODAY));

describe("formatMonths", () => {
  it("junta os seguidos num período e não repete o ano", () => {
    expect(formatMonths(["2026-01", "2026-02", "2026-03", "2026-05"])).toBe("janeiro a março e maio de 2026");
    expect(formatMonths(["2026-12", "2027-01"])).toBe("dezembro de 2026 e janeiro de 2027");
    expect(formatMonths(["2026-11", "2026-12", "2027-01"])).toBe("novembro de 2026 a janeiro de 2027");
    expect(formatMonths(["2027-01"])).toBe("janeiro de 2027");
  });
});

describe("recordChangeText", () => {
  it("diz os meses em aberto que mudam de valor, sem os já pagos", () => {
    expect(change({ monthlyFee: { planId: "p", customAmount: 300, dueDay: 5 } })).toBe(
      "Ao salvar, a mudança altera meses ainda não pagos: novembro de 2026 a janeiro de 2027 passam de R$ 280,00 para R$ 300,00.",
    );
  });

  it("deixar de cobrar tira os meses em aberto", () => {
    expect(change({ monthlyFee: null })).toMatch(/novembro de 2026 a janeiro de 2027 deixam de ser cobrados/);
  });

  it("começar antes cobra meses que não eram cobrados", () => {
    expect(change({ startedAt: "2026-09-01" })).toMatch(/setembro de 2026 passa a ser cobrado\./);
  });

  it("nada muda, ou campo pela metade: sem aviso", () => {
    expect(change({ goals: "Postura" })).toBeNull();
    expect(change({ monthlyFee: { planId: "p", customAmount: Number.NaN, dueDay: 5 } })).toBeNull();
    expect(change({ startedAt: "" })).toBeNull();
  });

  it.each(["0002-10-01", "0020-10-01", "0202-10-01"])("ano sendo digitado (%s): sem aviso, no início e na saída", (date) => {
    expect(change({ startedAt: date })).toBeNull();
    expect(change({ active: false, pauses: [{ from: date, to: null }] })).toBeNull();
    expect(newRecordText({ ...ana, startedAt: date }, [plan], TODAY)).toBeNull();
  });

  it("saída sem data: sem aviso; com data, diz o que deixa de ser cobrado", () => {
    expect(change({ active: false })).toBeNull();
    expect(change({ active: false, pauses: [{ from: "2026-12-20", to: null }] })).toMatch(/janeiro de 2027 deixa de ser cobrado\./);
  });
});

describe("newRecordText", () => {
  const text = (draft: Partial<Student>) => newRecordText({ ...ana, ...draft }, [plan], TODAY);

  it("com início antigo, diz os meses que já nascem em aberto", () => {
    expect(text({ startedAt: "2026-10-01" })).toMatch(/^Ao salvar, outubro de 2026 a janeiro de 2027 passam a ser cobrados/);
    expect(text({ startedAt: "2026-12-20" })).toMatch(/^Ao salvar, dezembro de 2026 e janeiro de 2027 passam/);
  });

  it("quem começa neste mês, quem ainda vai começar e quem não paga mensalidade: sem aviso", () => {
    expect(text({ startedAt: TODAY })).toBeNull();
    expect(text({ startedAt: "2027-03-01" })).toBeNull();
    expect(text({ monthlyFee: null })).toBeNull();
  });
});

describe("planChangeText", () => {
  const text = (amount: number, students = [ana]) =>
    plain(planChangeText(plan, amount, students, [plan], [october], TODAY));

  it("diz de quem e de quando são os meses que mudam", () => {
    expect(text(320)).toBe(
      "Ao salvar, passam de R$ 280,00 para R$ 320,00 os meses ainda não pagos de Ana (novembro de 2026 a janeiro de 2027).",
    );
  });

  it("quem tem valor próprio não muda", () => {
    expect(text(320, [{ ...ana, monthlyFee: { planId: "p", customAmount: 200, dueDay: 5 } }])).toBeNull();
  });

  it("mesmo valor, valor vazio ou plano novo: sem aviso", () => {
    expect(text(280)).toBeNull();
    expect(text(0)).toBeNull();
    expect(planChangeText(undefined, 100, [ana], [plan], [], TODAY)).toBeNull();
  });
});
