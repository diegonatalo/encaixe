import type { Page } from "@playwright/test";
import { expectNoA11yViolations, expectNoHorizontalScroll } from "./axe";
import { chooseBusiness, expect, saved, signUpByApi } from "./fixtures";
import { test as base } from "@playwright/test";

// Caixa, comissão e clube: do cadastro ao recebimento, numa conta nova de barbearia.

const test = base.extend({
  page: async ({ page, baseURL }, provide) => {
    await signUpByApi(page.request, baseURL!);
    await chooseBusiness(page, /Barbearia/);
    await provide(page);
  },
});

/** O atendimento na agenda; durante a hora dele, o botão diz "Agora" antes do nome. */
const at = (range: string, name: string) => new RegExp(`${range}( Agora)? ${name}`);

const go = (page: Page, name: string) => page.getByRole("navigation").getByRole("link", { name }).click();

/** Um serviço, um profissional com 50% de comissão, um clube e dois atendimentos de hoje. */
const setUp = async (page: Page) => {
  await go(page, "Serviços");
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Corte");
  await page.getByRole("spinbutton", { name: "Duração (min)" }).fill("40");
  await page.getByRole("spinbutton", { name: "Preço (R$)" }).fill("50");
  await page.getByRole("button", { name: "Adicionar serviço" }).click();
  await page.getByRole("button", { name: "Adicionar profissional" }).click();
  await page.getByRole("textbox", { name: "Nome do profissional" }).fill("Caio");
  await page.getByRole("spinbutton", { name: "Comissão (%)" }).fill("50");
  await page.getByRole("button", { name: "Salvar profissional" }).click();
  await page.getByRole("button", { name: "Adicionar plano" }).click();
  await page.getByRole("textbox", { name: "Nome do plano" }).fill("Clube do corte");
  await page.getByRole("spinbutton", { name: "Mensalidade (R$)" }).fill("160");
  await page.getByRole("button", { name: "Salvar plano" }).click();
  await go(page, "Clientes");
  await page.getByRole("button", { name: "Novo cliente" }).click();
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Igor Prado");
  await page.getByRole("checkbox", { name: "Cobrar mensalidade" }).check();
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await saved(page);
  await go(page, "Agenda");
  // hora digitada: não depende da hora em que o teste roda
  for (const [guest, start] of [[null, "09:00"], ["Rui", "09:40"]] as const) {
    await page.getByRole("button", { name: "Novo atendimento" }).click();
    if (guest) {
      await page.getByRole("radio", { name: "Cliente avulso" }).check();
      await page.getByRole("textbox", { name: /Nome do cliente/ }).fill(guest);
    }
    await page.getByRole("radio", { name: "Outro horário" }).check();
    await page.getByLabel("Hora").fill(start);
    await page.getByRole("button", { name: new RegExp(`^Marcar das ${start}`) }).click();
  }
  await saved(page);
};

test("recebe pelo clube e em Pix, muda a hora, e o caixa continua lá depois de recarregar", async ({ page }) => {
  await setUp(page);
  await page.getByRole("button", { name: at("09:40 às 10:20", "Rui") }).click();
  await page.getByRole("button", { name: "Mudar horário" }).click();
  await page.getByRole("radio", { name: "Outro horário" }).check();
  await page.getByLabel("Hora").fill("10:30");
  await page.getByRole("button", { name: /^Mudar para .* às 10:30 com Caio$/ }).click();
  await page.getByRole("button", { name: at("10:30 às 11:10", "Rui") }).click();
  await page.getByRole("button", { name: /^Receber R\$/ }).click();
  await page.getByRole("button", { name: "Voltar" }).click();
  await page.getByRole("button", { name: /Igor Prado/ }).click();
  await page.getByRole("button", { name: "Usar o clube" }).click();
  await saved(page);

  await page.goto("/app/caixa");
  await expect(page.getByRole("heading", { name: /^R\$\s50,00 recebidos hoje$/ })).toBeVisible();
  // 50 do Pix mais 40 do clube (160 por 4 cortes), pela metade
  await expect(page.getByRole("row", { name: /^Total 2 R\$\s90,00 R\$\s45,00$/ })).toBeVisible();
});

test("dois aparelhos não usam o mesmo último atendimento do clube", async ({ page, context }) => {
  await setUp(page);
  await go(page, "Serviços");
  await page.getByRole("button", { name: "Editar plano Clube do corte" }).click();
  await page.getByRole("spinbutton", { name: "Atendimentos por mês" }).fill("1");
  await page.getByRole("button", { name: "Salvar plano" }).click();
  await go(page, "Agenda");
  await page.getByRole("button", { name: "Novo atendimento" }).click();
  await page.getByRole("radio", { name: "Outro horário" }).check();
  await page.getByLabel("Hora").fill("10:20");
  await page.getByRole("button", { name: /^Marcar das 10:20/ }).click();
  await saved(page);

  const other = await context.newPage();
  await other.goto("/app");
  await other.getByRole("button", { name: at("10:20 às 11:00", "Igor Prado") }).click();
  await expect(other.getByRole("button", { name: "Usar o clube" })).toBeVisible();

  await page.getByRole("button", { name: at("09:00 às 09:40", "Igor Prado") }).click();
  await page.getByRole("button", { name: "Usar o clube" }).click();
  await saved(page);

  await other.getByRole("button", { name: "Usar o clube" }).click();
  await expect(other.getByText(/uso do clube para a sua última alteração/)).toBeVisible();
});

test("a mensalidade recebida com outro valor entra no caixa com ele", async ({ page }) => {
  await setUp(page);
  await go(page, "Clientes");
  await page.getByRole("button", { name: /marcar mensalidade de Igor Prado/ }).click();
  await expect(page.getByRole("button", { name: /^Receber R\$/ })).toBeFocused();
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoA11yViolations(page);
  await expectNoHorizontalScroll(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  const form = page.getByRole("form", { name: "Receber mensalidade de Igor Prado" });
  await form.getByRole("spinbutton", { name: "Valor (R$)" }).fill("150");
  await page.keyboard.press("Enter");
  await saved(page);
  await page.reload();
  await expect(page.getByRole("button", { name: /desfazer pagamento de Igor Prado/ })).toBeVisible();
  await go(page, "Caixa");
  await expect(page.getByRole("heading", { name: /^R\$\s150,00 recebidos hoje$/ })).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`tema ${colorScheme === "dark" ? "escuro" : "claro"}`, () => {
    test.use({ colorScheme });
    test("recebimento, troca de hora, caixa e clube sem violações nem rolagem lateral", async ({ page }) => {
      await setUp(page);
      const check = async (name: string) => {
        for (const width of [1280, 390, 320]) {
          await page.setViewportSize({ width, height: 800 });
          await expectNoHorizontalScroll(page);
          await expectNoA11yViolations(page);
          const dir = process.env.SHOTS;
          if (dir && width !== 320) await page.screenshot({ path: `${dir}/${name}-${colorScheme}-${width}.png`, fullPage: true });
        }
        await page.setViewportSize({ width: 1280, height: 800 });
      };
      await page.getByRole("button", { name: /Igor Prado/ }).click();
      await check("recebimento");
      await page.getByRole("button", { name: "Mudar horário" }).click();
      await check("mudar");
      await page.getByRole("button", { name: "Voltar" }).click();
      await page.getByRole("button", { name: "Usar o clube" }).click();
      await page.getByRole("button", { name: "Voltar" }).click();
      await page.getByRole("button", { name: /Rui/ }).click();
      await page.getByRole("button", { name: /^Receber R\$/ }).click();
      await page.getByRole("button", { name: "Voltar" }).click();
      await check("agenda");
      await go(page, "Caixa");
      await check("caixa");
      await page.getByRole("button", { name: "Ver o mês" }).click();
      await check("caixa-mes");
      await go(page, "Serviços");
      await page.getByRole("button", { name: "Editar plano Clube do corte" }).click();
      await check("servicos");
      await go(page, "Clientes");
      await page.getByRole("button", { name: /^Igor Prado/ }).click();
      await check("ficha");
    });
  });
}
