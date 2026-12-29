import { describe, expect, it } from "vitest";
import { valorParaOBackend } from "./valor-da-linha";

describe("valorParaOBackend", () => {
  it.each([
    ["1234,56", "1234.56"],
    ["1.234,56", "1234.56"],
    ["-45,90", "-45.90"],
    ["120.50", "120.50"],
    ["-120.50", "-120.50"],
    ["200", "200"],
    ["+45,90", "45.90"],
    [" 1.234,56 ", "1234.56"],
    [",50", "0.50"],
  ])("%s → %s", (bruto, esperado) => {
    expect(valorParaOBackend(bruto)).toBe(esperado);
  });

  it.each(["", "abc", "12,604,00", "1,234.56", "1.23,45", "1234,", "1.234.56,7"])(
    "recusa o que é ambíguo ou não é número: %s",
    (bruto) => {
      expect(valorParaOBackend(bruto)).toBeNull();
    },
  );
});
