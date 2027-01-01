import { describe, expect, it } from "vitest";
import { LIMITS } from "@/lib/limits";
import { formatService, sortServices, validateService } from "@/lib/services";
import type { Service } from "@/types/pilates";

const corte: Service = { id: "a", name: "Corte", minutes: 40, price: 50 };
const barba: Service = { id: "b", name: "Barba", minutes: 30, price: 40 };

describe("validateService", () => {
  const draft = { name: "Sobrancelha", minutes: 15, price: 25 };

  it("aceita um serviço completo, e preço zero para cortesia", () => {
    expect(validateService(draft, [corte])).toBeNull();
    expect(validateService({ ...draft, price: 0 }, [corte])).toBeNull();
  });

  it("exige nome, e recusa um repetido sem diferenciar maiúsculas", () => {
    expect(validateService({ ...draft, name: " " }, [])).toMatch(/nome/);
    expect(validateService({ ...draft, name: " CORTE " }, [corte])).toMatch(/Já existe/);
    expect(validateService({ ...corte, price: 60 }, [corte], "a")).toBeNull();
  });

  it.each([4, 601, 12.5, Number.NaN])("recusa a duração %s", (minutes) => {
    expect(validateService({ ...draft, minutes }, [])).toMatch(/entre 5 e 600 minutos/);
  });

  it("recusa preço vazio, negativo ou acima do teto", () => {
    expect(validateService({ ...draft, price: Number.NaN }, [])).toMatch(/Informe o preço/);
    expect(validateService({ ...draft, price: -1 }, [])).toMatch(/Informe o preço/);
    expect(validateService({ ...draft, price: 33.333 }, [])).toMatch(/Informe o preço com até duas casas/);
    expect(validateService({ ...draft, price: LIMITS.amount + 1 }, [])).toMatch(/passou de R\$ 1\.000\.000/);
  });

  it("a pausa fica no meio, com serviço antes e depois", () => {
    const color = { ...draft, minutes: 120 };
    expect(validateService({ ...color, gap: { after: 40, minutes: 35 } }, [])).toBeNull();
    expect(validateService({ ...color, gap: { after: 5, minutes: 110 } }, [])).toBeNull();
    expect(validateService({ ...color, gap: { after: 0, minutes: 35 } }, [])).toMatch(/^A pausa deve começar/);
    expect(validateService({ ...color, gap: { after: 40, minutes: Number.NaN } }, [])).toMatch(/^A pausa deve durar/);
    expect(validateService({ ...color, gap: { after: 40, minutes: 80 } }, [])).toMatch(/antes do fim/);
  });

  it.each([0, 366, 1.5, Number.NaN])("recusa o prazo de %s dias para voltar", (returnDays) => {
    expect(validateService({ ...draft, returnDays }, [])).toMatch(/entre 1 e 365 dias/);
    expect(validateService({ ...draft, returnDays: 21 }, [])).toBeNull();
  });
});

it("lista em ordem alfabética, com duração e preço", () => {
  expect(sortServices([corte, barba]).map((s) => s.id)).toEqual(["b", "a"]);
  expect(formatService(corte)).toMatch(/^40 min · R\$\s50,00$/);
  expect(formatService({ ...corte, minutes: 120, gap: { after: 40, minutes: 35 } })).toMatch(/pausa de 35 min$/);
});
