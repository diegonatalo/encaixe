import { fireEvent, screen, within } from "@testing-library/react";
import { renderStudio, resetStudio, savedChanges, seed, stored } from "@/components/studio-test-utils";
import userEvent from "@testing-library/user-event";
import { Activity, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudentsScreen } from "@/components/students-screen";
import { creditBalance } from "@/lib/credits";
import { createEmptyStudent } from "@/lib/students";
import type { ClassSlot, MonthlyPayment, Student } from "@/types/pilates";

const seedStudio = (slots: ClassSlot[], students: Student[]) => {
  seed("slots", slots);
  seed("students", students);
};

const slot = (id: string): ClassSlot => ({ id, weekday: 1, startTime: "08:00" });
const person = (id: string, name: string, slotIds: string[] = []): Student => ({
  ...createEmptyStudent(id, "2026-01-01"),
  name,
  slotIds,
});

describe("StudentsScreen", () => {
  beforeEach(() => resetStudio());

  it("cadastra um aluno com horário fixo e ponto de atenção", async () => {
    seedStudio([slot("s1")], []);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);

    await user.click(screen.getByRole("button", { name: "Novo aluno" }));
    await user.type(screen.getByLabelText("Nome"), "Marina");
    await user.type(
      screen.getByLabelText(/Exercícios com desconforto/),
      "Evitar flexão de coluna",
    );
    await user.click(screen.getByRole("checkbox", { name: /Segunda, 08:00/ }));
    await user.click(screen.getByRole("button", { name: "Salvar aluno" }));

    expect(screen.getByText("Marina")).toBeInTheDocument();
    expect(screen.getByText("Atenção")).toBeInTheDocument();
    expect(screen.getByText("Seg 08:00")).toBeInTheDocument();
  });

  it("abrir a ficha foca o título dela; voltar devolve o foco ao aluno na lista", async () => {
    seedStudio([], [person("a", "Ana"), person("b", "Bia")]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);

    await user.click(screen.getByRole("button", { name: /^Bia/ }));
    expect(screen.getByRole("heading", { level: 1, name: "Bia" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("button", { name: /^Bia/ })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: /^Bia/ }));
    await user.click(screen.getByRole("button", { name: "Excluir aluno" }));
    expect(screen.getByRole("button", { name: "Confirmar exclusão" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Excluir aluno" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Excluir aluno" }));
    await user.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
    // a ficha sumiu: o foco vai para "Novo aluno" e o leitor de tela ouve o que aconteceu
    expect(screen.getByRole("button", { name: "Novo aluno" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Ficha de Bia excluída.");
  });

  it("a busca diz quantos alunos achou", async () => {
    seedStudio([], [person("a", "Ana"), person("b", "Bia")]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    await user.type(screen.getByRole("searchbox", { name: "Buscar por nome" }), "an");
    expect(screen.getByRole("status")).toHaveTextContent("1 aluno na lista.");
    await user.type(screen.getByRole("searchbox", { name: "Buscar por nome" }), "zzz");
    expect(screen.getByRole("status")).toHaveTextContent("Nenhum aluno encontrado.");
  });

  it("não salva sem nome", async () => {
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    await user.click(screen.getByRole("button", { name: "Novo aluno" }));
    await user.click(screen.getByRole("button", { name: "Salvar aluno" }));

    // o erro fica junto do campo, ligado a ele, e o foco vai até ele
    expect(screen.getByLabelText("Nome")).toBeInvalid();
    expect(screen.getByLabelText("Nome")).toHaveAccessibleDescription(/nome/);
    expect(screen.getByLabelText("Nome")).toHaveFocus();
    expect(savedChanges()).toEqual([]);
  });

  it("bloqueia a matrícula em horário lotado", async () => {
    seedStudio(
      [slot("s1")],
      [
        person("a", "Ana", ["s1"]),
        person("b", "Bia", ["s1"]),
        person("c", "Carla", ["s1"]),
        person("d", "Dani"),
      ],
    );
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    await user.click(screen.getByRole("button", { name: /Dani/ }));

    expect(screen.getByRole("checkbox", { name: /Segunda, 08:00/ })).toBeDisabled();
    expect(screen.getByText(/lotado/)).toBeInTheDocument();
  });

  it("reativar um aluno num horário que lotou explica na ficha em vez de parecer salvo", async () => {
    seedStudio(
      [slot("s1")],
      [
        person("a", "Ana", ["s1"]),
        person("b", "Bia", ["s1"]),
        person("c", "Carla", ["s1"]),
        { ...person("d", "Dani", ["s1"]), active: false },
      ],
    );
    seed("bookings", [
      { id: "b1", slotId: "s1", date: "2026-11-02", kind: "regular", status: "cancelled", studentId: "d", guestName: null },
    ]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    expect(creditBalance("d", stored("bookings"))).toBe(1);
    await user.click(screen.getByRole("button", { name: /Dani/ }));
    await user.click(screen.getByRole("checkbox", { name: "Aluno ativo" }));
    await user.click(screen.getByRole("button", { name: "Salvar aluno" }));

    // a ficha continua aberta, com o erro nos horários fixos e o foco neles
    const group = screen.getByRole("group", { name: "Horários fixos" });
    expect(group).toHaveFocus();
    expect(group).toHaveAccessibleDescription(/Segunda, 08:00 às 09:00 já está com todas as vagas ocupadas/);
    expect(savedChanges()).toEqual([]);

    // sem o horário lotado, a reativação é salva e o crédito continua lá
    await user.click(screen.getByRole("checkbox", { name: /Segunda, 08:00/ }));
    await user.click(screen.getByRole("button", { name: "Salvar aluno" }));
    expect(screen.getByRole("status")).toHaveTextContent("Ficha de Dani salva.");
    expect(stored("students").find((s: Student) => s.id === "d")).toMatchObject({ active: true, slotIds: [] });
    expect(creditBalance("d", stored("bookings"))).toBe(1);
  });

  it("aluno ativo num horário acima das vagas (a conta diminuiu as vagas) continua editável", async () => {
    seedStudio([slot("s1")], ["Ana", "Bia", "Carla", "Dani"].map((name) => person(name, name, ["s1"])));
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    await user.click(screen.getByRole("button", { name: /Dani/ }));
    await user.type(screen.getByLabelText("Objetivos"), "Postura");
    await user.click(screen.getByRole("button", { name: "Salvar aluno" }));
    expect(stored("students").find((s: Student) => s.id === "Dani")).toMatchObject({ goals: "Postura" });
  });

  it("aluno novo não lota uma aula que já tem reposição; começar depois dela resolve", async () => {
    seedStudio([slot("s1")], [person("a", "Ana", ["s1"]), person("b", "Bia", ["s1"]), person("c", "Caio")]);
    const entry = { studentId: "c", guestName: null };
    // 2999-01-14 é segunda-feira
    seed("bookings", [
      { ...entry, id: "ca", slotId: "s2", date: "2026-01-05", kind: "regular", status: "cancelled" },
      { ...entry, id: "mk", slotId: "s1", date: "2999-01-14", kind: "makeup", status: "scheduled" },
    ]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    expect(creditBalance("c", stored("bookings"))).toBe(0);
    await user.click(screen.getByRole("button", { name: "Novo aluno" }));
    await user.type(screen.getByLabelText("Nome"), "Dani");
    await user.click(screen.getByRole("checkbox", { name: /Segunda, 08:00/ }));
    await user.click(screen.getByRole("button", { name: "Salvar aluno" }));

    const group = screen.getByRole("group", { name: "Horários fixos" });
    expect(group).toHaveFocus();
    expect(group).toHaveAccessibleDescription(/já está com todas as vagas ocupadas em 14\/01\/2999/);
    expect(savedChanges()).toEqual([]);

    fireEvent.change(screen.getByLabelText("Aluno desde"), { target: { value: "2999-01-15" } });
    await user.click(screen.getByRole("button", { name: "Salvar aluno" }));
    expect(screen.getByRole("status")).toHaveTextContent("Ficha de Dani salva.");
    // a reposição do Caio continua marcada, com o crédito usado
    expect(stored("bookings")).toHaveLength(2);
    expect(creditBalance("c", stored("bookings"))).toBe(0);
  });

  it("mostra o saldo de reposição na lista e na ficha", async () => {
    seedStudio([], [person("a", "Ana")]);
    seed("bookings", [
        {
          id: "b1",
          slotId: "s1",
          date: "2026-11-02",
          kind: "regular",
          status: "cancelled",
          studentId: "a",
          guestName: null,
        },
      ]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    expect(screen.getByText("1 reposição")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Ana/ }));
    expect(screen.getByText(/Créditos de reposição/)).toHaveTextContent("1");
  });

  describe("mensalidade", () => {
    const withFee = (id: string, name: string, dueDay = 5): Student => ({
      ...person(id, name),
      monthlyFee: { planId: null, customAmount: 200, dueDay },
    });
    const savedPayments = (): MonthlyPayment[] =>
      stored("payments");

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      // 10 de novembro de 2026: o dia 5 já passou, o dia 20 não.
      vi.setSystemTime(new Date(2026, 10, 10, 10, 0));
    });
    afterEach(() => vi.useRealTimers());

    it("mostra o resumo do mês e o status de cada aluno", () => {
      seedStudio([], [withFee("a", "Ana", 5), withFee("b", "Bia", 20), person("c", "Carla")]);
      seed("payments", [{ studentId: "b", month: "2026-11", paid: true, paidAt: "2026-11-02", amount: 200 }]);
      renderStudio(<StudentsScreen />);

      expect(
        screen.getByRole("heading", { name: "Mensalidades de novembro de 2026" }),
      ).toBeInTheDocument();
      expect(screen.getByText(/1 de 2 pagas/)).toHaveTextContent("1 em atraso");
      expect(screen.getByRole("button", { name: /^Atrasado/ })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^Pago/ })).toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: /marcar mensalidade|desfazer/ })).toHaveLength(2);
    });

    it("o recebido continua no resumo quando quem pagou ficou inativo", () => {
      seedStudio([], [{ ...withFee("a", "Ana"), active: false }]);
      seed("payments", [{ studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-02", amount: 200 }]);
      renderStudio(<StudentsScreen />);
      expect(screen.getByText(/1 de 1 pagas/)).toHaveTextContent(/R\$\s200,00 de R\$\s200,00/);
    });

    it("o selo Pago continua na lista quando quem pagou ficou inativo, sem botão que apague o pagamento", async () => {
      const payment = { studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-02", amount: 200 };
      // vence dia 20: quem sai no dia 10 não deve mais o mês
      seedStudio([], [withFee("a", "Ana", 20)]);
      seed("payments", [payment]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      const received = /1 de 1 pagas.*R\$\s200,00 de R\$\s200,00/;
      expect(screen.getByText(/1 de 1 pagas/)).toHaveTextContent(received);

      await user.click(screen.getByRole("button", { name: /^Ana/ }));
      await user.click(screen.getByRole("checkbox", { name: "Aluno ativo" }));
      await user.click(screen.getByRole("button", { name: "Salvar aluno" }));

      const row = screen.getByRole("button", { name: /^Ana/ }).closest("li")!;
      expect(within(row).getByText("Inativo")).toBeInTheDocument();
      expect(within(row).getByText("Pago")).toBeInTheDocument();
      expect(within(row).queryByRole("button", { name: /Pago/ })).not.toBeInTheDocument();
      expect(screen.getByText(/1 de 1 pagas/)).toHaveTextContent(received);
      expect(savedPayments()).toEqual([payment]);
    });

    it("a dívida de quem ficou inativo continua na lista e pode ser paga", async () => {
      seedStudio([], [withFee("a", "Ana")]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      await user.click(screen.getByRole("button", { name: /^Ana/ }));
      await user.click(screen.getByRole("checkbox", { name: "Aluno ativo" }));
      await user.click(screen.getByRole("button", { name: "Salvar aluno" }));

      expect(screen.getByText(/0 de 1 pagas/)).toHaveTextContent(/1 em atraso/);
      const row = screen.getByRole("button", { name: /^Ana/ }).closest("li")!;
      expect(within(row).getByText("Inativo")).toBeInTheDocument();
      await user.click(within(row).getByRole("button", { name: /marcar mensalidade de Ana/ }));
      await user.click(screen.getByRole("button", { name: /^Receber/ }));
      expect(savedPayments()).toHaveLength(1);
    });

    it("marca como pago, persiste e desfaz", async () => {
      seedStudio([], [withFee("a", "Ana")]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);

      await user.click(screen.getByRole("button", { name: /marcar mensalidade de Ana/ }));
      expect(savedPayments()).toEqual([]);
      expect(screen.getByRole("button", { name: /^Receber R\$\s200,00$/ })).toHaveFocus();
      await user.keyboard("{Enter}");
      expect(screen.getByRole("button", { name: /desfazer pagamento de Ana/ })).toHaveFocus();
      expect(savedPayments()).toEqual([
        { studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-10", amount: 200 },
      ]);
      expect(screen.getByText(/1 de 1 pagas/)).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: /desfazer pagamento de Ana/ }));
      await user.click(screen.getByRole("button", { name: "Desfazer pagamento" }));
      expect(savedPayments()).toEqual([]);
      expect(screen.getByRole("button", { name: /^Atrasado/ })).toHaveFocus();
      expect(screen.getByRole("status")).toHaveTextContent("Pagamento de Ana desfeito.");
    });

    it("tocar em Pago não apaga nada antes de confirmar: cancelar mantém a data e o valor", async () => {
      const payment = { studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-03", amount: 250 };
      seedStudio([], [withFee("a", "Ana")]);
      seed("payments", [payment]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      const badge = screen.getByRole("button", { name: /desfazer pagamento de Ana/ });

      await user.click(badge);
      expect(savedPayments()).toEqual([payment]);
      const question = screen.getByRole("group", { name: "Desfazer pagamento de Ana" });
      expect(question).toHaveTextContent(/R\$\s250,00, recebido em 03\/11\/2026/);
      expect(within(question).getByRole("button", { name: "Desfazer pagamento" })).toHaveFocus();

      await user.keyboard("{Escape}");
      expect(badge).toHaveFocus();
      await user.click(badge);
      await user.click(screen.getByRole("button", { name: "Cancelar" }));
      expect(screen.queryByRole("group", { name: "Desfazer pagamento de Ana" })).toBeNull();
      expect(savedPayments()).toEqual([payment]);
      expect(savedChanges()).toEqual([]);
    });

    it("trocar de mês fecha a pergunta de desfazer", async () => {
      seedStudio([], [withFee("a", "Ana")]);
      seed("payments", ["2026-10", "2026-11"].map((month) => ({
        studentId: "a", month, paid: true, paidAt: `${month}-03`, amount: 200,
      })));
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      await user.click(screen.getByRole("button", { name: /desfazer pagamento de Ana/ }));
      await user.click(screen.getByRole("button", { name: "Mês anterior" }));
      expect(screen.queryByRole("group", { name: "Desfazer pagamento de Ana" })).toBeNull();
    });

    it("aceita outro dia e outro valor, e recusa um dia que não chegou", async () => {
      seedStudio([], [withFee("a", "Ana")]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      await user.click(screen.getByRole("button", { name: /marcar mensalidade de Ana/ }));
      const form = within(screen.getByRole("form", { name: "Receber mensalidade de Ana" }));
      const day = form.getByLabelText("Data");
      expect(day).toHaveValue("2026-11-10");

      fireEvent.change(day, { target: { value: "2026-11-11" } });
      await user.click(form.getByRole("button", { name: /^Receber/ }));
      expect(form.getByText("A data do recebimento não pode ser depois de hoje.")).toBeInTheDocument();
      expect(day).toHaveFocus();
      expect(savedPayments()).toEqual([]);

      fireEvent.change(day, { target: { value: "2026-11-05" } });
      await user.clear(form.getByLabelText("Valor (R$)"));
      await user.click(form.getByRole("button", { name: "Receber" }));
      expect(form.getByLabelText("Valor (R$)")).toHaveFocus();
      await user.type(form.getByLabelText("Valor (R$)"), "150");
      await user.keyboard("{Enter}");
      expect(savedPayments()).toEqual([
        { studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-05", amount: 150 },
      ]);
    });

    it("Esc e trocar de mês fecham o recebimento sem gravar", async () => {
      seedStudio([], [withFee("a", "Ana")]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      const badge = screen.getByRole("button", { name: /marcar mensalidade de Ana/ });
      await user.click(badge);
      await user.keyboard("{Escape}");
      expect(badge).toHaveFocus();
      expect(badge).toHaveAttribute("aria-expanded", "false");
      await user.click(badge);
      await user.click(screen.getByRole("button", { name: "Próximo mês" }));
      expect(screen.queryByRole("form")).toBeNull();
      expect(savedPayments()).toEqual([]);
    });

    it("mudar o valor na ficha diz quais meses em aberto mudam", async () => {
      seedStudio([], [withFee("a", "Ana")]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      await user.click(screen.getByRole("button", { name: /^Ana/ }));
      expect(screen.queryByText(/^Ao salvar/)).toBeNull();
      const amount = screen.getByLabelText("Valor (R$)");
      await user.clear(amount);
      expect(screen.queryByText(/^Ao salvar/)).toBeNull();
      await user.type(amount, "300");
      expect(screen.getByText(/^Ao salvar/)).toHaveTextContent(
        /janeiro a novembro de 2026 passam de R\$ 200,00 para R\$ 300,00/,
      );
    });

    it("cada mês tem seu próprio status", async () => {
      seedStudio([], [withFee("a", "Ana")]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      await user.click(screen.getByRole("button", { name: /marcar mensalidade de Ana/ }));
      await user.click(screen.getByRole("button", { name: /^Receber/ }));

      await user.click(screen.getByRole("button", { name: "Próximo mês" }));
      expect(
        screen.getByRole("heading", { name: "Mensalidades de dezembro de 2026" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^Pendente/ })).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Mês anterior" }));
      expect(screen.getByRole("button", { name: /^Pago/ })).toBeInTheDocument();
    });

    it("filtra só os pendentes", async () => {
      seedStudio([], [withFee("a", "Ana"), withFee("b", "Bia"), person("c", "Carla")]);
      seed("payments", [{ studentId: "b", month: "2026-11", paid: true, paidAt: "2026-11-02", amount: 200 }]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      await user.click(screen.getByRole("checkbox", { name: "Mostrar só pendentes" }));

      expect(screen.getByText("Ana")).toBeInTheDocument();
      expect(screen.queryByText("Bia")).not.toBeInTheDocument();
      expect(screen.queryByText("Carla")).not.toBeInTheDocument();
    });

    it("avisa quando não há pendências e quando ninguém é cobrado no mês", async () => {
      // Começou neste mês: no mês anterior ainda não é cobrada.
      seedStudio([], [{ ...withFee("a", "Ana"), startedAt: "2026-11-01" }]);
      seed("payments", [{ studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-02", amount: 200 }]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      await user.click(screen.getByRole("checkbox", { name: "Mostrar só pendentes" }));
      // na tela e no aviso para o leitor de tela
      expect(screen.getAllByText("Nenhuma mensalidade pendente neste mês.")).toHaveLength(2);

      await user.click(screen.getByRole("button", { name: "Mês anterior" }));
      expect(screen.getByText("Nenhum aluno com mensalidade neste mês.")).toBeInTheDocument();
    });

    describe("com planos", () => {
      const twice = { id: "p2", name: "2x por semana", weeklyClasses: 2, amount: 280 };
      const savedStudents = (): Student[] =>
        stored("students");

      beforeEach(() =>
        seed("plans", [twice]),
      );

      it("cadastra o aluno no plano e grava o valor do plano ao pagar", async () => {
        seedStudio([], []);
        const user = userEvent.setup();
        renderStudio(<StudentsScreen />);

        await user.click(screen.getByRole("button", { name: "Novo aluno" }));
        await user.type(screen.getByLabelText("Nome"), "Marina");
        await user.click(screen.getByRole("checkbox", { name: "Cobrar mensalidade" }));
        expect(screen.getByLabelText("Plano")).toHaveValue("p2");
        expect(screen.queryByLabelText("Valor (R$)")).not.toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Salvar aluno" }));

        expect(savedStudents()[0].monthlyFee).toEqual({
          planId: "p2",
          customAmount: null,
          dueDay: 5,
        });
        expect(screen.getByText(/2x por semana · R\$\s280,00 · vence dia 5/)).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /marcar mensalidade de Marina/ }));
        await user.click(screen.getByRole("button", { name: /^Receber/ }));
        expect(savedPayments()[0].amount).toBe(280);
      });

      it("aceita valor diferente do plano", async () => {
        seedStudio([], [{ ...person("a", "Ana"), monthlyFee: { planId: "p2", customAmount: null, dueDay: 5 } }]);
        const user = userEvent.setup();
        renderStudio(<StudentsScreen />);

        await user.click(screen.getByRole("button", { name: /^Ana/ }));
        await user.click(screen.getByRole("checkbox", { name: /Valor diferente do plano/ }));
        const amount = screen.getByLabelText("Valor (R$)");
        expect(amount).toHaveValue(280);
        await user.clear(amount);
        await user.type(amount, "250");
        await user.click(screen.getByRole("button", { name: "Salvar aluno" }));

        expect(savedStudents()[0].monthlyFee).toMatchObject({ planId: "p2", customAmount: 250 });
      });

      it("avisa quando o aluno tem mais horários que o plano", async () => {
        const slots = [slot("s1"), slot("s2"), slot("s3")];
        seedStudio(slots, [
          {
            ...person("a", "Ana", ["s1", "s2", "s3"]),
            monthlyFee: { planId: "p2", customAmount: null, dueDay: 5 },
          },
        ]);
        const user = userEvent.setup();
        renderStudio(<StudentsScreen />);
        await user.click(screen.getByRole("button", { name: /^Ana/ }));

        expect(screen.getByText(/plano dá direito a 2x por semana, mas o aluno tem 3 horários/)).toBeInTheDocument();
      });
    });

    it("excluir o aluno apaga os pagamentos dele", async () => {
      seedStudio([], [withFee("a", "Ana")]);
      seed("payments", [{ studentId: "a", month: "2026-11", paid: true, paidAt: "2026-11-02", amount: 200 }]);
      const user = userEvent.setup();
      renderStudio(<StudentsScreen />);
      await user.click(screen.getByRole("button", { name: /^Ana/ }));
      await user.click(screen.getByRole("button", { name: "Excluir aluno" }));
      const confirm = screen.getByRole("button", { name: "Confirmar exclusão" });
      expect(confirm).toHaveAccessibleDescription(/1 mensalidade paga \(R\$\s200,00\).*desmarque “Aluno ativo”/);
      await user.click(confirm);

      expect(savedPayments()).toEqual([]);
    });
  });

  it("filtra a lista pelo nome", async () => {
    seedStudio([], [person("a", "Ana"), person("b", "Beatriz")]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    await user.type(screen.getByLabelText("Buscar por nome"), "bea");

    expect(screen.queryByText("Ana")).not.toBeInTheDocument();
    expect(screen.getByText("Beatriz")).toBeInTheDocument();
  });

  it("exclui um aluno só depois de confirmar", async () => {
    seedStudio([], [person("a", "Ana")]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    await user.click(screen.getByRole("button", { name: /Ana/ }));
    await user.click(screen.getByRole("button", { name: "Excluir aluno" }));
    await user.click(screen.getByRole("button", { name: "Confirmar exclusão" }));

    expect(screen.getByText("Nenhum aluno cadastrado ainda.")).toBeInTheDocument();
  });
});

describe("StudentsScreen: ficha aberta", () => {
  beforeEach(() => resetStudio());

  const asksToStay = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("o rascunho segura a aba, mesmo com a tela escondida ao trocar de seção", async () => {
    seedStudio([], [person("a", "Ana")]);
    const user = userEvent.setup();
    const Tabs = () => {
      const [hidden, setHidden] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setHidden(!hidden)}>
            Trocar de seção
          </button>
          <Activity mode={hidden ? "hidden" : "visible"}>
            <StudentsScreen />
          </Activity>
        </>
      );
    };
    renderStudio(<Tabs />);
    await user.click(screen.getByRole("button", { name: /^Ana/ }));
    expect(asksToStay()).toBe(false);
    await user.type(screen.getByLabelText("Objetivos"), "Postura");
    expect(asksToStay()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Trocar de seção" }));
    expect(asksToStay()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Trocar de seção" }));
    await user.click(screen.getByRole("button", { name: "Voltar" }));
    await user.click(screen.getByRole("button", { name: "Sair sem salvar" }));
    expect(asksToStay()).toBe(false);
  });

  it("ficha nova com início antigo diz quais meses já nascem em aberto", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-08T13:00:00Z"));
    renderStudio(<StudentsScreen />);
    fireEvent.click(screen.getByRole("button", { name: "Novo aluno" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /mensalidade/i }));
    fireEvent.change(screen.getByLabelText("Valor (R$)"), { target: { value: "200" } });
    expect(screen.queryByText(/passam? a ser cobrado/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Aluno desde"), { target: { value: "2026-10-01" } });
    expect(screen.getByText(/outubro de 2026 a janeiro de 2027 passam a ser cobrados/)).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("salva sem o horário que foi excluído enquanto a ficha estava aberta", async () => {
    seedStudio([slot("s1")], [person("a", "Ana", ["s1", "apagado"])]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    await user.click(screen.getByRole("button", { name: /^Ana/ }));
    await user.type(screen.getByLabelText("Objetivos"), "Postura");
    await user.click(screen.getByRole("button", { name: "Salvar aluno" }));
    expect(stored("students")[0]).toMatchObject({ goals: "Postura", slotIds: ["s1"] });
  });

  it("ao inativar, diz o que continua marcado na agenda", async () => {
    seedStudio([slot("s1")], [person("a", "Ana")]);
    seed("bookings", [
      { id: "m", slotId: "s1", date: "2999-01-07", kind: "makeup", status: "scheduled", studentId: "a", guestName: null },
    ]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    await user.click(screen.getByRole("button", { name: /^Ana/ }));
    expect(screen.queryByText(/Continua na agenda/)).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Aluno ativo" }));
    expect(screen.getByText(/Continua na agenda: reposição em 07\/01\/2999/)).toBeInTheDocument();
  });
});

describe("StudentsScreen: busca", () => {
  beforeEach(() => resetStudio());

  it.each(["jose", "JOSÉ", " josé "])("%j encontra José", async (query) => {
    seedStudio([], [person("a", "José"), person("b", "Bia")]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    await user.type(screen.getByLabelText("Buscar por nome"), query);
    expect(screen.getByText("José")).toBeInTheDocument();
    expect(screen.queryByText("Bia")).toBeNull();
  });
});

describe("StudentsScreen: trocar o horário fixo", () => {
  beforeEach(() => resetStudio());

  it("tira o crédito da aula futura desmarcada no horário antigo", async () => {
    seedStudio([slot("s1"), { ...slot("s2"), startTime: "09:00" }], [person("a", "Ana", ["s1"])]);
    seed("bookings", [
      { id: "ca", slotId: "s1", date: "2999-01-07", kind: "regular", status: "cancelled", studentId: "a", guestName: null },
    ]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    expect(creditBalance("a", stored("bookings"))).toBe(1);
    await user.click(screen.getByRole("button", { name: /^Ana/ }));
    await user.click(screen.getByRole("checkbox", { name: /, 08:00/ }));
    await user.click(screen.getByRole("checkbox", { name: /, 09:00/ }));
    await user.click(screen.getByRole("button", { name: "Salvar aluno" }));
    expect(creditBalance("a", stored("bookings"))).toBe(0);
  });
});

describe("StudentsScreen: clientes inativos", () => {
  beforeEach(() => resetStudio());

  const gone = (id: string, name: string): Student => ({ ...person(id, name), active: false, startedAt: "2020-01-01" });

  it("sem inativo antigo, não mostra o aviso", () => {
    seedStudio([], [person("a", "Ana"), { ...person("b", "Bia"), active: false, startedAt: "2999-01-01" }]);
    renderStudio(<StudentsScreen />);
    expect(screen.queryByRole("heading", { name: /inativos? sem registro há mais de 12 meses/ })).toBeNull();
  });

  it("avisa quem saiu há mais de 12 meses e apaga a ficha só depois de confirmar", async () => {
    seedStudio([], [person("a", "Ana"), gone("b", "Bia"), gone("c", "Caio")]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);

    expect(screen.getByRole("heading", { name: "2 alunos inativos sem registro há mais de 12 meses" })).toBeInTheDocument();
    // sem presença marcada, o app não sabe quando foi a última vez
    expect(screen.getAllByText(/sem presença marcada, aluno desde 01\/01\/2020/)).toHaveLength(2);
    expect(screen.queryByText(/última presença/)).toBeNull();

    await user.click(screen.getByRole("button", { name: "Excluir ficha de Bia" }));
    expect(screen.getByRole("button", { name: "Confirmar exclusão da ficha de Bia" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Confirmar exclusão da ficha de Bia" })).toHaveAccessibleDescription(
      "A ficha é apagada, e não dá para desfazer.",
    );
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Excluir ficha de Bia" })).toHaveFocus();
    expect(stored("students")).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "Excluir ficha de Bia" }));
    await user.click(screen.getByRole("button", { name: "Confirmar exclusão da ficha de Bia" }));
    expect(stored("students").map((s: Student) => s.name)).toEqual(["Ana", "Caio"]);
    expect(screen.getByRole("button", { name: "Excluir ficha de Caio" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Ficha de Bia excluída.");

    await user.click(screen.getByRole("button", { name: "Excluir ficha de Caio" }));
    await user.click(screen.getByRole("button", { name: "Confirmar exclusão da ficha de Caio" }));
    expect(screen.getByRole("heading", { name: "Nenhum aluno inativo sem registro há mais de 12 meses" })).toHaveFocus();
  });

  it("abrir a ficha pelo aviso mostra a ficha inteira", async () => {
    seedStudio([], [gone("b", "Bia")]);
    const user = userEvent.setup();
    renderStudio(<StudentsScreen />);
    await user.click(screen.getByRole("button", { name: "Abrir ficha de Bia" }));
    expect(screen.getByRole("heading", { level: 1, name: "Bia" })).toHaveFocus();
  });
});
