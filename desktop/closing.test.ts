import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

/** Roda o script como o app roda: o valor da última expressão é a resposta. */
const run = (file: string): unknown =>
  window.eval(readFileSync(path.join(process.cwd(), "src-tauri/src", file), "utf8"));

describe("fechar a janela do app desktop", () => {
  afterEach(() => vi.restoreAllMocks());

  it("pergunta ao site do mesmo jeito que o navegador ao fechar a aba", () => {
    expect(run("unsaved.js")).toBe(false);
    const warn = (event: Event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    expect(run("unsaved.js")).toBe(true);
    window.removeEventListener("beforeunload", warn);
    expect(run("unsaved.js")).toBe(false);
  });

  it("fecha com o sim, fica com o não, e fecha quando o sistema não consegue perguntar", () => {
    const answering = (answer: boolean, after: number) => {
      let now = 0;
      vi.spyOn(performance, "now").mockImplementation(() => now);
      window.confirm = vi.fn(() => {
        now += after;
        return answer;
      });
      return run("confirm.js");
    };
    expect(answering(true, 2_000)).toBe(true);
    expect(answering(false, 2_000)).toBe(false);
    expect(answering(false, 1)).toBe(true);
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("ainda não foram salvas"));
  });
});
