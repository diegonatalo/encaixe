import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServiceAgendaScreen } from "@/components/service-agenda-screen";
import { renderStudio, resetStudio, seed, stored } from "@/components/studio-test-utils";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import type { Appointment } from "@/types/pilates";

const TODAY = "2027-01-08"; // sexta
const corte = { id: "corte", name: "Corte", minutes: 40, price: 50 };
const barba = { id: "barba", name: "Barba", minutes: 30, price: 40 };
const caio = { id: "caio", name: "Caio", weekdays: [5], start: "09:00", end: "11:00", pause: null };
const bia = { id: "bia", name: "Bia", weekdays: [4, 5], start: "09:00", end: "12:00", pause: null };
const visit = (more: Partial<Appointment> = {}): Appointment => ({
  id: "v", date: TODAY, start: "10:00", minutes: 40, professionalId: "caio", serviceId: "corte", serviceName: "Corte", price: 50,
  studentId: null, guestName: "Rui", status: "scheduled", standingId: null, ...more,
});

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const radio = (name: string | RegExp) => fireEvent.click(screen.getByRole("radio", { name }));
const wait = (minutes: number) => act(() => vi.advanceTimersByTime(minutes * 60_000));

beforeEach(() => {
  resetStudio();
  // 10:00 em Brasília
  vi.useFakeTimers({ now: new Date("2027-01-08T13:00:00Z") });
  seed("settings", { ...DEFAULT_SETTINGS, businessType: "barber", agenda: "service" });
  seed("services", [corte, barba]);
  seed("professionals", [bia, caio]);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("o lugar escolhido com o relógio andando", () => {
  const openNew = () => {
    renderStudio(<ServiceAgendaScreen />);
    click("Novo atendimento");
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Rui" } });
  };

  it("continua com o mesmo profissional, no começo seguinte dele, e avisa", () => {
    openNew();
    radio(/10:00 com Bia/);
    wait(1);
    expect(screen.getByRole("radio", { name: /10:05 com Bia/ })).toBeChecked();
    expect(screen.getByText("A hora que estava escolhida já passou. Agora é 10:05 com Bia.")).toBeInTheDocument();
    click("Marcar das 10:05 às 10:35 com Bia");
    expect(stored("appointments")).toEqual([expect.objectContaining({ start: "10:05", professionalId: "bia" })]);
  });

  it("vale também para o espaço que já veio escolhido", () => {
    // às 10:00 o primeiro é o de Caio (sobra menos tempo); às 10:35 ele não cabe mais
    openNew();
    expect(screen.getByRole("radio", { name: /10:00 com Caio/ })).toBeChecked();
    wait(6);
    expect(screen.getByRole("radio", { name: /10:10 com Caio/ })).toBeChecked();
  });

  it("sem lugar com ele, não escolhe outro: avisa e exige a escolha", () => {
    openNew();
    wait(31);
    expect(screen.getByText(/^Caio não tem espaço livre para este atendimento/)).toBeInTheDocument();
    for (const option of screen.getAllByRole("radio", { name: /com (Bia|Caio)|Outro horário/ })) expect(option).not.toBeChecked();
    click("Marcar atendimento");
    expect(screen.getByRole("alert", { name: "" })).toHaveTextContent("Escolha um dos espaços livres");
    expect(stored("appointments")).toEqual([]);
    radio(/com Bia/);
    click(/^Marcar das 10:35 às 11:05 com Bia$/);
    expect(stored("appointments")).toEqual([expect.objectContaining({ professionalId: "bia" })]);
  });

  it("trocar o serviço mantém o profissional escolhido", () => {
    openNew();
    radio(/10:00 com Bia/);
    radio(/^Corte/);
    expect(screen.getByRole("radio", { name: /10:00 com Bia/ })).toBeChecked();
  });

  it("ao encaixar da fila", () => {
    seed("queue", [
      { id: "q", date: TODAY, arrived: 35_000, serviceId: "barba", professionalId: null, studentId: null, guestName: "Ana" },
    ]);
    renderStudio(<ServiceAgendaScreen />);
    const before = screen.getByRole("button", { name: /^Encaixar às 10:00/ });
    fireEvent.click(before);
    const name = screen.getByRole("button", { name: /^Encaixar às 10:00 com/ }).textContent?.split(" com ")[1];
    wait(1);
    expect(screen.getByRole("button", { name: `Encaixar às 10:05 com ${name}` })).toBeInTheDocument();
  });

  it("ao mudar a hora, também para um dia em que ele não atende", () => {
    seed("appointments", [visit()]);
    renderStudio(<ServiceAgendaScreen />);
    click(/Rui/);
    click("Mudar horário");
    wait(1);
    expect(screen.getByRole("button", { name: "Mudar para 08/01 às 10:05 com Caio" })).toBeInTheDocument();
    // quinta: só Bia atende
    fireEvent.change(screen.getByLabelText("Dia"), { target: { value: "2027-01-14" } });
    click("Mudar horário");
    expect(stored("appointments")).toEqual([visit()]);
    radio(/09:00 com Bia/);
    click("Mudar para 14/01 às 09:00 com Bia");
    expect(stored("appointments")).toEqual([expect.objectContaining({ date: "2027-01-14", professionalId: "bia" })]);
  });
});
