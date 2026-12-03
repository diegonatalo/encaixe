import type { Page } from "@playwright/test";
import { createSlots, createStudent, expect, saved, test } from "./fixtures";

// Desfazer o "Desmarcou" de um aluno fixo devolve a ele a vaga e o crédito daquela aula.

/** Segunda de manhã, antes do primeiro horário da grade padrão. */
const NOW = new Date("2026-11-23T06:00:00-03:00");

/** Uma vaga por horário, a grade padrão e a Ana no primeiro horário. */
const setUp = async (page: Page) => {
  await page.clock.setFixedTime(NOW);
  await page.goto("/app/horarios");
  await page.getByRole("spinbutton", { name: "Alunos por horário" }).fill("1");
  await page.getByRole("button", { name: "Salvar configurações" }).click();
  await saved(page);
  await createSlots(page);
  await createStudent(page, "Ana");
};

/** O cartão da sessão da Ana na agenda de hoje. */
const anaSession = (page: Page) =>
  page.getByRole("region").filter({ has: page.getByRole("button", { name: "Presente — Ana" }) });

const bookVisitor = async (page: Page) => {
  const card = anaSession(page);
  await card.getByRole("button", { name: /^Encaixar aluno/ }).click();
  await card.getByRole("radio", { name: "Aula experimental" }).check();
  await card.getByRole("textbox", { name: "Nome de quem vai fazer a aula" }).fill("Visita");
  await card.getByRole("button", { name: "Encaixar", exact: true }).click();
  await saved(page);
};

test("desfazer o \"Desmarcou\" depois que a vaga foi ocupada explica em vez de lotar a aula", async ({ page }) => {
  await setUp(page);
  await page.goto("/app");
  await anaSession(page).getByRole("button", { name: "Desmarcou — Ana" }).click();
  await saved(page);
  await bookVisitor(page);

  const card = anaSession(page);
  // voltar para agendado e marcar presença: nenhum dos dois passa da vaga
  await card.getByRole("button", { name: "Desmarcou — Ana" }).click();
  await expect(card.getByRole("alert")).toContainText("Não há vaga para Ana voltar");
  await card.getByRole("button", { name: "Presente — Ana" }).click();
  await expect(card.getByRole("alert")).toContainText("Não há vaga para Ana voltar");
  await expect(card.getByRole("button", { name: "Desmarcou — Ana" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("alert").filter({ hasText: "outro aparelho" })).toHaveCount(0);

  // tirando a visita, a Ana volta
  await card.getByRole("button", { name: /Remover aula experimental/ }).click();
  await card.getByRole("button", { name: "Presente — Ana" }).click();
  await saved(page);
  await page.reload();
  await expect(anaSession(page).getByRole("button", { name: "Presente — Ana" })).toHaveAttribute("aria-pressed", "true");
});

test("o servidor recusa reativar pela tela desatualizada a aula cuja vaga o outro aparelho ocupou", async ({ page, browser, baseURL }) => {
  await setUp(page);
  await page.goto("/app");
  await anaSession(page).getByRole("button", { name: "Desmarcou — Ana" }).click();
  await saved(page);

  // O segundo aparelho abre a agenda com a vaga da Ana ainda livre.
  const context = await browser.newContext({ baseURL, storageState: await page.context().storageState() });
  const other = await context.newPage();
  await other.clock.setFixedTime(NOW);
  await other.goto("/app");
  await expect(anaSession(other).getByRole("button", { name: "Desmarcou — Ana" })).toHaveAttribute("aria-pressed", "true");

  await bookVisitor(page);

  // Voltar para agendado apaga o registro: antes, isso lotava a aula sem aviso.
  await anaSession(other).getByRole("button", { name: "Desmarcou — Ana" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "Não havia vaga" })).toBeVisible();

  await page.reload();
  const card = anaSession(page);
  await expect(card.getByRole("button", { name: "Desmarcou — Ana" })).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByText("Visita", { exact: true })).toBeVisible();
  await context.close();
});
