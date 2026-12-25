import { screen, within } from "@testing-library/react";
import { renderStudio, resetStudio, seed, stored, type StudioKey } from "@/components/studio-test-utils";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgendaScreen } from "@/components/agenda-screen";
import { createEmptyStudent } from "@/lib/students";
import type { BlockedPeriod, Booking, ClassSlot, Student } from "@/types/pilates";

// Segunda-feira, 9 de novembro de 2026.
const TODAY = "2026-11-09";

const slot: ClassSlot = { id: "s1", weekday: 1, startTime: "08:00" };

const person = (id: string, name: string, overrides: Partial<Student> = {}): Student => ({
  ...createEmptyStudent(id, "2026-01-01"),
  name,
  slotIds: ["s1"],
  ...overrides,
});

const seedStudio = (data: {
  slots?: ClassSlot[];
  students?: Student[];
  bookings?: Booking[];
  blocked?: BlockedPeriod[];
}) => {
  const set = (key: StudioKey, value: unknown) =>
    seed(key, value);
  set("slots", data.slots ?? []);
  set("students", data.students ?? []);
  set("bookings", data.bookings ?? []);
  set("blockedPeriods", data.blocked ?? []);
};

describe("AgendaScreen", () => {
  beforeEach(() => {
    resetStudio();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 9, 10, 0));
  });
  afterEach(() => vi.useRealTimers());

  it("orienta a cadastrar horários quando não há nenhum", () => {
    renderStudio(<AgendaScreen />);
    expect(screen.getByRole("link", { name: "Horários" })).toBeInTheDocument();
  });

  it("mostra as sessões de hoje com alunos e vagas livres", () => {
    seedStudio({ slots: [slot], students: [person("a", "Ana"), person("b", "Bia")] });
    renderStudio(<AgendaScreen />);

    expect(screen.getByRole("heading", { name: /Segunda, 09\/11\/2026 \(hoje\)/ })).toBeInTheDocument();
    expect(screen.getByText("08:00 às 09:00")).toBeInTheDocument();
    expect(screen.getByText(/2\/3 ocupadas · 1 vaga livre/)).toBeInTheDocument();
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("Bia")).toBeInTheDocument();
  });

  it("destaca o ponto de atenção do aluno", () => {
    seedStudio({
      slots: [slot],
      students: [person("a", "Ana", { attention: "Evitar rotação de coluna" })],
    });
    renderStudio(<AgendaScreen />);
    expect(screen.getByText(/Evitar rotação de coluna/)).toBeInTheDocument();
  });

  it("não desfaz o \"Desmarcou\" quando a vaga já foi ocupada, e explica", async () => {
    const cancelled: Booking = {
      id: "ca", slotId: "s1", date: TODAY, kind: "regular", status: "cancelled", studentId: "a", guestName: null,
    };
    const makeup: Booking = {
      id: "mc", slotId: "s1", date: TODAY, kind: "makeup", status: "scheduled", studentId: "c", guestName: null,
    };
    seed("settings", { ...stored("settings"), capacity: 2 });
    seedStudio({
      slots: [slot],
      students: [person("a", "Ana"), person("b", "Bia"), person("c", "Caio", { slotIds: [] })],
      bookings: [cancelled, makeup],
    });
    const user = userEvent.setup();
    renderStudio(<AgendaScreen />);

    await user.click(screen.getByRole("button", { name: "Desmarcou — Ana" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Não há vaga para Ana voltar/);
    expect(stored("bookings")).toEqual([cancelled, makeup]);

    await user.click(screen.getByRole("button", { name: "Presente — Ana" }));
    expect(stored("bookings")).toEqual([cancelled, makeup]);
  });

  it("não desfaz o \"Desmarcou\" quando o crédito já foi usado numa reposição", async () => {
    const cancelled: Booking = {
      id: "ca", slotId: "s1", date: TODAY, kind: "regular", status: "cancelled", studentId: "a", guestName: null,
    };
    const own: Booking = {
      id: "ma", slotId: "s1", date: "2026-11-16", kind: "makeup", status: "scheduled", studentId: "a", guestName: null,
    };
    seedStudio({ slots: [slot], students: [person("a", "Ana")], bookings: [cancelled, own] });
    const user = userEvent.setup();
    renderStudio(<AgendaScreen />);

    await user.click(screen.getByRole("button", { name: "Faltou — Ana" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Ana já usou numa reposição o crédito/);
    expect(stored("bookings")).toEqual([cancelled, own]);
  });

  it("marca presença, alterna para falta e volta ao padrão, persistindo", async () => {
    seedStudio({ slots: [slot], students: [person("a", "Ana")] });
    const user = userEvent.setup();
    renderStudio(<AgendaScreen />);

    const present = screen.getByRole("button", { name: /Presente/ });
    const absent = screen.getByRole("button", { name: /Faltou/ });
    expect(present).toHaveAttribute("aria-pressed", "false");

    await user.click(present);
    expect(present).toHaveAttribute("aria-pressed", "true");
    let saved: Booking[] = stored("bookings");
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ date: TODAY, slotId: "s1", studentId: "a", status: "present" });

    await user.click(absent);
    expect(absent).toHaveAttribute("aria-pressed", "true");
    expect(present).toHaveAttribute("aria-pressed", "false");

    await user.click(absent);
    expect(absent).toHaveAttribute("aria-pressed", "false");
    saved = stored("bookings");
    expect(saved).toEqual([]);
  });

  it("mostra a presença já registrada naquela data", () => {
    seedStudio({
      slots: [slot],
      students: [person("a", "Ana")],
      bookings: [
        {
          id: "b1",
          slotId: "s1",
          date: TODAY,
          kind: "regular",
          status: "absent",
          studentId: "a",
          guestName: null,
        },
      ],
    });
    renderStudio(<AgendaScreen />);
    expect(screen.getByRole("button", { name: /Faltou/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("mostra dia bloqueado sem alunos nem botões de presença", () => {
    seedStudio({
      slots: [slot],
      students: [person("a", "Ana")],
      blocked: [{ id: "p1", startDate: TODAY, endDate: TODAY, reason: "Feriado" }],
    });
    renderStudio(<AgendaScreen />);

    expect(screen.getByText("Sem aula: Feriado")).toBeInTheDocument();
    expect(screen.queryByText("Ana")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Presente/ })).not.toBeInTheDocument();
  });

  it("navega entre os dias da semana e volta para hoje", async () => {
    seedStudio({
      slots: [slot, { id: "s2", weekday: 3, startTime: "18:00" }],
      students: [person("a", "Ana")],
    });
    const user = userEvent.setup();
    renderStudio(<AgendaScreen />);

    await user.click(screen.getByRole("button", { name: /Quarta, 11\/11, 1 aula/ }));
    expect(screen.getByText("18:00 às 19:00")).toBeInTheDocument();
    expect(screen.queryByText("08:00 às 09:00")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ir para hoje" }));
    expect(screen.getByText("08:00 às 09:00")).toBeInTheDocument();
  });

  it("avança para a próxima semana", async () => {
    seedStudio({ slots: [slot], students: [person("a", "Ana")] });
    const user = userEvent.setup();
    renderStudio(<AgendaScreen />);

    await user.click(screen.getByRole("button", { name: "Próxima semana" }));
    expect(screen.getByRole("heading", { name: /Segunda, 16\/11\/2026/ })).toBeInTheDocument();
    const strip = screen.getAllByRole("list")[0];
    expect(within(strip).getAllByRole("button")).toHaveLength(7);
  });

  it("numa semana passada, diz que só a presença marcada fica no histórico", async () => {
    seedStudio({ slots: [slot], students: [person("a", "Ana")] });
    const user = userEvent.setup();
    renderStudio(<AgendaScreen />);

    const note = /Só a presença marcada fica no histórico/;
    expect(screen.queryByText(note)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Semana anterior" }));
    expect(screen.getByText(note)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ir para hoje" }));
    expect(screen.queryByText(note)).not.toBeInTheDocument();
  });

  it("desmarcar libera a vaga da sessão", async () => {
    seedStudio({
      slots: [slot],
      students: [person("a", "Ana"), person("b", "Bia"), person("c", "Carla")],
    });
    const user = userEvent.setup();
    renderStudio(<AgendaScreen />);
    expect(screen.getByText(/3\/3 ocupadas · lotada/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Encaixar aluno/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Desmarcou — Ana/ }));

    expect(screen.getByText(/2\/3 ocupadas · 1 vaga livre/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Encaixar aluno/ })).toBeInTheDocument();
    const saved: Booking[] = stored("bookings");
    expect(saved[0]).toMatchObject({ studentId: "a", status: "cancelled", kind: "regular" });
  });

  it("remove a presença fixa de quem já foi excluído", async () => {
    const orphan: Booking = {
      id: "or", slotId: "s1", date: TODAY, kind: "regular", status: "present", studentId: "gone", guestName: null,
    };
    seedStudio({ slots: [slot], students: [person("a", "Ana")], bookings: [orphan] });
    const user = userEvent.setup();
    renderStudio(<AgendaScreen />);

    expect(screen.getByText(/2\/3 ocupadas/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Remover da sessão — .* excluído/ }));

    expect(screen.getByText(/1\/3 ocupadas/)).toBeInTheDocument();
    expect(stored("bookings")).toEqual([]);
    expect(screen.queryByRole("button", { name: /Remover da sessão — Ana/ })).not.toBeInTheDocument();
  });

  describe("reposição", () => {
    const earlier: Booking = {
      id: "old",
      slotId: "s1",
      date: "2026-11-02",
      kind: "regular",
      status: "cancelled",
      studentId: "b",
      guestName: null,
    };
    const setup = () =>
      seedStudio({
        slots: [slot],
        students: [person("a", "Ana"), person("b", "Bia", { slotIds: [] })],
        bookings: [earlier],
      });

    it("encaixa um aluno com crédito e consome o saldo", async () => {
      setup();
      const user = userEvent.setup();
      renderStudio(<AgendaScreen />);

      await user.click(screen.getByRole("button", { name: /Encaixar aluno/ }));
      expect(screen.getByRole("option", { name: "Bia (1 crédito)" })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Encaixar" }));

      expect(screen.getByText("Bia")).toBeInTheDocument();
      expect(screen.getByText("Reposição")).toBeInTheDocument();
      expect(screen.getByText(/2\/3 ocupadas/)).toBeInTheDocument();
      const saved: Booking[] = stored("bookings");
      expect(saved.find((b) => b.kind === "makeup")).toMatchObject({
        studentId: "b",
        date: TODAY,
        status: "scheduled",
      });

      await user.click(screen.getByRole("button", { name: /Encaixar aluno/ }));
      expect(screen.getByText("Nenhum aluno com crédito de reposição.")).toBeInTheDocument();
    });

    it("cancelar a reposição devolve o crédito", async () => {
      setup();
      const user = userEvent.setup();
      renderStudio(<AgendaScreen />);
      await user.click(screen.getByRole("button", { name: /Encaixar aluno/ }));
      await user.click(screen.getByRole("button", { name: "Encaixar" }));

      await user.click(screen.getByRole("button", { name: /Cancelar reposição — Bia/ }));
      expect(screen.queryByText("Reposição")).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: /Encaixar aluno/ }));
      expect(screen.getByRole("option", { name: "Bia (1 crédito)" })).toBeInTheDocument();
    });

    it("avisa quando ninguém tem crédito", async () => {
      seedStudio({ slots: [slot], students: [person("a", "Ana")] });
      const user = userEvent.setup();
      renderStudio(<AgendaScreen />);
      await user.click(screen.getByRole("button", { name: /Encaixar aluno/ }));

      expect(screen.getByText("Nenhum aluno com crédito de reposição.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Encaixar" })).toBeDisabled();
    });
  });

  describe("aula experimental", () => {
    it("encaixa quem não tem cadastro e permite marcar presença", async () => {
      seedStudio({ slots: [slot], students: [person("a", "Ana")] });
      const user = userEvent.setup();
      renderStudio(<AgendaScreen />);

      await user.click(screen.getByRole("button", { name: /Encaixar aluno/ }));
      await user.click(screen.getByRole("radio", { name: "Aula experimental" }));
      await user.type(screen.getByLabelText("Nome de quem vai fazer a aula"), "Visitante");
      await user.click(screen.getByRole("button", { name: "Encaixar" }));

      expect(screen.getByText("Visitante")).toBeInTheDocument();
      expect(screen.getByText("Experimental")).toBeInTheDocument();
      expect(screen.getByText(/2\/3 ocupadas/)).toBeInTheDocument();

      const present = screen.getByRole("button", { name: /Presente — Visitante/ });
      await user.click(present);
      expect(present).toHaveAttribute("aria-pressed", "true");
      const saved: Booking[] = stored("bookings");
      expect(saved[0]).toMatchObject({ kind: "trial", guestName: "Visitante", status: "present" });
    });

    it("exige o nome e permite remover", async () => {
      seedStudio({ slots: [slot], students: [] });
      const user = userEvent.setup();
      renderStudio(<AgendaScreen />);

      await user.click(screen.getByRole("button", { name: /Encaixar aluno/ }));
      await user.click(screen.getByRole("radio", { name: "Aula experimental" }));
      await user.click(screen.getByRole("button", { name: "Encaixar" }));
      // o erro fica junto do campo, ligado a ele, e o foco vai até ele
      expect(screen.getByLabelText("Nome de quem vai fazer a aula")).toBeInvalid();
      expect(screen.getByLabelText("Nome de quem vai fazer a aula")).toHaveAccessibleDescription(/nome/);
      expect(screen.getByLabelText("Nome de quem vai fazer a aula")).toHaveFocus();

      await user.type(screen.getByLabelText("Nome de quem vai fazer a aula"), "Visitante");
      await user.click(screen.getByRole("button", { name: "Encaixar" }));
      await user.click(screen.getByRole("button", { name: /Remover aula experimental/ }));
      expect(screen.queryByText("Visitante")).not.toBeInTheDocument();
    });
  });

  describe("foco (teclado e leitor de tela)", () => {
    it("abrir leva o foco à opção marcada; Esc fecha e devolve o foco a Encaixar", async () => {
      seedStudio({ slots: [slot], students: [] });
      const user = userEvent.setup();
      renderStudio(<AgendaScreen />);

      await user.click(screen.getByRole("button", { name: /Encaixar aluno/ }));
      expect(screen.getByRole("radio", { name: "Reposição" })).toHaveFocus();
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("radio")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Encaixar aluno/ })).toHaveFocus();
    });

    it("encaixar e remover não deixam o foco no body", async () => {
      seedStudio({ slots: [slot], students: [] });
      const user = userEvent.setup();
      renderStudio(<AgendaScreen />);

      await user.click(screen.getByRole("button", { name: /Encaixar aluno/ }));
      await user.click(screen.getByRole("radio", { name: "Aula experimental" }));
      await user.type(screen.getByLabelText("Nome de quem vai fazer a aula"), "Visitante");
      await user.click(screen.getByRole("button", { name: "Encaixar" }));
      expect(screen.getByRole("button", { name: /Encaixar aluno/ })).toHaveFocus();

      await user.click(screen.getByRole("button", { name: /Remover aula experimental/ }));
      // o botão sumiu: o foco vai para o título do horário
      expect(screen.getByRole("heading", { level: 3, name: /às/ })).toHaveFocus();
    });
  });

  it("diz que não há aulas em um dia sem horário", async () => {
    seedStudio({ slots: [slot], students: [] });
    const user = userEvent.setup();
    renderStudio(<AgendaScreen />);

    await user.click(screen.getByRole("button", { name: /Terça, 10\/11, 0 aulas/ }));
    expect(screen.getByText("Sem aulas neste dia")).toBeInTheDocument();
  });
});
