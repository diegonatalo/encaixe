import { act, fireEvent, screen } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { AuthForm } from "@/components/auth-form";

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

it("guarda o que foi digitado antes de a página carregar, mesmo quando outro campo muda", () => {
  const form = <AuthForm mode="sign-up" onSubmit={vi.fn(async () => null)} />;
  const container = document.createElement("div");
  container.innerHTML = renderToString(form);
  document.body.append(container);
  screen.getByLabelText<HTMLInputElement>("Nome").value = "Ana";
  screen.getByLabelText<HTMLInputElement>("E-mail").value = "ana@exemplo.com";

  act(() => {
    root = hydrateRoot(container, form);
  });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "senha-forte-1" } });

  expect(screen.getByLabelText("Nome")).toHaveValue("Ana");
  expect(screen.getByLabelText("E-mail")).toHaveValue("ana@exemplo.com");
});
