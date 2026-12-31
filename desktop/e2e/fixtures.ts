import { spawn, type ChildProcess } from "node:child_process";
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

type Site = {
  run: (expression: string) => Promise<unknown>;
  /** Clique do mouse de verdade: o WebView2 segura downloads seguidos sem uma ação da pessoa. */
  click: (selector: string) => Promise<void>;
};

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
  // Uma chamada por vez.
  const send = async (method: string, params: object) => {
    const answer = new Promise<string>((done) => {
      socket.onmessage = ({ data }) => done(String(data));
    });
    socket.send(JSON.stringify({ id: 1, method, params }));
    const { result, error } = JSON.parse(await answer);
    expect(error).toBeUndefined();
    return result;
  };
  const run: Site["run"] = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true });
    expect(exceptionDetails).toBeUndefined();
    return result.value;
  };
  const click: Site["click"] = async (selector) => {
    const [x, y] = (await run(`{
      const element = document.querySelector(${JSON.stringify(selector)});
      element.scrollIntoView({ block: "center", behavior: "instant" });
      const { x, y, width, height } = element.getBoundingClientRect();
      [x + width / 2, y + height / 2];
    }`)) as [number, number];
    for (const type of ["mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  };
  await expect.poll(() => run("document.readyState"), { timeout: 30_000 }).toBe("complete");
  return { run, click, close: () => socket.close() };
};

type Fixtures = {
  profile: string;
  port: number;
  /** O app aberto. */
  child: ChildProcess;
  /** A janela controlada pelo Playwright. */
  app: Page;
  /**
   * A janela sem o Playwright, que ao conectar toma para si os downloads: com ele, o app nem
   * fica sabendo deles.
   */
  site: Site;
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
  port: async ({}, provide) => provide(await freePort()),
  child: async ({ profile, port }, provide) => {
    const child = spawn(EXE, [], {
      stdio: "inherit",
      env: { ...process.env, ENCAIXE_USER_DATA_DIR: profile, ENCAIXE_DEBUG_PORT: String(port) },
    });
    const exited = new Promise((done) => child.once("exit", done));
    await provide(child);
    if (child.exitCode === null && child.kill()) await exited;
  },
  app: async ({ port, child }, provide) => {
    expect(child.pid).toBeDefined();
    let browser: Browser | undefined;
    await expect(async () => {
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 5_000 });
      expect(browser.contexts()[0]?.pages()).toHaveLength(1);
    }).toPass({ timeout: 30_000 });
    await provide(browser!.contexts()[0].pages()[0]);
    await browser!.close();
  },
  site: async ({ port, child }, provide) => {
    expect(child.pid).toBeDefined();
    const { close, ...site } = await connectToSite(port);
    await provide(site);
    close();
  },
});

export { expect };
