import { describe, expect, it } from "vitest";
import { BUSINESSES, BUSINESS_ORDER, businessOf, countOf, enrolledOf, hasModule, occupancyText, pickBusiness } from "@/lib/business";
import type { BusinessModule } from "@/lib/business";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { validateSettings } from "@/lib/settings";

describe("business", () => {
  it("lista os cinco ramos, cada um com o próprio tipo", () => {
    expect(BUSINESS_ORDER).toHaveLength(7);
    for (const type of BUSINESS_ORDER) expect(BUSINESSES[type].type).toBe(type);
  });

  it("as configurações sugeridas de cada ramo são válidas", () => {
    for (const type of BUSINESS_ORDER) {
      expect(validateSettings({ ...DEFAULT_SETTINGS, ...BUSINESSES[type].defaults, businessType: type }, []), type).toBeNull();
    }
  });

  it("conta sem ramo escolhido usa o vocabulário de pilates", () => {
    expect(businessOf(DEFAULT_SETTINGS).client.Many).toBe("Alunos");
    expect(businessOf({ businessType: "psychology" }).client.Many).toBe("Pacientes");
    expect(businessOf({ businessType: "barber" }).session.many).toBe("atendimentos");
  });

  it("conta no singular e no plural", () => {
    const { session } = BUSINESSES.psychology;
    expect(countOf(1, session)).toBe("1 sessão");
    expect(countOf(3, session)).toBe("3 sessões");
  });

  it("ao escolher o ramo com a grade vazia, aplica a duração e as vagas sugeridas", () => {
    expect(pickBusiness(DEFAULT_SETTINGS, "psychology", { hasSlots: false, empty: true })).toEqual({
      businessType: "psychology",
      agenda: "grid",
      sessionMinutes: 50,
      breakMinutes: 10,
      capacity: 1,
      timeZone: "America/Sao_Paulo",
    });
  });

  it("mantém o fuso escolhido ao trocar de ramo", () => {
    const current = { ...DEFAULT_SETTINGS, timeZone: "America/Manaus" };
    expect(pickBusiness(current, "barber", { hasSlots: false, empty: true }).timeZone).toBe("America/Manaus");
  });

  it("com horários já criados, só troca o ramo", () => {
    const current = { ...DEFAULT_SETTINGS, businessType: "pilates" as const };
    expect(pickBusiness(current, "barber", { hasSlots: true, empty: false })).toEqual({ ...current, businessType: "barber" });
  });
});

describe("agenda do ramo", () => {
  it("a barbearia nova começa na agenda por serviço, sem crédito de reposição", () => {
    const settings = pickBusiness(DEFAULT_SETTINGS, "barber", { hasSlots: false, empty: true });
    expect(settings.agenda).toBe("service");
    expect(hasModule(businessOf(settings), "makeup")).toBe(false);
  });

  it("com algo cadastrado, a agenda fica como está", () => {
    const grid = { ...DEFAULT_SETTINGS, businessType: "pilates" as const };
    expect(pickBusiness(grid, "barber", { hasSlots: false, empty: false }).agenda).toBe("grid");
    const service = { ...DEFAULT_SETTINGS, businessType: "barber" as const, agenda: "service" as const };
    expect(pickBusiness(service, "pilates", { hasSlots: false, empty: false }).agenda).toBe("service");
  });
});

describe("módulos", () => {
  const withModule = (module: BusinessModule) => BUSINESS_ORDER.filter((type) => hasModule(BUSINESSES[type], module));

  it("ficha de saúde em pilates, personal e psicologia", () => {
    expect(withModule("healthRecord")).toEqual(["pilates", "personal", "psychology"]);
  });

  it("retorno e pausa só nos ramos que atendem por serviço, e só na agenda por serviço", () => {
    expect(withModule("return")).toEqual(["barber", "manicure", "salon"]);
    expect(withModule("gap")).toEqual(["salon"]);
    expect(businessOf({ businessType: "salon", agenda: "service" }).modules).toEqual(["return", "gap"]);
    expect(businessOf({ businessType: "salon", agenda: "grid" }).modules).toEqual(["makeup"]);
  });

  it("reposição em todos os ramos", () => {
    expect(withModule("makeup")).toEqual(BUSINESS_ORDER);
  });

  it("só quem tem a ficha de saúde ligada tem os textos dela", () => {
    for (const type of BUSINESS_ORDER)
      expect(BUSINESSES[type].record !== null, type).toBe(hasModule(BUSINESSES[type], "healthRecord"));
  });
});

describe("occupancyText", () => {
  it("com uma vaga, o horário é livre ou ocupado", () => {
    expect(occupancyText(0, 1, BUSINESSES.psychology)).toBe("horário livre");
    expect(occupancyText(1, 1, BUSINESSES.barber)).toBe("horário ocupado");
  });

  it("com mais vagas, conta as livres e concorda com o ramo quando lota", () => {
    expect(occupancyText(1, 3, BUSINESSES.pilates)).toBe("1/3 ocupadas · 2 vagas livres");
    expect(occupancyText(2, 3, BUSINESSES.pilates)).toBe("2/3 ocupadas · 1 vaga livre");
    expect(occupancyText(3, 3, BUSINESSES.pilates)).toBe("3/3 ocupadas · lotada");
    expect(occupancyText(2, 2, BUSINESSES.personal)).toBe("2/2 ocupadas · lotado");
  });

  it("depois de reduzir as vagas, continua lotado em vez de mostrar vaga negativa", () => {
    expect(occupancyText(3, 2, BUSINESSES.barber)).toBe("3/2 ocupadas · lotado");
    expect(occupancyText(2, 1, BUSINESSES.psychology)).toBe("2/1 ocupadas · lotada");
  });
});

describe("enrolledOf", () => {
  it("concorda com o número de vagas", () => {
    expect(enrolledOf(0, 1, BUSINESSES.psychology.client)).toBe("0/1 paciente fixo");
    expect(enrolledOf(1, 3, BUSINESSES.pilates.client)).toBe("1/3 alunos fixos");
  });
});
