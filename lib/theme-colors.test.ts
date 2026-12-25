import { beforeEach, describe, expect, it, vi } from "vitest";
import { themeScriptWithBar } from "@/lib/theme-colors";

const KEY = "agendamento-pilates:theme:v1";

describe("themeScriptWithBar", () => {
  beforeEach(() => {
    localStorage.clear();
    document.head.innerHTML = "";
  });

  it.each([
    ["dark", false, "#09090b"],
    ["light", true, "#fafafa"],
    [null, true, "#09090b"],
    [null, false, "#fafafa"],
  ])("escolha %s, sistema escuro %s: barra %s", (choice, systemDark, color) => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: systemDark } as MediaQueryList);
    if (choice) localStorage.setItem(KEY, choice);
    new Function(themeScriptWithBar(KEY))();
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute("content", color);
  });
});
