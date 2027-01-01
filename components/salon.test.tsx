import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServiceAgendaScreen } from "@/components/service-agenda-screen";
import { ServicesScreen } from "@/components/services-screen";
import { StudentsScreen } from "@/components/students-screen";
import { renderStudio, resetStudio, seed, stored } from "@/components/studio-test-utils";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { createEmptyStudent } from "@/lib/students";

// Salão e manicure: a pausa no meio do serviço e o prazo para voltar.

const gap = { after: 40, minutes: 35 };
const color = { id: "cor", name: "Coloração", minutes: 120, price: 180, gap, returnDays: 35 };
const cut = { id: "corte", name: "Corte", minutes: 30, price: 70 };
const livia = { id: "livia", name: "Lívia", weekdays: [5], start: "10:00", end: "13:00", pause: null };
const renata = { ...createEmptyStudent("renata", "2026-01-01"), name: "Renata Couto", phone: "11999990000" };
const visit = {
  id: "v", date: "2027-01-08", start: "10:00", minutes: 120, professionalId: "livia", serviceId: "cor", serviceName: "Coloração",
  price: 180, studentId: "renata", guestName: null, status: "scheduled", standingId: null, gap,
};

const click = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const type = (role: string, name: string, text: string) => userEvent.type(screen.getByRole(role, { name }), text);
const business = (businessType: "salon" | "manicure" | "barber") =>
  seed("settings", { ...DEFAULT_SETTINGS, businessType, agenda: "service" });

beforeEach(() => {
  resetStudio();
  vi.useFakeTimers({ toFake: ["Date"] });
  // sexta, 8 de janeiro de 2027, 10:00 em Brasília
  vi.setSystemTime(new Date("2027-01-08T13:00:00Z"));
  business("salon");
  seed("services", [color, cut]);
  seed("professionals", [livia]);
  seed("students", [renata]);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("pausa na agenda", () => {
  beforeEach(() => seed("appointments", [visit]));

  it("mostra as duas partes do atendimento e o tempo livre no meio", () => {
    renderStudio(<ServiceAgendaScreen />);
    const column = within(screen.getByRole("region", { name: "Horários de Lívia" }));
    expect(column.getByRole("button", { name: /10:00 às 10:40.*Renata Couto Coloração/ })).toBeInTheDocument();
    expect(column.getByRole("button", { name: /11:15 às 12:00 Renata Couto Depois da pausa, Coloração/ })).toBeInTheDocument();
    expect(column.getByText("Pausa de Renata Couto")).toBeInTheDocument();
  });

  it("encaixa outra pessoa na pausa a partir do atendimento", async () => {
    renderStudio(<ServiceAgendaScreen />);
    await click(/10:00 às 10:40/);
    expect(screen.getByText("Pausa das 10:40 às 11:15.")).toBeInTheDocument();
    await click("Encaixar alguém na pausa");
    expect(screen.getByRole("radio", { name: /^Corte/ })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Cliente avulso" }));
    await userEvent.type(screen.getByRole("textbox"), "Rui");
    await click("Marcar das 10:40 às 11:10 com Lívia");
    expect(stored("appointments")).toContainEqual(expect.objectContaining({ start: "10:40", minutes: 30, guestName: "Rui" }));
    await click(/10:00 às 10:40/);
    expect(screen.queryByRole("button", { name: "Encaixar alguém na pausa" })).not.toBeInTheDocument();
  });

  it("o atendimento marcado leva a pausa do serviço", async () => {
    seed("appointments", []);
    renderStudio(<ServiceAgendaScreen />);
    await click("Novo atendimento");
    await userEvent.click(screen.getByRole("radio", { name: /^Coloração/ }));
    await click("Marcar das 10:00 às 12:00 com Lívia");
    expect(stored("appointments")).toEqual([expect.objectContaining({ minutes: 120, gap, studentId: "renata" })]);
  });
});

describe("cadastro do serviço", () => {
  it("grava a pausa e o prazo, e leva o foco à pausa que não cabe", async () => {
    seed("services", []);
    renderStudio(<ServicesScreen />);
    await type("textbox", "Nome", "Luzes");
    await type("spinbutton", "Duração (min)", "60");
    await type("spinbutton", "Preço (R$)", "200");
    await type("spinbutton", "Voltar em (dias)", "60");
    await userEvent.click(screen.getByRole("checkbox", { name: /Tem pausa no meio/ }));
    await type("spinbutton", "A pausa começa depois de (min)", "20");
    await type("spinbutton", "Duração da pausa (min)", "40");
    await click("Adicionar serviço");
    const pause = screen.getByRole("spinbutton", { name: "Duração da pausa (min)" });
    expect(pause).toHaveFocus();
    expect(pause).toBeInvalid();
    await userEvent.clear(pause);
    await userEvent.type(pause, "30");
    await click("Adicionar serviço");
    expect(stored("services")).toEqual([
      expect.objectContaining({ name: "Luzes", minutes: 60, returnDays: 60, gap: { after: 20, minutes: 30 } }),
    ]);
    expect(screen.getByText(/pausa de 30 min · voltar em 60 dias/)).toBeInTheDocument();
  });

  it("desmarcar a pausa e apagar o prazo tira os dois do serviço", async () => {
    seed("services", [color]);
    renderStudio(<ServicesScreen />);
    await userEvent.click(screen.getAllByRole("button", { name: /^Editar/ })[0]);
    await userEvent.click(screen.getByRole("checkbox", { name: /Tem pausa no meio/ }));
    await userEvent.clear(screen.getByRole("spinbutton", { name: "Voltar em (dias)" }));
    await click("Salvar serviço");
    expect(stored("services")).toEqual([{ id: "cor", name: "Coloração", minutes: 120, price: 180 }]);
  });

  it("a manicure não tem pausa, a não ser num serviço que já veio com ela", async () => {
    business("manicure");
    renderStudio(<ServicesScreen />);
    expect(screen.queryByRole("checkbox", { name: /Tem pausa/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: /^Editar/ })[0]);
    expect(screen.getByRole("checkbox", { name: /Tem pausa/ })).toBeChecked();
  });
});

describe("hora de voltar", () => {
  const past = { ...visit, date: "2026-11-27", status: "present" };

  it.each(["salon", "manicure", "barber"] as const)("avisa quem passou do prazo (%s)", async (type) => {
    business(type);
    seed("appointments", [past]);
    renderStudio(<StudentsScreen />);
    const section = within(screen.getByRole("region", { name: "Hora de voltar" }));
    expect(section.getByText("1 cliente passou do prazo do serviço, sem nada marcado.")).toBeInTheDocument();
    expect(section.getByText("42 dias desde o último atendimento (Coloração). O prazo é de 35 dias.")).toBeInTheDocument();
    expect(section.getByRole("link", { name: "Chamar no WhatsApp Renata Couto" })).toHaveAttribute("href", "https://wa.me/5511999990000");
    await click("Abrir ficha de Renata Couto");
    expect(screen.getByText(/42 dias desde o último atendimento/)).toBeInTheDocument();
  });

  it("com muita gente, mostra três e abre o resto", async () => {
    const people = ["a", "b", "c", "d"].map((id) => ({ ...renata, id, name: `Pessoa ${id}` }));
    seed("students", people);
    seed("appointments", people.map((p) => ({ ...past, id: p.id, studentId: p.id })));
    renderStudio(<StudentsScreen />);
    const section = within(screen.getByRole("region", { name: "Hora de voltar" }));
    expect(section.getAllByRole("listitem")).toHaveLength(3);
    await click("Ver todos (4)");
    expect(section.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Ver menos" })).toHaveFocus();
  });

  it("sem ninguém atrasado, o aviso não aparece", () => {
    seed("appointments", [visit]);
    renderStudio(<StudentsScreen />);
    expect(screen.queryByRole("region", { name: "Hora de voltar" })).not.toBeInTheDocument();
  });
});
