import { describe, expect, it } from "vitest";
import { BUSINESS_ORDER, BUSINESSES } from "@/lib/business";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import type { StudioState } from "@/lib/studio-changes";
import { createEmptyStudent } from "@/lib/students";
import type { Student } from "@/types/pilates";
import { accountExport, exportFileName, studentRecordText } from "./export";

const ana: Student = {
  ...createEmptyStudent("ana", "2025-02-01"),
  name: "Ana Souza",
  phone: "(11) 99999-0000",
  slotIds: ["s1"],
  health: { injuries: "Hérnia L4", surgeries: "", restrictions: "", medicalClearance: true, emergencyContact: "Rui 1199" },
  healthConsentAt: "2025-02-01",
  attention: "Evitar flexão",
  evolution: [{ id: "n1", date: "2025-03-10", text: "Melhorou a postura" }],
  monthlyFee: { planId: "p1", customAmount: null, dueDay: 5 },
};
const bia: Student = { ...createEmptyStudent("bia", "2025-01-01"), name: "Bia" };

const state: StudioState = {
  settings: DEFAULT_SETTINGS,
  plans: [{ id: "p1", name: "2x por semana", weeklyClasses: 2, amount: 280 }],
  slots: [{ id: "s1", weekday: 1, startTime: "08:00" }],
  students: [ana, bia],
  bookings: [
    { id: "b1", slotId: "s1", date: "2025-03-10", kind: "regular", status: "present", studentId: "ana", guestName: null },
    { id: "b2", slotId: "s1", date: "2025-03-17", kind: "regular", status: "absent", studentId: "bia", guestName: null },
    { id: "b3", slotId: "s1", date: "2025-03-17", kind: "trial", status: "present", studentId: null, guestName: "Caio" },
  ],
  blockedPeriods: [{ id: "x", startDate: "2025-12-24", endDate: "2025-12-26", reason: "Natal" }],
  payments: [
    { studentId: "ana", month: "2025-03", paid: true, paidAt: "2025-03-05", amount: 280 },
    { studentId: "bia", month: "2025-03", paid: false, paidAt: null, amount: 200 },
  ],
  services: [{ id: "sv1", name: "Corte", minutes: 40, price: 50 }],
  professionals: [
    { id: "pr1", name: "Duda", weekdays: [2, 3], start: "09:00", end: "19:00", pause: { start: "13:20", end: "14:00" } },
  ],
  appointments: [
    {
      id: "f1:2025-03-18", date: "2025-03-18", start: "10:40", minutes: 40, professionalId: "pr1", serviceId: "sv1",
      serviceName: "Corte", price: 50, studentId: "ana", guestName: null, status: "present", standingId: "f1",
    },
  ],
  standings: [
    { id: "f1", studentId: "ana", professionalId: "pr1", serviceId: "sv1", minutes: 40, weekday: 2, start: "10:40", since: "2025-03-11" },
  ],
  queue: [],
};

describe("accountExport", () => {
  it("leva a conta e todas as tabelas, com o app e a versão do formato", () => {
    const file = accountExport({ name: "Diego", email: "d@exemplo.test" }, state, "2026-12-10");
    expect(file).toMatchObject({ app: "agendamento-pilates", version: 1, exportedAt: "2026-12-10" });
    expect(file.account).toEqual({ name: "Diego", email: "d@exemplo.test" });
    // toEqual ignora as chaves com undefined: sobram só as tabelas
    expect({ ...file, app: undefined, version: undefined, exportedAt: undefined, account: undefined }).toEqual(state);
  });

  it("não leva nada além do nome e do e-mail da conta", () => {
    const account = { id: "u1", name: "Diego", email: "d@exemplo.test", token: "segredo" };
    expect(JSON.stringify(accountExport(account, state, "2026-12-10"))).not.toMatch(/segredo|u1/);
  });
});

describe("exportFileName", () => {
  it("sem acento, espaço nem símbolo", () => {
    expect(exportFileName(["ficha", "Ana Conceição da Silva!"], "2026-12-10", "txt")).toBe(
      "ficha-ana-conceicao-da-silva-2026-12-10.txt",
    );
  });
});

describe("studentRecordText", () => {
  const text = studentRecordText(ana, {
    business: BUSINESSES.pilates,
    state,
    exportedAt: "2026-12-10",
    siteName: "Encaixe",
  });

  it("traz a ficha, a saúde com o consentimento, as notas, os pagamentos e a agenda do cliente", () => {
    expect(text).toContain("Ficha de Ana Souza");
    expect(text).toContain("Exportada do Encaixe em 10/12/2026");
    expect(text).toContain("Telefone: (11) 99999-0000");
    expect(text).toContain("Contato de emergência: Rui 1199");
    expect(text).toContain("Segunda, 08:00");
    expect(text).toContain("Lesões e condições: Hérnia L4");
    expect(text).toContain("Cirurgias: —");
    expect(text).toContain("Tem liberação médica: sim");
    expect(text).toContain("Consentimento para guardar estes dados: registrado em 01/02/2025");
    expect(text).toContain("- 10/03/2025: Melhorou a postura");
    expect(text).toContain("Plano: 2x por semana");
    expect(text).toMatch(/março de 2025: pago em 05\/03\/2025/);
    expect(text).toContain("- 10/03/2025: presente");
  });

  it("não leva nada de outro cliente nem de quem veio uma vez", () => {
    expect(text).not.toMatch(/Bia|Caio|17\/03\/2025|Natal/);
  });

  it("no ramo sem ficha de saúde, não mostra a seção de quem não tem o que mostrar", () => {
    const barber = studentRecordText(bia, { business: BUSINESSES.barber, state, exportedAt: "2026-12-10", siteName: "Encaixe" });
    expect(barber).not.toMatch(/saúde|Consentimento|emergência|Objetivos/i);
  });

  it.each(BUSINESS_ORDER)("traz todo campo preenchido, mesmo de outro ramo (%s)", (type) => {
    const full: Student = {
      ...ana,
      goals: "Correr 5 km",
      health: { ...ana.health, surgeries: "Joelho 2020", restrictions: "Não pular" },
    };
    const text = studentRecordText(full, { business: BUSINESSES[type], state, exportedAt: "2026-12-10", siteName: "Encaixe" });
    for (const value of ["Hérnia L4", "Joelho 2020", "Não pular", "Tem liberação médica: sim", "Rui 1199", "Correr 5 km", "registrado em 01/02/2025"])
      expect(text).toContain(value);
  });
});
