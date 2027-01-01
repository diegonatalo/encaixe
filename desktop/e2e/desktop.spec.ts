import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { SITE_URL } from "@/lib/site";
import { expect, test } from "./fixtures";

const opened = (profile: string) => {
  try {
    return readFileSync(path.join(profile, "opened.txt"), "utf8");
  } catch {
    return "";
  }
};

test("abre o site e pede o login", async ({ app }) => {
  await expect(app).toHaveURL(`${SITE_URL}/entrar`);
  await expect(app.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
});

test("o site não recebe acesso ao computador", async ({ app }) => {
  await expect(app).toHaveURL(`${SITE_URL}/entrar`);
  const answers = await app.evaluate(async () => {
    type Invoke = (command: string, args?: unknown) => Promise<unknown>;
    const { invoke } = (window as unknown as { __TAURI_INTERNALS__: { invoke: Invoke } }).__TAURI_INTERNALS__;
    const calls: [string, unknown?][] = [
      ["plugin:opener|open_url", { url: "https://example.com" }],
      ["plugin:window|close"],
      ["plugin:webview|print"],
    ];
    return Promise.all(calls.map(([command, args]) => invoke(command, args).then(() => "aceito", () => "negado")));
  });
  expect(answers).toEqual(["negado", "negado", "negado"]);
});

test("sem conexão, mostra a própria tela e volta com Tentar de novo", async ({ app }) => {
  await expect(app).toHaveURL(`${SITE_URL}/entrar`);
  await app.context().setOffline(true);
  // A navegação falha, e o app troca a página de erro do navegador pela dele.
  await app.goto(`${SITE_URL}/privacidade`).catch(() => {});
  await expect(app.getByRole("heading", { name: "Sem conexão" })).toBeVisible();
  const retry = app.getByRole("button", { name: "Tentar de novo" });
  await expect(retry).toBeFocused();
  await retry.click();
  await expect(app.getByRole("heading", { name: "Sem conexão" })).toBeVisible();

  await app.context().setOffline(false);
  // A volta da rede já reconecta sozinha; o clique só vale se o botão ainda estiver lá.
  await retry.click({ timeout: 2_000 }).catch(() => {});
  await expect(app).toHaveURL(`${SITE_URL}/entrar`);
});

test("uma página que não existe continua no site", async ({ app }) => {
  await expect(app).toHaveURL(`${SITE_URL}/entrar`);
  await app.goto(`${SITE_URL}/nao-existe`);
  await expect(app.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
});

/** O mesmo que clicar no X da janela. */
const closeWindow = (pid: number | undefined) =>
  execFileSync("powershell", ["-NoProfile", "-Command", `(Get-Process -Id ${pid}).CloseMainWindow()`]);

test("fechar a janela sem nada por salvar não pergunta", async ({ app, child }) => {
  await expect(app).toHaveURL(`${SITE_URL}/entrar`);
  closeWindow(child.pid);
  await expect.poll(() => child.exitCode, { timeout: 10_000 }).toBe(0);
});

test("fechar a janela com algo por salvar pergunta antes", async ({ app, child }) => {
  await expect(app).toHaveURL(`${SITE_URL}/entrar`);
  // O mesmo aviso de hooks/use-leave-warning.ts.
  await app.evaluate(() => window.addEventListener("beforeunload", (event) => event.preventDefault()));
  const ask = async () => {
    const asked = app.waitForEvent("dialog");
    closeWindow(child.pid);
    const dialog = await asked;
    expect(dialog.message()).toContain("ainda não foram salvas");
    // Uma resposta instantânea vale como "o sistema não consegue perguntar".
    await new Promise((done) => setTimeout(done, 600));
    return dialog;
  };
  await (await ask()).dismiss();
  await expect(app.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
  expect(child.exitCode).toBeNull();
  // A janela pode sumir antes de o Playwright confirmar a resposta.
  await (await ask()).accept().catch(() => {});
  await expect.poll(() => child.exitCode, { timeout: 10_000 }).toBe(0);
});

test("fechar de novo com a pergunta na tela não fecha nem pergunta outra vez", async ({ app, child }) => {
  await expect(app).toHaveURL(`${SITE_URL}/entrar`);
  await app.evaluate(() => window.addEventListener("beforeunload", (event) => event.preventDefault()));
  const asked = app.waitForEvent("dialog");
  closeWindow(child.pid);
  const dialog = await asked;
  let others = 0;
  app.on("dialog", () => others++);
  closeWindow(child.pid);
  // mais do que o app espera por uma página que não responde (PATIENCE em closing.rs)
  await new Promise((done) => setTimeout(done, 4_000));
  expect(child.exitCode).toBeNull();
  expect(others).toBe(0);
  await dialog.accept().catch(() => {});
  await expect.poll(() => child.exitCode, { timeout: 10_000 }).toBe(0);
});

test("links de fora abrem no navegador", async ({ site, profile }) => {
  await site.click('footer a[target="_blank"][href*="github.com"]');
  await expect.poll(() => opened(profile)).toBe("https://github.com/diegonatalo/encaixe");
  await site.run(`location.href = "https://wa.me/5511999999999"`);
  await expect.poll(() => opened(profile)).toBe("https://wa.me/5511999999999");
  // A janela continua no site.
  expect(await site.run("location.href")).toBe(`${SITE_URL}/entrar`);
});

test("baixa arquivos sem substituir os que existem", async ({ site, profile }) => {
  // Do mesmo jeito que components/export-button.tsx.
  await site.run(`{
    const button = document.createElement("button");
    button.id = "baixar";
    button.textContent = "Baixar";
    button.style.cssText = "position: fixed; inset: 0 auto auto 0; z-index: 9999; padding: 1rem";
    button.onclick = () => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob(["dados"], { type: "application/json" }));
      link.download = "meus dados.json";
      link.click();
    };
    document.body.append(button);
  }`);
  const download = () => site.click("#baixar");
  const folder = path.join(profile, "downloads");
  const files = () => {
    try {
      return readdirSync(folder).sort();
    } catch {
      return [];
    }
  };
  await download();
  await expect.poll(files).toEqual(["meus dados.json"]);
  await download();
  await expect.poll(files).toEqual(["meus dados (1).json", "meus dados.json"]);
  expect(readFileSync(path.join(folder, "meus dados.json"), "utf8")).toBe("dados");
});
