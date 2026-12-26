import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");
const published = /"(https:\/\/[^"]+)"/.exec(read("lib/site.ts"))?.[1];
const config = JSON.parse(read("src-tauri/tauri.conf.json"));
const print = JSON.parse(read("src-tauri/capabilities/print.json"));

describe("app desktop", () => {
  it("abre o mesmo endereço do site em todos os arquivos", () => {
    expect(published).toMatch(/^https:/);
    expect(read("src-tauri/src/window.rs")).toContain(`pub const SITE: &str = "${published}";`);
    expect(read("desktop/ui/connect.js")).toContain(`const SITE = "${published}";`);
    expect(config.app.security.csp["connect-src"]).toBe(published);
    expect(print.remote.urls).toEqual([`${published}/*`]);
  });

  it("o site só recebe a impressão, e só no macOS", () => {
    expect(config.app.security.capabilities).toEqual(["print"]);
    expect(config.app.withGlobalTauri).toBe(false);
    expect(print.permissions).toEqual(["core:webview:allow-print"]);
    expect(print.platforms).toEqual(["macOS"]);
  });
});
