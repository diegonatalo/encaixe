import { describe, expect, it } from "vitest";
import { foldText, listText } from "@/lib/text";

describe("listText", () => {
  it("junta com vírgula e e, e corta o que passa do limite", () => {
    expect(listText(["Ana"])).toBe("Ana");
    expect(listText(["Ana", "Bia", "Caio"])).toBe("Ana, Bia e Caio");
    expect(listText(["Ana", "Bia", "Caio", "Duda"], 2)).toBe("Ana, Bia e mais 2");
  });
});

describe("foldText", () => {
  it("ignora acento, cedilha e maiúscula", () => {
    expect(foldText("JOSÉ Conceição")).toBe("jose conceicao");
    expect(foldText("José")).toBe(foldText("jose"));
  });
});
