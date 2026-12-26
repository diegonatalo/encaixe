import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServiceAgendaScreen } from "@/components/service-agenda-screen";
import { ServicesScreen } from "@/components/services-screen";
import { renderStudio, resetStudio, seed, stored } from "@/components/studio-test-utils";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { createEmptyStudent } from "@/lib/students";

const TODAY = "2027-01-08"; // sexta
const corte = { id: "corte", name: "Corte", minutes: 40, price: 50 };
const barba = { id: "barba", name: "Barba", minutes: 30, price: 40 };
const caio = { id: "caio", name: "Caio", weekdays: [5], start: "09:00", end: "12:00", pause: null };
const igor = { ...createEmptyStudent("igor", "2026-01-01"), name: "Igor Prado" };
const ana = { id: "q1", date: TODAY, arrived: 35_000, serviceId: "corte", professionalId: null, studentId: null, guestName: "Ana" };
const waitingIgor = { ...ana, id: "q2", arrived: 35_400, serviceId: "barba", studentId: "igor", guestName: null };

const click = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const radio = (name: string | RegExp) => userEvent.click(screen.getByRole("radio", { name }));
const queue = () => within(screen.getByRole("region", { name: "Na fila" }));
const violations = async (container: Element) =>
  (await axe.run(container, { rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);

beforeEach(() => {
  resetStudio();
  vi.useFakeTimers({ toFake: ["Date"] });
  // 10:00 em Brasília
  vi.setSystemTime(new Date("2027-01-08T13:00:07Z"));
  seed("settings", { ...DEFAULT_SETTINGS, businessType: "barber", agenda: "service" });
  seed("services", [corte, barba]);
  seed("professionals", [caio]);
  seed("students", [igor]);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("fila na agenda", () => {
  it("adiciona um avulso, já dizendo a espera, e limpa a fila de ontem", async () => {
    seed("queue", [{ ...ana, id: "velho", date: "2027-01-07" }, waitingIgor]);
    const { container } = renderStudio(<ServiceAgendaScreen />);
    expect(queue().getByText("1 pessoa sem hora marcada")).toBeInTheDocument();
    await click("Adicionar à fila");
    expect(screen.getByRole("heading", { level: 1, name: "Adicionar à fila" })).toHaveFocus();
    expect(screen.getByText("Espera de 30 min com Caio")).toBeInTheDocument();
    expect(await violations(container)).toEqual([]);
    await radio("Cliente avulso");
    await click("Colocar na fila");
    const name = screen.getByRole("textbox");
    expect(name).toHaveFocus();
    expect(name).toBeInvalid();
    await userEvent.type(name, "Rui");
    await click("Colocar na fila");
    expect(stored("queue")).toEqual([
      waitingIgor,
      expect.objectContaining({ date: TODAY, arrived: 36_007, serviceId: "barba", guestName: "Rui", studentId: null }),
    ]);
    expect(queue().getByText("Barba, chegou às 10:00")).toBeInTheDocument();
    // outra pessoa no mesmo segundo continua atrás
    await click("Adicionar à fila");
    await radio("Cliente avulso");
    await userEvent.type(screen.getByRole("textbox"), "Bia");
    await click("Colocar na fila");
    expect(stored("queue")[2]).toMatchObject({ guestName: "Bia", arrived: 36_008 });
  });

  it("a mesma ficha não entra duas vezes", async () => {
    seed("queue", [waitingIgor]);
    renderStudio(<ServiceAgendaScreen />);
    await click("Adicionar à fila");
    await click("Colocar na fila");
    expect(screen.getByText("Esta pessoa já está na fila.")).toBeInTheDocument();
    expect(stored("queue")).toHaveLength(1);
  });

  it("encaixa no lugar previsto, com o mesmo id, e tira da fila", async () => {
    seed("queue", [ana, waitingIgor]);
    const { container } = renderStudio(<ServiceAgendaScreen />);
    expect(queue().getByText("Livre agora com Caio")).toBeInTheDocument();
    expect(queue().getByText("Espera de 40 min com Caio")).toBeInTheDocument();
    expect(await violations(container)).toEqual([]);
    await click("Encaixar às 10:00 Ana");
    expect(screen.getByRole("heading", { level: 1, name: "Encaixar da fila" })).toHaveFocus();
    expect(screen.queryByRole("group", { name: "Quem vem" })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Corte/ })).toBeChecked();
    expect(await violations(container)).toEqual([]);
    await click("Encaixar às 10:00 com Caio");
    expect(stored("appointments")).toEqual([expect.objectContaining({ id: "q1", start: "10:00", guestName: "Ana" })]);
    expect(stored("queue")).toEqual([waitingIgor]);
    expect(queue().getByText("Espera de 40 min com Caio")).toBeInTheDocument();
  });

  it("o segundo da fila já vem no lugar previsto, sem passar na frente", async () => {
    seed("queue", [ana, waitingIgor]);
    renderStudio(<ServiceAgendaScreen />);
    await click("Encaixar às 10:40 Igor Prado");
    expect(screen.getByRole("radio", { name: /^10:40 com Caio sobram 50 min/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^10:00 com Caio/ })).not.toBeChecked();
    await click("Encaixar às 10:40 com Caio");
    expect(stored("appointments")).toEqual([expect.objectContaining({ id: "q2", start: "10:40", studentId: "igor" })]);
  });

  it("tirar pede confirmação, e Esc desiste", async () => {
    seed("queue", [ana]);
    renderStudio(<ServiceAgendaScreen />);
    await click("Tirar Ana da fila");
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Tirar Ana da fila" })).toHaveFocus();
    await click("Tirar Ana da fila");
    await click("Confirmar e tirar Ana da fila");
    expect(stored("queue")).toEqual([]);
    expect(screen.getByRole("heading", { name: "Na fila" })).toHaveFocus();
    expect(queue().getByText("ninguém esperando")).toBeInTheDocument();
  });

  it("só aparece hoje, com o módulo ligado e em dia aberto", async () => {
    seed("queue", [ana]);
    const { unmount } = renderStudio(<ServiceAgendaScreen />);
    await click("Próxima semana");
    expect(screen.queryByRole("region", { name: "Na fila" })).not.toBeInTheDocument();
    unmount();
    seed("settings", { ...DEFAULT_SETTINGS, businessType: "pilates", agenda: "service" });
    renderStudio(<ServiceAgendaScreen />);
    expect(screen.queryByRole("region", { name: "Na fila" })).not.toBeInTheDocument();
  });

  it("não exclui o serviço que alguém espera", async () => {
    seed("queue", [ana]);
    renderStudio(<ServicesScreen />);
    await click("Excluir serviço Corte");
    await click("Confirmar exclusão");
    expect(screen.getByText(/Alguém na fila espera por este serviço/)).toBeInTheDocument();
    expect(stored("services")).toHaveLength(2);
  });
});
