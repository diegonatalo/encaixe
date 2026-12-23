import { createSlots, createStudent, expect, test } from "./fixtures";

test("cadastra um aluno num horário e mantém depois de recarregar", async ({ page }) => {
  await createSlots(page);
  await createStudent(page, "Ana Teste");

  const list = page.getByRole("list").filter({ hasText: "Ana Teste" });
  await expect(list).toBeVisible();

  // Recarregar busca tudo do banco de novo.
  await page.reload();
  await expect(page.getByText("Ana Teste")).toBeVisible();

  // A ficha guarda o horário marcado.
  await page.getByRole("button", { name: /Ana Teste/ }).click();
  await expect(
    page.getByRole("group", { name: "Horários fixos" }).getByRole("checkbox").first(),
  ).toBeChecked();
});

test("não salva aluno sem nome", async ({ page }) => {
  await page.goto("/app/alunos");
  await page.getByRole("button", { name: "Novo aluno" }).click();
  await page.getByRole("button", { name: "Salvar aluno" }).click();
  await expect(page.getByText("Informe o nome.", { exact: true })).toBeVisible();
});

test("nascimento digitado pela metade avisa em vez de salvar sem data", async ({ page }) => {
  await page.goto("/app/alunos");
  await page.getByRole("button", { name: "Novo aluno" }).click();
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Ana Teste");
  await page.getByRole("textbox", { name: "Data de nascimento" }).pressSequentially("10");
  await page.getByRole("button", { name: "Salvar aluno" }).click();
  await expect(page.getByText("Informe uma data de nascimento válida.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Nome", exact: true })).toHaveValue("Ana Teste");
});
