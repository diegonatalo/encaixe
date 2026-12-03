import { expect, saved, test } from "./fixtures";

// O "hoje" segue o fuso do estúdio, e não o do aparelho.

// Um notebook em UTC: lá já é terça, 24/11.
test.use({ timezoneId: "UTC" });

/** Segunda, 23/11, 23h30 em Brasília (00h30 de terça em Noronha). */
const NOW = new Date("2026-11-23T23:30:00-03:00");

test("o dia de hoje segue o fuso do estúdio e o fuso escolhido continua depois de recarregar", async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Segunda, 23/11/2026 (hoje)" })).toBeVisible();

  await page.goto("/app/horarios");
  const zone = page.getByRole("combobox", { name: /Fuso horário/ });
  await expect(zone).toHaveValue("America/Sao_Paulo");
  await zone.selectOption("America/Noronha");
  await page.getByRole("button", { name: "Salvar configurações" }).click();
  await saved(page);

  await page.reload();
  await expect(page.getByRole("combobox", { name: /Fuso horário/ })).toHaveValue("America/Noronha");
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Terça, 24/11/2026 (hoje)" })).toBeVisible();
});
