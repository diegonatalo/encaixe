import type { Browser, Page } from "@playwright/test";
import { createSlots, createStudent, expect, saved, test } from "./fixtures";

// Aluno excluído num aparelho enquanto o outro marca presença para ele (ENC-12).

/** Segunda de manhã, antes do primeiro horário da grade padrão. */
const NOW = new Date("2026-11-23T06:00:00-03:00");

const anaSession = (page: Page) =>
  page.getByRole("region").filter({ has: page.getByRole("button", { name: "Presente — Ana" }) });

const openDevice = async (page: Page, browser: Browser, baseURL: string, url: string) => {
  const context = await browser.newContext({ baseURL, storageState: await page.context().storageState() });
  const other = await context.newPage();
  await other.clock.setFixedTime(NOW);
  await other.goto(url);
  return { context, other };
};

const deleteAna = async (page: Page) => {
  await page.getByRole("button", { name: /Ana/ }).click();
  await page.getByRole("button", { name: "Excluir aluno" }).click();
  await page.getByRole("button", { name: "Confirmar exclusão" }).click();
  await saved(page);
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await createSlots(page);
  await createStudent(page, "Ana");
});

test("excluir o aluno apaga a presença que o outro aparelho marcou depois de a tela abrir", async ({ page, browser, baseURL }) => {
  const { context, other } = await openDevice(page, browser, baseURL!, "/app/alunos");
  await expect(other.getByRole("button", { name: /Ana/ })).toBeVisible();

  await page.goto("/app");
  await anaSession(page).getByRole("button", { name: "Presente — Ana" }).click();
  await saved(page);

  await deleteAna(other);
  await expect(other.getByRole("alert").filter({ hasText: "outro aparelho" })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { name: /\(hoje\)/ })).toBeVisible();
  await expect(page.getByText("Aluno excluído")).toHaveCount(0);
  await context.close();
});

test("marcar presença numa tela desatualizada para quem já foi excluído avisa em vez de gravar", async ({ page, browser, baseURL }) => {
  const { context, other } = await openDevice(page, browser, baseURL!, "/app");
  await expect(anaSession(other)).toBeVisible();

  await page.goto("/app/alunos");
  await deleteAna(page);

  await anaSession(other).getByRole("button", { name: "Presente — Ana" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "mudou em outro aparelho" })).toBeVisible();

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: /\(hoje\)/ })).toBeVisible();
  await expect(page.getByText("Aluno excluído")).toHaveCount(0);
  await context.close();
});
