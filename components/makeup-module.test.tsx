import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgendaScreen } from "@/components/agenda-screen";
import { StudentsScreen } from "@/components/students-screen";
import { renderStudio, resetStudio, seed, stored } from "@/components/studio-test-utils";
import { BUSINESSES } from "@/lib/business";
import { createEmptyStudent } from "@/lib/students";

/** Hoje todos os ramos têm reposição: o teste desliga o módulo no pilates. */
const { modules } = BUSINESSES.pilates;

describe("módulo de reposição", () => {
  beforeEach(() => {
    resetStudio();
    vi.useFakeTimers({ toFake: ["Date"] });
    // Segunda-feira, 9 de novembro de 2026.
    vi.setSystemTime(new Date(2026, 10, 9, 10, 0));
    seed("slots", [
      { id: "s1", weekday: 1, startTime: "08:00" },
      { id: "s2", weekday: 1, startTime: "11:00" },
    ]);
    seed("students", [{ ...createEmptyStudent("p1", "2026-01-01"), name: "Ana", slotIds: ["s1"] }]);
    // desmarcou a aula das 08:00: tem um crédito
    seed("bookings", [
      { id: "b1", slotId: "s1", date: "2026-11-09", kind: "regular", status: "cancelled", studentId: "p1", guestName: null },
    ]);
  });
  afterEach(() => {
    BUSINESSES.pilates.modules = modules;
    vi.useRealTimers();
  });

  const turnOff = () => {
    BUSINESSES.pilates.modules = modules.filter((module) => module !== "makeup");
  };
  const openLastSession = () => userEvent.click(screen.getAllByRole("button", { name: /^Encaixar aluno/ }).at(-1)!);

  it("ligado: mostra o crédito na lista e na ficha, e a escolha no encaixe", async () => {
    const { unmount } = renderStudio(<StudentsScreen />);
    expect(screen.getByText("1 reposição")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Ana"));
    expect(screen.getByText(/Créditos de reposição/)).toBeInTheDocument();
    unmount();
    renderStudio(<AgendaScreen />);
    await openLastSession();
    expect(screen.getByRole("radio", { name: "Reposição" })).toHaveFocus();
  });

  it("desligado: o crédito some da lista e da ficha", async () => {
    turnOff();
    renderStudio(<StudentsScreen />);
    expect(screen.queryByText("1 reposição")).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("Ana"));
    expect(screen.getByRole("group", { name: "Horários fixos" })).toBeInTheDocument();
    expect(screen.queryByText(/Créditos de reposição/)).not.toBeInTheDocument();
  });

  it("desligado: o encaixe abre direto no nome de quem vem avulso", async () => {
    turnOff();
    renderStudio(<AgendaScreen />);
    await openLastSession();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    const name = screen.getByRole("textbox", { name: /Nome de quem vai fazer a aula/ });
    expect(name).toHaveFocus();
    await userEvent.type(name, "Rui");
    await userEvent.click(screen.getByRole("button", { name: "Encaixar" }));
    expect(stored("bookings")).toContainEqual(expect.objectContaining({ kind: "trial", guestName: "Rui", slotId: "s2" }));
  });
});
