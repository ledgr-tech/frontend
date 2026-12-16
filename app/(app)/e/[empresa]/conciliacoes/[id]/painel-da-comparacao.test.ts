import { describe, it, expect } from "vitest";
import type { Decisao, LinhaComparacao } from "@/lib/mock-data";
import { acoesDoPainel, ofereceExplicacao } from "./painel-da-comparacao";

const DIVERGENTE: LinhaComparacao = {
  id: "lc-1",
  descricao: "Boleto Aço Norte Bobinas",
  data: "04/09",
  valorBanco: -12640,
  valorSistema: -12604,
  status: "divergente_valor",
  explicacao: null,
  historico: [],
};

function decisao(tipo: Decisao["tipo"], situacao?: "pendente" | "aprovada"): Decisao {
  return { tipo, texto: "Juros.", autor: "Marina", em: "2026-09-30T13:12:00Z", rodada: 1, situacao };
}

const ADMIN = { podeDecidir: true, podeAprovar: true };
const ANALISTA = { podeDecidir: true, podeAprovar: false };
const NADA = {
  justificar: false,
  aprovar: false,
  aprovarLote: false,
  rejeitarLote: false,
  avisoDeAprovacao: false,
  desfazer: false,
  desfazerAprovacao: false,
  avisoDeQuemAprovou: false,
  aceitarValor: false,
};

describe("acoesDoPainel", () => {
  it("a divergência sem decisão pode ser justificada, por qualquer papel", () => {
    for (const papel of [ADMIN, ANALISTA]) {
      expect(acoesDoPainel({ linha: DIVERGENTE, rodada: 1, ...papel })).toEqual({ ...NADA, justificar: true });
    }
  });

  it("a conferida pode ser justificada, e a conferida numa rodada passada também", () => {
    const conferida = { ...DIVERGENTE, decisao: { ...decisao("conferida"), rodada: 1 } };
    expect(acoesDoPainel({ linha: conferida, rodada: 1, ...ADMIN }).justificar).toBe(true);
    expect(acoesDoPainel({ linha: conferida, rodada: 2, ...ADMIN }).justificar).toBe(true);
  });

  it("a que espera aprovação oferece Aprovar e Rejeitar ao admin e ao gestor, e só o aviso ao analista", () => {
    const aguardando = { ...DIVERGENTE, decisao: decisao("justificada", "pendente") };
    // quem pode decidir ainda desfaz a justificativa, nos dois papéis
    expect(acoesDoPainel({ linha: aguardando, rodada: 1, ...ADMIN })).toEqual({ ...NADA, aprovar: true, desfazer: true });
    expect(acoesDoPainel({ linha: aguardando, rodada: 1, ...ANALISTA })).toEqual({ ...NADA, avisoDeAprovacao: true, desfazer: true });
  });

  it("a justificada que não foi aprovada por alguém se desfaz; a que bateu não oferece nada", () => {
    const justificada = { ...DIVERGENTE, decisao: decisao("justificada", "aprovada") };
    expect(acoesDoPainel({ linha: justificada, rodada: 1, ...ANALISTA })).toEqual({ ...NADA, desfazer: true });
    const bateu = { ...DIVERGENTE, status: "match_exato" as const };
    expect(acoesDoPainel({ linha: bateu, rodada: 1, ...ADMIN })).toEqual(NADA);
  });

  it("a aprovada por alguém só sai pelo desfazer da aprovação, e só por quem aprovou", () => {
    const aprovada = {
      ...DIVERGENTE,
      decisao: { ...decisao("justificada", "aprovada"), aprovadaPor: "Gabriela", aprovadaEm: "2026-09-30T15:00:00Z" },
    };
    // sem a resposta do backend #174, vale o nome de quem está logado
    expect(acoesDoPainel({ linha: aprovada, rodada: 1, ...ADMIN, nome: "Gabriela" })).toEqual({ ...NADA, desfazerAprovacao: true });
    expect(acoesDoPainel({ linha: aprovada, rodada: 1, ...ADMIN, nome: "Financeiro" })).toEqual({ ...NADA, avisoDeQuemAprovou: true });
    // com ela, o backend decide (o admin quando quem aprovou saiu)
    const liberada = { ...aprovada, decisao: { ...aprovada.decisao, podeDesfazerAprovacao: true } };
    expect(acoesDoPainel({ linha: liberada, rodada: 1, ...ADMIN, nome: "Financeiro" }).desfazerAprovacao).toBe(true);
    // o analista não desfaz aprovação
    expect(acoesDoPainel({ linha: liberada, rodada: 1, ...ANALISTA, nome: "Gabriela" })).toEqual({ ...NADA, avisoDeQuemAprovou: true });
  });

  it("sem onde gravar (mês fechado, rodada passada, mock sem decisão) não há ação de decidir, nem aviso de aprovação mudando", () => {
    const aguardando = { ...DIVERGENTE, decisao: decisao("justificada", "pendente") };
    const travado = { podeDecidir: false, podeAprovar: true };
    expect(acoesDoPainel({ linha: DIVERGENTE, rodada: 1, ...travado }).justificar).toBe(false);
    expect(acoesDoPainel({ linha: aguardando, rodada: 1, ...travado }).aprovar).toBe(false);
    expect(acoesDoPainel({ linha: aguardando, rodada: 1, ...travado }).desfazer).toBe(false);
  });
});

describe("ofereceExplicacao", () => {
  it("só oferece com dado do backend, divergência e sem explicação ainda", () => {
    expect(ofereceExplicacao(DIVERGENTE, true)).toBe(true);
    // o mock não tem o que pedir
    expect(ofereceExplicacao(DIVERGENTE, false)).toBe(false);
    expect(ofereceExplicacao({ ...DIVERGENTE, explicacao: "O banco cobrou juros." }, true)).toBe(false);
    expect(ofereceExplicacao({ ...DIVERGENTE, status: "match_exato" }, true)).toBe(false);
  });
});

describe("aprovar e rejeitar o lote pelo painel (#473)", () => {
  it("só para quem aprova, só aguardando e só com lote de mais de uma linha", () => {
    const doLote = { ...DIVERGENTE, decisao: { ...decisao("justificada", "pendente"), loteId: "l1", loteTamanho: 3 } };
    expect(acoesDoPainel({ linha: doLote, rodada: 1, ...ADMIN })).toMatchObject({ aprovarLote: true, rejeitarLote: true });
    expect(acoesDoPainel({ linha: doLote, rodada: 1, ...ANALISTA })).toMatchObject({ aprovarLote: false, rejeitarLote: false });

    const semLote = { ...DIVERGENTE, decisao: decisao("justificada", "pendente") };
    expect(acoesDoPainel({ linha: semLote, rodada: 1, ...ADMIN })).toMatchObject({ aprovarLote: false, rejeitarLote: false });

    const sozinha = { ...DIVERGENTE, decisao: { ...decisao("justificada", "pendente"), loteId: "l1", loteTamanho: 1 } };
    expect(acoesDoPainel({ linha: sozinha, rodada: 1, ...ADMIN })).toMatchObject({ aprovarLote: false, rejeitarLote: false });

    const aprovada = { ...DIVERGENTE, decisao: { ...decisao("justificada", "aprovada"), loteId: "l1", loteTamanho: 3 } };
    expect(acoesDoPainel({ linha: aprovada, rodada: 1, ...ADMIN })).toMatchObject({ aprovarLote: false, rejeitarLote: false });

    expect(acoesDoPainel({ linha: doLote, rodada: 1, podeDecidir: false, podeAprovar: true })).toMatchObject({
      aprovarLote: false,
      rejeitarLote: false,
    });
  });
});

describe("o valor do banco aceito no painel (backend #217)", () => {
  it("pendente: o admin aprova ou rejeita, mas o painel não oferece \"Desfazer justificativa\"", () => {
    const linha = { ...DIVERGENTE, decisao: decisao("valor_do_banco_aceito", "pendente") };
    const acoes = acoesDoPainel({ linha, rodada: 1, ...ADMIN });
    expect(acoes).toMatchObject({ aprovar: true, desfazer: false, justificar: false });
    expect(acoesDoPainel({ linha, rodada: 1, ...ANALISTA })).toMatchObject({ avisoDeAprovacao: true, desfazer: false });
  });

  it("aprovado ao nascer (aprovação desligada): nada a decidir no painel", () => {
    const linha = { ...DIVERGENTE, decisao: decisao("valor_do_banco_aceito", "aprovada") };
    expect(acoesDoPainel({ linha, rodada: 1, ...ADMIN })).toEqual(NADA);
  });

  it("aprovado por alguém depois: só sai pelo desfazer da aprovação, e só por quem aprovou", () => {
    const linha = {
      ...DIVERGENTE,
      decisao: { ...decisao("valor_do_banco_aceito", "aprovada"), aprovadaPor: "Gil Gestor", aprovadaEm: "2026-10-01T09:00:00Z" },
    };
    expect(acoesDoPainel({ linha, rodada: 1, ...ADMIN, nome: "Gil Gestor" })).toEqual({ ...NADA, desfazerAprovacao: true });
    expect(acoesDoPainel({ linha, rodada: 1, ...ADMIN, nome: "Bia" })).toEqual({ ...NADA, avisoDeQuemAprovou: true });
  });
});

describe("aceitar o valor do banco pelo painel (#607)", () => {
  // A4: com dado do backend e as travas abertas, a "Valor diverge" sem aceite oferece o aceite
  it("oferece na divergência de valor com dado do backend e quem pode decidir", () => {
    expect(acoesDoPainel({ linha: DIVERGENTE, rodada: 1, ...ANALISTA, real: true }).aceitarValor).toBe(true);
  });

  // A4 negativo: no mock (real omitido ou false) o aceite fica no detalhe
  it("não oferece no mock", () => {
    expect(acoesDoPainel({ linha: DIVERGENTE, rodada: 1, ...ADMIN }).aceitarValor).toBe(false);
    expect(acoesDoPainel({ linha: DIVERGENTE, rodada: 1, ...ADMIN, real: false }).aceitarValor).toBe(false);
  });

  // A4 negativo: travas fechadas, linha que bateu, ou o valor do banco já aceito
  it("não oferece sem poder decidir, na que bateu nem na já aceita", () => {
    expect(acoesDoPainel({ linha: DIVERGENTE, rodada: 1, podeDecidir: false, podeAprovar: true, real: true }).aceitarValor).toBe(false);
    const bateu = { ...DIVERGENTE, status: "match_exato" as const };
    expect(acoesDoPainel({ linha: bateu, rodada: 1, ...ADMIN, real: true }).aceitarValor).toBe(false);
    const aceita = { ...DIVERGENTE, decisao: decisao("valor_do_banco_aceito", "pendente") };
    expect(acoesDoPainel({ linha: aceita, rodada: 1, ...ADMIN, real: true }).aceitarValor).toBe(false);
  });
});
