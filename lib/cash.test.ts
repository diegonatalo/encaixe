import { describe, expect, it } from "vitest";
import {
  cashByDay,
  cashOf,
  clubOf,
  clubTouchOf,
  commissionOf,
  exceedsClub,
  formatBreakdown,
  formatVisitPayment,
  isValidCommission,
  validateVisitPayment,
} from "@/lib/cash";
import { createEmptyStudent } from "@/lib/students";
import type { Appointment, MonthlyPayment, Plan, VisitPayment } from "@/types/pilates";

const DAY = "2027-01-08";
const pay = (more: Partial<VisitPayment> = {}): VisitPayment => ({
  method: "pix", amount: 50, paidAt: DAY, commission: 50, ...more,
});
const visit = (id: string, more: Partial<Appointment> = {}): Appointment => ({
  id, date: DAY, start: "09:00", minutes: 40, professionalId: "caio", serviceId: "corte", serviceName: "Corte", price: 50,
  studentId: "igor", guestName: null, status: "present", standingId: null, ...more,
});
const plan: Plan = { id: "p", name: "Clube do corte", weeklyClasses: 1, amount: 100, club: { serviceId: "corte", visits: 3 } };
const igor = { ...createEmptyStudent("igor", "2026-01-01"), monthlyFee: { planId: "p", customAmount: null, dueDay: 5 } };
const club = pay({ method: "club", amount: 33.33 });
const monthly: MonthlyPayment = { studentId: "igor", month: "2027-01", paid: true, paidAt: DAY, amount: 100 };
const day = { start: DAY, end: DAY };

describe("clube em dois aparelhos", () => {
  const paid = (id: string, more: Partial<Appointment> = {}) => visit(id, { payment: club, ...more });
  const three = ["a", "b", "c"].map((id) => paid(id));

  it("só olha os usos novos, por pessoa e mês", () => {
    expect(clubTouchOf([paid("a"), paid("b")], [])).toEqual([{ studentId: "igor", month: "2027-01" }]);
    expect(clubTouchOf([paid("a", { status: "absent" })], [paid("a")])).toEqual([]);
    expect(clubTouchOf([paid("a", { date: "2027-02-05" })], [paid("a")])).toHaveLength(1);
    expect(clubTouchOf([visit("a", { payment: pay() })], [])).toEqual([]);
  });

  it("recusa passar do que o clube inclui, e não trava o que já passava", () => {
    const touch = clubTouchOf([paid("d")], []);
    expect(exceedsClub(touch, three.slice(0, 2), three, [igor], [plan])).toBe(false);
    expect(exceedsClub(touch, three, [...three, paid("d")], [igor], [plan])).toBe(true);
    expect(exceedsClub(touch, [...three, paid("d")], [...three, paid("d")], [igor], [plan])).toBe(false);
  });
});

describe("recebimento", () => {
  it("aceita cortesia e recusa valor, data e comissão inválidos", () => {
    expect(validateVisitPayment(pay({ amount: 0 }), visit("a"))).toBeNull();
    for (const bad of [{ amount: -1 }, { amount: Number.NaN }, { amount: 1e9 }, { paidAt: "2027-02-30" }, { commission: 101 }])
      expect(validateVisitPayment(pay(bad), visit("a"))).toEqual(expect.any(String));
  });

  it("o clube é de quem tem ficha, e o desmarcado não recebe", () => {
    expect(validateVisitPayment(club, visit("a"))).toBeNull();
    expect(validateVisitPayment(club, visit("a", { studentId: null, guestName: "Rui" }))).toMatch(/ficha/);
    expect(validateVisitPayment(pay(), visit("a", { status: "cancelled" }))).toMatch(/desmarcado/);
  });

  it("comissão: de 0 a 100 com até duas casas, arredondada em centavos", () => {
    expect([0, 33.33, 57.1, 100].every(isValidCommission)).toBe(true);
    expect([-1, 100.01, 33.333, Number.NaN].some(isValidCommission)).toBe(false);
    expect(commissionOf(pay({ amount: 49.99, commission: 33.33 }))).toBe(16.66);
  });

  it("diz como foi pago", () => {
    expect(formatVisitPayment(pay({ method: "card" }))).toMatch(/^R\$\s50,00 no cartão$/);
    expect(formatVisitPayment(club)).toBe("Clube");
  });
});

describe("clube", () => {
  it("conta só os usos do mês da mesma pessoa, sem o atendimento aberto", () => {
    const list = [
      visit("a", { payment: club }),
      visit("b", { payment: club, studentId: "outro" }),
      visit("c", { payment: pay() }),
      visit("d", { payment: club, date: "2026-12-30" }),
    ];
    expect(clubOf(igor, [plan], "2027-01", list)).toMatchObject({ used: 1, left: 2, value: 33.33 });
    expect(clubOf(igor, [plan], "2027-01", list, "a")).toMatchObject({ used: 0, left: 3 });
  });

  it("usa o valor combinado, e não existe sem plano de clube", () => {
    const fee = { planId: "p", customAmount: 60, dueDay: 5 };
    expect(clubOf({ ...igor, monthlyFee: fee }, [plan], "2027-01", [])?.value).toBe(20);
    expect(clubOf({ ...igor, monthlyFee: null }, [plan], "2027-01", [])).toBeNull();
    expect(clubOf(igor, [{ ...plan, club: undefined }], "2027-01", [])).toBeNull();
    expect(clubOf(null, [plan], "2027-01", [])).toBeNull();
  });
});

describe("caixa", () => {
  const list = [
    visit("b", { start: "10:00", payment: pay({ method: "cash", amount: 40 }) }),
    visit("a", { payment: pay() }),
    visit("c", { start: "11:00", professionalId: "duda", payment: club }),
    visit("d", { start: "12:00" }),
    visit("e", { start: "13:00", status: "absent" }),
    visit("f", { date: "2027-01-07", payment: pay({ paidAt: DAY, commission: 0 }) }),
    visit("g", { payment: pay({ paidAt: "2027-01-09" }) }),
  ];

  it("soma pela data do recebimento; a mensalidade entra uma vez e o clube não soma de novo", () => {
    const cash = cashOf(day, list, [monthly, { ...monthly, month: "2026-12", paidAt: "2026-12-05" }]);
    expect(cash.visits.map((a) => a.id)).toEqual(["f", "a", "b", "c"]);
    expect(cash).toMatchObject({ received: 240, monthlyTotal: 100 });
    expect(formatBreakdown(cash).replace(/\s/g, " ")).toBe(
      "R$ 100,00 em Pix · R$ 40,00 em dinheiro · R$ 100,00 em mensalidades",
    );
    expect(cash.unpaid.map((a) => a.id)).toEqual(["d"]);
  });

  it("a comissão usa o percentual gravado em cada recebimento, e o clube conta", () => {
    expect(cashOf(day, list, []).commissions).toEqual([
      { professionalId: "caio", visits: 3, base: 140, commission: 45 },
      { professionalId: "duda", visits: 1, base: 33.33, commission: 16.67 },
    ]);
  });

  it("no mês, soma cada dia, do mais recente ao mais antigo", () => {
    const cash = cashOf({ start: "2027-01-01", end: "2027-01-31" }, list, [monthly]);
    expect(cashByDay(cash)).toEqual([
      { date: "2027-01-09", visits: 1, received: 50 },
      { date: DAY, visits: 4, received: 240 },
    ]);
  });

  it("centavos não acumulam erro de ponto flutuante", () => {
    const cents = [0.1, 0.2].map((amount, i) => visit(`x${i}`, { payment: pay({ amount }) }));
    expect(cashOf(day, cents, []).received).toBe(0.3);
  });
});

describe("cortesia", () => {
  it("atendimento de preço zero não fica como a receber", () => {
    const { unpaid } = cashOf(day, [visit("pago"), visit("gratis", { price: 0 })], []);
    expect(unpaid.map((a) => a.id)).toEqual(["pago"]);
  });
});
