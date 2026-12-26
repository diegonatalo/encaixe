import type { Page } from "@playwright/test";
import { expectNoA11yViolations, expectNoHorizontalScroll } from "./axe";
import { expect, saved, test } from "./fixtures";

// Serviços e equipe: chegam ao banco, voltam ao recarregar e a tela cheia continua acessível.

const addService = async (page: Page, name: string, minutes: string, price: string) => {
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill(name);
  await page.getByRole("spinbutton", { name: "Duração (min)" }).fill(minutes);
  await page.getByRole("spinbutton", { name: "Preço (R$)" }).fill(price);
  await page.getByRole("button", { name: "Adicionar serviço" }).click();
};

const addProfessional = async (page: Page, name: string) => {
  await page.getByRole("button", { name: "Adicionar profissional" }).click();
  await page.getByRole("textbox", { name: "Nome do profissional" }).fill(name);
  await page.getByRole("button", { name: "Sábado" }).click();
  await page.getByRole("button", { name: "Salvar profissional" }).click();
};

test("serviços e equipe continuam lá depois de recarregar, editar e excluir", async ({ page }) => {
  await page.goto("/app/servicos");
  await addService(page, "Corte", "40", "50");
  await addService(page, "Barba", "30", "40");
  await addProfessional(page, "Caio");
  await saved(page);

  await page.reload();
  await expect(page.getByText(/40 min · R\$\s50,00/)).toBeVisible();
  await expect(page.getByText("Seg a sáb, 09:00 às 18:00 · pausa das 12:00 às 13:00")).toBeVisible();

  await page.getByRole("button", { name: "Editar serviço Corte" }).click();
  await page.getByRole("spinbutton", { name: "Preço (R$)" }).fill("60");
  await page.getByRole("button", { name: "Salvar serviço" }).click();
  await page.getByRole("button", { name: "Excluir serviço Barba" }).click();
  await page.getByRole("button", { name: "Confirmar exclusão" }).click();
  await page.getByRole("button", { name: "Editar profissional Caio" }).click();
  await page.getByRole("checkbox", { name: "Pausa (almoço)" }).uncheck();
  await page.getByRole("button", { name: "Salvar profissional" }).click();
  await saved(page);

  await page.reload();
  await expect(page.getByText(/40 min · R\$\s60,00/)).toBeVisible();
  await expect(page.getByText("Barba")).toHaveCount(0);
  await expect(page.getByText("Seg a sáb, 09:00 às 18:00", { exact: true })).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`tema ${colorScheme === "dark" ? "escuro" : "claro"}`, () => {
    test.use({ colorScheme });
    test("tela cheia, com os formulários abertos, sem violações nem rolagem lateral", async ({ page }) => {
      await page.goto("/app/servicos");
      await addService(page, "Corte e barba com toalha quente", "60", "80");
      await addProfessional(page, "Caio");
      await page.getByRole("button", { name: "Editar profissional Caio" }).click();
      await page.getByRole("button", { name: "Excluir serviço Corte e barba com toalha quente" }).click();
      for (const width of [1280, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        await expectNoHorizontalScroll(page);
        await expectNoA11yViolations(page);
      }
    });
  });
}
