import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountContext } from "@/hooks/use-account";

const authClient = vi.hoisted(() => ({
  signOut: vi.fn(),
  revokeOtherSessions: vi.fn(),
  deleteUser: vi.fn(),
  updateUser: vi.fn(),
}));
vi.mock("@/lib/auth-client", () => ({ authClient }));

import { AccountSection } from "@/components/account-section";

const assign = vi.fn();

const setup = () =>
  render(
    <AccountContext value={{ id: "ana", name: "Ana", email: "ana@exemplo.com" }}>
      <AccountSection />
    </AccountContext>,
  );

beforeEach(() => {
  vi.stubGlobal("location", { origin: "http://localhost:3000", assign });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("AccountSection", () => {
  it("mostra nome e e-mail da conta", () => {
    setup();
    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("ana@exemplo.com")).toBeInTheDocument();
  });

  it("sair encerra a sessão e volta para a página inicial", async () => {
    authClient.signOut.mockResolvedValue({ error: null });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(authClient.signOut).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith(new URL("http://localhost:3000/"));
  });

  it("se sair falhar, avisa e fica na tela", async () => {
    authClient.signOut.mockRejectedValue(new Error("offline"));
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível sair.");
    expect(assign).not.toHaveBeenCalled();
  });

  it("sair de todos os aparelhos encerra os outros e depois este", async () => {
    authClient.revokeOtherSessions.mockResolvedValue({ error: null });
    authClient.signOut.mockResolvedValue({ error: null });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sair de todos os aparelhos" }));
    expect(authClient.revokeOtherSessions).toHaveBeenCalled();
    expect(authClient.signOut).toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith(new URL("http://localhost:3000/"));
  });

  it("se não der para encerrar os outros aparelhos, avisa e continua na conta", async () => {
    authClient.revokeOtherSessions.mockRejectedValue(new Error("offline"));
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Sair de todos os aparelhos" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível sair.");
    expect(authClient.signOut).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("excluir a conta pede confirmação; cancelar não apaga nada", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    expect(screen.getByRole("group", { name: "Excluir a conta e todos os dados?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("group")).toBeNull();
    expect(authClient.deleteUser).not.toHaveBeenCalled();
  });

  const confirmWith = async (password: string) => {
    await userEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    await userEvent.type(screen.getByLabelText("Sua senha"), password);
    await userEvent.click(screen.getByRole("button", { name: "Excluir para sempre" }));
  };

  it("sem a senha, o botão de excluir fica desabilitado", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    const submit = screen.getByRole("button", { name: "Excluir para sempre" });
    expect(submit).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(submit);
    expect(authClient.deleteUser).not.toHaveBeenCalled();
  });

  it("abrir a confirmação leva o foco à senha; Esc fecha e devolve o foco", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Excluir conta" }));
    expect(screen.getByLabelText("Sua senha")).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.getByRole("button", { name: "Excluir conta" })).toHaveFocus();
  });

  it("confirmar com a senha exclui a conta e sai do app", async () => {
    authClient.deleteUser.mockResolvedValue({ error: null });
    setup();
    await confirmWith("minha-senha-123");
    expect(authClient.deleteUser).toHaveBeenCalledWith({
      password: "minha-senha-123",
      fetchOptions: { headers: { "x-account-id": "ana" } },
    });
    expect(assign).toHaveBeenCalledWith(new URL("http://localhost:3000/"));
  });

  it("senha errada avisa e não sai", async () => {
    authClient.deleteUser.mockResolvedValue({ error: { code: "INVALID_PASSWORD" } });
    setup();
    await confirmWith("errada-123");
    expect(await screen.findByRole("alert")).toHaveTextContent("Senha incorreta");
    expect(assign).not.toHaveBeenCalled();
    // a caixa fecha e o foco volta para "Excluir conta", não para o <body>
    expect(screen.getByRole("button", { name: "Excluir conta" })).toHaveFocus();
  });

  it("se outra conta entrou, avisa e não sai", async () => {
    authClient.deleteUser.mockResolvedValue({ error: { code: "ACCOUNT_CHANGED" } });
    setup();
    await confirmWith("minha-senha-123");
    expect(await screen.findByRole("alert")).toHaveTextContent("Outra conta entrou");
    expect(assign).not.toHaveBeenCalled();
  });

  it("muda o nome: abre o campo com o nome atual, salva e devolve o foco", async () => {
    authClient.updateUser.mockResolvedValue({ error: null });
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Mudar o nome" }));
    const field = screen.getByRole("textbox", { name: "Nome" });
    expect(field).toHaveFocus();
    expect(field).toHaveValue("Ana");
    await userEvent.clear(field);
    await userEvent.type(field, "  Ana Souza  ");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nome" }));
    expect(authClient.updateUser).toHaveBeenCalledWith({ name: "Ana Souza" });
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mudar o nome" })).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent("Nome salvo.");
  });

  it("nome vazio não é enviado; o erro fica ligado ao campo", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Mudar o nome" }));
    await userEvent.clear(screen.getByRole("textbox", { name: "Nome" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar nome" }));
    expect(authClient.updateUser).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveAccessibleDescription("Informe seu nome.");
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveFocus();
  });

  it("se salvar o nome falhar, avisa e mantém o nome antigo", async () => {
    authClient.updateUser.mockRejectedValue(new Error("offline"));
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Mudar o nome" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Nome" }), " Souza");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nome" }));
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveAccessibleDescription(/Não foi possível salvar o nome/);
    expect(screen.getByText("Ana")).toBeInTheDocument();
  });

  it("Esc cancela a mudança do nome", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Mudar o nome" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("textbox", { name: "Nome" })).toBeNull();
    expect(screen.getByRole("button", { name: "Mudar o nome" })).toHaveFocus();
  });

  it("diz como trocar o e-mail", () => {
    setup();
    expect(screen.getByRole("link", { name: /@/ })).toHaveAttribute("href", expect.stringMatching(/^mailto:/));
  });
});

