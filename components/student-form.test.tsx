import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { todayKey } from "@/lib/dates";
import { LIMITS } from "@/lib/limits";
import { createEmptyStudent } from "@/lib/students";
import type { BusinessType, ClassSlot, Plan, Student } from "@/types/pilates";
import { StudentForm } from "./student-form";

const plans: Plan[] = [
  { id: "p1", name: "1x por semana", weeklyClasses: 1, amount: 180 },
  { id: "p2", name: "2x por semana", weeklyClasses: 2, amount: 280 },
];
const slots: ClassSlot[] = [
  { id: "s1", weekday: 1, startTime: "07:00" },
  { id: "s2", weekday: 3, startTime: "07:00" },
];

const setup = (overrides: Partial<Student> = {}, props: { isNew?: boolean; plans?: Plan[]; businessType?: BusinessType } = {}) => {
  const handlers = {
    onSave: vi.fn(),
    onCancel: vi.fn(),
    onDelete: vi.fn(),
    exportRecord: vi.fn((student: Student) => ({ name: "ficha.txt", content: student.name, type: "text/plain" })),
  };
  const initial = { ...createEmptyStudent("a1", "2026-03-01"), ...overrides };
  render(
    <StudentForm
      initial={initial}
      isNew={props.isNew ?? true}
      slots={slots}
      plans={props.plans ?? plans}
      settings={{ ...DEFAULT_SETTINGS, businessType: props.businessType ?? null }}
      students={[]}
      credits={0}
      {...handlers}
    />,
  );
  return handlers;
};

const saved = (onSave: ReturnType<typeof vi.fn>) => onSave.mock.calls[0][0] as Student;
const save = () => userEvent.click(screen.getByRole("button", { name: "Salvar aluno" }));

describe("StudentForm: saída", () => {
  it("não aceita uma saída depois de hoje", async () => {
    const { onSave } = setup({ name: "Ana" }, { isNew: false });
    await userEvent.click(screen.getByRole("checkbox", { name: "Aluno ativo" }));
    const exit = screen.getByLabelText("Saiu em");
    expect(exit).toHaveAttribute("max", todayKey());
    fireEvent.change(exit, { target: { value: "2999-01-01" } });
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("A data de saída não pode ser depois de hoje.")).toBeInTheDocument();
    expect(exit).toHaveFocus();
  });

  it("inativar sugere hoje como data de saída, que pode ser corrigida", async () => {
    const { onSave } = setup({ name: "Ana" }, { isNew: false });
    expect(screen.queryByLabelText("Saiu em")).toBeNull();
    await userEvent.click(screen.getByLabelText("Aluno ativo"));
    expect(screen.getByLabelText("Saiu em")).toHaveDisplayValue(/^\d{4}-\d{2}-\d{2}$/);
    fireEvent.change(screen.getByLabelText("Saiu em"), { target: { value: "2026-05-10" } });
    await save();
    expect(saved(onSave)).toMatchObject({ active: false, pauses: [{ from: "2026-05-10", to: null }] });
  });

  it("exige uma data de saída que não venha antes do início", async () => {
    const { onSave } = setup({ name: "Ana" }, { isNew: false });
    await userEvent.click(screen.getByLabelText("Aluno ativo"));
    const exit = screen.getByLabelText("Saiu em");
    fireEvent.change(exit, { target: { value: "" } });
    await save();
    expect(exit).toHaveFocus();
    expect(exit).toHaveAccessibleDescription(/Informe a data de saída\./);
    fireEvent.change(exit, { target: { value: "2026-02-01" } });
    await save();
    expect(exit).toHaveAccessibleDescription(/não pode ser antes da data de início/);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("uma ficha inativada antes de a data existir continua salvando sem ela", async () => {
    const { onSave } = setup({ name: "Ana", active: false }, { isNew: false });
    expect(screen.getByLabelText("Saiu em")).toHaveValue("");
    await save();
    expect(saved(onSave)).toMatchObject({ active: false, pauses: [] });
  });
});

describe("StudentForm: mensalidade", () => {
  it("ligar a cobrança escolhe o primeiro plano com vencimento no dia 5", async () => {
    const { onSave } = setup({ name: "Ana" });
    await userEvent.click(screen.getByLabelText("Cobrar mensalidade"));
    expect(screen.getByLabelText("Plano")).toHaveValue("p1");
    await save();
    expect(saved(onSave).monthlyFee).toEqual({ planId: "p1", customAmount: null, dueDay: 5 });
  });

  it("valor diferente do plano começa com o preço do plano e pode ser editado", async () => {
    const { onSave } = setup({ name: "Ana" });
    await userEvent.click(screen.getByLabelText("Cobrar mensalidade"));
    await userEvent.selectOptions(screen.getByLabelText("Plano"), "p2");
    await userEvent.click(screen.getByLabelText(/Valor diferente do plano/));
    expect(screen.getByLabelText("Valor (R$)")).toHaveValue(280);
    fireEvent.change(screen.getByLabelText("Valor (R$)"), { target: { value: "250" } });
    await save();
    expect(saved(onSave).monthlyFee).toEqual({ planId: "p2", customAmount: 250, dueDay: 5 });
  });

  it("sem plano, exige um valor combinado", async () => {
    const { onSave } = setup({ name: "Ana" });
    await userEvent.click(screen.getByLabelText("Cobrar mensalidade"));
    await userEvent.selectOptions(screen.getByLabelText("Plano"), "");
    await save();
    // o erro fica junto do campo, ligado a ele, e o foco vai até ele
    expect(screen.getByLabelText("Valor (R$)")).toBeInvalid();
    expect(screen.getByLabelText("Valor (R$)")).toHaveAccessibleDescription("Escolha um plano ou informe o valor da mensalidade.");
    expect(screen.getByLabelText("Valor (R$)")).toHaveFocus();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("recusa valor acima do teto, com o erro no campo", async () => {
    const { onSave } = setup({ name: "Ana" }, { plans: [] });
    await userEvent.click(screen.getByLabelText("Cobrar mensalidade"));
    fireEvent.change(screen.getByLabelText("Valor (R$)"), { target: { value: String(LIMITS.amount + 1) } });
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Valor (R$)")).toBeInvalid();
    expect(screen.getByLabelText("Valor (R$)")).toHaveAccessibleDescription("O valor da mensalidade passou de R$ 1.000.000.");
    expect(screen.getByLabelText("Valor (R$)")).toHaveFocus();
  });

  it("sem planos cadastrados, avisa e pede o valor", async () => {
    setup({ name: "Ana" }, { plans: [] });
    await userEvent.click(screen.getByLabelText("Cobrar mensalidade"));
    expect(screen.getByText(/Nenhum plano cadastrado/)).toBeInTheDocument();
    expect(screen.getByLabelText("Valor (R$)")).toBeInTheDocument();
  });

  it("valida o dia de vencimento", async () => {
    const { onSave } = setup({ name: "Ana" });
    await userEvent.click(screen.getByLabelText("Cobrar mensalidade"));
    fireEvent.change(screen.getByLabelText("Dia de vencimento"), { target: { value: "40" } });
    await save();
    // o erro fica junto do campo, ligado a ele, e o foco vai até ele
    expect(screen.getByLabelText("Dia de vencimento")).toBeInvalid();
    expect(screen.getByLabelText("Dia de vencimento")).toHaveAccessibleDescription("O dia de vencimento deve estar entre 1 e 31.");
    expect(screen.getByLabelText("Dia de vencimento")).toHaveFocus();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("avisa quando o aluno tem mais horários do que o plano permite", async () => {
    setup({ name: "Ana", slotIds: ["s1", "s2"] });
    await userEvent.click(screen.getByLabelText("Cobrar mensalidade"));
    expect(screen.getByText(/mas o aluno tem 2 horários fixos/)).toBeInTheDocument();
  });

  it("desligar a cobrança remove a mensalidade", async () => {
    const { onSave } = setup({ name: "Ana", monthlyFee: { planId: "p1", customAmount: null, dueDay: 10 } });
    await userEvent.click(screen.getByLabelText("Cobrar mensalidade"));
    await save();
    expect(saved(onSave).monthlyFee).toBeNull();
  });
});

describe("StudentForm: evolução, validação e exclusão", () => {
  it("adiciona notas de evolução, ignorando texto vazio, e remove", async () => {
    const { onSave } = setup({ name: "Ana" });
    await userEvent.click(screen.getByRole("button", { name: "Adicionar nota" }));
    await userEvent.type(screen.getByLabelText("Nova nota"), "  Melhorou a mobilidade  ");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar nota" }));
    expect(screen.getByLabelText("Nova nota")).toHaveValue("");
    await save();
    expect(saved(onSave).evolution).toEqual([expect.objectContaining({ text: "Melhorou a mobilidade" })]);
  });

  it("limita o tamanho dos textos e avisa quando a ficha chega ao limite de notas", async () => {
    const notes = Array.from({ length: LIMITS.evolutionNotes }, (_, i) => ({
      id: `n${i}`,
      date: "2026-01-01",
      text: "nota",
    }));
    const { onSave } = setup({ name: "Ana", evolution: notes });
    expect(screen.getByLabelText("Nova nota")).toHaveAttribute("maxLength", String(LIMITS.noteText));
    expect(screen.getByLabelText("Nome")).toHaveAttribute("maxLength", String(LIMITS.shortText));
    fireEvent.change(screen.getByLabelText("Nova nota"), { target: { value: "Mais uma" } });
    await userEvent.click(screen.getByRole("button", { name: "Adicionar nota" }));
    // o erro fica junto do campo, ligado a ele, e o foco vai até ele
    expect(screen.getByLabelText("Nova nota")).toBeInvalid();
    expect(screen.getByLabelText("Nova nota")).toHaveAccessibleDescription(/limite de 300 notas de evolução/);
    expect(screen.getByLabelText("Nova nota")).toHaveFocus();
    // com a nota ainda digitada, salvar avisa em vez de perdê-la
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nova nota")).toHaveFocus();
    await userEvent.clear(screen.getByLabelText("Nova nota"));
    await save();
    expect(saved(onSave).evolution).toHaveLength(LIMITS.evolutionNotes);
  });

  it("salvar inclui a nota digitada e não adicionada", async () => {
    const { onSave } = setup({ name: "Ana" });
    await userEvent.type(screen.getByLabelText("Nova nota"), "Primeira");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar nota" }));
    await userEvent.type(screen.getByLabelText("Nova nota"), "  Dor no joelho  ");
    await save();
    expect(saved(onSave).evolution).toEqual([
      expect.objectContaining({ text: "Primeira" }),
      expect.objectContaining({ text: "Dor no joelho", date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }),
    ]);
  });

  it("nota digitada longa demais impede de salvar, com o erro no campo", async () => {
    const { onSave } = setup({ name: "Ana" });
    fireEvent.change(screen.getByLabelText("Nova nota"), { target: { value: "x".repeat(LIMITS.noteText + 1) } });
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nova nota")).toBeInvalid();
    expect(screen.getByLabelText("Nova nota")).toHaveAccessibleDescription(/passou de 500 caracteres/);
    expect(screen.getByLabelText("Nova nota")).toHaveFocus();
  });

  it.each([
    ["Aluno desde", "", "Informe uma data de início válida."],
    ["Aluno desde", "0026-03-01", "Informe uma data de início válida."],
    ["Data de nascimento", "0085-03-10", "Informe uma data de nascimento válida."],
  ])("recusa %s com \"%s\", com o erro no campo", async (label, value, message) => {
    const { onSave } = setup({ name: "Ana" });
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByLabelText(label)).toBeInvalid();
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message);
    expect(screen.getByLabelText(label)).toHaveFocus();
  });

  it("ficha antiga com texto acima do limite abre sem cortar e salva ao editar outro campo", async () => {
    const goals = "x".repeat(LIMITS.longText + 500);
    const { onSave } = setup({ name: "Ana", goals }, { isNew: false });
    const field = screen.getByDisplayValue(goals);
    expect(field).toHaveValue(goals);
    expect(field).toHaveAttribute("maxLength", String(goals.length));
    await userEvent.type(screen.getByLabelText("Telefone (com DDD)"), "11999990000");
    await save();
    expect(saved(onSave)).toMatchObject({ goals, phone: "11999990000" });
  });

  it("nascimento digitado pela metade não é salvo como sem data", async () => {
    const { onSave } = setup({ name: "Ana", birthDate: "1990-05-10" });
    const birthDate = screen.getByLabelText<HTMLInputElement>("Data de nascimento");
    // o navegador entrega um valor vazio e marca `badInput`; o jsdom não simula a digitação parcial
    fireEvent.change(birthDate, { target: { value: "" } });
    const validity = vi.spyOn(birthDate, "validity", "get").mockReturnValue({ badInput: true } as ValidityState);
    await save();
    expect(onSave).not.toHaveBeenCalled();
    expect(birthDate).toHaveAccessibleDescription("Informe uma data de nascimento válida.");
    expect(birthDate).toHaveFocus();

    // o campo todo vazio continua valendo como "sem data"
    validity.mockReturnValue({ badInput: false } as ValidityState);
    await save();
    expect(saved(onSave).birthDate).toBeNull();
  });

  it("exige o nome e tira espaços antes de salvar", async () => {
    const { onSave } = setup();
    await save();
    // o erro fica junto do campo, ligado a ele, e o foco vai até ele
    expect(screen.getByLabelText("Nome")).toBeInvalid();
    expect(screen.getByLabelText("Nome")).toHaveAccessibleDescription("Informe o nome.");
    expect(screen.getByLabelText("Nome")).toHaveFocus();
    await userEvent.type(screen.getByLabelText("Nome"), "  Bia  ");
    await save();
    expect(saved(onSave).name).toBe("Bia");
  });

  it("aluno existente pode ser excluído, com confirmação", async () => {
    const { onDelete } = setup({ name: "Ana" }, { isNew: false });
    expect(screen.getByRole("heading", { name: "Ana" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Excluir aluno" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onDelete).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Excluir aluno" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
    expect(onDelete).toHaveBeenCalledWith("a1");
  });

  it("aluno novo não tem botão de excluir; voltar chama onCancel", async () => {
    const { onCancel } = setup();
    expect(screen.getByRole("heading", { name: "Novo aluno" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir aluno" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe("StudentForm: sair sem salvar", () => {
  const back = () => screen.getByRole("button", { name: "Voltar" });

  it("sem mudança, fecha direto", async () => {
    const { onCancel } = setup({ name: "Ana" }, { isNew: false });
    await userEvent.click(back());
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("com mudança, pergunta antes e deixa continuar editando", async () => {
    const { onCancel } = setup({ name: "Ana" }, { isNew: false });
    await userEvent.type(screen.getByRole("textbox", { name: "Objetivos" }), "Postura");
    await userEvent.click(back());
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole("group", { name: /^Sair sem salvar\?/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sair sem salvar" })).toHaveFocus();

    await userEvent.click(screen.getByRole("button", { name: "Continuar editando" }));
    expect(back()).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Objetivos" })).toHaveValue("Postura");

    await userEvent.click(back());
    await userEvent.keyboard("{Escape}");
    expect(back()).toHaveFocus();
    await userEvent.click(back());
    await userEvent.click(screen.getByRole("button", { name: "Sair sem salvar" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("a nota digitada e não adicionada também conta, e o navegador pergunta ao recarregar", async () => {
    const reload = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const { onCancel } = setup({ name: "Ana" }, { isNew: false });
    expect(reload()).toBe(false);
    await userEvent.type(screen.getByRole("textbox", { name: "Nova nota" }), "Melhorou");
    expect(reload()).toBe(true);
    await userEvent.click(back());
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe("StudentForm: dados de outro ramo", () => {
  const health = { injuries: "Hérnia", surgeries: "", restrictions: "", medicalClearance: true, emergencyContact: "Rui" };

  it("barbearia: mostra a saúde guardada antes da troca, e desmarcar apaga ao salvar", async () => {
    const { onSave } = setup(
      { name: "Ana", health, healthConsentAt: "2026-01-02", goals: "Postura" },
      { isNew: false, businessType: "barber" },
    );
    const section = screen.getByRole("group", { name: "Dados de saúde" });
    expect(section).toHaveTextContent(/usava outro tipo de negócio/);
    expect(screen.getByRole("textbox", { name: "Lesões, condições ou demanda inicial" })).toHaveValue("Hérnia");
    expect(screen.getByRole("textbox", { name: "Contato de emergência" })).toHaveValue("Rui");
    await userEvent.clear(screen.getByRole("textbox", { name: "Objetivos" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "O cliente autorizou guardar estes dados" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar cliente" }));
    expect(saved(onSave)).toMatchObject({
      goals: "",
      healthConsentAt: null,
      health: { ...health, injuries: "", medicalClearance: false },
    });
  });

  it("psicologia: a liberação médica marcada antes da troca aparece", () => {
    setup({ name: "Ana", health, healthConsentAt: "2026-01-02" }, { isNew: false, businessType: "psychology" });
    expect(screen.getByRole("checkbox", { name: "Tem liberação médica" })).toBeChecked();
  });
});

describe("StudentForm: cada ramo com a sua ficha", () => {
  const renderFor = (businessType: "psychology" | "barber" | "tutor") =>
    render(
      <StudentForm
        initial={createEmptyStudent("a1", "2026-03-01")}
        isNew
        slots={slots}
        plans={plans}
        settings={{ ...DEFAULT_SETTINGS, businessType }}
        students={[]}
        credits={0}
        onSave={vi.fn()}
        onCancel={vi.fn()}
        onDelete={vi.fn()}
        exportRecord={vi.fn()}
      />,
    );

  it("psicólogo: paciente, acompanhamento e anotações, sem liberação médica", () => {
    renderFor("psychology");
    expect(screen.getByRole("heading", { name: "Novo paciente" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Acompanhamento" })).toBeInTheDocument();
    expect(screen.getByLabelText("Demanda inicial")).toBeInTheDocument();
    expect(screen.queryByLabelText("Tem liberação médica")).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Anotações" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar paciente" })).toBeInTheDocument();
  });

  it("barbearia: cliente com preferências, sem ficha de saúde nem contato de emergência", () => {
    renderFor("barber");
    expect(screen.getByRole("heading", { name: "Novo cliente" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Saúde" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Contato de emergência/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Corte, barba e produtos que prefere/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Objetivos")).not.toBeInTheDocument();
  });

  it("professor particular: sem saúde, com responsável para alunos menores", () => {
    renderFor("tutor");
    expect(screen.queryByRole("group", { name: "Saúde" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Responsável ou contato de emergência")).toBeInTheDocument();
  });
});

describe("StudentForm: consentimento para os dados de saúde", () => {
  const consent = () => screen.getByRole("checkbox", { name: "O aluno autorizou guardar estes dados" });
  const injuries = () => screen.getByRole("textbox", { name: "Lesões e condições" });

  it("sem a caixa marcada, os campos de saúde não aceitam texto; marcar registra a data", async () => {
    const { onSave } = setup({ name: "Ana" });
    expect(consent()).not.toBeChecked();
    expect(injuries()).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Tem liberação médica" })).toBeDisabled();
    expect(consent()).toHaveAccessibleDescription(/termo de consentimento assinado/);

    await userEvent.click(consent());
    await userEvent.type(injuries(), "Hérnia");
    await save();
    expect(saved(onSave).health.injuries).toBe("Hérnia");
    expect(saved(onSave).healthConsentAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("desmarcar revoga e apaga os dados de saúde ao salvar, mas não o contato de emergência", async () => {
    const health = { injuries: "Hérnia", surgeries: "", restrictions: "Não pular", medicalClearance: true, emergencyContact: "Rui" };
    const { onSave } = setup({ name: "Ana", health, healthConsentAt: "2026-01-02" }, { isNew: false });
    expect(consent()).toHaveAccessibleDescription(/registrada em 02\/01\/2026/);
    await userEvent.click(consent());
    expect(injuries()).toHaveValue("");
    await save();
    expect(saved(onSave).healthConsentAt).toBeNull();
    expect(saved(onSave).health).toEqual({ ...health, injuries: "", restrictions: "", medicalClearance: false });
  });

  it("ficha de antes do consentimento: mostra os dados sem deixar editar e oferece apagar", async () => {
    const health = { injuries: "Hérnia", surgeries: "", restrictions: "", medicalClearance: false, emergencyContact: "" };
    const { onSave } = setup({ name: "Ana", health }, { isNew: false });
    expect(injuries()).toHaveValue("Hérnia");
    expect(injuries()).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "O aluno não autorizou: apagar estes dados" }));
    expect(injuries()).toHaveValue("");
    expect(consent()).toHaveFocus();
    await save();
    expect(saved(onSave).health.injuries).toBe("");
  });

  it("ficha antiga salva sem mudar a saúde continua com os dados", async () => {
    const health = { injuries: "Hérnia", surgeries: "", restrictions: "", medicalClearance: false, emergencyContact: "" };
    const { onSave } = setup({ name: "Ana", health }, { isNew: false });
    await userEvent.type(screen.getByRole("textbox", { name: "Objetivos" }), "Postura");
    await save();
    expect(saved(onSave).health.injuries).toBe("Hérnia");
  });
});

describe("StudentForm: cópia da ficha", () => {
  it("ficha nova não tem cópia para baixar", () => {
    setup();
    expect(screen.queryByRole("button", { name: "Baixar ficha" })).toBeNull();
  });

  it("pede confirmação com o aviso de dado sensível e baixa a ficha como está salva", async () => {
    const createObjectURL = vi.fn(() => "blob:ficha");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const { exportRecord } = setup({ name: "Ana" }, { isNew: false });
    await userEvent.type(screen.getByRole("textbox", { name: "Nome" }), " editada");

    await userEvent.click(screen.getByRole("button", { name: "Baixar ficha" }));
    const group = screen.getByRole("group", { name: "Baixar ficha?" });
    expect(group).toHaveTextContent(/dados de saúde/);
    expect(screen.getByRole("button", { name: "Baixar o arquivo" })).toHaveFocus();
    expect(exportRecord).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Baixar o arquivo" }));
    expect(exportRecord).toHaveBeenCalledWith(expect.objectContaining({ name: "Ana" }));
    expect(click).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Baixar ficha" })).toHaveFocus();
    expect(screen.getByText("Arquivo ficha.txt baixado.")).toBeInTheDocument();
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it("Esc cancela sem baixar", async () => {
    const { exportRecord } = setup({ name: "Ana" }, { isNew: false });
    await userEvent.click(screen.getByRole("button", { name: "Baixar ficha" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Baixar ficha?" })).toBeNull();
    expect(screen.getByRole("button", { name: "Baixar ficha" })).toHaveFocus();
    expect(exportRecord).not.toHaveBeenCalled();
  });
});
