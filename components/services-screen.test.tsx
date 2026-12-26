import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { beforeEach, describe, expect, it } from "vitest";
import { ServicesScreen } from "@/components/services-screen";
import { renderStudio, resetStudio, seed, stored } from "@/components/studio-test-utils";
import { ACCOUNT_LIMITS } from "@/lib/limits";

const corte = { id: "a", name: "Corte", minutes: 40, price: 50 };
const barba = { id: "b", name: "Barba", minutes: 30, price: 40 };
const caio = {
  id: "c",
  name: "Caio",
  weekdays: [2, 3, 4, 5, 6],
  start: "09:00",
  end: "19:00",
  pause: { start: "13:20", end: "14:00" },
};

const click = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const serviceName = () => screen.getByRole("textbox", { name: "Nome" });
const proName = () => screen.getByRole("textbox", { name: "Nome do profissional" });
const replace = async (field: HTMLElement, value: string) => {
  await userEvent.clear(field);
  await userEvent.type(field, value);
};

beforeEach(() => resetStudio());

describe("serviços", () => {
  it("adiciona, avisa e volta ao nome para o próximo", async () => {
    renderStudio(<ServicesScreen />);
    expect(screen.getByText("Nenhum serviço cadastrado ainda.")).toBeInTheDocument();
    await userEvent.type(serviceName(), " Corte ");
    await userEvent.type(screen.getByLabelText("Duração (min)"), "40");
    await userEvent.type(screen.getByLabelText("Preço (R$)"), "50");
    await click("Adicionar serviço");
    expect(stored("services")).toEqual([{ id: expect.any(String), name: "Corte", minutes: 40, price: 50 }]);
    expect(screen.getByText(/40 min · R\$\s50,00/)).toBeInTheDocument();
    expect(screen.getByText("Serviço adicionado.")).toBeInTheDocument();
    expect(serviceName()).toHaveFocus();
    expect(serviceName()).toHaveValue("");
  });

  it("o erro fica no campo, que recebe o foco", async () => {
    renderStudio(<ServicesScreen />);
    await userEvent.type(serviceName(), "Corte");
    await click("Adicionar serviço");
    const minutes = screen.getByLabelText("Duração (min)");
    expect(minutes).toHaveFocus();
    expect(minutes).toHaveAccessibleDescription(/entre 5 e 600/);
    await userEvent.type(minutes, "40");
    await click("Adicionar serviço");
    expect(screen.getByLabelText("Preço (R$)")).toHaveFocus();
    expect(stored("services")).toEqual([]);
  });

  it("edita e devolve o foco ao botão", async () => {
    seed("services", [corte, barba]);
    renderStudio(<ServicesScreen />);
    await click("Editar serviço Corte");
    expect(serviceName()).toHaveFocus();
    await replace(screen.getByLabelText("Preço (R$)"), "60");
    await click("Salvar serviço");
    expect(stored("services")).toEqual([{ ...corte, price: 60 }, barba]);
    expect(screen.getByRole("button", { name: "Editar serviço Corte" })).toHaveFocus();
  });

  it("excluir pede confirmação; Esc cancela; depois o foco vai para o vizinho e, no fim, ao título", async () => {
    seed("services", [corte, barba]);
    renderStudio(<ServicesScreen />);
    await click("Excluir serviço Barba");
    expect(screen.getByRole("button", { name: "Confirmar exclusão" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Excluir serviço Barba" })).toHaveFocus();
    await click("Excluir serviço Barba");
    await click("Confirmar exclusão");
    expect(stored("services")).toEqual([corte]);
    expect(screen.getByRole("button", { name: "Editar serviço Corte" })).toHaveFocus();
    await click("Excluir serviço Corte");
    await click("Confirmar exclusão");
    expect(screen.getByRole("heading", { level: 1, name: "Serviços" })).toHaveFocus();
  });

  it("excluir o serviço em edição fecha a edição", async () => {
    seed("services", [corte]);
    renderStudio(<ServicesScreen />);
    await click("Editar serviço Corte");
    await click("Excluir serviço Corte");
    await click("Confirmar exclusão");
    expect(screen.getByRole("button", { name: "Adicionar serviço" })).toBeInTheDocument();
    expect(serviceName()).toHaveValue("");
  });

  it("avisa quando a conta chegou ao limite", async () => {
    seed("services", Array.from({ length: ACCOUNT_LIMITS.services }, (_, i) => ({ ...corte, id: `s${i}`, name: `S${i}` })));
    renderStudio(<ServicesScreen />);
    await userEvent.type(serviceName(), "Outro");
    await click("Adicionar serviço");
    expect(screen.getByText(/limite de 200 serviços/)).toHaveAttribute("role", "alert");
  });
});

describe("equipe", () => {
  it("adiciona com os dias, o horário e a pausa", async () => {
    renderStudio(<ServicesScreen />);
    await click("Adicionar profissional");
    expect(proName()).toHaveFocus();
    await userEvent.type(proName(), "Duda");
    await click("Sábado");
    await click("Segunda");
    await userEvent.click(screen.getByRole("checkbox", { name: "Pausa (almoço)" }));
    await click("Salvar profissional");
    expect(stored("professionals")).toEqual([
      { id: expect.any(String), name: "Duda", weekdays: [2, 3, 4, 5, 6], start: "09:00", end: "18:00", pause: null },
    ]);
    expect(screen.getByText("Ter a sáb, 09:00 às 18:00")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adicionar profissional" })).toHaveFocus();
  });

  it("sem dia nenhum, o erro fica ligado aos dias", async () => {
    seed("professionals", [{ ...caio, weekdays: [2] }]);
    renderStudio(<ServicesScreen />);
    await click("Editar profissional Caio");
    await click("Terça");
    await click("Salvar profissional");
    expect(screen.getByRole("group", { name: "Dias de trabalho" })).toHaveAccessibleDescription("Escolha pelo menos um dia.");
    expect(screen.getByRole("button", { name: "Segunda" })).toHaveFocus();
    expect(stored("professionals")[0].weekdays).toEqual([2]);
  });

  it("cancelar a edição não muda nada e devolve o foco", async () => {
    seed("professionals", [caio]);
    renderStudio(<ServicesScreen />);
    await click("Editar profissional Caio");
    await replace(proName(), "Outro");
    await click("Cancelar");
    expect(stored("professionals")).toEqual([caio]);
    expect(screen.getByRole("button", { name: "Editar profissional Caio" })).toHaveFocus();
  });

  it("exclui e leva o foco ao título da equipe", async () => {
    seed("professionals", [caio]);
    renderStudio(<ServicesScreen />);
    await click("Excluir profissional Caio");
    await click("Confirmar exclusão");
    expect(stored("professionals")).toEqual([]);
    expect(screen.getByRole("heading", { level: 2, name: "Equipe" })).toHaveFocus();
  });
});

it("sem violações de estrutura (axe), com os dois formulários abertos", async () => {
  seed("services", [corte]);
  seed("professionals", [caio]);
  const { container } = renderStudio(<ServicesScreen />);
  await click("Adicionar profissional");
  await click("Salvar profissional");
  expect(within(container).getByRole("form", { name: "Novo profissional" })).toBeInTheDocument();
  const { violations } = await axe.run(container, {
    rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
  });
  expect(violations.map((v) => v.id)).toEqual([]);
});
