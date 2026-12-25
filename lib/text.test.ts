import { describe, expect, it } from "vitest";
import { foldText } from "@/lib/text";

describe("foldText", () => {
  it("ignora acento, cedilha e maiúscula", () => {
    expect(foldText("JOSÉ Conceição")).toBe("jose conceicao");
    expect(foldText("José")).toBe(foldText("jose"));
  });
});
