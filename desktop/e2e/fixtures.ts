import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, expect, test as base, type Browser, type Page } from "@playwright/test";
import { SITE_URL } from "@/lib/site";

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

type Target = { type: string; url: string; webSocketDebuggerUrl: string };

type Run = (expression: string) => Promise<unknown>;

/** Conecta à página do site, já carregada, para rodar código nela sem o Playwright no meio. */
const connectToSite = async (port: number) => {
  let target: Target | undefined;
  await expect(async () => {
    const targets: Target[] = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    target = targets.find(({ type, url }) => type === "page" && url === `${SITE_URL}/entrar`);
    expect(target).toBeDefined();
  }).toPass({ timeout: 30_000 });
  const socket = new WebSocket(target!.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = fail;
  });
  // Uma chamada por vez. `userGesture`: vale como um clique da pessoa.
  const run: Run = async (expression) => {
    const answer = new Promise<string>((done) => {
      socket.onmessage = ({ data }) => done(String(data));
    });
    const params = { expression, userGesture: true, returnByValue: true };
    socket.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params }));
    const { result } = JSON.parse(await answer);
    expect(result.exceptionDetails).toBeUndefined();
    return result.result.value;
  };
  await expect.poll(() => run("document.readyState"), { timeout: 30_000 }).toBe("complete");
  return { run, close: () => socket.close() };
};

type Fixtures = {
  profile: string;
  port: number;
  /** A janela controlada pelo Playwright. */
  app: Page;
  /**
   * A janela sem o Playwright, que ao conectar toma para si os downloads: com ele, o app nem
   * fica sabendo deles.
   */
  run: Run;
};

/** Cada teste abre o app com um perfil descartável, controlado pela porta de depuração do WebView2. */
export const test = base.extend<Fixtures>({
  // O Playwright exige a desestruturação no primeiro argumento.
  profile: async ({}, provide) => {
    const dir = mkdtempSync(path.join(tmpdir(), "encaixe-e2e-"));
    await provide(dir);
    // O WebView2 solta o perfil um instante depois de o app fechar.
    await rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  },
  port: async ({ profile }, provide) => {
    const port = await freePort();
    const child = spawn(EXE, [], {
      stdio: "inherit",
      env: { ...process.env, ENCAIXE_USER_DATA_DIR: profile, ENCAIXE_DEBUG_PORT: String(port) },
    });
    const exited = new Promise((done) => child.once("exit", done));
    await provide(port);
    if (child.exitCode === null && child.kill()) await exited;
  },
  app: async ({ port }, provide) => {
    let browser: Browser | undefined;
    await expect(async () => {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 5_000 });
      expect(browser.contexts()[0]?.pages()).toHaveLength(1);
    }).toPass({ timeout: 30_000 });
    await provide(browser!.contexts()[0].pages()[0]);
    await browser!.close();
  },
  run: async ({ port }, provide) => {
    const { run, close } = await connectToSite(port);
    await provide(run);
    close();
  },
});

export { expect };
