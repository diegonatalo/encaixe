import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authClient = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/lib/auth-client", () => ({ authClient }));

import { ConfirmEmailScreen } from "@/components/confirm-email-screen";

const title = (name: string) => screen.findByRole("heading", { level: 1, name });

beforeEach(() => void authClient.getSession.mockResolvedValue({ data: null }));
afterEach(() => window.history.replaceState(null, "", "/"));

describe("ConfirmEmailScreen", () => {
  it("vindo do link, com a sessão aberta, confirma e leva ao app", async () => {
    authClient.getSession.mockResolvedValue({ data: { user: { email: "ana@exemplo.com" } } });
    render(<ConfirmEmailScreen />);
    expect(await title("E-mail confirmado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir o app" })).toBeInTheDocument();
  });

  it("aberta sem sessão, não diz que a conta foi confirmada e manda entrar", async () => {
    render(<ConfirmEmailScreen />);
    expect(await title("Já está com o e-mail confirmado?")).toBeInTheDocument();
    expect(screen.queryByText(/Sua conta está confirmada/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Abrir o app" })).toBeNull();
    expect(screen.getByRole("main")).toHaveTextContent("Entre para continuar.");
  });

  it("se a conferência falhar, também não afirma nada", async () => {
    authClient.getSession.mockRejectedValue(new Error("offline"));
    render(<ConfirmEmailScreen />);
    expect(await title("Já está com o e-mail confirmado?")).toBeInTheDocument();
  });

  it("com o link vencido, avisa", async () => {
    window.history.replaceState(null, "", "/confirmar-email?error=INVALID_TOKEN");
    render(<ConfirmEmailScreen />);
    expect(await title("Link vencido")).toBeInTheDocument();
  });
});
