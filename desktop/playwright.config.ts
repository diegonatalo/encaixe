import { defineConfig } from "@playwright/test";

const CI = Boolean(process.env.CI);

// Só no Windows, onde a janela é um Chromium (WebView2) que o Playwright controla.
// Roda o executável de `pnpm desktop:build` contra o site publicado, sem entrar em nenhuma conta.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: 2,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? "github" : "list",
  timeout: 60_000,
});
