import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServiceAgendaScreen } from "@/components/service-agenda-screen";
import { ServicesScreen } from "@/components/services-screen";
import { StudentsScreen } from "@/components/students-screen";
import { renderStudio, resetStudio, seed, stored } from "@/components/studio-test-utils";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { createEmptyStudent } from "@/lib/students";

const corte = { id: "corte", name: "Corte", minutes: 40, price: 50 };
const barba = { id: "barba", name: "Barba", minutes: 30, price: 40 };
const caio = { id: "caio", name: "Caio", weekdays: [1, 2, 3, 4, 5], start: "09:00", end: "12:00", pause: null };
const igor = { ...createEmptyStudent("igor", "2026-01-01"), name: "Igor Prado", attention: "Máquina 1,5" };
const weekly = {
  id: "f", studentId: "igor", professionalId: "caio", serviceId: "corte", minutes: 40, weekday: 5, start: "10:40", since: "2027-01-01",
};

const click = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const radio = (name: string | RegExp) => userEvent.click(screen.getByRole("radio", { name }));

beforeEach(() => {
  resetStudio();
  vi.useFakeTimers({ toFake: ["Date"] });
  // sexta, 8 de janeiro de 2027, 10:00 em Brasília
  vi.setSystemTime(new Date("2027-01-08T13:00:00Z"));
  seed("settings", { ...DEFAULT_SETTINGS, businessType: "barber", agenda: "service" });
  seed("services", [corte, barba]);
  seed("professionals", [caio]);
  seed("students", [igor]);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("agenda por serviço", () => {
  it("sem serviço nem equipe, leva à aba Serviços", () => {
    seed("services", []);
    renderStudio(<ServiceAgendaScreen />);
    expect(screen.getByRole("link", { name: "Serviços" })).toHaveAttribute("href", "/app/servicos");
    expect(screen.queryByRole("button", { name: "Novo atendimento" })).not.toBeInTheDocument();
  });

  it("mostra o fixo e o tempo que sobra a partir de agora", () => {
    seed("standings", [weekly]);
    renderStudio(<ServiceAgendaScreen />);
    const column = within(screen.getByRole("region", { name: "Horários de Caio" }));
    expect(column.getByRole("button", { name: /10:40 às 11:20 Igor Prado Corte Toda sexta/ })).toBeInTheDocument();
    expect(column.getByText("1h20 livres")).toBeInTheDocument();
    expect(column.getAllByText("40 min livres")).toHaveLength(2);
    expect(column.getAllByText("Cabe corte ou barba")).toHaveLength(2);
  });

  it("marca um avulso no espaço tocado, e volta para a agenda", async () => {
    seed("standings", [weekly]);
    renderStudio(<ServiceAgendaScreen />);
    await click(/11:20 às 12:00\. Marcar com Caio/);
    expect(screen.getByRole("heading", { level: 1, name: "Novo atendimento" })).toHaveFocus();
    expect(screen.getByRole("radio", { name: /11:20 com Caio/ })).toBeChecked();
    await radio("Cliente avulso");
    await click("Marcar das 11:20 às 11:50 com Caio");
    const name = screen.getByRole("textbox");
    expect(name).toHaveFocus();
    expect(name).toBeInvalid();
    await userEvent.type(name, "Rui");
    await radio(/^Corte/);
    await click("Marcar das 11:20 às 12:00 com Caio");
    expect(stored("appointments")).toEqual([
      expect.objectContaining({ start: "11:20", minutes: 40, price: 50, guestName: "Rui", studentId: null, status: "scheduled" }),
    ]);
    expect(screen.getByRole("heading", { level: 2 })).toHaveFocus();
    expect(screen.getByText("Atendimento marcado.")).toBeInTheDocument();
  });

  it("cria o cliente fixo, que aparece na semana seguinte", async () => {
    renderStudio(<ServiceAgendaScreen />);
    await click("Novo atendimento");
    await radio(/^Corte/);
    await userEvent.click(screen.getByRole("checkbox", { name: /Repetir toda sexta/ }));
    await click("Marcar das 10:00 às 10:40 com Caio");
    expect(stored("appointments")).toEqual([]);
    expect(stored("standings")).toEqual([expect.objectContaining({ weekday: 5, start: "10:00", since: "2027-01-08" })]);
    await click("Próxima semana");
    expect(screen.getByRole("button", { name: /Igor Prado/ })).toBeInTheDocument();
  });

  it("diz quem ocupa o horário digitado", async () => {
    seed("standings", [weekly]);
    renderStudio(<ServiceAgendaScreen />);
    await click("Novo atendimento");
    await radio("Outro horário");
    const time = screen.getByLabelText("Hora");
    expect(time).toHaveValue("10:00");
    await userEvent.clear(time);
    await userEvent.type(time, "11:00");
    await click(/^Marcar das 11:00/);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Horário ocupado: Caio atende Igor Prado das 10:40 às 11:20 toda semana.",
    );
    expect(stored("appointments")).toEqual([]);
  });

  it("marca a presença, desmarca só o dia e marca de novo", async () => {
    seed("standings", [weekly]);
    renderStudio(<ServiceAgendaScreen />);
    await click(/Igor Prado/);
    expect(screen.getByText("Máquina 1,5")).toBeInTheDocument();
    await click("Presente");
    expect(screen.getByRole("button", { name: "Presente" })).toHaveAttribute("aria-pressed", "true");
    expect(stored("appointments")).toEqual([expect.objectContaining({ id: "f:2027-01-08", status: "present" })]);
    await click("Desmarcar só neste dia");
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Desmarcar só neste dia" })).toHaveFocus();
    await click("Desmarcar só neste dia");
    await click("Confirmar e desmarcar");
    expect(stored("appointments")[0].status).toBe("cancelled");
    expect(stored("standings")).toHaveLength(1);
    await click("Marcar de novo Igor Prado");
    expect(stored("appointments")).toEqual([]);
    expect(screen.getByRole("button", { name: /10:40 às 11:20 Igor Prado/ })).toBeInTheDocument();
  });

  it("marcar de novo traz a pessoa de volta mesmo com o horário fixo já encerrado", async () => {
    seed("appointments", [
      {
        id: "f:2027-01-08", date: "2027-01-08", start: "10:40", minutes: 40, professionalId: "caio", serviceId: "corte",
        serviceName: "Corte", price: 50, studentId: "igor", guestName: null, status: "cancelled", standingId: "f",
      },
    ]);
    renderStudio(<ServiceAgendaScreen />);
    await click("Marcar de novo Igor Prado");
    expect(stored("appointments")).toEqual([expect.objectContaining({ id: "f:2027-01-08", status: "scheduled" })]);
    expect(screen.getByRole("button", { name: /10:40 às 11:20 Igor Prado/ })).toBeInTheDocument();
  });

  it("encerra o horário fixo", async () => {
    seed("standings", [weekly]);
    renderStudio(<ServiceAgendaScreen />);
    await click(/Igor Prado/);
    await click("Encerrar horário fixo");
    await click("Confirmar e encerrar");
    expect(stored("standings")).toEqual([]);
    expect(screen.queryByRole("button", { name: /Igor Prado/ })).not.toBeInTheDocument();
  });

  it("dia bloqueado: sem fixo e sem botão de marcar", () => {
    seed("standings", [weekly]);
    seed("blockedPeriods", [{ id: "b", startDate: "2027-01-08", endDate: "2027-01-08", reason: "Folga" }]);
    renderStudio(<ServiceAgendaScreen />);
    expect(screen.getByText(/Dia bloqueado: Folga/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Novo atendimento|Igor|Marcar com/ })).not.toBeInTheDocument();
  });

  it("sem violações de acessibilidade na agenda, na marcação e no atendimento", async () => {
    seed("standings", [weekly]);
    const { container } = renderStudio(<ServiceAgendaScreen />);
    const violations = async () =>
      (await axe.run(container, { rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);
    expect(await violations()).toEqual([]);
    await click("Novo atendimento");
    expect(await violations()).toEqual([]);
    await click("Voltar");
    await click(/Igor Prado/);
    expect(await violations()).toEqual([]);
  });
});

describe("resto do app na agenda por serviço", () => {
  it("não exclui o serviço nem o profissional de um cliente fixo, e diz em que ficha encerrar", async () => {
    seed("students", [{ ...igor, active: false }]);
    seed("standings", [weekly]);
    renderStudio(<ServicesScreen />);
    for (const name of ["Excluir serviço Corte", "Excluir profissional Caio"]) {
      await click(name);
      await click("Confirmar exclusão");
      expect(screen.getByRole("button", { name })).toHaveFocus();
    }
    expect(
      screen.getByText("Este serviço está em 1 horário fixo. Encerre na ficha de Igor Prado (inativo) antes de excluir."),
    ).toBeInTheDocument();
    expect(screen.getByText(/Este profissional ainda tem.*na ficha de Igor Prado \(inativo\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Desmarque/)).toBeNull();
    expect(stored("services")).toHaveLength(2);
    expect(stored("professionals")).toHaveLength(1);
  });

  it("os dias fechados e o fuso ficam em Serviços, sem falar em vagas nem reposição", () => {
    renderStudio(<ServicesScreen />);
    expect(screen.getByRole("heading", { name: "Datas bloqueadas" })).toBeInTheDocument();
    expect(screen.getByLabelText("Fuso horário")).toBeInTheDocument();
    expect(screen.queryByText(/reposição|por horário/)).not.toBeInTheDocument();
  });

  it("a lista e a ficha mostram o horário fixo", async () => {
    seed("standings", [weekly]);
    renderStudio(<StudentsScreen />);
    expect(screen.getByText("Toda sexta às 10:40 com Caio, corte")).toBeInTheDocument();
    await click(/^Igor Prado/);
    const fixed = within(screen.getByRole("group", { name: "Horários fixos" }));
    expect(fixed.getAllByText("Toda sexta às 10:40 com Caio, corte")[0]).toBeVisible();
    expect(fixed.queryByText(/reposição/)).not.toBeInTheDocument();
  });

  it("encerra o horário fixo pela ficha, também de quem está inativo", async () => {
    seed("students", [{ ...igor, active: false, pauses: [{ from: "2027-01-02", to: null }] }]);
    seed("standings", [weekly]);
    renderStudio(<StudentsScreen />);
    await click(/^Igor Prado/);
    await click(/^Encerrar horário fixo/);
    expect(screen.getByRole("button", { name: "Confirmar e encerrar" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /^Encerrar horário fixo/ })).toHaveFocus();
    await click(/^Encerrar horário fixo/);
    await click("Confirmar e encerrar");
    expect(stored("standings")).toEqual([]);
    expect(screen.getByRole("group", { name: "Horários fixos" })).toHaveFocus();
    expect(screen.getAllByRole("status").map((s) => s.textContent)).toContain("Horário fixo de Igor Prado encerrado.");
  });

  it("excluir a ficha leva junto o horário fixo e os atendimentos", async () => {
    seed("standings", [weekly]);
    renderStudio(<StudentsScreen />);
    await click(/^Igor Prado/);
    await click("Excluir cliente");
    await click("Confirmar exclusão");
    expect(stored("standings")).toEqual([]);
  });
});
