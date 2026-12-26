import { test as base, type Page } from "@playwright/test";
import { expectNoA11yViolations, expectNoHorizontalScroll } from "./axe";
import { chooseBusiness, expect, saved, signUpByApi } from "./fixtures";

// Pausa no serviço e prazo para voltar, numa conta nova de salão de beleza.

const DAY = 24 * 60 * 60 * 1000;
/** 10:00 em Brasília, daqui a `days` dias: o teste não depende da hora em que roda. */
const tenAm = (days: number) => new Date(`${new Date(Date.now() + days * DAY).toISOString().slice(0, 10)}T13:00:00Z`);

const test = base.extend({
  page: async ({ page, baseURL }, provide) => {
    await page.clock.setFixedTime(tenAm(1));
    await signUpByApi(page.request, baseURL!);
    await chooseBusiness(page, /Salão de beleza/);
    await provide(page);
  },
});

const go = (page: Page, name: string) => page.getByRole("navigation").getByRole("link", { name }).click();
const number = (page: Page, name: string) => page.getByRole("spinbutton", { name });

const setUp = async (page: Page, beforeSaving?: () => Promise<void>) => {
  await go(page, "Serviços");
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Corte");
  await number(page, "Duração (min)").fill("30");
  await number(page, "Preço (R$)").fill("70");
  await page.getByRole("button", { name: "Adicionar serviço" }).click();
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Coloração");
  await number(page, "Duração (min)").fill("120");
  await number(page, "Preço (R$)").fill("180");
  await number(page, "Voltar em (dias)").fill("35");
  await page.getByRole("checkbox", { name: /Tem pausa no meio/ }).check();
  await number(page, "A pausa começa depois de (min)").fill("40");
  await number(page, "Duração da pausa (min)").fill("35");
  await beforeSaving?.();
  await page.getByRole("button", { name: "Adicionar serviço" }).click();
  await page.getByRole("button", { name: "Adicionar profissional" }).click();
  await page.getByRole("textbox", { name: "Nome do profissional" }).fill("Lívia");
  for (const day of ["Sábado", "Domingo"]) await page.getByRole("button", { name: day }).click();
  await page.getByRole("button", { name: "Salvar profissional" }).click();
  await go(page, "Clientes");
  await page.getByRole("button", { name: "Novo cliente" }).click();
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Renata Couto");
  await page.getByRole("button", { name: /^Salvar/ }).click();
  await saved(page);
  await go(page, "Agenda");
  await page.getByRole("button", { name: "Novo atendimento" }).click();
  await page.getByRole("radio", { name: /^Coloração/ }).check();
  await page.getByRole("button", { name: "Marcar das 10:00 às 12:00" }).click();
  await saved(page);
};

test("encaixa alguém na pausa da cor, e depois do prazo avisa quem não voltou", async ({ page }) => {
  await setUp(page);
  await page.reload();
  await page.getByRole("button", { name: /10:40 às 11:15\. Marcar com Lívia/ }).click();
  await page.getByRole("radio", { name: "Cliente avulso" }).check();
  await page.getByRole("textbox", { name: /Nome do cliente/ }).fill("Rui Prado");
  await page.getByRole("button", { name: "Marcar das 10:40 às 11:10" }).click();
  await saved(page);
  await page.reload();
  await expect(page.getByRole("button", { name: /10:40 às 11:10 Rui Prado/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /11:15 às 12:00 Renata Couto/ })).toBeVisible();

  await page.clock.setFixedTime(tenAm(41));
  await page.reload();
  await go(page, "Clientes");
  const due = page.getByRole("region", { name: "Hora de voltar" });
  await expect(due.getByText("40 dias desde o último atendimento (Coloração). O prazo é de 35 dias.")).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`tema ${colorScheme === "dark" ? "escuro" : "claro"}`, () => {
    test.use({ colorScheme });
    test("serviço, pausa e retorno sem violações nem rolagem lateral", async ({ page }) => {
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
      await setUp(page, () => check("servico"));
      await check("agenda");
      await page.getByRole("button", { name: /10:00 às 10:40/ }).click();
      await check("visita");
      await page.clock.setFixedTime(tenAm(41));
      await page.reload();
      await go(page, "Clientes");
      await expect(page.getByRole("region", { name: "Hora de voltar" })).toBeVisible();
      await check("clientes");
      await page.getByRole("button", { name: /^Abrir ficha/ }).click();
      await check("ficha");
    });
  });
}
