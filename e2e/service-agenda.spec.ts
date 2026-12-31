import { test as base, type Page } from "@playwright/test";
import { expectNoA11yViolations, expectNoHorizontalScroll } from "./axe";
import { chooseBusiness, expect, saved, signUpByApi } from "./fixtures";

// Agenda por serviço: uma conta nova de barbearia, do cadastro ao cliente fixo.

const test = base.extend({
  page: async ({ page, baseURL }, provide) => {
    await signUpByApi(page.request, baseURL!);
    await chooseBusiness(page, /Barbearia/);
    await provide(page);
  },
});

const addService = async (page: Page, name: string, minutes: string, price: string) => {
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill(name);
  await page.getByRole("spinbutton", { name: "Duração (min)" }).fill(minutes);
  await page.getByRole("spinbutton", { name: "Preço (R$)" }).fill(price);
  await page.getByRole("button", { name: "Adicionar serviço" }).click();
};

/** Dois serviços, dois profissionais que atendem todos os dias e um cliente com ficha. */
const setUp = async (page: Page) => {
  await page.getByRole("navigation").getByRole("link", { name: "Serviços" }).click();
  await addService(page, "Corte", "40", "50");
  await addService(page, "Corte + barba", "60", "80");
  for (const name of ["Caio", "Duda"]) {
    await page.getByRole("button", { name: "Adicionar profissional" }).click();
    await page.getByRole("textbox", { name: "Nome do profissional" }).fill(name);
    for (const day of ["Sábado", "Domingo"]) await page.getByRole("button", { name: day }).click();
    await page.getByRole("button", { name: "Salvar profissional" }).click();
  }
  await page.getByRole("navigation").getByRole("link", { name: "Clientes" }).click();
  await page.getByRole("button", { name: "Novo cliente" }).click();
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Igor Prado");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await saved(page);
  await page.getByRole("navigation").getByRole("link", { name: "Agenda" }).click();
  // a semana que vem não depende da hora em que o teste roda
  await page.getByRole("button", { name: "Próxima semana" }).click();
};

/** Vira cliente fixo às 09:00 com Caio. */
const addWeekly = async (page: Page) => {
  await page.getByRole("button", { name: "Novo atendimento" }).click();
  await page.getByRole("radio", { name: /09:00 com Caio/ }).check();
  await page.getByRole("checkbox", { name: /Repetir tod/ }).check();
  await page.getByRole("button", { name: "Marcar das 09:00 às 09:40" }).click();
  await saved(page);
};

test("do cadastro ao cliente fixo, e tudo continua lá depois de recarregar", async ({ page }) => {
  await setUp(page);
  await addWeekly(page);

  // um avulso no espaço que sobrou
  await page.getByRole("button", { name: /09:40 às 12:00\. Marcar com Caio/ }).click();
  await page.getByRole("radio", { name: "Cliente avulso" }).check();
  await page.getByRole("textbox", { name: /Nome do cliente/ }).fill("Rui");
  await page.getByRole("button", { name: "Marcar das 09:40 às 10:20" }).click();
  await saved(page);

  await page.reload();
  await page.getByRole("button", { name: "Próxima semana" }).click();
  await expect(page.getByRole("button", { name: /09:40 às 10:20 Rui/ })).toBeVisible();
  await page.getByRole("button", { name: /09:00 às 09:40 Igor Prado/ }).click();
  await page.getByRole("button", { name: "Desmarcar só neste dia" }).click();
  await page.getByRole("button", { name: "Confirmar e desmarcar" }).click();
  await saved(page);

  await page.reload();
  await page.getByRole("button", { name: "Próxima semana" }).click();
  await expect(page.getByRole("button", { name: "Marcar de novo Igor Prado" })).toBeVisible();
  await page.getByRole("button", { name: "Próxima semana" }).click();
  await expect(page.getByRole("button", { name: /09:00 às 09:40 Igor Prado/ })).toBeVisible();
});

test("inativa o cliente fixo, encerra o horário pela ficha e só então exclui o serviço", async ({ page }) => {
  await setUp(page);
  await addWeekly(page);
  await page.getByRole("navigation").getByRole("link", { name: "Clientes" }).click();
  await page.getByRole("button", { name: /^Igor Prado/ }).click();
  await page.getByRole("checkbox", { name: "Cliente ativo" }).uncheck();
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await saved(page);

  const remove = async () => {
    await page.getByRole("navigation").getByRole("link", { name: "Serviços" }).click();
    await page.getByRole("button", { name: "Excluir serviço Corte", exact: true }).click();
    await page.getByRole("button", { name: "Confirmar exclusão" }).click();
  };
  await remove();
  await expect(page.getByText(/Encerre na ficha de Igor Prado \(inativo\) antes de excluir/)).toBeVisible();

  await page.getByRole("navigation").getByRole("link", { name: "Clientes" }).click();
  await page.getByRole("button", { name: /^Igor Prado/ }).click();
  await page.getByRole("button", { name: /^Encerrar horário fixo/ }).click();
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoA11yViolations(page);
  await expectNoHorizontalScroll(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("button", { name: "Confirmar e encerrar" }).click();
  await expect(page.getByRole("group", { name: "Horários fixos" })).toBeFocused();
  await page.getByRole("button", { name: "Voltar" }).click();
  await remove();
  await saved(page);
  await expect(page.getByRole("button", { name: "Editar serviço Corte", exact: true })).toHaveCount(0);
});

test("dois aparelhos não ocupam o mesmo horário do profissional", async ({ page, context }) => {
  await setUp(page);
  await saved(page);
  const other = await context.newPage();
  await other.goto("/app");
  await other.getByRole("button", { name: "Próxima semana" }).click();
  await addWeekly(page);

  await other.getByRole("button", { name: "Novo atendimento" }).click();
  await other.getByRole("radio", { name: /09:00 com Caio/ }).check();
  await other.getByRole("button", { name: "Marcar das 09:00 às 09:40" }).click();
  await expect(other.getByText(/Não havia vaga, horário livre/)).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`tema ${colorScheme === "dark" ? "escuro" : "claro"}`, () => {
    test.use({ colorScheme });
    test("agenda, marcação e atendimento sem violações nem rolagem lateral", async ({ page }) => {
      await setUp(page);
      await addWeekly(page);
      const check = async () => {
        for (const width of [1280, 390, 320]) {
          await page.setViewportSize({ width, height: 800 });
          await expectNoHorizontalScroll(page);
          await expectNoA11yViolations(page);
        }
        await page.setViewportSize({ width: 1280, height: 800 });
      };
      await check();
      await page.getByRole("button", { name: "Novo atendimento" }).click();
      await check();
      await page.getByRole("button", { name: "Voltar" }).click();
      await page.getByRole("button", { name: /Igor Prado/ }).click();
      await check();
    });
  });
}
