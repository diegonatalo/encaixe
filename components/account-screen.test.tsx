import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderStudio, resetStudio, seed } from "@/components/studio-test-utils";
import { createEmptyStudent } from "@/lib/students";

vi.mock("@/lib/auth-client", () => ({ authClient: {} }));

import { AccountScreen } from "@/components/account-screen";

const blobs: Blob[] = [];

beforeEach(() => {
  resetStudio();
  blobs.length = 0;
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: vi.fn((blob: Blob) => {
        blobs.push(blob);
        return "blob:dados";
      }),
      revokeObjectURL: vi.fn(),
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AccountScreen: baixar meus dados", () => {
  it("avisa que o arquivo tem dados de saúde e baixa a conta e as fichas em JSON", async () => {
    seed("students", [{ ...createEmptyStudent("a", "2026-01-01"), name: "Ana" }]);
    const user = userEvent.setup();
    renderStudio(<AccountScreen />);

    await user.click(screen.getByRole("button", { name: "Baixar meus dados" }));
    expect(screen.getByRole("group", { name: "Baixar meus dados?" })).toHaveTextContent(/dados de saúde/);
    expect(blobs).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Baixar o arquivo" }));

    expect(blobs).toHaveLength(1);
    const data = JSON.parse(await blobs[0].text());
    expect(data).toMatchObject({
      app: "agendamento-pilates",
      version: 1,
      account: { name: "Pessoa de Teste", email: "teste@exemplo.test" },
      students: [expect.objectContaining({ name: "Ana" })],
    });
    expect(screen.getByText(/^Arquivo encaixe-dados-\d{4}-\d{2}-\d{2}\.json baixado\.$/)).toHaveAttribute("role", "status");
  });
});
