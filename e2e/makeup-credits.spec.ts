import type { Browser, Page } from "@playwright/test";
import { createSlots, createStudent, expect, saved, test } from "./fixtures";

// O crédito de reposição não some nem fica preso quando o horário ou o dia da aula muda.
// Usa a segunda-feira da semana que vem: o servidor só mexe em aulas que ainda não aconteceram.

const openNextMonday = async (page: Page) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Próxima semana" }).click();
  await page.getByRole("button", { name: /Segunda/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: /^Segunda/ })).toBeVisible();
};

/** O cartão do primeiro (0) ou do segundo (1) horário do dia aberto na agenda. */
const session = (page: Page, index: number) => page.getByRole("main").getByRole("region").nth(index);

/** A grade padrão e a Ana no primeiro horário de segunda, que ela desmarcou na semana que vem. */
const setUp = async (page: Page, capacity = 3) => {
  await page.goto("/app/horarios");
  if (capacity !== 3) {
    await page.getByRole("spinbutton", { name: "Alunos por horário" }).fill(String(capacity));
    await page.getByRole("button", { name: "Salvar configurações" }).click();
    await saved(page);
  }
  await createSlots(page);
  await createStudent(page, "Ana");
  await openNextMonday(page);
  await session(page, 0).getByRole("button", { name: "Desmarcou — Ana" }).click();
  await saved(page);
};

/** A Ana repõe no segundo horário da mesma segunda, com o crédito da aula desmarcada. */
const bookMakeup = async (page: Page) => {
  const card = session(page, 1);
  await card.getByRole("button", { name: /^Encaixar aluno/ }).click();
  await card.getByRole("button", { name: "Encaixar", exact: true }).click();
  await expect(card.getByRole("button", { name: /Cancelar reposição/ })).toBeVisible();
  await saved(page);
};

const mondaySlots = (page: Page) => page.getByRole("table").getByRole("button", { name: /^Segunda, / });

/** A data do dia aberto na agenda. */
const openDate = async (page: Page) => {
  const title = await page.getByRole("heading", { level: 2, name: /\d{2}\/\d{2}\/\d{4}/ }).innerText();
  const [day, month, year] = title.match(/\d{2}\/\d{2}\/\d{4}/)![0].split("/");
  return { day, month, year };
};

const removeMondaySlot = async (page: Page, index: number) => {
  await expect(mondaySlots(page).first()).toBeVisible();
  const count = await mondaySlots(page).count();
  await mondaySlots(page).nth(index).click();
  const selected = page.getByRole("region", { name: "Horário selecionado" });
  await selected.getByRole("button", { name: /^Remover/ }).click();
  await selected.getByRole("button", { name: "Confirmar remoção" }).click();
  await saved(page);
  await expect(page.getByRole("alert").filter({ hasText: "não foi salva" })).toHaveCount(0);
  await page.reload();
  await expect(mondaySlots(page)).toHaveCount(count - 1);
};

/** O saldo que a lista de alunos mostra depois de ler o banco de novo. */
const expectCredits = async (page: Page, credits: 0 | 1) => {
  await page.goto("/app/alunos");
  const row = page.getByRole("button", { name: /^Ana/ });
  await expect(row).toBeVisible();
  await expect(row.getByText("1 reposição")).toHaveCount(credits);
};

const openDevice = async (page: Page, browser: Browser, baseURL: string, url: string) => {
  const context = await browser.newContext({ baseURL, storageState: await page.context().storageState() });
  const other = await context.newPage();
  await other.goto(url);
  return { context, other };
};

test("exclui o horário cuja aula desmarcada já pagou uma reposição, sem mexer no saldo", async ({ page }) => {
  await setUp(page);
  await expectCredits(page, 1);
  await openNextMonday(page);
  await bookMakeup(page);
  await expectCredits(page, 0);

  await page.goto("/app/horarios");
  await removeMondaySlot(page, 0);
  await expectCredits(page, 0);

  // a reposição continua marcada, e cancelá-la ainda devolve o crédito
  await openNextMonday(page);
  await session(page, 0).getByRole("button", { name: /Cancelar reposição/ }).click();
  await saved(page);
  await expectCredits(page, 1);
});

test("excluir o horário devolve o crédito da reposição que o outro aparelho marcou nele", async ({ page, browser, baseURL }) => {
  await setUp(page);
  const { context, other } = await openDevice(page, browser, baseURL!, "/app/horarios");
  await expect(mondaySlots(other).first()).toBeVisible();
  await bookMakeup(page);
  await expectCredits(page, 0);

  await removeMondaySlot(other, 1);
  await expectCredits(page, 1);
  await context.close();
});

test("bloquear a data devolve o crédito da reposição marcada nela", async ({ page, browser, baseURL }) => {
  await setUp(page);
  const { context, other } = await openDevice(page, browser, baseURL!, "/app/horarios");
  await expect(other.getByRole("button", { name: "Bloquear datas" })).toBeVisible();
  // em outro dia: na segunda bloqueada, a aula desmarcada também perderia o crédito
  await page.getByRole("button", { name: /Terça/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: /^Terça/ })).toBeVisible();
  await bookMakeup(page);
  const { day, month, year } = await openDate(page);
  await expectCredits(page, 0);

  // o outro aparelho não sabia da reposição: quem devolve o crédito é o servidor
  await other.getByRole("textbox", { name: "De", exact: true }).fill(`${year}-${month}-${day}`);
  await other.getByRole("button", { name: "Bloquear datas" }).click();
  await expect(other.getByText(`${day}/${month}/${year}`, { exact: true })).toBeVisible();
  await saved(other);
  await expectCredits(page, 1);
  await context.close();
});

test("bloquear a data ou trocar o horário depois de desmarcar tira o crédito", async ({ page }) => {
  await setUp(page);
  const { day, month, year } = await openDate(page);
  await expectCredits(page, 1);

  await page.goto("/app/horarios");
  await page.getByRole("textbox", { name: "De", exact: true }).fill(`${year}-${month}-${day}`);
  await page.getByRole("button", { name: "Bloquear datas" }).click();
  await saved(page);
  await expectCredits(page, 0);

  // desbloqueia, desmarca de novo e troca o horário fixo da ficha
  await page.goto("/app/horarios");
  await page.getByRole("button", { name: /^Remover bloqueio/ }).click();
  await saved(page);
  await openNextMonday(page);
  await session(page, 0).getByRole("button", { name: "Desmarcou — Ana" }).click();
  await saved(page);
  await expectCredits(page, 1);
  await page.getByRole("button", { name: /^Ana/ }).click();
  const fixed = page.getByRole("group", { name: "Horários fixos" }).getByRole("checkbox");
  await fixed.nth(0).uncheck();
  await fixed.nth(1).check();
  await page.getByRole("button", { name: "Salvar aluno" }).click();
  await saved(page);
  await expectCredits(page, 0);
});

test("aluno fixo novo não lota a aula que já tem uma reposição", async ({ page, browser, baseURL }) => {
  await setUp(page, 1);
  const fillNewStudent = async (device: Page) => {
    await device.getByRole("button", { name: "Novo aluno" }).click();
    await device.getByRole("textbox", { name: "Nome", exact: true }).fill("Bia");
    await device.getByRole("group", { name: "Horários fixos" }).getByRole("checkbox").nth(1).check();
  };
  const { context, other } = await openDevice(page, browser, baseURL!, "/app/alunos");
  await fillNewStudent(other);
  await bookMakeup(page);

  // a tela desatualizada não sabe da reposição: quem recusa é o servidor
  await other.getByRole("button", { name: "Salvar aluno" }).click();
  await expect(other.getByRole("alert").filter({ hasText: "Não havia vaga" })).toBeVisible();
  await context.close();

  // a tela atualizada explica na ficha
  await expectCredits(page, 0);
  await expect(page.getByText("Bia")).toHaveCount(0);
  await fillNewStudent(page);
  await page.getByRole("button", { name: "Salvar aluno" }).click();
  await expect(page.getByRole("group", { name: "Horários fixos" })).toContainText("já está com todas as vagas ocupadas em");
  await expectCredits(page, 0);
});
