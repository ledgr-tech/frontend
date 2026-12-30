import { createElement } from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Execucao } from "@/lib/adaptadores";
import { COLUNAS_DO_HISTORICO, HistoricoPorConciliacao, linhasDoHistorico } from "./por-conciliacao";
import { serialDoExcel } from "@/lib/planilha";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock("../conciliacoes/acoes", () => ({
  buscarNoHistorico: vi.fn(),
}));

function execucao(parcial: Partial<Execucao>): Execucao {
  return {
    id: "e1",
    extratoBancoId: "b",
    extratoSistemaId: "s",
    arquivoBanco: "sicredi.ofx",
    arquivoSistema: "erp.csv",
    executadaEm: "2026-09-24T17:02:11Z",
    lancamentos: 140,
    acerto: 70,
    divergencias: { divergente_valor: 42 },
    toleranciaDias: 1,
    atual: true,
    justificadas: 0,
    periodoInicio: null,
    ...parcial,
  };
}

describe("selo da conciliação no Histórico", () => {
  it.each([
    { divergencias: { divergente_valor: 1, divergente_data: 2 }, justificadas: 1, rotulo: "2 pendências", tom: "risco" },
    { divergencias: { duplicado: 1 }, justificadas: 0, rotulo: "1 pendência", tom: "risco" },
    { divergencias: { sem_correspondencia: 1, divergente_data: 1 }, justificadas: 0, rotulo: "2 pendências", tom: "atencao" },
    { divergencias: { tarifa_bancaria: 1 }, justificadas: 0, rotulo: "1 pendência", tom: "atencao" },
    { divergencias: { divergente_valor: 1 }, justificadas: 1, rotulo: "Sem pendência", tom: "ok" },
  ])("exibe $rotulo com o tom $tom", ({ divergencias, justificadas, rotulo, tom }) => {
    render(createElement(HistoricoPorConciliacao, { execucoes: [execucao({ divergencias, justificadas })] }));
    const folha = screen.getByRole("button", { name: /sicredi\.ofx/ });
    expect(within(folha).getByText(rotulo)).toHaveClass(`selo-${tom}`);
  });
});

describe("linhasDoHistorico", () => {
  it("deixa a rodada em branco na página parcial e preserva o que já foi substituído", () => {
    const [atual, antiga] = linhasDoHistorico([execucao({}), execucao({ id: "e0", atual: false })], true);
    expect([atual[3], atual[10]]).toEqual([null, "Vigência não confirmada"]);
    expect([antiga[3], antiga[10]]).toEqual([null, "Substituída"]);
  });

  it("4.998 de 5.000 vai como 99,9% para a planilha, como na tela", () => {
    const [linha] = linhasDoHistorico([execucao({ lancamentos: 5000, divergencias: { divergente_valor: 2 } })]);
    expect([linha[5], linha[6], linha[8]]).toEqual([5000, 4998, 0.999]);
  });

  it("uma linha por execução, com números de verdade para a planilha formatar", () => {
    const linhas = linhasDoHistorico([
      execucao({ justificadas: 5, periodoInicio: "2026-09-01" }),
      execucao({ id: "e0", lancamentos: 0, acerto: null, divergencias: {}, atual: false }),
    ]);
    expect(COLUNAS_DO_HISTORICO.map((coluna) => coluna.titulo)).toEqual([
      "Mês", "Executada em", "Arquivo do banco", "Rodada", "Arquivo do sistema", "Lançamentos", "Conciliados",
      "Justificadas", "Taxa de conciliação", "Tolerância (dias)", "Situação",
    ]);
    expect(linhas[0]).toEqual(["Setembro de 2026", serialDoExcel("2026-09-24T17:02:11Z"), "sicredi.ofx", 1, "erp.csv", 140, 98, 5, 0.7, 1, "Vale"]);
    // sem lançamento não há taxa: a célula fica vazia, não 0%
    expect(linhas[1].slice(5, 11)).toEqual([0, 0, 0, null, 1, "Substituída"]);
  });

  it("calcula a taxa pelas contagens, como as telas, sem depender do percentual do backend", () => {
    const [linha] = linhasDoHistorico([execucao({ acerto: null })]);
    expect(linha[8]).toBe(0.7);
  });

  it("numera as rodadas de cada extrato do banco e marca a anterior", () => {
    const [nova, antiga] = linhasDoHistorico([
      execucao({ id: "e2", extratoSistemaId: "s2", arquivoSistema: "erp-v2.csv", executadaEm: "2026-09-25T12:00:00Z" }),
      execucao({ id: "e1" }),
    ]);
    expect([nova[3], nova[4], nova[10]]).toEqual([2, "erp-v2.csv", "Vale"]);
    expect([antiga[3], antiga[4], antiga[10]]).toEqual([1, "erp.csv", "Anterior"]);
  });
});
