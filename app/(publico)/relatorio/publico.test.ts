import { describe, expect, it } from "vitest";
import { adaptarRelatorioPublico, type RelatorioPublicoAPI } from "./publico";

const base: RelatorioPublicoAPI = {
  empresa: { razao_social: "Padaria Ltda", cnpj: "11222333000181" },
  competencia: "2026-09",
  situacao: "fechado_com_ressalva",
  fechado_em: "2026-10-05T12:00:00Z",
  fechado_por: "Ana",
  ressalva: "Falta um extrato",
  resumo: { total: 10, conciliadas: 8, justificadas: 1, pendentes: 1, linhas_nao_lidas: 0, valor_em_aberto: "12.50", categorias: { duplicado: 1 } },
  pares: [
    {
      arquivo_banco: "b.ofx",
      arquivo_sistema: "s.csv",
      rodada: 1,
      justificadas: [
        { data: "2026-09-04", descricao: "Tarifa", valor_banco: "-9.90", valor_sistema: null, situacao: "tarifa_bancaria", justificativa: "Cobrança do banco", justificada_por: "Ana", justificada_em: "2026-10-01T10:00:00Z" },
      ],
      pendentes: [],
      truncada: false,
    },
  ],
  link: { expira_em: "2026-11-05T00:00:00Z" },
};

describe("adaptarRelatorioPublico", () => {
  it("vira o mesmo relatório da página do app", () => {
    const r = adaptarRelatorioPublico(base);
    expect(r.situacao).toBe("Fechado com ressalva");
    expect(r.titulo).toBe("Setembro de 2026");
    expect(r.valorEmAberto).toBe(12.5);
    expect(r.categorias).toHaveLength(5);
    expect(r.categorias.find((c) => c.status === "duplicado")?.quantidade).toBe(1);
    expect(r.categorias.find((c) => c.status === "tarifa_bancaria")?.quantidade).toBe(0);
    expect(r.pares[0].justificadas?.[0]).toMatchObject({ data: "04/09/2026", valorBanco: -9.9, valorSistema: null, decididoPor: "Ana" });
  });
});

describe("os lotes conciliados por soma no relatório público (backend #131)", () => {
  it("vêm do resumo, 0 no fechamento de antes", () => {
    expect(adaptarRelatorioPublico({ ...base, resumo: { ...base.resumo, agrupamentos: 2 } }).agrupamentos).toBe(2);
    expect(adaptarRelatorioPublico(base).agrupamentos).toBe(0);
  });
});

describe("o valor do banco aceito no relatório público (backend #217)", () => {
  type Linha = NonNullable<RelatorioPublicoAPI["pares"][number]["valores_aceitos"]>[number];
  // o formato de `_linha_valor_aceito` (app/services/relatorio_publico.py do backend)
  const banco: Linha = {
    data: "2026-09-04", descricao: "Boleto no banco", valor_banco: "12.00", valor_sistema: null,
    situacao: "divergente_valor", observacao: "Juros do boleto.", aceito_por: "Ana", aceito_em: "2026-10-05T13:00:00Z",
  };
  const sistema: Linha = { ...banco, descricao: "Boleto no sistema", valor_banco: null, valor_sistema: "11.00" };

  function comAceites(aceites: Linha[]) {
    return adaptarRelatorioPublico({ ...base, pares: [{ ...base.pares[0], valores_aceitos: aceites }] });
  }

  it("conta uma vez o par com as duas pontas aceitas", () => {
    const resumo = { ...base.resumo, conciliadas: 2, valores_aceitos: 2, valores_aceitos_pares: 1 };
    expect(adaptarRelatorioPublico({ ...base, resumo }).conciliadas).toBe(3);
  });

  it("lista as duas pontas com a justificativa comum, por data e valor, e aceita a decisão sem texto", () => {
    const decisao = { justificativa: "Valor do banco aceito: Juros do boleto.", decididoPor: "Ana", decididoEm: "2026-10-05T13:00:00Z" };
    expect(comAceites([banco, sistema]).pares[0].justificadas).toMatchObject([
      { descricao: "Tarifa", justificativa: "Cobrança do banco" },
      { ...decisao, valorBanco: null, valorSistema: 11 },
      { ...decisao, valorBanco: 12, valorSistema: null },
    ]);
    // a data decide antes de virar "05/08/2026", que como texto viria depois de "04/09/2026"
    expect(comAceites([{ ...banco, data: "2026-08-05" }]).pares[0].justificadas?.map((l) => l.data)).toEqual(["05/08/2026", "04/09/2026"]);
    const semTexto = comAceites([{ ...banco, observacao: null }]);
    expect(semTexto.pares[0].justificadas?.[1]).toMatchObject({ ...decisao, justificativa: "Valor do banco aceito" });
  });

  it("preserva a contagem e a única justificativa do fechamento antigo", () => {
    const r = adaptarRelatorioPublico(base);
    expect(r.conciliadas).toBe(8);
    expect(r.pares[0].justificadas).toMatchObject([{ descricao: "Tarifa", justificativa: "Cobrança do banco" }]);
  });

  it("deixa fora do relatório os campos restritos do aceite", () => {
    const aceite = { ...banco, decisao: "valor_do_banco_aceito", lote_id: "lote-sigiloso", valor_aceito: "12.00", autor_email: "ana@exemplo.com" } as Linha;
    const json = JSON.stringify(comAceites([aceite]));
    expect(json).not.toContain("lote-sigiloso");
    expect(json).not.toContain("valor_aceito");
    expect(json).not.toContain("ana@exemplo.com");
  });
});
