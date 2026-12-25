import type { Browser, Page } from "@playwright/test";
import { createSlots, createStudent, expect, saved, test } from "./fixtures";

// A mesma conta em dois aparelhos: o segundo abriu a ficha antes de o primeiro salvar.

const NAME = "Aluno dos dois aparelhos";

const openRecord = async (page: Page) => {
  await page.getByRole("button", { name: new RegExp(NAME) }).click();
  await expect(page.getByRole("textbox", { name: "Nome", exact: true })).toHaveValue(NAME);
};

const secondDevice = async (page: Page, browser: Browser, baseURL: string) => {
  await createSlots(page);
  await createStudent(page, NAME);
  const context = await browser.newContext({ baseURL, storageState: await page.context().storageState() });
  const other = await context.newPage();
  await other.goto("/app/alunos");
  await openRecord(other);
  await openRecord(page);
  return { context, other };
};

const save = (page: Page) => page.getByRole("button", { name: "Salvar aluno" }).click();

test("editar outro campo num aparelho desatualizado não apaga o que o primeiro salvou", async ({ page, browser, baseURL }) => {
  const { context, other } = await secondDevice(page, browser, baseURL!);
  await page.getByRole("textbox", { name: "Telefone (com DDD)" }).fill("11 91234-5678");
  await save(page);
  await saved(page);

  await other.getByRole("textbox", { name: "Objetivos" }).fill("Fortalecer as costas");
  await save(other);
  await saved(other);

  await page.reload();
  await openRecord(page);
  await expect(page.getByRole("textbox", { name: "Telefone (com DDD)" })).toHaveValue("11 91234-5678");
  await expect(page.getByRole("textbox", { name: "Objetivos" })).toHaveValue("Fortalecer as costas");
  await context.close();
});

test("o mesmo campo mudado nos dois avisa em vez de sobrescrever", async ({ page, browser, baseURL }) => {
  const { context, other } = await secondDevice(page, browser, baseURL!);
  await page.getByRole("textbox", { name: "Objetivos" }).fill("O que o primeiro salvou");
  await save(page);
  await saved(page);

  await other.getByRole("textbox", { name: "Objetivos" }).fill("O que o segundo tentou");
  await save(other);
  await expect(other.getByRole("alert").filter({ hasText: "mudou em outro aparelho" })).toBeVisible();

  await page.reload();
  await openRecord(page);
  await expect(page.getByRole("textbox", { name: "Objetivos" })).toHaveValue("O que o primeiro salvou");
  await context.close();
});

test("ficha apagada num aparelho não volta pelo outro", async ({ page, browser, baseURL }) => {
  const { context, other } = await secondDevice(page, browser, baseURL!);
  await page.getByRole("button", { name: "Excluir aluno" }).click();
  await page.getByRole("button", { name: "Confirmar exclusão" }).click();
  await saved(page);

  await other.getByRole("textbox", { name: "Objetivos" }).fill("Edição numa ficha que não existe mais");
  await save(other);
  await expect(other.getByRole("alert").filter({ hasText: "mudou em outro aparelho" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Alunos", level: 1 })).toBeVisible();
  await expect(page.getByText(NAME)).toHaveCount(0);
  await context.close();
});

test("dois aparelhos não ocupam a mesma última vaga do horário fixo", async ({ page, browser, baseURL }) => {
  // Um aluno por horário: a primeira vaga do primeiro horário é a última.
  await page.goto("/app/horarios");
  await page.getByRole("spinbutton", { name: "Alunos por horário" }).fill("1");
  await page.getByRole("button", { name: "Salvar configurações" }).click();
  await saved(page);
  await createSlots(page);

  // O segundo aparelho abre a ficha nova enquanto a vaga ainda está livre.
  const context = await browser.newContext({ baseURL, storageState: await page.context().storageState() });
  const other = await context.newPage();
  await other.goto("/app/alunos");
  await other.getByRole("button", { name: "Novo aluno" }).click();
  await other.getByRole("textbox", { name: "Nome", exact: true }).fill("Segundo da vaga");
  await other.getByRole("group", { name: "Horários fixos" }).getByRole("checkbox").first().check();

  await createStudent(page, "Primeiro da vaga");

  await other.getByRole("button", { name: "Salvar aluno" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "Não havia vaga" })).toBeVisible();

  await page.reload();
  await expect(page.getByText("Primeiro da vaga")).toBeVisible();
  await expect(page.getByText("Segundo da vaga")).toHaveCount(0);
  await context.close();
});

test("excluir a ficha que o outro aparelho acabou de editar avisa em vez de apagar", async ({ page, browser, baseURL }) => {
  const { context, other } = await secondDevice(page, browser, baseURL!);
  await page.getByRole("textbox", { name: "Objetivos" }).fill("Anotado no primeiro aparelho");
  await save(page);
  await saved(page);

  // O segundo aparelho ainda vê a ficha antiga e a exclui.
  await other.getByRole("button", { name: "Excluir aluno" }).click();
  await other.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "mudou em outro aparelho" })).toBeVisible();

  await page.reload();
  await openRecord(page);
  await expect(page.getByRole("textbox", { name: "Objetivos" })).toHaveValue("Anotado no primeiro aparelho");
  await context.close();
});

test("ao voltar para a aba, aparece o que o outro aparelho gravou", async ({ page, browser, baseURL }) => {
  test.setTimeout(60_000);
  await createSlots(page);
  const context = await browser.newContext({ baseURL, storageState: await page.context().storageState() });
  const other = await context.newPage();
  await other.goto("/app/alunos");
  await expect(other.getByRole("heading", { name: "Alunos", level: 1 })).toBeVisible();
  await createStudent(page, NAME);

  // a releitura tem um intervalo mínimo: volta para a aba até ele passar
  await expect(async () => {
    await other.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(other.getByText(NAME, { exact: true })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await context.close();
});

test("sem rede, a alteração espera e é salva quando a conexão volta", async ({ page }) => {
  await createSlots(page);
  await createStudent(page, NAME);
  await openRecord(page);
  await page.getByRole("textbox", { name: "Objetivos" }).fill("Escrito sem rede");
  await page.context().setOffline(true);
  await save(page);
  const notice = page.getByRole("alert").filter({ hasText: "a conexão falhou" });
  await expect(notice).toBeVisible();

  await page.context().setOffline(false);
  await saved(page);
  await expect(notice).toHaveCount(0);
  await page.reload();
  await openRecord(page);
  await expect(page.getByRole("textbox", { name: "Objetivos" })).toHaveValue("Escrito sem rede");
});
