import { describe, expect, it } from "vitest";
import { dataDoFiltro, enderecoDaLista, formatarValor, origemDoEvento } from "./cobranca";

describe("cobrança no painel", () => {
  it("formata centavos na moeda da Stripe", () => {
    expect(formatarValor(-1, "BRL").replace(/\s/g, " ")).toBe("-R$ 0,01");
    expect(formatarValor(145, "usd")).toBe((1.45).toLocaleString("pt-BR", { style: "currency", currency: "USD" }));
    expect(formatarValor(14900, "brl").replace(/\s/g, " ")).toBe("R$ 149,00");
  });

  it("só aceita data AAAA-MM-DD no filtro", () => {
    expect(dataDoFiltro("2026-11-03")).toBe("2026-11-03");
    expect(dataDoFiltro("03/11/2026")).toBeUndefined();
    expect(dataDoFiltro(undefined)).toBeUndefined();
  });

  it("monta o endereço sem filtros vazios nem a página 1", () => {
    expect(enderecoDaLista("/admin/pagamentos", { status: "falhou", desde: "", pagina: "3" }, 1)).toBe("/admin/pagamentos?status=falhou");
    expect(enderecoDaLista("/admin/pagamentos", {}, 2)).toBe("/admin/pagamentos?pagina=2");
  });
});

describe("a origem de um evento da conta", () => {
  it("é o operador quando há um; sem ele, a origem com nome legível, e a conta pelo próprio resgate", () => {
    expect(origemDoEvento({ operador: "Ana", origem: "operador" })).toBe("Ana");
    expect(origemDoEvento({ operador: null, origem: "conta" })).toBe("Própria conta");
    expect(origemDoEvento({ operador: null, origem: "painel_stripe" })).toBe("Painel da Stripe");
    expect(origemDoEvento({ operador: null, origem: "nova_origem" })).toBe("nova_origem");
  });
});
