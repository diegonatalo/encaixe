import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("SITE_URL", () => {
  it.each(["", undefined])("com a variável %j, vale o endereço padrão", async (value) => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", value);
    expect((await import("@/lib/site")).SITE_URL).toBe("https://dn-encaixe.vercel.app");
  });

  it("com um domínio próprio, tira a barra do fim", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://exemplo.test/");
    expect((await import("@/lib/site")).SITE_URL).toBe("https://exemplo.test");
  });
});
