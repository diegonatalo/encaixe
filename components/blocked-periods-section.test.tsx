import { screen } from "@testing-library/react";
import { renderStudio, resetStudio, seed, stored } from "@/components/studio-test-utils";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { BlockedPeriodsSection } from "@/components/blocked-periods-section";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { creditBalance } from "@/lib/credits";
import { createEmptyStudent } from "@/lib/students";
import type { BlockedPeriod } from "@/types/pilates";

const saved = (): BlockedPeriod[] =>
  stored("blockedPeriods");

describe("BlockedPeriodsSection", () => {
  beforeEach(() => resetStudio());

  it("mostra o estado vazio", () => {
    renderStudio(<BlockedPeriodsSection />);
    expect(screen.getByText("Nenhuma data bloqueada.")).toBeInTheDocument();
  });

  it("bloqueia um intervalo com motivo", async () => {
    const user = userEvent.setup();
    renderStudio(<BlockedPeriodsSection />);
    await user.type(screen.getByLabelText("De"), "2026-12-24");
    await user.type(screen.getByLabelText(/Até/), "2026-12-26");
    await user.type(screen.getByLabelText("Motivo"), "Natal");
    await user.click(screen.getByRole("button", { name: "Bloquear datas" }));

    expect(screen.getByText("24/12/2026 a 26/12/2026")).toBeInTheDocument();
    expect(screen.getByText("Natal")).toBeInTheDocument();
    expect(saved()[0]).toMatchObject({
      startDate: "2026-12-24",
      endDate: "2026-12-26",
      reason: "Natal",
    });
  });

  it("sem data final bloqueia só um dia, com motivo padrão", async () => {
    const user = userEvent.setup();
    renderStudio(<BlockedPeriodsSection />);
    await user.type(screen.getByLabelText("De"), "2026-11-20");
    await user.click(screen.getByRole("button", { name: "Bloquear datas" }));

    expect(screen.getByText("20/11/2026")).toBeInTheDocument();
    expect(saved()[0]).toMatchObject({ endDate: "2026-11-20", reason: "" });
  });

  it("recusa sem data inicial e fim antes do início", async () => {
    const user = userEvent.setup();
    renderStudio(<BlockedPeriodsSection />);
    await user.click(screen.getByRole("button", { name: "Bloquear datas" }));
    // o erro fica junto do campo, ligado a ele, e o foco vai até ele
    expect(screen.getByLabelText("De")).toBeInvalid();
    expect(screen.getByLabelText("De")).toHaveAccessibleDescription(/data inicial/);
    expect(screen.getByLabelText("De")).toHaveFocus();

    await user.type(screen.getByLabelText("De"), "2026-11-20");
    await user.type(screen.getByLabelText(/Até/), "2026-11-10");
    await user.click(screen.getByRole("button", { name: "Bloquear datas" }));
    // o erro fica junto do campo, ligado a ele, e o foco vai até ele
    expect(screen.getByLabelText(/Até/)).toBeInvalid();
    expect(screen.getByLabelText(/Até/)).toHaveAccessibleDescription(/antes/);
    expect(screen.getByLabelText(/Até/)).toHaveFocus();
    expect(saved()).toEqual([]);
  });

  it("cancela a reposição marcada no período, devolve o crédito e diz de quem era", async () => {
    const entry = { slotId: "s1", studentId: "a", guestName: null };
    const cancelled = { ...entry, id: "ca", date: "2999-01-07", kind: "regular", status: "cancelled" };
    const makeup = { ...entry, id: "mk", date: "2999-01-14", kind: "makeup", status: "scheduled" };
    seed("students", [{ ...createEmptyStudent("a", "2026-01-01"), name: "Ana" }]);
    seed("bookings", [cancelled, makeup]);
    const user = userEvent.setup();
    renderStudio(<BlockedPeriodsSection />);
    expect(creditBalance("a", stored("bookings"))).toBe(0);

    await user.type(screen.getByLabelText("De"), "2999-01-14");
    await user.click(screen.getByRole("button", { name: "Bloquear datas" }));

    expect(creditBalance("a", stored("bookings"))).toBe(1);
    expect(stored("bookings")).toEqual([cancelled]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Datas bloqueadas. Reposição cancelada, com o crédito de volta: Ana em 14/01/2999.",
    );
  });

  it("bloquear depois de desmarcar tira o crédito, como bloquear antes", async () => {
    seed("students", [{ ...createEmptyStudent("a", "2026-01-01"), name: "Ana" }]);
    seed("bookings", [
      { id: "ca", slotId: "s1", studentId: "a", guestName: null, date: "2999-01-07", kind: "regular", status: "cancelled" },
    ]);
    const user = userEvent.setup();
    renderStudio(<BlockedPeriodsSection />);
    expect(creditBalance("a", stored("bookings"))).toBe(1);
    await user.type(screen.getByLabelText("De"), "2999-01-07");
    await user.click(screen.getByRole("button", { name: "Bloquear datas" }));
    expect(creditBalance("a", stored("bookings"))).toBe(0);
  });

  it("avisa das visitas avulsas do período, que o bloqueio só esconde", async () => {
    const trial = { id: "t1", slotId: "s1", studentId: null, guestName: "Rita", date: "2999-01-07", kind: "trial", status: "scheduled" };
    const other = { ...trial, id: "t2", guestName: "Fora do período", date: "2999-01-14" };
    seed("bookings", [trial, other]);
    const user = userEvent.setup();
    renderStudio(<BlockedPeriodsSection />);
    await user.type(screen.getByLabelText("De"), "2999-01-07");
    await user.click(screen.getByRole("button", { name: "Bloquear datas" }));
    expect(screen.getByRole("status")).toHaveTextContent("Datas bloqueadas. Aula experimental a remarcar: Rita em 07/01/2999.");
    expect(stored("bookings")).toEqual([trial, other]);
  });

  it("remove um bloqueio", async () => {
    seed("blockedPeriods", [
        { id: "p1", startDate: "2026-11-20", endDate: "2026-11-20", reason: "Feriado" },
      ]);
    const user = userEvent.setup();
    renderStudio(<BlockedPeriodsSection />);
    await user.click(screen.getByRole("button", { name: /Remover/ }));

    expect(screen.getByText("Nenhuma data bloqueada.")).toBeInTheDocument();
    expect(saved()).toEqual([]);
  });

  it.each([
    ["pilates", "aulas"],
    ["personal", "treinos"],
    ["tutor", "aulas"],
    ["psychology", "sessões"],
    ["barber", "atendimentos"],
  ])("explica o bloqueio sem artigo, que erraria o gênero (%s)", (businessType, sessions) => {
    // "aula" e "sessão" são femininas; "treino" e "atendimento", masculinas.
    seed("settings", { ...DEFAULT_SETTINGS, businessType });
    renderStudio(<BlockedPeriodsSection />);
    expect(
      screen.getByText(
        `Feriados e férias. Nesses dias não há ${sessions}, e ninguém ganha crédito de reposição. Uma reposição já marcada é cancelada, e o crédito volta. Quem já tinha desmarcado nesses dias perde o crédito, se ainda não usou.`,
      ),
    ).toBeInTheDocument();
  });
});
