import { test as anonymous, type Page } from "@playwright/test";
import { expectNoA11yViolations } from "./axe";
import { createSlots, createStudent, expect, test } from "./fixtures";

type Scheme = "light" | "dark";

/** Espera o título da tela e confere o tema antes de rodar o axe. */
const check = async (page: Page, heading: string | RegExp, colorScheme: Scheme) => {
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  const html = expect(page.locator("html"));
  await (colorScheme === "dark" ? html.toHaveClass(/dark/) : html.not.toHaveClass(/dark/));
  await expectNoA11yViolations(page);
};

const PUBLIC = [
  { path: "/", heading: undefined },
  { path: "/entrar", heading: "Entrar" },
  { path: "/cadastro", heading: /Criar/ },
  { path: "/privacidade", heading: /Privacidade/ },
];

const APP = [
  { path: "/app", heading: "Agenda" },
  { path: "/app/alunos", heading: "Alunos" },
  { path: "/app/horarios", heading: "Horários" },
  { path: "/app/planos", heading: "Planos" },
  { path: "/app/conta", heading: "Conta" },
];

// Sem escolha salva, o tema segue o sistema: o colorScheme do navegador escolhe o tema.
for (const colorScheme of ["light", "dark"] as const) {
  const theme = colorScheme === "dark" ? "escuro" : "claro";

  anonymous.describe(`tema ${theme}, sem login`, () => {
    anonymous.use({ colorScheme });
    for (const { path, heading } of PUBLIC) {
      anonymous(`${path} sem violações de acessibilidade`, async ({ page }) => {
        await page.goto(path);
        await check(page, heading ?? /./, colorScheme);
      });
    }
  });

  test.describe(`tema ${theme}, logado`, () => {
    test.use({ colorScheme });
    // Uma conta para todas as telas do app, com grade e um aluno para as listas não ficarem vazias.
    test("telas do app sem violações de acessibilidade", async ({ page }) => {
      await createSlots(page);
      await createStudent(page, "Ana Souza");
      for (const { path, heading } of APP) {
        await test.step(path, async () => {
          await page.goto(path);
          await check(page, heading, colorScheme);
        });
      }
    });
  });
}
