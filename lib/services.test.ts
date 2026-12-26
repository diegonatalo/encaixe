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
    expect(validateService({ ...draft, price: LIMITS.amount + 1 }, [])).toMatch(/passou de R\$ 1\.000\.000/);
  });
});

it("lista em ordem alfabética, com duração e preço", () => {
  expect(sortServices([corte, barba]).map((s) => s.id)).toEqual(["b", "a"]);
  expect(formatService(corte)).toMatch(/^40 min · R\$\s50,00$/);
});
