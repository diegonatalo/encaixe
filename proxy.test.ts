// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

const request = (init: { method?: string; headers?: Record<string, string> } = {}) =>
  proxy(new NextRequest("https://exemplo.test/app/tela", init));

describe("proxy", () => {
  it("sem o cookie de sessão, manda para o login com o caminho de volta", () => {
    const location = new URL(request().headers.get("location")!);
    expect(location.pathname).toBe("/entrar");
    expect(location.searchParams.get("de")).toBe("/app/tela");
  });

  it("deixa passar quem tem o cookie", () => {
    expect(request({ headers: { cookie: "better-auth.session_token=x" } }).headers.get("location")).toBeNull();
  });

  it("deixa a Server Action responder que a conta saiu, em vez de redirecionar a gravação", () => {
    expect(request({ method: "POST", headers: { "next-action": "abc" } }).headers.get("location")).toBeNull();
  });
});
