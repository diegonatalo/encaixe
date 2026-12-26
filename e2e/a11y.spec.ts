import { test as anonymous, type Page } from "@playwright/test";
import { BUSINESS_SLUGS } from "@/lib/site";
import { expectNoA11yViolations, expectNoHorizontalScroll } from "./axe";
import { createSlots, createStudent, expect, saved, test } from "./fixtures";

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
  ...Object.values(BUSINESS_SLUGS).map((slug) => ({ path: `/para/${slug}`, heading: undefined })),
  { path: "/entrar", heading: "Entrar" },
  { path: "/cadastro", heading: /Criar/ },
  { path: "/privacidade", heading: /Privacidade/ },
];

const APP = [
  { path: "/app", heading: "Agenda" },
  { path: "/app/alunos", heading: "Alunos" },
  { path: "/app/horarios", heading: "Horários" },
  { path: "/app/planos", heading: "Planos" },
  { path: "/app/servicos", heading: "Serviços" },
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

// No celular a grade vira abas por dia, com um desenho que o desktop não mostra.
for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`390 px, tema ${colorScheme === "dark" ? "escuro" : "claro"}`, () => {
    test.use({ colorScheme, viewport: { width: 390, height: 844 } });
    test("telas do app no celular sem violações de acessibilidade", async ({ page }) => {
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

// Reflow (WCAG 1.4.10): em 320 px, que equivale a um zoom de 400%, nada rola para o lado.
anonymous.describe("320 px, sem login", () => {
  anonymous.use({ viewport: { width: 320, height: 640 } });
  for (const { path, heading } of PUBLIC) {
    anonymous(`${path} não rola para o lado`, async ({ page }) => {
      await page.goto(path);
      if (heading) await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expectNoHorizontalScroll(page);
    });
  }
});

test.describe("320 px, logado", () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test("telas do app não rolam para o lado", async ({ page }) => {
    await createSlots(page);
    await createStudent(page, "Ana Souza");
    for (const { path, heading } of APP) {
      await test.step(path, async () => {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        await expectNoHorizontalScroll(page);
      });
    }
  });
});

test("cada tela do app tem o próprio título na aba", async ({ page }) => {
  for (const [path, title] of [
    ["/app", "Agenda | Encaixe"],
    ["/app/alunos", "Alunos | Encaixe"],
    ["/app/horarios", "Horários | Encaixe"],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
  }
});

/** Abre a agenda numa segunda-feira, que tem horários na grade padrão. */
const openMonday = async (page: Page) => {
  await page.goto("/app");
  await page.getByRole("button", { name: /^Seg/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: /^Segunda/ })).toBeVisible();
};

test.describe("foco depois das ações", () => {
  test("encaixar aluno: o foco entra no formulário e volta ao botão", async ({ page }) => {
    await createSlots(page);
    await openMonday(page);
    const add = page.getByRole("button", { name: "Encaixar aluno às 07:00" });
    await add.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("radio", { name: "Reposição" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(add).toBeFocused();

    // experimental sem nome: o erro fica no campo, que recebe o foco
    await add.click();
    await page.getByRole("radio", { name: "Aula experimental" }).check();
    await page.getByRole("button", { name: "Encaixar", exact: true }).click();
    const guest = page.getByRole("textbox", { name: "Nome de quem vai fazer a aula" });
    await expect(guest).toBeFocused();
    await expect(guest).toHaveAttribute("aria-invalid", "true");
    await guest.fill("Visitante");
    await page.keyboard.press("Enter");
    await expect(add).toBeFocused();
    await saved(page);

    await page.getByRole("button", { name: /Remover aula experimental/ }).click();
    await expect(page.getByRole("heading", { level: 3, name: /^07:00/ })).toBeFocused();
  });

  test("ficha do aluno: abrir foca o título, voltar devolve o foco ao aluno", async ({ page }) => {
    await createSlots(page);
    await createStudent(page, "Ana Souza");
    const row = page.getByRole("button", { name: /^Ana Souza/ });
    await row.click();
    await expect(page.getByRole("heading", { level: 1, name: "Ana Souza" })).toBeFocused();
    await page.getByRole("button", { name: "Voltar" }).click();
    await expect(row).toBeFocused();
  });

  test("excluir conta: a senha recebe o foco e Esc devolve o foco ao botão", async ({ page }) => {
    await page.goto("/app/conta");
    const remove = page.getByRole("button", { name: "Excluir conta" });
    await remove.click();
    await expect(page.getByLabel("Sua senha")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(remove).toBeFocused();
  });
});

// Foco não encoberto (WCAG 2.4.11): no celular, o cabeçalho e a barra de abas são fixos.
test.describe("celular, foco visível", () => {
  test.use({ viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });
  test("o controle focado não fica sob as barras fixas", async ({ page }) => {
    await createSlots(page);
    await openMonday(page);
    const covered: string[] = [];
    // Tab pela agenda inteira e depois de volta (Shift+Tab), conferindo o ponto central de cada controle
    for (const key of [...Array(40).fill("Tab"), ...Array(40).fill("Shift+Tab")]) {
      await page.keyboard.press(key);
      const problem = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body || el.closest("nav, header")) return null;
        const box = el.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return hit && (el === hit || el.contains(hit)) ? null : (el.textContent ?? el.tagName).trim();
      });
      if (problem) covered.push(problem);
    }
    expect(covered).toEqual([]);
  });
});
