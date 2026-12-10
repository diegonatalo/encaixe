import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const authClient = vi.hoisted(() => ({ sendVerificationEmail: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ authClient }));

import { CheckEmail } from "@/components/check-email";
import { SITE_NAME } from "@/lib/site";

afterEach(() => {
  vi.clearAllMocks();
});

describe("CheckEmail", () => {
  it("leva o foco ao título e muda o <title> da aba", () => {
    document.title = "Criar conta";
    const { unmount } = render(<CheckEmail email="ana@exemplo.com" reason="sign-up" />);
    expect(screen.getByRole("heading", { level: 1, name: "Confira seu e-mail" })).toHaveFocus();
    expect(document.title).toBe(`Confira seu e-mail | ${SITE_NAME}`);
    unmount();
    expect(document.title).toBe("Criar conta");
  });

  it("reenviar deixa o botão focável e ignora cliques durante o envio", async () => {
    let finish: (value: { error: null }) => void = () => {};
    authClient.sendVerificationEmail.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    render(<CheckEmail email="ana@exemplo.com" reason="unverified" />);
    // a região de status já existe antes do aviso
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    await user.click(screen.getByRole("button", { name: "Reenviar e-mail" }));
    const sending = screen.getByRole("button", { name: "Enviando…" });
    expect(sending).toHaveAttribute("aria-disabled", "true");
    expect(sending).toHaveFocus();
    await user.click(sending);
    expect(authClient.sendVerificationEmail).toHaveBeenCalledOnce();

    finish({ error: null });
    expect(await screen.findByText(/Enviamos outro link/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reenviar e-mail" })).toHaveFocus();
  });
});
