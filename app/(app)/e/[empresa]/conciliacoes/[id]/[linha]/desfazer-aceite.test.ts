import { describe, expect, it } from "vitest";
import type { LinhaComparacao } from "@/lib/mock-data";
import { depoisDoDesfazerInterrompido, recusaConfirmada } from "./desfazer-aceite";

describe("recusaConfirmada", () => {
  it.each([
    [0, false],
    [400, true],
    [404, true],
    [409, true],
    [422, true],
    [499, true],
    [500, false],
    [504, false],
  ] as const)("para status %i devolve %s", (status, confirmada) => {
    expect(recusaConfirmada(status)).toBe(confirmada);
  });
});

describe("depoisDoDesfazerInterrompido", () => {
  const erro = "O servidor respondeu 504.";
  const aceito = {
    tipo: "valor_do_banco_aceito" as const, texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1,
  };
  const banco: LinhaComparacao = {
    id: "lc-2", chave: "lb-2", descricao: "Boleto", data: "04/09", valorBanco: 12640, valorSistema: null,
    status: "divergente_valor", explicacao: null, historico: [], decisao: aceito,
  };
  const sistema: LinhaComparacao = {
    ...banco, id: "lc-9", chave: "ls-9", descricaoSistema: "Pagamento", valorBanco: null, valorSistema: 12604,
  };
  const pontas = [banco, sistema];
  const semConfirmacao = {
    aviso: null,
    erro: "Não foi possível confirmar se o aceite foi desfeito nas duas pontas. Recarregue a página e confira antes de tentar de novo.",
  };

  it("pede conferência quando a releitura falha", () => {
    expect(depoisDoDesfazerInterrompido(pontas, null, erro)).toEqual(semConfirmacao);
    expect(depoisDoDesfazerInterrompido([banco], null, erro)).toEqual({
      aviso: null,
      erro: "Não foi possível confirmar se o aceite foi desfeito. Recarregue a página e confira antes de tentar de novo.",
    });
  });

  it("não conclui que foi parcial se uma ponta sumiu da releitura", () => {
    expect(depoisDoDesfazerInterrompido(pontas, [sistema], erro)).toEqual(semConfirmacao);
  });

  it("confirma as duas pontas desfeitas", () => {
    const relidas = pontas.map((ponta) => ({ ...ponta, decisao: null }));
    expect(depoisDoDesfazerInterrompido(pontas, relidas, erro)).toEqual({
      aviso: "Aceite desfeito nas duas pontas.", erro: null,
    });
  });

  it("confirma o aceite desfeito de uma ponta sem par", () => {
    expect(depoisDoDesfazerInterrompido([banco], [{ ...banco, decisao: null }], erro)).toEqual({
      aviso: "Aceite desfeito.", erro: null,
    });
  });

  it("uma justificativa no lugar do aceite também conta como desfeito", () => {
    const justificada = { ...aceito, tipo: "justificada" as const, texto: "Juros." };
    expect(depoisDoDesfazerInterrompido([banco], [{ ...banco, decisao: justificada }], erro)).toEqual({
      aviso: "Aceite desfeito.", erro: null,
    });
  });

  it("preserva o erro original se ambas continuam aceitas", () => {
    expect(depoisDoDesfazerInterrompido(pontas, pontas, erro)).toEqual({ aviso: null, erro });
  });

  it("identifica pela chave a ponta ainda aceita, mesmo com novos ids e em outra ordem", () => {
    const relidas = [{ ...sistema, id: "nova-1" }, { ...banco, id: "nova-2", decisao: null }];
    expect(depoisDoDesfazerInterrompido(pontas, relidas, erro)).toEqual({
      aviso: null,
      erro: `O aceite foi desfeito só em parte: Pagamento continua com o valor do banco aceito. ${erro}`,
    });
  });

  it("usa a descrição do banco quando só ele continua aceito", () => {
    expect(depoisDoDesfazerInterrompido(pontas, [banco, { ...sistema, decisao: null }], erro)).toEqual({
      aviso: null,
      erro: `O aceite foi desfeito só em parte: Boleto continua com o valor do banco aceito. ${erro}`,
    });
  });
});
