import { test as base, type Page } from "@playwright/test";
import { BUSINESSES } from "@/lib/business";
import { BUSINESS_SLUGS } from "@/lib/site";
import type { BusinessType } from "@/types/pilates";
import { chooseBusiness, createSlots, createStudent, expect, saved, signUpByApi, test } from "./fixtures";

// Gera os prints da landing em public/landing/, com alunos fictícios. Fica fora da suíte normal:
// rode com `SCREENSHOTS=1 pnpm test:e2e e2e/screenshots.spec.ts`.
test.skip(!process.env.SCREENSHOTS, "só com SCREENSHOTS=1");

const STUDENTS = ["Ana Lima", "Bruno Costa", "Carla Souza"];

for (const scheme of ["light", "dark"] as const) {
  test(`print da agenda (${scheme})`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: scheme });
    await createSlots(page);
    for (const name of STUDENTS) await createStudent(page, name);
    await page.goto("/app");
    // Os alunos de exemplo ficam no primeiro horário da grade (segunda-feira) a partir de hoje.
    await page.getByRole("button", { name: "Próxima semana" }).click();
    await page.getByRole("button", { name: /^segunda/i }).first().click();
    await page.waitForTimeout(1_000);
    const name = scheme === "light" ? "agenda-claro" : "agenda-escuro";
    await page.screenshot({ path: `public/landing/${name}.png` });
  });
}

// Um print por ramo, em public/landing/ramos/, para as landings de `/para/...`.

type Visit = { name: string; service: string; pro: string; start: string };
type Shop = { type: BusinessType; services: [name: string, minutes: number, price: number, gap?: [number, number]][]; team: string[]; visits: Visit[] };

const GRID: { type: BusinessType; people: string[][] }[] = [
  { type: "pilates", people: [["Ana Lima", "Bruno Costa", "Carla Souza"], ["Diana Melo", "Hugo Reis"], ["Paula Nunes"]] },
  { type: "personal", people: [["Marina Alves"], ["Otávio Reis"], ["Lucas Prado"], ["Sofia Rocha"]] },
  { type: "tutor", people: [["Helena Torres"], ["Miguel Dias"], ["Clara Pinto"], ["Davi Moura"]] },
  { type: "psychology", people: [["Paciente A."], ["Paciente B."], ["Paciente C."], ["Paciente D."]] },
];

const SHOPS: Shop[] = [
  {
    type: "barber",
    services: [["Corte", 40, 50], ["Barba", 30, 40], ["Corte e barba", 60, 80]],
    team: ["Caio", "Duda"],
    visits: [
      { name: "Igor Prado", service: "Corte e barba", pro: "Caio", start: "09:00" },
      { name: "Rui Barros", service: "Corte", pro: "Caio", start: "10:40" },
      { name: "Wesley Ramos", service: "Barba", pro: "Duda", start: "09:30" },
      { name: "Samuel Pires", service: "Corte", pro: "Duda", start: "10:00" },
    ],
  },
  {
    type: "manicure",
    services: [["Manutenção", 80, 120], ["Esmaltação", 40, 45], ["Alongamento", 120, 180]],
    team: ["Bianca"],
    visits: [
      { name: "Letícia Amaral", service: "Manutenção", pro: "Bianca", start: "09:00" },
      { name: "Joana Freitas", service: "Esmaltação", pro: "Bianca", start: "10:30" },
    ],
  },
  {
    type: "salon",
    services: [["Coloração", 120, 180, [40, 35]], ["Corte", 35, 70], ["Escova", 45, 60]],
    team: ["Lívia", "Nina"],
    visits: [
      { name: "Renata Couto", service: "Coloração", pro: "Lívia", start: "09:30" },
      { name: "Beatriz Luz", service: "Corte", pro: "Lívia", start: "10:10" },
      { name: "Marta Leal", service: "Escova", pro: "Nina", start: "09:15" },
    ],
  },
];

const shoot = async (page: Page, type: BusinessType) => {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/app");
    await page.waitForTimeout(1_000);
    const name = `${BUSINESS_SLUGS[type]}-${scheme === "light" ? "claro" : "escuro"}`;
    await page.screenshot({ path: `public/landing/ramos/${name}.png` });
  }
};

/** Segunda-feira, 11 de janeiro de 2027, 8h55 em Brasília: antes do expediente, a linha da hora não corta nenhum nome. */
const start = async (page: Page, baseURL: string, type: BusinessType) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.clock.setFixedTime(new Date("2027-01-11T11:55:00Z"));
  await signUpByApi(page.request, baseURL);
  await chooseBusiness(page, new RegExp(`^${BUSINESSES[type].label}`));
};

for (const { type, people } of GRID)
  base(`print de ${type}`, async ({ page, baseURL }) => {
    await start(page, baseURL!, type);
    await createSlots(page);
    const { client } = BUSINESSES[type];
    for (const [slot, names] of people.entries())
      for (const name of names) {
        await page.goto("/app/alunos");
        await page.getByRole("button", { name: `Novo ${client.one}` }).click();
        await page.getByRole("textbox", { name: "Nome", exact: true }).fill(name);
        await page.getByRole("group", { name: "Horários fixos" }).getByRole("checkbox").nth(slot).check();
        await page.getByRole("button", { name: `Salvar ${client.one}` }).click();
        await expect(page.getByRole("heading", { name: client.Many, level: 1 })).toBeVisible();
        await saved(page);
      }
    await shoot(page, type);
  });

for (const { type, services, team, visits } of SHOPS)
  base(`print de ${type}`, async ({ page, baseURL }) => {
    await start(page, baseURL!, type);
    await page.goto("/app/servicos");
    const number = (name: string) => page.getByRole("spinbutton", { name });
    for (const [name, minutes, price, gap] of services) {
      await page.getByRole("textbox", { name: "Nome", exact: true }).fill(name);
      await number("Duração (min)").fill(String(minutes));
      await number("Preço (R$)").fill(String(price));
      if (gap) {
        await page.getByRole("checkbox", { name: /Tem pausa/ }).check();
        await number("A pausa começa depois de (min)").fill(String(gap[0]));
        await number("Duração da pausa (min)").fill(String(gap[1]));
      }
      await page.getByRole("button", { name: "Adicionar serviço" }).click();
    }
    for (const name of team) {
      await page.getByRole("button", { name: "Adicionar profissional" }).click();
      await page.getByRole("textbox", { name: "Nome do profissional" }).fill(name);
      await page.getByRole("button", { name: "Salvar profissional" }).click();
    }
    await saved(page);
    await page.goto("/app");
    for (const visit of visits) {
      await page.getByRole("button", { name: "Novo atendimento" }).click();
      const guest = page.getByRole("radio", { name: "Cliente avulso" });
      if (await guest.count()) await guest.check();
      await page.getByRole("textbox", { name: /Nome do cliente/ }).fill(visit.name);
      await page.getByRole("radio", { name: new RegExp(`^${visit.service} \\d`) }).check();
      await page.getByRole("radio", { name: "Outro horário" }).check();
      await page.getByRole("combobox", { name: "Profissional" }).selectOption(visit.pro);
      await page.getByLabel("Hora", { exact: true }).fill(visit.start);
      await page.getByRole("button", { name: /^Marcar das/ }).click();
      await saved(page);
    }
    await shoot(page, type);
  });
