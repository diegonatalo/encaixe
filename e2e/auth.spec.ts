import { expect, test } from "@playwright/test";
import { expectNoA11yViolations } from "./axe";
import { PASSWORD, chooseBusiness, createSlots, createStudent, saved, signUpByApi, uniqueEmail } from "./fixtures";
import { SUBJECTS, emailTo } from "./outbox";

const title = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("heading", { name, level: 1 });

const signIn = async (page: import("@playwright/test").Page, email: string, password = PASSWORD) => {
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
};

test("sem login, o app manda para entrar e volta para a página pedida depois", async ({ page, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await chooseBusiness(page);
  await page.context().clearCookies();

  await page.goto("/app/alunos");
  await expect(page).toHaveURL("/entrar?de=%2Fapp%2Falunos");
  await signIn(page, email);
  await expect(page).toHaveURL("/app/alunos");
  await expect(title(page, "Alunos")).toBeVisible();
});

test("cria a conta pela tela, confirma pelo e-mail, e os dados ficam na conta", async ({ page }) => {
  const email = uniqueEmail();
  await page.goto("/cadastro");
  await page.getByRole("textbox", { name: "Nome" }).fill("Estúdio da Ana");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta" }).click();

  // sem confirmar, não entra: a tela pede para abrir o e-mail
  await expect(title(page, "Confira seu e-mail")).toBeVisible();
  await expect(page.getByRole("main")).toContainText(email);
  await expectNoA11yViolations(page);
  await page.goto("/app");
  await expect(page).toHaveURL("/entrar");

  const { link } = await emailTo(email, SUBJECTS.confirm);
  await page.goto(link);
  await expect(page).toHaveURL("/confirmar-email");
  await expect(title(page, "E-mail confirmado")).toBeVisible();
  await page.getByRole("link", { name: "Abrir o app" }).click();
  await expect(page).toHaveURL("/app");
  await expect(title(page, "Boas-vindas ao Encaixe")).toBeVisible();
  await chooseBusiness(page);

  await createSlots(page);
  await createStudent(page, "Aluna da Ana");

  await page.goto("/app/conta");
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/app");
  await expect(page).toHaveURL("/entrar");

  await signIn(page, email);
  await expect(page).toHaveURL("/app");
  await page.goto("/app/alunos");
  await expect(page.getByText("Aluna da Ana")).toBeVisible();
});

test("senha errada mostra o erro e não entra", async ({ page, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await page.context().clearCookies();
  await page.goto("/entrar");
  await signIn(page, email, "senha-errada-000");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("E-mail ou senha incorretos.");
  await expect(page).toHaveURL("/entrar");
});

test("não cria duas contas com o mesmo e-mail e avisa a dona da conta por e-mail", async ({ page, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await page.context().clearCookies();
  await page.goto("/cadastro");
  await page.getByRole("textbox", { name: "Nome" }).fill("Outro estúdio");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill("outra-senha-123");
  await page.getByRole("button", { name: "Criar conta" }).click();
  // a tela responde igual a um cadastro novo, para não revelar quem tem conta
  await expect(title(page, "Confira seu e-mail")).toBeVisible();
  const { link } = await emailTo(email, SUBJECTS.existing);
  expect(new URL(link).pathname).toBe("/recuperar-senha");

  // a senha da conta continua a de antes
  await page.goto("/entrar");
  await signIn(page, email, "outra-senha-123");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("E-mail ou senha incorretos.");
});

test("uma conta não vê os alunos de outra", async ({ browser, baseURL }) => {
  const ana = await browser.newContext({ baseURL });
  const anaPage = await ana.newPage();
  await signUpByApi(anaPage.request, baseURL!);
  await chooseBusiness(anaPage);
  await createSlots(anaPage);
  await createStudent(anaPage, "Só da Ana");

  const bia = await browser.newContext({ baseURL });
  const biaPage = await bia.newPage();
  await signUpByApi(biaPage.request, baseURL!);
  await chooseBusiness(biaPage);
  await biaPage.goto("/app/alunos");
  await expect(biaPage.getByText("Nenhum aluno cadastrado ainda.")).toBeVisible();
  await expect(biaPage.getByText("Só da Ana")).toHaveCount(0);

  await ana.close();
  await bia.close();
});

test("excluir a conta apaga tudo e não deixa entrar de novo", async ({ page, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await chooseBusiness(page);
  await createSlots(page);
  await createStudent(page, "Aluna que some");
  await page.goto("/app/conta");
  await page.getByRole("button", { name: "Excluir conta" }).click();
  await page.getByLabel("Sua senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Excluir para sempre" }).click();
  await expect(page).toHaveURL("/");

  await page.goto("/entrar");
  await signIn(page, email);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("E-mail ou senha incorretos.");
});

test("o ramo escolhido muda os nomes do app e fica salvo na conta", async ({ page, baseURL }) => {
  await signUpByApi(page.request, baseURL!);
  await chooseBusiness(page, /Psicólogo/);
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Pacientes" }).click();
  await expect(title(page, "Pacientes")).toBeVisible();

  await page.goto("/app/conta");
  await page.getByRole("radio", { name: /Barbearia/ }).check();
  await page.getByRole("button", { name: "Trocar o tipo de negócio" }).click();
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Clientes" })).toBeVisible();

  await saved(page);
  await page.reload();
  await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Clientes" })).toBeVisible();
});

test("excluir a conta com a senha errada não apaga nada", async ({ page, baseURL }) => {
  await signUpByApi(page.request, baseURL!);
  // conta nova começa escolhendo o ramo, numa tela que fica por cima do app
  await chooseBusiness(page);
  await page.goto("/app/conta");
  await page.getByRole("button", { name: "Excluir conta" }).click();
  await page.getByLabel("Sua senha").fill("senha-errada-123");
  await page.getByRole("button", { name: "Excluir para sempre" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Senha incorreta. A conta não foi excluída.");

  await page.reload();
  await expect(page.getByRole("button", { name: "Excluir conta" })).toBeVisible();
});

test("sair de todos os aparelhos tira a conta dos outros navegadores", async ({ page, browser, baseURL }) => {
  const email = await signUpByApi(page.request, baseURL!);
  await chooseBusiness(page);
  // outro aparelho, com a mesma conta
  const other = await browser.newContext({ baseURL });
  const otherPage = await other.newPage();
  await otherPage.goto("/entrar");
  await signIn(otherPage, email);
  await expect(otherPage).toHaveURL("/app");

  await page.goto("/app/conta");
  await page.getByRole("button", { name: "Sair de todos os aparelhos" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/app");
  await expect(page).toHaveURL(/\/entrar/);
  // o cookie do outro aparelho continua lá, mas a sessão não vale mais
  await otherPage.goto("/app/conta");
  await expect(otherPage).toHaveURL(/\/entrar/);
  await other.close();
});

test("sessão encerrada em outro aparelho: a tela avisa e guarda a ficha, que é salva ao entrar de novo", async ({
  page,
  playwright,
  baseURL,
}) => {
  const email = await signUpByApi(page.request, baseURL!);
  await chooseBusiness(page);
  await page.goto("/app/alunos");
  await page.getByRole("button", { name: "Novo aluno" }).click();
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Ana Teste");

  const other = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL! } });
  expect((await other.post("/api/auth/sign-in/email", { data: { email, password: PASSWORD } })).ok()).toBe(true);
  expect((await other.post("/api/auth/revoke-other-sessions", { data: {} })).ok()).toBe(true);
  await other.dispose();

  await page.getByRole("button", { name: "Salvar aluno" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "a sua sessão terminou" })).toBeVisible();
  await expect(page).toHaveURL("/app/alunos");
  await expect(page.getByRole("button", { name: /Ana Teste/ })).toBeVisible();

  // o cookie velho não atrapalha a entrada em outra aba
  const tab = await page.context().newPage();
  await tab.goto("/app");
  await expect(tab).toHaveURL(/\/entrar/);
  await signIn(tab, email);
  await expect(tab).toHaveURL("/app");
  // tenta já; sozinho ele também tentaria, em alguns segundos
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await saved(page);
  await page.reload();
  await expect(page.getByRole("button", { name: /Ana Teste/ })).toBeVisible();
});

test("o que a pessoa digita antes de a página carregar não se perde", async ({ page }) => {
  // Internet lenta: o HTML chega antes do JavaScript.
  let release = () => {};
  const loaded = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\.js(\?|$)/, async (route) => {
    await loaded;
    await route.continue();
  });

  await page.goto("/cadastro", { waitUntil: "commit" });
  const name = page.getByRole("textbox", { name: "Nome", exact: true });
  const email = page.getByRole("textbox", { name: "E-mail" });
  await name.fill("Ana");
  await email.fill("ana@exemplo.com");
  release();
  // o botão só liga depois que a página carrega
  await expect(page.getByRole("button", { name: "Criar conta" })).toBeEnabled();
  await page.getByLabel("Senha", { exact: true }).fill("senha-forte-1");
  await expect(name).toHaveValue("Ana");
  await expect(email).toHaveValue("ana@exemplo.com");
});
