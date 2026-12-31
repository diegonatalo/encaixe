import { describe, expect, it } from "vitest";
import { businessOf } from "@/lib/business";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { deletionText } from "@/lib/deletion";
import type { Appointment, Booking, MonthlyPayment } from "@/types/pilates";

const business = businessOf({ ...DEFAULT_SETTINGS, businessType: "pilates" });
const none = { payments: [], bookings: [], appointments: [] };
const paid = (month: string, more: Partial<MonthlyPayment> = {}): MonthlyPayment => ({
  studentId: "a", month, paid: true, paidAt: `${month}-05`, amount: 300, ...more,
});
const lesson = (id: string, more: Partial<Booking> = {}): Booking => ({
  id, slotId: "s", date: "2026-11-09", kind: "regular", status: "present", studentId: "a", guestName: null, ...more,
});
const visit = (id: string, more: Partial<Appointment> = {}): Appointment => ({
  id, date: "2026-11-09", start: "09:00", minutes: 40, professionalId: "p", serviceId: "s", serviceName: "Corte",
  price: 50, studentId: "a", guestName: null, status: "present", standingId: null, ...more,
});
/** O espaço de "R$ 1,00" não quebra a linha. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("deletionText", () => {
  it("conta as mensalidades pagas, com o total, e as aulas só desta pessoa", () => {
    const text = deletionText(
      "a",
      {
        payments: [paid("2026-09"), paid("2026-10"), paid("2026-10", { studentId: "b" })],
        bookings: [lesson("1"), lesson("2"), lesson("off", { status: "cancelled" }), lesson("3", { studentId: "b" })],
        appointments: [],
      },
      business,
    );
    expect(plain(text)).toBe(
      "Com a ficha, também são apagados: 2 mensalidades pagas (R$ 600,00) e 2 aulas. O total recebido nos meses passados diminui. Não dá para desfazer.",
    );
  });

  it("soma o recebido nos atendimentos, sem o clube, que já entrou pela mensalidade", () => {
    const payment = { method: "pix" as const, amount: 50, paidAt: "2026-11-09", commission: 0 };
    const appointments = [visit("1", { payment }), visit("2", { payment: { ...payment, method: "club", amount: 25 } })];
    expect(plain(deletionText("a", { ...none, appointments }, business))).toContain("2 aulas (R$ 50,00 recebidos). O total");
  });

  it("sem dinheiro, não fala do total; sem nada, só avisa que não tem volta", () => {
    expect(deletionText("a", { ...none, bookings: [lesson("1")] }, business)).toBe(
      "Com a ficha, também é apagado: 1 aula. Não dá para desfazer.",
    );
    expect(deletionText("a", none, business)).toBe("A ficha é apagada, e não dá para desfazer.");
  });
});
