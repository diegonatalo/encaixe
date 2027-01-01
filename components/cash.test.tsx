import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CashScreen } from "@/components/cash-screen";
import { ServiceAgendaScreen } from "@/components/service-agenda-screen";
import { ServicesScreen } from "@/components/services-screen";
import { StudentsScreen } from "@/components/students-screen";
import { renderStudio, resetStudio, seed, stored } from "@/components/studio-test-utils";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { createEmptyStudent } from "@/lib/students";
import type { Appointment } from "@/types/pilates";

const TODAY = "2027-01-08"; // sexta
const corte = { id: "corte", name: "Corte", minutes: 40, price: 50 };
const caio = {
  id: "caio", name: "Caio", weekdays: [1, 2, 3, 4, 5], start: "09:00", end: "12:00", pause: null, commission: 50,
};
const clubPlan = { id: "p", name: "Clube do corte", weeklyClasses: 1, amount: 100, club: { serviceId: "corte", visits: 2 } };
const igor = { ...createEmptyStudent("igor", "2026-01-01"), name: "Igor Prado" };
const member = { ...igor, monthlyFee: { planId: "p", customAmount: null, dueDay: 5 } };
const visit = (more: Partial<Appointment> = {}): Appointment => ({
  id: "v", date: TODAY, start: "09:00", minutes: 40, professionalId: "caio", serviceId: "corte", serviceName: "Corte", price: 50,
  studentId: "igor", guestName: null, status: "scheduled", standingId: null, ...more,
});
const weekly = {
  id: "f", studentId: "igor", professionalId: "caio", serviceId: "corte", minutes: 40, weekday: 5, start: "10:40", since: "2027-01-01",
};
const used = (id: string) =>
  visit({ id, date: "2027-01-05", status: "present", payment: { method: "club", amount: 50, paidAt: "2027-01-05", commission: 50 } });

const click = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const radio = (name: string | RegExp) => userEvent.click(screen.getByRole("radio", { name }));
const violations = async (container: Element) =>
  (await axe.run(container, { rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);

beforeEach(() => {
  resetStudio();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-08T13:00:00Z"));
  seed("settings", { ...DEFAULT_SETTINGS, businessType: "barber", agenda: "service" });
  seed("services", [corte]);
  seed("professionals", [caio]);
  seed("students", [igor]);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("recebimento na agenda", () => {
  it("recebe no cartão com a comissão do dia, marca a presença e desfaz", async () => {
    seed("appointments", [visit()]);
    const { container } = renderStudio(<ServiceAgendaScreen />);
    await click(/Igor Prado/);
    await radio("Cartão");
    const amount = screen.getByLabelText("Valor (R$)");
    await userEvent.clear(amount);
    await click("Receber");
    expect(amount).toHaveFocus();
    expect(amount).toBeInvalid();
    await userEvent.type(amount, "45");
    await click(/^Receber R\$\s45,00/);
    expect(stored("appointments")).toEqual([
      expect.objectContaining({
        status: "present",
        payment: { method: "card", amount: 45, paidAt: TODAY, commission: 50 },
      }),
    ]);
    expect(screen.getByRole("heading", { name: "Pago" })).toHaveFocus();
    expect(screen.queryByRole("button", { name: /Mudar horário|Desmarcar/ })).not.toBeInTheDocument();
    expect(await violations(container)).toEqual([]);
    await click("Desfazer recebimento");
    await click("Confirmar e desfazer");
    expect(stored("appointments")[0]).not.toHaveProperty("payment");
    expect(stored("appointments")[0].status).toBe("present");
  });

  it("não aceita recebimento no futuro", async () => {
    seed("appointments", [visit()]);
    renderStudio(<ServiceAgendaScreen />);
    await click(/Igor Prado/);
    const date = screen.getByLabelText("Data");
    await userEvent.clear(date);
    await userEvent.type(date, "2027-01-09");
    await click(/^Receber/);
    expect(date).toBeInvalid();
    expect(stored("appointments")[0]).not.toHaveProperty("payment");
  });

  it("o clube já vem escolhido, e some quando acaba", async () => {
    seed("plans", [clubPlan]);
    seed("students", [member]);
    seed("appointments", [visit(), used("u1")]);
    const { unmount } = renderStudio(<ServiceAgendaScreen />);
    await click(/Igor Prado/);
    expect(screen.getByRole("radio", { name: /Clube do corte 1 de 2 usados em janeiro/ })).toBeChecked();
    await click("Usar o clube");
    expect(stored("appointments")[0].payment).toEqual({ method: "club", amount: 50, paidAt: TODAY, commission: 50 });
    unmount();
    seed("appointments", [visit(), used("u1"), used("u2")]);
    renderStudio(<ServiceAgendaScreen />);
    await click(/Igor Prado/);
    expect(screen.getByRole("radio", { name: /Clube do corte/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "Pix" })).toBeChecked();
  });
});

describe("mudar horário", () => {
  it("adianta um avulso por cima do próprio lugar", async () => {
    seed("appointments", [visit({ start: "10:20" })]);
    const { container } = renderStudio(<ServiceAgendaScreen />);
    await click(/Igor Prado/);
    await click("Mudar horário");
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    expect(await violations(container)).toEqual([]);
    await radio("Outro horário");
    const time = screen.getByLabelText("Hora");
    await userEvent.clear(time);
    await userEvent.type(time, "10:30");
    await click("Mudar para 08/01 às 10:30 com Caio");
    expect(stored("appointments")).toEqual([expect.objectContaining({ id: "v", start: "10:30" })]);
    expect(screen.getByText("Horário de Igor Prado mudado.")).toBeInTheDocument();
  });

  it("não muda para cima de outro atendimento", async () => {
    seed("appointments", [visit(), visit({ id: "w", start: "11:00", studentId: null, guestName: "Rui" })]);
    renderStudio(<ServiceAgendaScreen />);
    await click(/Igor Prado/);
    await click("Mudar horário");
    await radio("Outro horário");
    const time = screen.getByLabelText("Hora");
    await userEvent.clear(time);
    await userEvent.type(time, "10:40");
    await click(/^Mudar para/);
    expect(screen.getByRole("alert")).toHaveTextContent("Horário ocupado");
    expect(stored("appointments")[0].start).toBe("09:00");
  });

  it("o cliente fixo muda só na semana, e volta ao horário da regra", async () => {
    seed("standings", [weekly]);
    renderStudio(<ServiceAgendaScreen />);
    await click(/Igor Prado/);
    await click("Mudar horário");
    const date = screen.getByLabelText("Dia");
    await userEvent.clear(date);
    await userEvent.type(date, "2027-01-11");
    // o mesmo horário já vem escolhido no dia novo
    await click("Mudar para 11/01 às 10:40 com Caio");
    expect(stored("standings")).toEqual([weekly]);
    expect(stored("appointments")).toEqual([
      expect.objectContaining({ id: "f:2027-01-08", status: "cancelled" }),
      expect.objectContaining({ date: "2027-01-11", start: "10:40", standingId: null, status: "scheduled" }),
    ]);
    // a agenda acompanha para o dia novo
    expect(screen.getByRole("button", { name: /10:40 às 11:20 Igor Prado/ })).toBeInTheDocument();
  });
});

describe("caixa", () => {
  const paid = visit({ status: "present", payment: { method: "pix", amount: 50, paidAt: TODAY, commission: 50 } });

  it("mostra o dia, a comissão e o que falta receber", async () => {
    seed("appointments", [paid, visit({ id: "w", start: "10:00", studentId: null, guestName: "Rui", status: "present" })]);
    seed("payments", [{ studentId: "igor", month: "2027-01", paid: true, paidAt: TODAY, amount: 100 }]);
    const { container } = renderStudio(<CashScreen />);
    expect(screen.getByRole("heading", { name: /^R\$\s150,00 recebidos hoje$/ })).toBeInTheDocument();
    const table = within(screen.getByRole("table", { name: "Recebimentos do dia" }));
    expect(table.getAllByRole("rowheader", { name: /Igor Prado/ })).toHaveLength(2);
    const commission = within(screen.getByRole("table", { name: "Comissão por profissional" }));
    expect(commission.getByRole("row", { name: /^Total 1 R\$\s50,00 R\$\s25,00$/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^Falta receber R\$\s50,00$/ })).toBeInTheDocument();
    expect(await violations(container)).toEqual([]);
  });

  it("vai ao mês e volta ao dia escolhido", async () => {
    seed("appointments", [{ ...paid, date: "2027-01-05", payment: { ...paid.payment!, paidAt: "2027-01-05" } }]);
    renderStudio(<CashScreen />);
    expect(screen.getByText("Nada recebido hoje")).toBeInTheDocument();
    await click("Ver o mês");
    await click("Ter, 05/01");
    expect(screen.getByRole("heading", { name: /recebidos em 05\/01\/2027$/ })).toBeInTheDocument();
    await click("Ir para hoje");
    expect(screen.getByText("Nada recebido hoje")).toBeInTheDocument();
    await click("Ver o mês");
    await click("Mês anterior");
    expect(screen.getByRole("heading", { name: /recebidos em dezembro de 2026$/ })).toBeInTheDocument();
  });
});

describe("clube e comissão em Serviços", () => {
  it("cadastra o clube, segura o serviço dele e exclui", async () => {
    const { container } = renderStudio(<ServicesScreen />);
    await click("Adicionar plano");
    await userEvent.type(screen.getByLabelText("Nome do plano"), "Clube do corte");
    await click("Salvar plano");
    const amount = screen.getByLabelText("Mensalidade (R$)");
    expect(amount).toHaveFocus();
    await userEvent.type(amount, "160");
    expect(await violations(container)).toEqual([]);
    await click("Salvar plano");
    expect(stored("plans")).toEqual([
      expect.objectContaining({ name: "Clube do corte", amount: 160, club: { serviceId: "corte", visits: 4 } }),
    ]);
    expect(screen.getByText(/4x Corte por mês · R\$\s160,00 · nenhum cliente|4x Corte por mês · R\$\s160,00 · 0 clientes/)).toBeInTheDocument();
    await click("Excluir serviço Corte");
    await click("Confirmar exclusão");
    expect(screen.getByText(/Este serviço está no clube Clube do corte/)).toBeInTheDocument();
    await click("Excluir plano Clube do corte");
    await click("Confirmar exclusão");
    expect(stored("plans")).toEqual([]);
  });

  it("a comissão aparece na equipe, e zero tira o campo", async () => {
    renderStudio(<ServicesScreen />);
    expect(screen.getByText(/comissão de 50%/)).toBeInTheDocument();
    await click("Editar profissional Caio");
    const field = screen.getByLabelText("Comissão (%)");
    await userEvent.clear(field);
    await userEvent.type(field, "120");
    await click("Salvar profissional");
    expect(field).toHaveFocus();
    await userEvent.clear(field);
    await userEvent.type(field, "0");
    await click("Salvar profissional");
    expect(stored("professionals")[0]).not.toHaveProperty("commission");
  });

  it("a ficha mostra o uso do clube e os últimos atendimentos", async () => {
    seed("plans", [clubPlan]);
    seed("students", [member]);
    seed("appointments", [used("u1")]);
    renderStudio(<StudentsScreen />);
    await click(/^Igor Prado/);
    const visits = within(screen.getByRole("region", { name: "Últimos atendimentos" }));
    expect(visits.getByText("Clube do corte: 1 de 2 usados em janeiro")).toBeInTheDocument();
    expect(visits.getByText("05/01/2027, Corte")).toBeInTheDocument();
  });
});
