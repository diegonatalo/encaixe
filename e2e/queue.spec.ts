import { test as base, type Page } from "@playwright/test";
import { expectNoA11yViolations, expectNoHorizontalScroll } from "./axe";
import { chooseBusiness, expect, saved, signUpByApi } from "./fixtures";

// Fila de quem chega sem hora, numa conta nova de barbearia.

const test = base.extend({
  page: async ({ page, baseURL }, provide) => {
    // sempre amanhã às 10:00 em Brasília: a fila não depende da hora em que o teste roda
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await page.clock.setFixedTime(new Date(`${tomorrow}T13:00:00Z`));
    await signUpByApi(page.request, baseURL!);
    await chooseBusiness(page, /Barbearia/);
    await provide(page);
  },
});

const setUp = async (page: Page) => {
  await page.getByRole("navigation").getByRole("link", { name: "Serviços" }).click();
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Corte");
  await page.getByRole("spinbutton", { name: "Duração (min)" }).fill("40");
  await page.getByRole("spinbutton", { name: "Preço (R$)" }).fill("50");
  await page.getByRole("button", { name: "Adicionar serviço" }).click();
  await page.getByRole("button", { name: "Adicionar profissional" }).click();
  await page.getByRole("textbox", { name: "Nome do profissional" }).fill("Caio");
  for (const day of ["Sábado", "Domingo"]) await page.getByRole("button", { name: day }).click();
  await page.getByRole("button", { name: "Salvar profissional" }).click();
  await saved(page);
  await page.getByRole("navigation").getByRole("link", { name: "Agenda" }).click();
  for (const name of ["Wesley Ramos", "Samuel Pires"]) {
    await page.getByRole("button", { name: "Adicionar à fila" }).click();
    await page.getByRole("textbox", { name: /Nome do cliente/ }).fill(name);
    await page.getByRole("button", { name: "Colocar na fila" }).click();
  }
  await saved(page);
};

test("a fila continua lá depois de recarregar, e encaixar leva a pessoa para a agenda", async ({ page }) => {
  await setUp(page);
  await page.reload();
  const queue = page.getByRole("region", { name: "Na fila" });
  await expect(queue.getByText("2 pessoas sem hora marcada")).toBeVisible();
  await queue.getByRole("button", { name: /^Encaixar às 10:00/ }).click();
  await page.getByRole("button", { name: "Encaixar às 10:00 com Caio" }).click();
  await saved(page);
  await page.reload();
  await expect(queue.getByText("1 pessoa sem hora marcada")).toBeVisible();
  await expect(queue.getByText("Espera de 40 min com Caio")).toBeVisible();
  await expect(page.getByRole("button", { name: /10:00 às 10:40/ })).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`tema ${colorScheme === "dark" ? "escuro" : "claro"}`, () => {
    test.use({ colorScheme });
    test("fila, entrada e encaixe sem violações nem rolagem lateral", async ({ page }) => {
      await setUp(page);
      const check = async (name: string) => {
        for (const width of [1280, 390, 320]) {
          await page.setViewportSize({ width, height: 800 });
          await expectNoHorizontalScroll(page);
          await expectNoA11yViolations(page);
          const dir = process.env.SHOTS;
          if (dir && width !== 320) await page.screenshot({ path: `${dir}/${name}-${colorScheme}-${width}.png`, fullPage: true });
        }
        await page.setViewportSize({ width: 1280, height: 800 });
      };
      await check("fila");
      await page.getByRole("button", { name: "Tirar Samuel Pires da fila" }).click();
      await check("tirar");
      await page.getByRole("button", { name: "Cancelar" }).click();
      await page.getByRole("button", { name: "Adicionar à fila" }).click();
      await check("entrar");
      await page.getByRole("button", { name: "Voltar" }).click();
      await page.getByRole("button", { name: "Encaixar às 10:00 Wesley Ramos" }).click();
      await check("encaixar");
    });
  });
}
