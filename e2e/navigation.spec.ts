import { expect, test as publicTest, type Page } from "@playwright/test";
import { DESKTOP_DOWNLOAD_URL, ROUTES } from "@/lib/site";
import { test } from "./fixtures";

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
};

const PAGES = [
  { path: "/app", heading: "Agenda" },
  { path: "/app/alunos", heading: "Alunos" },
  { path: "/app/horarios", heading: "Horários" },
  { path: "/app/planos", heading: "Planos" },
  { path: "/app/conta", heading: "Conta" },
];

for (const { path, heading } of PAGES) {
  test(`abre ${path} sem erros no console`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

const robotsMeta = (page: Page) => page.locator('meta[name="robots"]');

publicTest("as páginas do sitemap podem aparecer na busca", async ({ page }) => {
  for (const route of ROUTES) {
    expect((await page.goto(route))?.status(), route).toBe(200);
    await expect(robotsMeta(page), route).toHaveCount(0);
  }
});

publicTest("as telas da conta ficam fora da busca", async ({ page }) => {
  for (const route of ["/entrar", "/cadastro", "/recuperar-senha", "/redefinir-senha", "/confirmar-email"]) {
    await page.goto(route);
    await expect(robotsMeta(page), route).toHaveAttribute("content", /noindex/);
  }
});

test("o app logado fica fora da busca", async ({ page }) => {
  for (const { path } of PAGES) {
    await page.goto(path);
    await expect(robotsMeta(page), path).toHaveAttribute("content", /noindex/);
  }
});

test("endereço desconhecido mostra a página 404", async ({ page }) => {
  const response = await page.goto("/nao-existe");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await page.getByRole("link", { name: "Abrir a agenda" }).click();
  await expect(page.getByRole("heading", { name: "Agenda", level: 1 })).toBeVisible();
});

publicTest("a página inicial apresenta o app e leva a criar a conta", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Tudo se encaixa/);
  await page.getByRole("main").getByRole("link", { name: "Criar conta grátis" }).first().click();
  await expect(page).toHaveURL("/cadastro");
  await expect(page.getByRole("heading", { name: "Criar conta", level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

publicTest("o botão Abrir o app do hero pede login", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Abrir o app" }).click();
  await expect(page).toHaveURL("/entrar");
});

publicTest("a página inicial cabe num celular estreito, sem rolagem horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

publicTest("a página inicial leva à landing do ramo, e ela às outras", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Ver o Encaixe para salões de beleza" }).click();
  await expect(page).toHaveURL("/para/salao-de-beleza");
  await expect(page).toHaveTitle("Agenda para salões de beleza | Encaixe");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Enquanto a cor age/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /opengraph-image/);
  await page.getByRole("navigation", { name: "Outros ramos" }).getByRole("link", { name: "Barbearia" }).click();
  await expect(page).toHaveURL("/para/barbearia");
  await page.getByRole("main").getByRole("link", { name: "Criar conta grátis" }).first().click();
  await expect(page).toHaveURL("/cadastro");
  expect(errors).toEqual([]);
});

publicTest("a página inicial e a de um ramo levam ao download do app desktop", async ({ page }) => {
  for (const path of ["/", "/para/barbearia"]) {
    await page.goto(path);
    const link = page.getByRole("main").getByRole("link", { name: /Baixe o app para Windows, macOS ou Linux/ });
    await expect(link, path).toHaveAttribute("href", DESKTOP_DOWNLOAD_URL);
  }
});

publicTest("um ramo que não existe mostra a página 404", async ({ page }) => {
  await page.goto("/para/nao-existe");
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await expect(robotsMeta(page).first()).toHaveAttribute("content", /noindex/);
});

publicTest("os endereços antigos redirecionam para dentro do app", async ({ request }) => {
  for (const [path, target] of [
    ["/alunos", "/app/alunos"],
    ["/planos", "/app/planos"],
    ["/horarios", "/app/horarios"],
    ["/backup", "/app/conta"],
    ["/app/backup", "/app/conta"],
  ]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(308);
    expect(response.headers().location, path).toBe(target);
  }
});

for (const { path, heading } of [
  { path: "/privacidade", heading: "Privacidade" },
  { path: "/termos", heading: "Termos de uso" },
]) {
  publicTest(`abre ${path} pelo rodapé sem erros no console`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await page.getByRole("contentinfo").getByRole("link", { name: heading }).click();
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

for (const { path, heading } of [
  { path: "/entrar", heading: "Entrar" },
  { path: "/cadastro", heading: "Criar conta" },
]) {
  publicTest(`abre ${path} sem erros no console`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("o termo de consentimento abre pela tela de alunos", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/app/alunos");
  await page.getByRole("link", { name: "termo de consentimento" }).click();
  await expect(page).toHaveURL("/termos/consentimento");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Termo de consentimento/);
  await expect(page.getByRole("button", { name: "Imprimir o termo" })).toBeVisible();
  expect(errors).toEqual([]);
});
