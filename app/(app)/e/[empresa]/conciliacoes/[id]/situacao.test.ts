import { describe, it, expect } from "vitest";
import type { Conciliacao, Decisao, EventoDecisao, LinhaComparacao } from "@/lib/mock-data";
import {
  continuaDivergindo,
  decisoesLigadas,
  historicoDaLinha,
  rotuloComDecisao,
  seloDaLinha,
  situacaoDaLinha,
  tomDaLinha,
} from "./situacao";
import { filtrarLinhas } from "./ordenar";
import { pedeDecisao } from "../../dashboard/resumo";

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

function decisao(tipo: Decisao["tipo"], rodada: number): Decisao {
  return {
    tipo,
    texto: tipo === "justificada" ? "Juros de dois dias de atraso." : null,
    autor: "Eduardo Sichelero",
    em: "2026-09-30T13:12:00Z",
    rodada,
  };
}

describe("situacaoDaLinha", () => {
  it("o que o motor casou bate, com ou sem decisão", () => {
    expect(situacaoDaLinha({ ...DIVERGENTE, status: "match_exato" }, 1)).toBe("bate");
    // a justificada que passou a bater numa rodada nova: bateu
    expect(situacaoDaLinha({ ...DIVERGENTE, status: "match_tolerancia", decisao: decisao("justificada", 1) }, 2)).toBe(
      "bate",
    );
  });

  it("divergente sem decisão está a conferir", () => {
    expect(situacaoDaLinha(DIVERGENTE, 1)).toBe("a_conferir");
    expect(situacaoDaLinha({ ...DIVERGENTE, decisao: null }, 1)).toBe("a_conferir");
  });

  it("conferida nesta rodada fica conferida", () => {
    const linha = { ...DIVERGENTE, decisao: decisao("conferida", 2) };
    expect(situacaoDaLinha(linha, 2)).toBe("conferida");
    expect(continuaDivergindo(linha, 2)).toBe(false);
  });

  it("conferida numa rodada anterior e ainda divergente volta para a conferir", () => {
    const linha = { ...DIVERGENTE, decisao: decisao("conferida", 1) };
    expect(situacaoDaLinha(linha, 2)).toBe("a_conferir");
    expect(continuaDivergindo(linha, 2)).toBe(true);
  });

  it("justificada que espera aprovação está aguardando, e a aprovada, justificada", () => {
    const pendente = { ...DIVERGENTE, decisao: { ...decisao("justificada", 1), situacao: "pendente" as const } };
    expect(situacaoDaLinha(pendente, 1)).toBe("aguardando");
    // continua aguardando nas rodadas seguintes: o mês não fecha com ela
    expect(situacaoDaLinha(pendente, 2)).toBe("aguardando");
    const aprovada = { ...DIVERGENTE, decisao: { ...decisao("justificada", 1), situacao: "aprovada" as const } };
    expect(situacaoDaLinha(aprovada, 1)).toBe("justificada");
  });

  it("justificada continua justificada nas rodadas seguintes", () => {
    const linha = { ...DIVERGENTE, decisao: decisao("justificada", 1) };
    expect(situacaoDaLinha(linha, 2)).toBe("justificada");
    expect(continuaDivergindo(linha, 2)).toBe(false);
  });
});

describe("rotuloComDecisao", () => {
  it("o status do motor segue, e a decisão vem junto", () => {
    expect(rotuloComDecisao("Valor diverge", "a_conferir")).toBe("Valor diverge");
    expect(rotuloComDecisao("Valor diverge", "justificada")).toBe("Valor diverge · justificada");
    expect(rotuloComDecisao("Valor diverge", "aguardando")).toBe("Valor diverge · aguardando aprovação");
  });
});

describe("decisoesLigadas", () => {
  const conciliacao = (linhas: LinhaComparacao[]): Conciliacao => ({
    id: "c",
    mes: "Setembro/2026",
    status: "em_andamento",
    linhas,
  });

  it("no mock, as decisões ficam em memória e sempre ligadas", () => {
    expect(decisoesLigadas(conciliacao([DIVERGENTE]), false)).toBe(true);
  });

  it("com dado do backend, só quando os itens trazem o campo decisão", () => {
    expect(decisoesLigadas(conciliacao([{ ...DIVERGENTE, decisao: null }]), true)).toBe(true);
    expect(decisoesLigadas(conciliacao([DIVERGENTE]), true)).toBe(false);
  });
});

describe("historicoDaLinha", () => {
  function evento(tipo: string, rodada: number, em: string, texto: string | null = null): EventoDecisao {
    return { tipo, texto, autor: "Eduardo", em, rodada };
  }

  const DO_EXTRATO = { quando: "04/09/2026", evento: "Boleto liquidado em R$ 12.640,00", origem: "Banco" as const };
  const BASE: LinhaComparacao = { ...DIVERGENTE, historico: [DO_EXTRATO] };

  it("conta a aprovação e a rejeição da justificativa, com o motivo de quem rejeitou", () => {
    const linha: LinhaComparacao = {
      ...BASE,
      decisao: null,
      eventos: [
        evento("justificada", 1, "2026-09-25T13:00:00Z", "Juros de dois dias de atraso."),
        evento("justificativa_rejeitada", 1, "2026-09-25T14:00:00Z", "Falta o comprovante."),
        evento("justificada", 1, "2026-09-25T15:00:00Z", "Juros, com comprovante."),
        evento("justificativa_aprovada", 1, "2026-09-25T16:00:00Z"),
      ],
    };
    expect(historicoDaLinha(linha, 1).map((e) => e.evento)).toEqual([
      "Boleto liquidado em R$ 12.640,00",
      "Justificada por Eduardo: Juros de dois dias de atraso.",
      "Justificativa rejeitada por Eduardo: Falta o comprovante.",
      "Justificada por Eduardo: Juros, com comprovante.",
      "Justificativa aprovada por Eduardo",
    ]);
  });

  it("põe as decisões depois do que veio dos extratos, na ordem em que foram feitas", () => {
    const linha: LinhaComparacao = {
      ...BASE,
      decisao: null,
      eventos: [
        evento("conferida", 1, "2026-09-24T18:40:00Z"),
        evento("conferencia_desfeita", 1, "2026-09-24T18:41:00Z"),
        evento("justificada", 1, "2026-09-25T13:00:00Z", "Juros de dois dias de atraso."),
        evento("justificativa_desfeita", 1, "2026-09-25T13:05:00Z"),
      ],
    };

    expect(historicoDaLinha(linha, 1)).toEqual([
      DO_EXTRATO,
      { quando: "24/09/2026 15:40", evento: "Conferida por Eduardo", origem: "Ledgr" },
      { quando: "24/09/2026 15:41", evento: "Conferência desfeita por Eduardo", origem: "Ledgr" },
      { quando: "25/09/2026 10:00", evento: "Justificada por Eduardo: Juros de dois dias de atraso.", origem: "Ledgr" },
      { quando: "25/09/2026 10:05", evento: "Justificativa desfeita por Eduardo", origem: "Ledgr" },
    ]);
  });

  it("lê os eventos da aprovação e nunca escreve undefined num tipo desconhecido", () => {
    const linha: LinhaComparacao = {
      ...BASE,
      decisao: null,
      eventos: [
        { ...evento("justificativa_aprovada", 1, "2026-09-25T13:00:00Z"), autor: "Ledgr (atualização de 21/10)" },
        evento("aprovacao_desfeita", 1, "2026-09-25T13:01:00Z"),
        evento("justificativa_rejeitada", 1, "2026-09-25T13:02:00Z", "Falta o comprovante."),
        evento("tipo_que_ainda_nao_existe", 1, "2026-09-25T13:03:00Z"),
      ],
    };

    expect(historicoDaLinha(linha, 1).slice(1).map((item) => item.evento)).toEqual([
      "Justificativa aprovada por Ledgr (atualização de 21/10)",
      "Aprovação desfeita por Eduardo",
      "Justificativa rejeitada por Eduardo: Falta o comprovante.",
      "Decisão registrada por Eduardo",
    ]);
  });

  it("marca a rodada a partir da segunda, e a conferência que a versão nova não resolveu", () => {
    const linha: LinhaComparacao = {
      ...BASE,
      decisao: { ...evento("justificada", 2, "2026-09-30T13:12:00Z", "Juros de dois dias de atraso."), tipo: "justificada" },
      eventos: [
        evento("conferida", 1, "2026-09-24T18:40:00Z"),
        evento("justificada", 2, "2026-09-30T13:12:00Z", "Juros de dois dias de atraso."),
      ],
    };

    // a rodada 2 foi conciliada em 29/09, às 14:02: é quando a conferência deixou de valer
    expect(historicoDaLinha(linha, 2, "2026-09-29T17:02:00Z").slice(1).map((item) => [item.quando, item.evento])).toEqual([
      ["24/09/2026 15:40", "Conferida por Eduardo"],
      ["29/09/2026 14:02", "Continua divergindo (rodada 2)"],
      ["30/09/2026 10:12", "Justificada por Eduardo (rodada 2): Juros de dois dias de atraso."],
    ]);
  });

  it("não diz que continua divergindo sem uma conferência de pé, nem na linha que passou a bater", () => {
    const desfeita: LinhaComparacao = {
      ...BASE,
      decisao: null,
      eventos: [evento("conferida", 1, "2026-09-24T18:40:00Z"), evento("conferencia_desfeita", 1, "2026-09-24T18:41:00Z")],
    };
    const bateu: LinhaComparacao = {
      ...BASE,
      status: "match_exato",
      decisao: { ...evento("conferida", 1, "2026-09-24T18:40:00Z"), tipo: "conferida" },
      eventos: [evento("conferida", 1, "2026-09-24T18:40:00Z")],
    };

    expect(historicoDaLinha(desfeita, 2).map((item) => item.evento)).not.toContain("Continua divergindo (rodada 2)");
    expect(historicoDaLinha(bateu, 2).map((item) => item.evento)).not.toContain("Continua divergindo (rodada 2)");
  });

  it("sem os eventos, a decisão em vigor entra sozinha no histórico", () => {
    const linha: LinhaComparacao = { ...BASE, decisao: decisao("justificada", 1) };

    expect(historicoDaLinha(linha, 1).at(-1)).toEqual({
      quando: "30/09/2026 10:12",
      evento: "Justificada por Eduardo Sichelero: Juros de dois dias de atraso.",
      origem: "Ledgr",
    });
  });
});

describe("tomDaLinha e seloDaLinha", () => {
  it("o que bate é verde e o que diverge leva o tom e o rótulo curto do status", () => {
    expect(seloDaLinha({ ...DIVERGENTE, status: "match_exato" }, 1)).toEqual({ tom: "ok", rotulo: "Conciliado" });
    expect(seloDaLinha(DIVERGENTE, 1)).toEqual({ tom: "risco", rotulo: "Valor diverge" });
    expect(tomDaLinha({ ...DIVERGENTE, status: "divergente_data" }, 1)).toBe("atencao");
  });

  it("a justificada sai da cor da categoria e diz Justificada; a que espera aprovação é atenção e diz Aguardando", () => {
    const justificada = { ...DIVERGENTE, decisao: { ...decisao("justificada", 1), situacao: "aprovada" as const } };
    expect(seloDaLinha(justificada, 1)).toEqual({ tom: "neutro", rotulo: "Justificada" });
    const aguardando = { ...DIVERGENTE, decisao: { ...decisao("justificada", 1), situacao: "pendente" as const } };
    expect(seloDaLinha(aguardando, 1)).toEqual({ tom: "atencao", rotulo: "Aguardando" });
  });

  it("a conferida nesta rodada sai da cor da categoria, mas mantém o rótulo do status", () => {
    const conferida = { ...DIVERGENTE, decisao: decisao("conferida", 1) };
    expect(tomDaLinha(conferida, 1)).toBe("neutro");
    expect(seloDaLinha(conferida, 1).rotulo).toBe("Valor diverge");
    // conferida numa rodada passada: a linha volta a chamar atenção, na cor dela
    expect(tomDaLinha(conferida, 2)).toBe("risco");
  });
});

describe("valor do banco aceito (backend #217)", () => {
  const aceito = (situacao?: "pendente" | "aprovada"): LinhaComparacao => ({
    ...DIVERGENTE,
    decisao: { ...decisao("valor_do_banco_aceito", 1), texto: "Juros do boleto.", valorAceito: -12640, loteId: "l1", loteTamanho: 2, ...(situacao && { situacao }) },
  });

  it("pendente aguarda aprovação; aprovado (ou sem aprovação) resolve a linha", () => {
    expect(situacaoDaLinha(aceito("pendente"), 1)).toBe("aguardando");
    expect(situacaoDaLinha(aceito("aprovada"), 1)).toBe("aceita");
    expect(situacaoDaLinha(aceito(), 1)).toBe("aceita");
  });

  it("o rótulo, o tom e o selo da linha aceita", () => {
    expect(rotuloComDecisao("Valor diverge", "aceita")).toBe("Valor diverge · valor do banco aceito");
    expect(tomDaLinha(aceito("aprovada"), 1)).toBe("ok");
    expect(seloDaLinha(aceito("aprovada"), 1)).toEqual({ tom: "ok", rotulo: "Aceito" });
    expect(seloDaLinha(aceito("pendente"), 1)).toEqual({ tom: "atencao", rotulo: "Aguardando" });
  });

  it("entra nos filtros certos: aguardando e revisão enquanto pendente; fora da revisão, das justificadas e da categoria depois", () => {
    const pendente = { ...aceito("pendente"), id: "p" };
    const valendo = { ...aceito("aprovada"), id: "v" };
    const linhas = [pendente, valendo];
    const ids = (filtro: Parameters<typeof filtrarLinhas>[1]) => filtrarLinhas(linhas, filtro).map((linha) => linha.id);
    expect(ids("todos")).toEqual(["p", "v"]);
    expect(ids("revisao")).toEqual(["p"]);
    expect(ids("aguardando")).toEqual(["p"]);
    expect(ids("justificadas")).toEqual([]);
    expect(ids("divergente_valor")).toEqual(["p"]);
  });

  it("não pede decisão quando vale; pendente, ainda pede", () => {
    expect(pedeDecisao(aceito("aprovada"))).toBe(false);
    expect(pedeDecisao(aceito("pendente"))).toBe(true);
  });

  it("o histórico diz quem aceitou, com a observação, e quem desfez", () => {
    const eventos: EventoDecisao[] = [
      { tipo: "valor_do_banco_aceito", texto: "Juros do boleto.", autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1 },
      { tipo: "valor_do_banco_desfeito", texto: null, autor: "Ana", em: "2026-09-30T14:12:00Z", rodada: 1 },
    ];
    expect(historicoDaLinha({ ...DIVERGENTE, eventos }, 1).map((evento) => evento.evento)).toEqual([
      "Valor do banco aceito por Ana: Juros do boleto.",
      "Aceite do valor do banco desfeito por Ana",
    ]);
  });
});
