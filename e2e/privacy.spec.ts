import { readFile } from "node:fs/promises";
import type { Download, Page } from "@playwright/test";
import { expectNoA11yViolations, expectNoHorizontalScroll } from "./axe";
import { createSlots, createStudent, expect, saved, test } from "./fixtures";

// Os direitos e a retenção da política de privacidade: consentimento da ficha de saúde,
// cópia da ficha, "Baixar meus dados", "Mudar o nome" e o nome dos experimentais antigos.

const contentOf = async (download: Download) => readFile((await download.path())!, "utf8");

const openStudent = async (page: Page, name: string) => {
  await page.goto("/app/alunos");
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
};

const health = (page: Page) => page.getByRole("group", { name: "Saúde" });

test("a ficha de saúde só grava com a autorização marcada, e desmarcar apaga", async ({ page }) => {
  await createSlots(page);
  await createStudent(page, "Ana Saúde");
  await openStudent(page, "Ana Saúde");

  const injuries = health(page).getByRole("textbox", { name: "Lesões e condições" });
  const consent = health(page).getByRole("checkbox", { name: "O aluno autorizou guardar estes dados" });
  await expect(injuries).toBeDisabled();
  await consent.check();
  await injuries.fill("Hérnia de disco");
  await page.getByRole("button", { name: "Salvar aluno" }).click();
  await saved(page);

  await page.reload();
  await openStudent(page, "Ana Saúde");
  await expect(consent).toBeChecked();
  await expect(injuries).toHaveValue("Hérnia de disco");

  // revogar
  await consent.uncheck();
  await expect(injuries).toHaveValue("");
  await page.getByRole("button", { name: "Salvar aluno" }).click();
  await saved(page);
  await page.reload();
  await openStudent(page, "Ana Saúde");
  await expect(consent).not.toBeChecked();
  await expect(injuries).toHaveValue("");
  await expect(injuries).toBeDisabled();
});

test("baixar ficha pede confirmação e entrega a ficha do cliente em texto", async ({ page }) => {
  await createSlots(page);
  await createStudent(page, "Bia Cópia");
  await openStudent(page, "Bia Cópia");
  await health(page).getByRole("checkbox", { name: "O aluno autorizou guardar estes dados" }).check();
  await health(page).getByRole("textbox", { name: "Cirurgias" }).fill("Joelho, 2019");
  await page.getByRole("button", { name: "Salvar aluno" }).click();
  await saved(page);
  await openStudent(page, "Bia Cópia");

  await page.getByRole("button", { name: "Baixar ficha" }).click();
  await expect(page.getByRole("group", { name: "Baixar ficha?" })).toContainText("dados de saúde");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar o arquivo" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^ficha-bia-copia-\d{4}-\d{2}-\d{2}\.txt$/);
  const text = await contentOf(download);
  expect(text).toContain("Ficha de Bia Cópia");
  expect(text).toContain("Cirurgias: Joelho, 2019");
  expect(text).toMatch(/Consentimento para guardar estes dados: registrado em \d{2}\/\d{2}\/\d{4}/);
});

test("baixar meus dados entrega a conta e as fichas em JSON", async ({ page }) => {
  await createSlots(page);
  await createStudent(page, "Caio Export");
  await page.goto("/app/conta");
  await page.getByRole("button", { name: "Baixar meus dados" }).click();
  await expect(page.getByRole("group", { name: "Baixar meus dados?" })).toContainText("sai do app sem senha");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar o arquivo" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^encaixe-dados-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(await contentOf(download));
  expect(data).toMatchObject({ app: "agendamento-pilates", version: 1, account: { name: "Estúdio de Teste" } });
  expect(data.account.email).toMatch(/@exemplo\.test$/);
  expect(data.students.map((s: { name: string }) => s.name)).toEqual(["Caio Export"]);
  expect(data.slots.length).toBeGreaterThan(0);
});

test("mudar o nome da conta fica salvo", async ({ page }) => {
  await page.goto("/app/conta");
  await page.getByRole("button", { name: "Mudar o nome" }).click();
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Estúdio Renomeado");
  await page.getByRole("button", { name: "Salvar nome" }).click();
  await expect(page.getByRole("button", { name: "Mudar o nome" })).toBeFocused();
  await page.reload();
  await expect(page.getByRole("main").getByText("Estúdio Renomeado")).toBeVisible();
});

/** A segunda-feira mais recente (até hoje), às 6h, antes do primeiro horário da grade padrão. */
const mondayMorning = (weeksAgo: number) => {
  const date = new Date();
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) - weeksAgo * 7);
  date.setHours(6, 0, 0, 0);
  return date;
};

const bookTrial = async (page: Page, name: string) => {
  await page.goto("/app");
  // o relógio está numa segunda: a agenda abre nela, com o primeiro horário da grade padrão
  await page.getByRole("button", { name: "Encaixar aluno às 07:00" }).click();
  await page.getByRole("radio", { name: "Aula experimental" }).check();
  await page.getByRole("textbox", { name: "Nome de quem vai fazer a aula" }).fill(name);
  await page.getByRole("button", { name: "Encaixar", exact: true }).click();
  await saved(page);
};

test("o nome de quem fez aula experimental há mais de 90 dias vira Anônimo", async ({ page }) => {
  await createSlots(page);
  await page.clock.setFixedTime(mondayMorning(0));
  await bookTrial(page, "Visita Recente");
  await page.clock.setFixedTime(mondayMorning(18));
  await bookTrial(page, "Visita Antiga");
  await expect(page.getByText("Visita Antiga", { exact: true })).toBeVisible();

  // abrir o app de novo aplica o prazo no servidor
  await page.reload();
  await expect(page.getByRole("heading", { name: "Agenda", level: 1 })).toBeVisible();
  await expect(page.getByText("Visita Antiga", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Anônimo", { exact: true })).toBeVisible();

  await page.clock.setFixedTime(mondayMorning(0));
  await page.reload();
  await expect(page.getByText("Visita Recente", { exact: true })).toBeVisible();
});

test("avisa o cliente inativo há mais de 12 meses e apaga a ficha depois de confirmar", async ({ page }) => {
  await createSlots(page);
  await createStudent(page, "Dora Antiga");
  await openStudent(page, "Dora Antiga");
  await page.getByRole("checkbox", { name: "Aluno ativo" }).uncheck();
  await page.getByLabel("Aluno desde").fill("2020-01-01");
  await page.getByLabel("Saiu em").fill("2020-02-01");
  await page.getByRole("button", { name: "Salvar aluno" }).click();
  await saved(page);

  const notice = page.getByRole("region", { name: "1 aluno inativo sem registro há mais de 12 meses" });
  await expect(notice).toContainText("Dora Antiga, sem presença marcada, aluno desde 01/01/2020");
  await notice.getByRole("button", { name: "Excluir ficha de Dora Antiga" }).click();
  await notice.getByRole("button", { name: "Confirmar exclusão da ficha de Dora Antiga" }).click();
  await saved(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Alunos", level: 1 })).toBeVisible();
  await expect(page.getByText("Dora Antiga")).toHaveCount(0);
});

// As partes novas das telas (aviso de inativos, consentimento, confirmações de exportar e o
// campo do nome), nos dois temas e em 320 px.
for (const colorScheme of ["light", "dark"] as const) {
  test(`partes de privacidade sem violações de acessibilidade (tema ${colorScheme === "dark" ? "escuro" : "claro"})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 640 });
    await createSlots(page);
    await createStudent(page, "Eva Antiga");
    await openStudent(page, "Eva Antiga");
    await page.getByRole("checkbox", { name: "Aluno ativo" }).uncheck();
    await page.getByLabel("Aluno desde").fill("2020-01-01");
    await page.getByLabel("Saiu em").fill("2020-02-01");
    await page.getByRole("button", { name: "Salvar aluno" }).click();
    await saved(page);
    await expect(page.getByRole("region", { name: /inativo sem registro há mais de 12 meses/ })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectNoHorizontalScroll(page);

    await openStudent(page, "Eva Antiga");
    await page.getByRole("button", { name: "Baixar ficha" }).click();
    await expect(page.getByRole("group", { name: "Baixar ficha?" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectNoHorizontalScroll(page);

    await page.goto("/app/conta");
    await page.getByRole("button", { name: "Mudar o nome" }).click();
    await page.getByRole("button", { name: "Baixar meus dados" }).click();
    await expect(page.getByRole("group", { name: "Baixar meus dados?" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectNoHorizontalScroll(page);
  });
}
