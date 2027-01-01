import { describe, expect, it } from "vitest";
import {
  addMonths,
  dueDateOf,
  formatCurrency,
  formatMonth,
  isBilledIn,
  monthOf,
  paymentStatus,
  removePaymentsOfStudent,
  setPayment,
  validateReceipt,
  summarizeMonth,
} from "@/lib/payments";
import { createEmptyStudent } from "@/lib/students";
import type { MonthlyFee, MonthlyPayment, Plan, Student } from "@/types/pilates";

function fee(customAmount: number, dueDay: number): MonthlyFee {
  return { planId: null, customAmount, dueDay };
}

const student = (id: string, overrides: Partial<Student> = {}): Student => ({
  ...createEmptyStudent(id, "2026-01-10"),
  name: `Aluno ${id}`,
  monthlyFee: fee(200, 5),
  ...overrides,
});

const paid = (
  studentId: string,
  month: string,
  amount = 200,
): MonthlyPayment => ({
  studentId,
  month,
  paid: true,
  paidAt: `${month}-03`,
  amount,
});

describe("meses", () => {
  it("extrai o mês de uma data", () => {
    expect(monthOf("2026-11-09")).toBe("2026-11");
  });

  it("soma e subtrai meses atravessando o ano", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-11", 0)).toBe("2026-11");
    expect(addMonths("2026-03", 12)).toBe("2027-03");
  });

  it("formata o nome do mês", () => {
    expect(formatMonth("2026-11")).toBe("novembro de 2026");
    expect(formatMonth("2027-03")).toBe("março de 2027");
  });
});

describe("formatCurrency", () => {
  it("usa o formato brasileiro", () => {
    expect(formatCurrency(1234.5).replace(/\s/g, " ")).toBe("R$ 1.234,50");
  });
});

describe("dueDateOf", () => {
  it("monta a data de vencimento", () => {
    expect(dueDateOf("2026-11", 5)).toBe("2026-11-05");
  });

  it("dia 31 em mês curto cai no último dia", () => {
    expect(dueDateOf("2026-02", 31)).toBe("2026-02-28");
    expect(dueDateOf("2028-02", 31)).toBe("2028-02-29");
    expect(dueDateOf("2026-04", 31)).toBe("2026-04-30");
  });
});

describe("isBilledIn", () => {
  it("cobra aluno ativo com mensalidade a partir do mês de início", () => {
    expect(isBilledIn(student("a"), "2026-01")).toBe(true);
    expect(isBilledIn(student("a"), "2026-11")).toBe(true);
    expect(isBilledIn(student("a"), "2025-12")).toBe(false);
  });

  it("não cobra quem não tem mensalidade nem inativo sem a data de saída", () => {
    expect(isBilledIn(student("a", { active: false }), "2026-11")).toBe(false);
    expect(isBilledIn(student("a", { monthlyFee: null }), "2026-11")).toBe(false);
  });
});

describe("saída e volta", () => {
  const left = student("a", { active: false, pauses: [{ from: "2026-11-10", to: null }] });
  const statuses = (s: Student, months: string[], today: string) => months.map((month) => paymentStatus(s, month, [], today));

  it("a dívida de antes da saída continua em aberto, e o mês que venceu até ela também", () => {
    expect(statuses(left, ["2026-10", "2026-11", "2026-12"], "2026-12-20")).toEqual(["overdue", "overdue", "not-billed"]);
    expect(summarizeMonth([left], [], "2026-11", [], "2026-12-20")).toMatchObject({ billed: 1, overdue: 1, expected: 200 });
  });

  it("quem sai antes do vencimento não deve aquele mês; no próprio dia, deve", () => {
    const leftOn = (from: string) => student("a", { active: false, pauses: [{ from, to: null }] });
    expect(isBilledIn(leftOn("2026-11-04"), "2026-11")).toBe(false);
    expect(isBilledIn(leftOn("2026-11-05"), "2026-11")).toBe(true);
  });

  it("na volta, os meses parados não são cobrados e o mês da volta vence no fim dele", () => {
    const back = student("a", { pauses: [{ from: "2026-08-10", to: "2026-11-20" }] });
    expect(statuses(back, ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"], "2026-11-21")).toEqual([
      "overdue",
      "not-billed",
      "not-billed",
      "pending",
      "pending",
    ]);
    expect(paymentStatus(back, "2026-11", [], "2026-12-01")).toBe("overdue");
  });

  it("quem começa depois do vencimento não nasce atrasado", () => {
    const late = student("a", { startedAt: "2026-11-20" });
    expect(paymentStatus(late, "2026-11", [], "2026-11-20")).toBe("pending");
    expect(paymentStatus(late, "2026-11", [], "2026-11-30")).toBe("pending");
    expect(paymentStatus(late, "2026-11", [], "2026-12-01")).toBe("overdue");
    expect(paymentStatus(late, "2026-12", [], "2026-12-06")).toBe("overdue");
  });

  it("quem começa depois do vencimento e sai antes do prazo dele não deve aquele mês", () => {
    const stay = (to: string, dueDay: number) =>
      student("a", { startedAt: "2026-02-10", active: false, pauses: [{ from: to, to: null }], monthlyFee: fee(200, dueDay) });
    // a mesma passagem dá o mesmo resultado com qualquer dia de vencimento
    expect([5, 20].map((day) => isBilledIn(stay("2026-02-15", day), "2026-02"))).toEqual([false, false]);
    // no último dia ainda estava ativo
    expect(isBilledIn(stay("2026-02-28", 5), "2026-02")).toBe(true);
    // saiu, voltou no mesmo mês e ficou: deve
    const back = student("a", { startedAt: "2026-02-10", pauses: [{ from: "2026-02-15", to: "2026-02-20" }] });
    expect(isBilledIn(back, "2026-02")).toBe(true);
  });

  it("várias saídas contam cada uma", () => {
    const s = student("a", {
      active: false,
      pauses: [
        { from: "2026-03-10", to: "2026-05-02" },
        { from: "2026-07-01", to: null },
      ],
    });
    const billed = ["01", "02", "03", "04", "05", "06", "07", "08"].filter((m) => isBilledIn(s, `2026-${m}`));
    expect(billed).toEqual(["01", "02", "03", "05", "06"]);
  });
});

describe("paymentStatus", () => {
  const month = "2026-11";

  it("pendente antes e no dia do vencimento", () => {
    expect(paymentStatus(student("a"), month, [], "2026-11-01")).toBe("pending");
    expect(paymentStatus(student("a"), month, [], "2026-11-05")).toBe("pending");
  });

  it("atrasado depois do vencimento", () => {
    expect(paymentStatus(student("a"), month, [], "2026-11-06")).toBe("overdue");
  });

  it("mês passado sem pagamento está atrasado; mês futuro, pendente", () => {
    expect(paymentStatus(student("a"), "2026-10", [], "2026-11-09")).toBe("overdue");
    expect(paymentStatus(student("a"), "2026-12", [], "2026-11-09")).toBe("pending");
  });

  it("pago quando há registro daquele mês, mesmo atrasado", () => {
    expect(
      paymentStatus(student("a"), month, [paid("a", month)], "2026-11-20"),
    ).toBe("paid");
  });

  it("pagamento de outro mês ou de outro aluno não conta", () => {
    const payments = [paid("a", "2026-10"), paid("b", month)];
    expect(paymentStatus(student("a"), month, payments, "2026-11-01")).toBe("pending");
  });

  it("continua pago quando a pessoa fica inativa ou perde a mensalidade", () => {
    const payments = [paid("a", month)];
    expect(paymentStatus(student("a", { active: false }), month, payments, "2026-11-20")).toBe("paid");
    expect(paymentStatus(student("a", { monthlyFee: null }), month, payments, "2026-11-20")).toBe("paid");
    expect(paymentStatus(student("a", { active: false }), "2026-10", payments, "2026-11-20")).toBe("not-billed");
  });

  it("não cobrado quando não há mensalidade", () => {
    expect(
      paymentStatus(student("a", { monthlyFee: null }), month, [], "2026-11-20"),
    ).toBe("not-billed");
  });
});

describe("summarizeMonth", () => {
  const month = "2026-11";

  it("soma cobrados, pagos, atrasados e valores", () => {
    const students = [
      student("a"),
      student("b", { monthlyFee: fee(300, 10) }),
      student("c", { monthlyFee: fee(100, 28) }),
      student("d", { monthlyFee: null }),
      student("e", { active: false }),
    ];
    const summary = summarizeMonth(students, [], month, [paid("b", month, 300)], "2026-11-15");
    expect(summary).toEqual({
      billed: 3,
      paid: 1,
      overdue: 1,
      expected: 600,
      received: 300,
    });
  });

  it("zera quando ninguém é cobrado", () => {
    expect(summarizeMonth([student("a", { monthlyFee: null })], [], month, [], "2026-11-15")).toEqual({
      billed: 0,
      paid: 0,
      overdue: 0,
      expected: 0,
      received: 0,
    });
  });

  it("o recebido continua no mês quando o aluno fica inativo ou perde a mensalidade", () => {
    const students = [
      student("a", { active: false }),
      student("b", { monthlyFee: null }),
      student("c", { startedAt: "2026-12-01" }),
      student("d", { monthlyFee: fee(100, 28) }),
      student("e", { active: false }),
    ];
    const payments = [paid("a", month, 280), paid("b", month, 200), paid("c", month, 50), paid("a", "2026-10", 999)];
    expect(summarizeMonth(students, [], month, payments, "2026-11-15")).toEqual({
      billed: 4,
      paid: 3,
      overdue: 0,
      expected: 630,
      received: 530,
    });
  });

  it("usa o valor gravado no pagamento e o preço atual do plano para quem falta", () => {
    const plans: Plan[] = [{ id: "p2", name: "2x", weeklyClasses: 2, amount: 300 }];
    const onPlan: MonthlyFee = { planId: "p2", customAmount: null, dueDay: 5 };
    const students = [
      student("a", { monthlyFee: onPlan }),
      student("b", { monthlyFee: onPlan }),
    ];
    // Ana pagou 280 antes do reajuste para 300.
    const summary = summarizeMonth(students, plans, month, [paid("a", month, 280)], "2026-11-15");
    expect(summary).toMatchObject({ paid: 1, received: 280, expected: 580 });
  });
});

describe("validateReceipt", () => {
  it("aceita até duas casas no valor", () => {
    expect(validateReceipt({ amount: 33.33, paidAt: "2026-11-05" })).toBeNull();
    expect(validateReceipt({ amount: 33.333, paidAt: "2026-11-05" })).toMatch(/^Informe o valor recebido com até duas casas/);
  });
});

describe("setPayment", () => {
  it("marcar como pago grava a data e o valor", () => {
    expect(setPayment([], "a", "2026-11", { paidAt: "2026-11-09", amount: 250 })).toEqual([
      { studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-09", amount: 250 },
    ]);
  });

  it("marcar de novo não duplica e atualiza a data", () => {
    const result = setPayment([paid("a", "2026-11")], "a", "2026-11", { paidAt: "2026-11-20", amount: 200 });
    expect(result).toHaveLength(1);
    expect(result[0].paidAt).toBe("2026-11-20");
  });

  it("desfazer apaga só aquele mês daquele aluno", () => {
    const list = [paid("a", "2026-11"), paid("a", "2026-10"), paid("b", "2026-11")];
    const result = setPayment(list, "a", "2026-11", null);
    expect(result.map((p) => `${p.studentId}:${p.month}`)).toEqual(["a:2026-10", "b:2026-11"]);
  });
});

describe("removePaymentsOfStudent", () => {
  it("remove todos os pagamentos do aluno", () => {
    const list = [paid("a", "2026-11"), paid("a", "2026-10"), paid("b", "2026-11")];
    expect(removePaymentsOfStudent(list, "a")).toEqual([paid("b", "2026-11")]);
  });
});
