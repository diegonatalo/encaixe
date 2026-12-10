import { describe, expect, it } from "vitest";
import { fieldOfError } from "@/lib/field-error";

const RULES = { name: ["Informe o nome", "O nome passou"], amount: ["Informe um valor"] } as const;

describe("fieldOfError", () => {
  it("acha o campo pelo começo da mensagem", () => {
    expect(fieldOfError("Informe o nome do plano.", RULES)).toBe("name");
    expect(fieldOfError("O nome passou de 80 caracteres.", RULES)).toBe("name");
    expect(fieldOfError("Informe um valor de mensalidade maior que zero.", RULES)).toBe("amount");
  });

  it("devolve null sem mensagem ou quando ela não é de um campo", () => {
    expect(fieldOfError(null, RULES)).toBeNull();
    expect(fieldOfError("Já existe um plano com esse nome.", RULES)).toBeNull();
  });
});
