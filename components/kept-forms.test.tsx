import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState, type ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlansScreen } from "@/components/plans-screen";
import { ServiceAgendaScreen } from "@/components/service-agenda-screen";
import { ServicesScreen } from "@/components/services-screen";
import { StudentsScreen } from "@/components/students-screen";
import { StudioProvider } from "@/components/studio-provider";
import { renderStudio, resetStudio, seed, stored } from "@/components/studio-test-utils";
import { useStudio } from "@/hooks/use-studio";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { createEmptyStudent } from "@/lib/students";
import type { StudioState } from "@/lib/studio-changes";
import { RELOAD_EVERY_MS } from "@/lib/studio-store";

const ana = { ...createEmptyStudent("a", "2026-01-01"), name: "Ana" };
const corte = { id: "corte", name: "Corte", minutes: 40, price: 50 };
const caio = { id: "caio", name: "Caio", weekdays: [1, 2, 3, 4, 5], start: "09:00", end: "12:00", pause: null };
const bia = { ...caio, id: "bia", name: "Bia" };
const plan = { id: "p", name: "2x por semana", weeklyClasses: 2, amount: 200 };

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const radio = (name: string | RegExp) => fireEvent.click(screen.getByRole("radio", { name }));
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const asksToStay = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

/** O Next guarda poucas telas visitadas: a que passa do limite é desmontada, e não só escondida. */
const renderEvictable = (Screen: ComponentType) => {
  const Tabs = () => {
    const [away, setAway] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setAway(!away)}>
          Trocar de aba
        </button>
        {away ? null : <Screen />}
      </>
    );
  };
  renderStudio(<Tabs />);
  /** Sai da tela até ela ser descartada, e volta. */
  return () => {
    click("Trocar de aba");
    expect(screen.queryByRole("main")).toBeNull();
    const held = asksToStay();
    click("Trocar de aba");
    return held;
  };
};

beforeEach(() => {
  resetStudio();
  vi.useFakeTimers({ toFake: ["Date"] });
  // sexta, 10:00 em Brasília
  vi.setSystemTime(new Date("2027-01-08T13:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("o que foi digitado continua depois de a tela ser descartada", () => {
  it("ficha e nota de evolução, só na memória, até sair sem salvar", () => {
    seed("students", [ana]);
    const leaveAndReturn = renderEvictable(StudentsScreen);
    click(/^Ana/);
    type("Objetivos", "Postura");
    type(/^Evolução|nota/i, "Sentiu melhora");
    expect(leaveAndReturn()).toBe(true);
    expect(screen.getByLabelText("Objetivos")).toHaveValue("Postura");
    expect(screen.getByDisplayValue("Sentiu melhora")).toBeInTheDocument();
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);

    click("Voltar");
    click("Sair sem salvar");
    expect(asksToStay()).toBe(false);
    expect(leaveAndReturn()).toBe(false);
    click(/^Ana/);
    expect(screen.getByLabelText("Objetivos")).toHaveValue("");
    expect(screen.queryByDisplayValue("Sentiu melhora")).toBeNull();
  });

  it("ficha nova, que some da memória ao salvar", () => {
    const leaveAndReturn = renderEvictable(StudentsScreen);
    click("Novo aluno");
    type("Nome", "Marina");
    leaveAndReturn();
    expect(screen.getByLabelText("Nome")).toHaveValue("Marina");
    click("Salvar aluno");
    expect(stored("students")).toEqual([expect.objectContaining({ name: "Marina" })]);
    leaveAndReturn();
    click("Novo aluno");
    expect(screen.getByLabelText("Nome")).toHaveValue("");
  });

  it("plano novo e plano em edição", () => {
    seed("plans", [plan]);
    const leaveAndReturn = renderEvictable(PlansScreen);
    type("Nome", "3x por semana");
    leaveAndReturn();
    expect(screen.getByLabelText("Nome")).toHaveValue("3x por semana");
    click(/^Editar/);
    type(/^Mensalidade/, "250");
    leaveAndReturn();
    click("Salvar plano");
    expect(stored("plans")).toEqual([{ ...plan, amount: 250 }]);
    leaveAndReturn();
    expect(screen.getByLabelText("Nome")).toHaveValue("");
  });

  it("serviço, equipe, datas bloqueadas e fuso", () => {
    seed("settings", { ...DEFAULT_SETTINGS, businessType: "barber", agenda: "service" });
    seed("services", [corte]);
    seed("professionals", [caio]);
    const leaveAndReturn = renderEvictable(ServicesScreen);
    click("Editar serviço Corte");
    type("Preço (R$)", "65");
    click("Editar profissional Caio");
    type("Comissão (%)", "40");
    type("De", "2027-02-01");
    type(/fuso/i, "America/Manaus");
    leaveAndReturn();
    expect(screen.getByLabelText("De")).toHaveValue("2027-02-01");
    expect(screen.getByLabelText(/fuso/i)).toHaveValue("America/Manaus");
    click("Salvar serviço");
    click("Salvar profissional");
    expect(stored("services")[0].price).toBe(65);
    expect(stored("professionals")[0].commission).toBe(40);
  });

  it("atendimento: o dia, quem vem e o lugar", () => {
    seed("settings", { ...DEFAULT_SETTINGS, businessType: "barber", agenda: "service" });
    seed("services", [corte]);
    seed("professionals", [bia, caio]);
    // segunda; o atendimento é na sexta
    vi.setSystemTime(new Date("2027-01-04T13:00:00Z"));
    const leaveAndReturn = renderEvictable(ServiceAgendaScreen);
    click(/sexta/i);
    click("Novo atendimento");
    type(/nome/i, "Rui");
    radio(/09:00 com Caio/);
    leaveAndReturn();
    click("Marcar das 09:00 às 09:40 com Caio");
    expect(stored("appointments")).toEqual([
      expect.objectContaining({ date: "2027-01-08", guestName: "Rui", professionalId: "caio", start: "09:00" }),
    ]);
    // o próximo começa vazio
    click("Novo atendimento");
    expect(screen.getByLabelText(/nome/i)).toHaveValue("");
  });
});

describe("releitura do que outros aparelhos gravaram", () => {
  it("volta quando o atendimento aberto some da agenda", async () => {
    const state: StudioState = {
      settings: { ...DEFAULT_SETTINGS, businessType: "barber", agenda: "service" },
      plans: [], slots: [], students: [ana], bookings: [], blockedPeriods: [], payments: [], services: [corte],
      professionals: [{ ...caio, weekdays: [5] }], appointments: [], queue: [],
      standings: [
        { id: "f", studentId: "a", professionalId: "caio", serviceId: "corte", minutes: 40, weekday: 5, start: "10:40", since: "2027-01-01" },
      ],
    };
    const load = vi.fn(async () => null);
    const End = () => {
      const { endStanding } = useStudio();
      return (
        <button type="button" onClick={() => endStanding("f")}>
          Encerrar em outra tela
        </button>
      );
    };
    render(
      <StudioProvider initialData={state} account={{ id: "u", name: "U", email: "u@exemplo.test" }} save={async () => "saved"} load={load}>
        <End />
        <ServiceAgendaScreen />
      </StudioProvider>,
    );
    const comeBack = async () => {
      vi.setSystemTime(Date.now() + RELOAD_EVERY_MS);
      await act(async () => void window.dispatchEvent(new Event("focus")));
    };
    click(/10:40 às 11:20 Ana/);
    await comeBack();
    expect(load).not.toHaveBeenCalled();
    await act(async () => click("Encerrar em outra tela"));
    await comeBack();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
