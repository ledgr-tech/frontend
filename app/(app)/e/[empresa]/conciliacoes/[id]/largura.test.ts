import { describe, it, expect } from "vitest";
import type { LinhaComparacao } from "@/lib/mock-data";
import { larguraDoValor } from "./largura";

function linha(valorBanco: number | null, valorSistema: number | null): LinhaComparacao {
  return {
    id: `l-${valorBanco}-${valorSistema}`,
    descricao: "Lançamento",
    data: "04/09",
    valorBanco,
    valorSistema,
    status: "match_exato",
    explicacao: null,
    historico: [],
  };
}

describe("larguraDoValor", () => {
  it("keeps both columns at their default width below the millions", () => {
    expect(larguraDoValor([linha(-12640, -12604), linha(-123456.78, null), linha(null, 0.38)])).toEqual({
      larga: null,
      estreita: null,
    });
    // "R$ 1.234.567,89": 15 caracteres cabem nos 8rem da tabela estreita
    expect(larguraDoValor([linha(1234567.89, null)])).toEqual({ larga: null, estreita: null });
  });

  it("widens only the narrow column for 16 characters, which still fit the wide 10rem (#572)", () => {
    // "-R$ 1.234.567,89" e "R$ 12.345.678,90": ao lado do painel passavam 1px da coluna de 8rem
    expect(larguraDoValor([linha(-1234567.89, -1234567.89)])).toEqual({ larga: null, estreita: "8.75rem" });
    expect(larguraDoValor([linha(null, 12345678.9)])).toEqual({ larga: null, estreita: "8.75rem" });
  });

  it("widens both columns to the largest value of the whole conciliação, never shrinking them", () => {
    // "-R$ 12.345.678,90": 17 caracteres
    expect(larguraDoValor([linha(100, 100), linha(-12345678.9, -12345678.9)])).toEqual({
      larga: "11.28rem",
      estreita: "9.25rem",
    });
    // "R$ 123.456.789,00": a maior das duas colunas vale para as duas
    expect(larguraDoValor([linha(null, 123456789), linha(-12345678.9, null)]).larga).toBe("11.28rem");
    expect(larguraDoValor([linha(-123456789, null)])).toEqual({ larga: "11.87rem", estreita: "9.75rem" });
  });
});
