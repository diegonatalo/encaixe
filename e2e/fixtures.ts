import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test";
import { paths } from "@/lib/paths";
import { SUBJECTS, emailTo } from "./outbox";

export const PASSWORD = "senha-de-teste-123";

/** E-mail único por teste: cada um começa com uma conta nova e vazia. */
export const uniqueEmail = () =>
  `e2e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}@exemplo.test`;

/** A tela inicial de quem entrou (e2e/account-email.spec.ts). */
export const HOME = paths.home;

/** Cria uma conta pela API do Better Auth, sem confirmar o e-mail (e sem sessão). */
export const signUpUnconfirmed = async (request: APIRequestContext, baseURL: string, email = uniqueEmail()) => {
  const response = await request.post("/api/auth/sign-up/email", {
    data: { name: "Estúdio de Teste", email, password: PASSWORD, callbackURL: paths.confirmEmail },
    headers: { origin: baseURL },
  });
  expect(response.ok(), await response.text()).toBe(true);
  return email;
};

/**
 * Cria uma conta pela API e abre o link de confirmação do e-mail, que já entra
 * na conta: o cookie de sessão fica no contexto do navegador do teste.
 */
export const signUpByApi = async (request: APIRequestContext, baseURL: string, email = uniqueEmail()) => {
  await signUpUnconfirmed(request, baseURL, email);
  const { link } = await emailTo(email, SUBJECTS.confirm);
  const confirmed = await request.get(link);
  expect(confirmed.url()).toContain(paths.confirmEmail);
  expect(confirmed.url()).not.toContain("error=");
  return email;
};

/** Entra pela tela de entrar, sem esperar o resultado (e2e/account-email.spec.ts). */
export const signInByForm = async (page: Page, email: string, password: string) => {
  await page.goto(paths.signIn);
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
};

/** Na primeira visita, a conta escolhe o ramo do negócio. */
export const chooseBusiness = async (page: Page, label: RegExp | string = "Estúdio de pilates") => {
  await page.goto("/app");
  await page.getByRole("radio", { name: label }).check();
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByRole("heading", { name: "Agenda", level: 1 })).toBeVisible();
  await saved(page);
};

/**
 * Testes do app: cada um roda com uma conta nova de estúdio de pilates, já
 * logada. Para testar sem login, use o `test` do próprio Playwright.
 */
export const test = base.extend({
  page: async ({ page, baseURL }, provide) => {
    await signUpByApi(page.request, baseURL!);
    await chooseBusiness(page);
    await provide(page);
  },
});

export { expect };

/** Espera as mudanças chegarem ao banco (o app marca com `data-saving` o que ainda está salvando). */
export const saved = (page: Page) => expect(page.locator("[data-saving]")).toHaveCount(0);

/** Cria a grade com os valores padrão do gerador e espera ela chegar ao banco. */
export const createSlots = async (page: Page) => {
  await page.goto("/app/horarios");
  const create = page.getByRole("button", { name: /^Criar \d+ horários?$/ });
  await expect(create).not.toHaveAttribute("aria-disabled", "true");
  await create.click();
  await expect(page.getByRole("main").getByRole("status").filter({ hasText: /criados?\./ })).toBeVisible();
  await saved(page);
};

/** Cadastra um aluno só com o nome, matriculado no primeiro horário da grade. */
export const createStudent = async (page: Page, name: string) => {
  await page.goto("/app/alunos");
  await page.getByRole("button", { name: "Novo aluno" }).click();
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill(name);
  await page.getByRole("group", { name: "Horários fixos" }).getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "Salvar aluno" }).click();
  await expect(page.getByRole("heading", { name: "Alunos", level: 1 })).toBeVisible();
  await saved(page);
};
