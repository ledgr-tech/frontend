import { render, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { LinhaComparacao } from "@/lib/mock-data";
import { Folha } from "../../(app)/e/[empresa]/fechamentos/folha";
import { montarRelatorio, type RelatorioDoFechamento } from "../../(app)/e/[empresa]/fechamentos/relatorio";
import { adaptarRelatorioPublico } from "./publico";

const decisao = {
  tipo: "valor_do_banco_aceito", texto: "Juros do boleto.", autor: "Ana",
  em: "2026-10-05T13:00:00Z", rodada: 1, situacao: "aprovada",
} as const;
const data = "2026-09-04";
const banco = "Boleto no banco";
const sistema = "Boleto no sistema";

const tarifa = { data: "2026-09-20", descricao: "Tarifa", texto: "Cobrança do banco." };

function relatorios(aceitas: number, legado: boolean, comJustificada = false) {
  const paresAceitos = aceitas > 0 ? 1 : 0;
  const pendentes = 2 - aceitas;
  const ressalva = pendentes ? "Boleto em análise." : null;
  const valorEmAberto = (aceitas === 0 ? 12 : 0) + (aceitas < 2 ? 13 : 0);
  const comum = { data: "04/09", dataISO: data, explicacao: null, historico: [] };
  const linhas: LinhaComparacao[] = [
    { ...comum, id: "1", descricao: "Venda A", status: "match_exato", valorBanco: 20, valorSistema: 20 },
    { ...comum, id: "2", descricao: "Venda B", status: "match_exato", valorBanco: 30, valorSistema: 30 },
    {
      ...comum, id: "3", descricao: banco, status: "divergente_valor", valorBanco: 12, valorSistema: null,
      decisao: aceitas >= 1 ? decisao : null,
    },
    {
      ...comum, id: "4", descricao: "", descricaoSistema: sistema, status: "divergente_valor", valorBanco: null, valorSistema: 13,
      decisao: aceitas === 2 ? decisao : null,
    },
    ...(comJustificada ? [{
      ...comum, id: "5", data: "20/09", dataISO: tarifa.data, descricao: tarifa.descricao, status: "tarifa_bancaria" as const, valorBanco: -9.9, valorSistema: null,
      decisao: { ...decisao, tipo: "justificada" as const, texto: tarifa.texto },
    }] : []),
  ];
  const interno = montarRelatorio({
    empresa: { razaoSocial: "Padaria Ltda", cnpj: "11222333000181" },
    fechamento: {
      competencia: "2026-09", estado: "fechado", ressalva, fechadoPor: "Ana", fechadoEm: "2026-10-06T15:20:00Z",
      reabertoPor: null, reabertoEm: null,
    },
    resumo: {
      pares: [{ extratoBancoId: "b", extratoSistemaId: "s", rodada: 1, arquivoBanco: "b.ofx", arquivoSistema: "s.csv" }],
      contagens: {
        total: 4, match_exato: 2, match_tolerancia: 0, match_agrupado: 0, divergente_valor: 2,
        duplicado: 0, divergente_data: 0, sem_correspondencia: 0, tarifa_bancaria: 0,
      },
      justificadas: 0, pendentes, linhasNaoLidas: 0, valorEmAberto,
      ...(legado ? {} : { valoresAceitos: aceitas, valoresAceitosPares: paresAceitos }),
    },
    conciliacoes: [{
      conciliacao: { id: "b", extratoSistemaId: "s", mes: "Setembro/2026", status: "fechada", linhas },
      truncada: false,
    }],
  });

  const pontas = [
    { descricao: banco, valor_banco: "12.00", valor_sistema: null },
    { descricao: sistema, valor_banco: null, valor_sistema: "13.00" },
  ].map((ponta) => ({
    ...ponta, data, situacao: "divergente_valor" as const,
  }));
  const publico = adaptarRelatorioPublico({
    empresa: { razao_social: "Padaria Ltda", cnpj: "11222333000181" },
    competencia: "2026-09", situacao: ressalva ? "fechado_com_ressalva" : "fechado", ressalva,
    fechado_por: "Ana", fechado_em: "2026-10-06T15:20:00Z",
    resumo: {
      total: 4, conciliadas: 2, justificadas: 0, pendentes, linhas_nao_lidas: 0, valor_em_aberto: valorEmAberto,
      categorias: { divergente_valor: 2 },
      ...(legado ? {} : { valores_aceitos: aceitas, valores_aceitos_pares: paresAceitos }),
    },
    pares: [{
      arquivo_banco: "b.ofx", arquivo_sistema: "s.csv", rodada: 1, truncada: false,
      justificadas: comJustificada ? [{
        data: tarifa.data, descricao: tarifa.descricao, valor_banco: "-9.90", valor_sistema: null, situacao: "tarifa_bancaria",
        justificativa: tarifa.texto, justificada_por: decisao.autor, justificada_em: decisao.em,
      }] : [],
      pendentes: pontas.slice(aceitas).map((ponta) => ({ ...ponta, justificativa: null, justificada_por: null, justificada_em: null })),
      ...(legado ? {} : {
        valores_aceitos: pontas.slice(0, aceitas).map((ponta) => ({
          ...ponta, observacao: decisao.texto, aceito_por: decisao.autor, aceito_em: decisao.em,
        })),
      }),
    }],
    link: { expira_em: "2026-11-05T00:00:00Z" },
  });
  return { interno, publico };
}

function lerFolha(relatorio: RelatorioDoFechamento) {
  const { container, unmount } = render(<Folha relatorio={relatorio} />);
  const folha = within(container);
  const justificadas = folha.queryByRole("table", { name: "Linhas justificadas" });
  const pendentes = folha.queryByRole("table", { name: "Linhas pendentes" });
  const dados = {
    conciliados: folha.getByText("Conciliados").nextElementSibling?.textContent,
    notaDosAceites: folha.queryByText(/valor do banco aceito.*contam como 1 conciliado/)?.textContent ?? null,
    justificadas: justificadas
      ? Array.from(justificadas.querySelectorAll("tbody tr"), (linha) => linha.textContent)
      : folha.getByText("Nenhuma linha justificada.").textContent,
    // A situação tem rótulo curto no app e longo no link. Comparamos data, descrição e valores.
    pendentes: pendentes ? Array.from(pendentes.querySelectorAll("tbody tr"), (linha) =>
      Array.from(linha.querySelectorAll("td")).slice(0, 4).map((celula) => celula.textContent),
    ) : [],
  };
  unmount();
  return dados;
}

describe("paridade da folha interna com o link público", () => {
  it.each([
    { caso: "duas pontas aceitas", aceitas: 2, legado: false, conciliados: "3", pendentes: [] },
    { caso: "só a ponta do banco aceita", aceitas: 1, legado: false, conciliados: "3", pendentes: [sistema] },
    { caso: "sem aceites", aceitas: 0, legado: false, conciliados: "2", pendentes: [banco, sistema] },
    { caso: "fechamento antigo", aceitas: 0, legado: true, conciliados: "2", pendentes: [banco, sistema] },
  ])("$caso", ({ aceitas, legado, conciliados, pendentes }) => {
    const { interno, publico } = relatorios(aceitas, legado);
    const app = lerFolha(interno);
    const link = lerFolha(publico);
    expect(link).toEqual(app);
    expect(app.conciliados).toBe(conciliados);
    // F5: 4 lançamentos, 3 conciliados e 0 pendentes não fecham a soma sem esta explicação
    if (aceitas === 0) expect(app.notaDosAceites).toBeNull();
    else expect(app.notaDosAceites).toContain(aceitas === 1 ? "1 linha com o valor do banco aceito" : "2 linhas com o valor do banco aceito");
    expect(app.pendentes.map((celulas) => celulas[1])).toEqual(pendentes);
    if (aceitas === 0) {
      expect(app.justificadas).toBe("Nenhuma linha justificada.");
    } else {
      expect(app.justificadas).toHaveLength(aceitas);
      [banco, sistema].slice(0, aceitas).forEach((descricao, indice) => {
        expect(app.justificadas?.[indice]).toContain(descricao);
        expect(app.justificadas?.[indice]).toContain("Valor do banco aceito: Juros do boleto.Ana · ");
      });
    }
  });

  it("justificada e aceita saem juntas, por data, nas duas folhas (#690)", () => {
    const { interno, publico } = relatorios(1, false, true);
    const app = lerFolha(interno).justificadas;
    expect(lerFolha(publico).justificadas).toEqual(app);
    expect(app).toHaveLength(2);
    expect(app?.[0]).toContain(banco);
    expect(app?.[1]).toContain(tarifa.descricao);
  });
});
