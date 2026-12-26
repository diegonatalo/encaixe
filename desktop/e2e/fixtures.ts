import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, expect, test as base, type Browser, type Page } from "@playwright/test";

const EXE = path.resolve(__dirname, "../../src-tauri/target/release/encaixe.exe");

const freePort = () =>
  new Promise<number>((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => done(port));
    });
  });

/** Cada teste abre o app com um perfil descartável, controlado pela porta de depuração do WebView2. */
export const test = base.extend<{ profile: string; app: Page }>({
  // O Playwright exige a desestruturação no primeiro argumento.
  profile: async ({}, provide) => {
    const dir = mkdtempSync(path.join(tmpdir(), "encaixe-e2e-"));
    await provide(dir);
    // O WebView2 solta o perfil um instante depois de o app fechar.
    await rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  },
  app: async ({ profile }, provide) => {
    const port = await freePort();
    const child = spawn(EXE, [], {
      stdio: "inherit",
      env: { ...process.env, ENCAIXE_USER_DATA_DIR: profile, ENCAIXE_DEBUG_PORT: String(port) },
    });
    const exited = new Promise((done) => child.once("exit", done));
    let browser: Browser | undefined;
    try {
      await expect(async () => {
        if (child.exitCode !== null) throw new Error(`O app fechou: código ${child.exitCode}`);
        browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 5_000 });
        expect(browser.contexts()[0]?.pages()).toHaveLength(1);
      }).toPass({ timeout: 30_000 });
      await provide(browser!.contexts()[0].pages()[0]);
    } finally {
      await browser?.close();
      if (child.exitCode === null && child.kill()) await exited;
    }
  },
});

export { expect };
