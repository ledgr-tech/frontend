import { describe, it, expect } from "vitest";
import type { Execucao } from "@/lib/adaptadores";
import { agruparPorMes } from "../fechamentos/fechamento";
import type { Conciliacao, LinhaComparacao, StatusLinha } from "@/lib/mock-data";
import {
  resumir,
  statusDaLinha,
  rotuloCurto,
  origemDaLinha,
  formatarPercentual,
  formatarDataBrasilia,
  formatarDataHora,
  formatarDiaMes,
  periodoDasLinhas,
  pedeDecisao,
  estaResolvida,
  seloDoStatus,
  plural,
} from "./resumo";

function linha(
  status: StatusLinha,
  valorBanco: number | null,
  valorSistema: number | null,
): LinhaComparacao {
  return {
    id: `l-${status}-${valorBanco}-${valorSistema}`,
    descricao: "Lançamento",
    data: "04/09",
    valorBanco,
    valorSistema,
    status,
    explicacao: null,
    historico: [],
  };
}

function conciliacao(linhas: LinhaComparacao[]): Conciliacao {
  return { id: "conc-1", mes: "Setembro 2026", status: "em_andamento", linhas };
}

describe("resumir", () => {
  it("zera tudo quando não há conciliações", () => {
    expect(resumir([])).toMatchObject({ processados: 0, taxaMatch: 0, valorDivergente: 0 });
  });

  it("conta apenas a diferença quando os dois lados existem", () => {
    const resumo = resumir([conciliacao([linha("divergente_valor", 12640, 12604)])]);
    expect(resumo.valorDivergente).toBe(36);
    expect(resumo.divergentes).toBe(1);
    expect(resumo.semCorrespondente).toBe(0);
  });

  it("conta o valor inteiro quando a linha existe só num lado", () => {
    const resumo = resumir([
      conciliacao([linha("sem_correspondencia", 4180, null), linha("sem_correspondencia", null, 2150)]),
    ]);
    expect(resumo.semCorrespondente).toBe(2);
    expect(resumo.valorSemCorrespondente).toBe(6330);
    expect(resumo.valorDivergente).toBe(6330);
  });

  it("calcula a taxa de match sobre todas as conciliações", () => {
    const resumo = resumir([
      conciliacao([linha("match_exato", 100, 100), linha("match_exato", 200, 200)]),
      conciliacao([linha("divergente_valor", 300, 280), linha("sem_correspondencia", 50, null)]),
    ]);
    expect(resumo.processados).toBe(4);
    expect(resumo.batidos).toBe(2);
    expect(resumo.taxaMatch).toBe(50);
    expect(formatarPercentual(resumo.taxaMatch)).toBe("50,0%");
  });

  it("linha batida não entra no valor em divergência", () => {
    expect(resumir([conciliacao([linha("match_exato", 7300, 7300)])]).valorDivergente).toBe(0);
  });
});

describe("formatarPercentual", () => {
  it("não escreve 100,0% enquanto falta alguma linha (F7: 4.998 de 5.000, com 2 pendências)", () => {
    expect(formatarPercentual((4998 / 5000) * 100)).toBe("99,9%");
    expect(formatarPercentual(99.95)).toBe("99,9%");
    expect(formatarPercentual(99.94)).toBe("99,9%");
    expect(formatarPercentual(99.84)).toBe("99,8%");
    expect(formatarPercentual(100)).toBe("100,0%");
  });
});

describe("statusDaLinha", () => {
  it("traz o rótulo e o tom semântico de cada categoria do backend", () => {
    expect(statusDaLinha(linha("divergente_valor", 12640, null))).toEqual({
      rotulo: "Valor diverge na mesma data",
      tom: "risco",
    });
    // uma linha batida e caso resolvido, nao ausencia de status
    expect(statusDaLinha(linha("match_exato", 100, 100)).tom).toBe("ok");
    // casou dentro da tolerância: continua resolvido
    expect(statusDaLinha(linha("match_tolerancia", 100, 100)).tom).toBe("ok");
    // pagamento repetido custa dinheiro
    expect(statusDaLinha(linha("duplicado", 100, null)).tom).toBe("risco");
    // sobra que o sistema já sabe explicar: fica sem cor
    expect(statusDaLinha(linha("tarifa_bancaria", 42, null)).tom).toBe("neutro");
  });

  it("diz qual lado falta, porque o backend tem um status só para os dois casos", () => {
    expect(statusDaLinha(linha("sem_correspondencia", 4180, null)).rotulo).toBe(
      "Sem correspondência no sistema",
    );
    expect(statusDaLinha(linha("sem_correspondencia", null, 2150)).rotulo).toBe(
      "Sem correspondência no banco",
    );
    expect(statusDaLinha(linha("sem_correspondencia", 4180, null)).tom).toBe("atencao");
  });
});

describe("rotuloCurto", () => {
  it("usa as datas completas para calcular a tolerância de fevereiro a março", () => {
    const conciliada = {
      ...linha("match_tolerancia", 100, 100),
      data: "28/02",
      dataSistema: "01/03",
      dataISO: "2026-02-28",
      dataSistemaISO: "2026-03-01",
    };
    expect(rotuloCurto(conciliada)).toBe("Conciliado ±1d");
  });

  it("dá a cada categoria um nome curto, que cabe entre as duas folhas da comparação", () => {
    expect(rotuloCurto(linha("match_exato", 100, 100))).toBe("Conciliado");
    expect(rotuloCurto(linha("match_tolerancia", 100, 100))).toBe("Conciliado");
    expect(rotuloCurto({ ...linha("match_tolerancia", 100, 100), data: "04/09", dataSistema: "02/09" })).toBe("Conciliado ±2d");
    // a virada do ano conta pelo caminho curto
    expect(rotuloCurto({ ...linha("match_tolerancia", 100, 100), data: "02/01", dataSistema: "31/12" })).toBe("Conciliado ±2d");
    expect(rotuloCurto(linha("divergente_valor", 12640, 12604))).toBe("Valor diverge");
    expect(rotuloCurto(linha("divergente_data", 1320, 1320))).toBe("Data diverge");
    expect(rotuloCurto(linha("duplicado", 560, null))).toBe("Duplicidade");
    expect(rotuloCurto(linha("tarifa_bancaria", 42, null))).toBe("Tarifa");
  });

  it("diz qual lado falta, como o rótulo inteiro", () => {
    expect(rotuloCurto(linha("sem_correspondencia", 4180, null))).toBe("Falta no sistema");
    expect(rotuloCurto(linha("sem_correspondencia", null, 2150))).toBe("Falta no banco");
  });
});

describe("resumir", () => {
  it("conta match por tolerância como resolvido", () => {
    const resumo = resumir([
      conciliacao([linha("match_exato", 100, 100), linha("match_tolerancia", 200, 200)]),
    ]);
    expect(resumo.batidos).toBe(2);
    expect(resumo.taxaMatch).toBe(100);
    expect(resumo.divergentes).toBe(0);
  });

  it("soma débito e crédito pelo tamanho, não pelo sinal", () => {
    // o backend guarda débito negativo (TRNAMT do OFX); somado com sinal, um
    // débito órfão de 980 descontava da divergência em vez de somar
    const resumo = resumir([
      conciliacao([linha("sem_correspondencia", 4180, null), linha("sem_correspondencia", null, -980)]),
    ]);
    expect(resumo.valorSemCorrespondente).toBe(5160);
    expect(resumo.valorDivergente).toBe(5160);
  });

  it("mede a diferença entre dois débitos pelo tamanho", () => {
    expect(resumir([conciliacao([linha("divergente_valor", -12640, -12604)])]).valorDivergente).toBe(36);
  });

  it("soma em centavos, sem resíduo de float", () => {
    // 0.1 + 0.2 em float dá 0.30000000000000004; em centavos, dá 0.3
    const resumo = resumir([
      conciliacao([linha("duplicado", 0.1, null), linha("duplicado", 0.2, null)]),
    ]);
    expect(resumo.valorDivergente).toBe(0.3);
  });

  it("deixa a justificada de fora do que pede decisão e do valor em aberto, sem contá-la como batida", () => {
    const justificada: LinhaComparacao = {
      ...linha("sem_correspondencia", 4180, null),
      decisao: { tipo: "justificada", texto: "Adiantamento do cliente.", autor: "Eduardo", em: "2026-09-30T13:12:00Z", rodada: 1 },
    };
    const resumo = resumir([
      conciliacao([linha("match_exato", 100, 100), justificada, linha("divergente_valor", -12640, -12604)]),
    ]);

    expect(resumo).toMatchObject({
      processados: 3,
      batidos: 1,
      divergentes: 1,
      valorDivergente: 36,
      semCorrespondente: 0,
      valorSemCorrespondente: 0,
    });
  });

  it("soma o par com o valor do banco aceito às conciliadas uma vez só, e o aceito pendente segue em aberto (backend #217)", () => {
    const aceita = (valorBanco: number | null, valorSistema: number | null, loteId: string, situacao: "pendente" | "aprovada"): LinhaComparacao => ({
      ...linha("divergente_valor", valorBanco, valorSistema),
      id: `${loteId}-${valorBanco === null ? "sistema" : "banco"}`,
      decisao: { tipo: "valor_do_banco_aceito", texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1, situacao, loteId, loteTamanho: 2 },
    });
    const resumo = resumir([
      conciliacao([
        linha("match_exato", 100, 100),
        aceita(-12640, null, "lote-aprovado", "aprovada"),
        aceita(null, -12604, "lote-aprovado", "aprovada"),
        aceita(-50, null, "lote-pendente", "pendente"),
        aceita(null, -40, "lote-pendente", "pendente"),
      ]),
    ]);

    // o "% conciliado" conta o par aceito; só a taxa do motor fica sem ele
    expect(resumo).toMatchObject({ processados: 5, batidos: 2, casadosPeloMotor: 1, taxaMatch: 40, taxaDoMotor: 20, divergentes: 2 });
  });

  it("conta como par a linha com o valor do banco aceito sozinha, sem lote (backend #217)", () => {
    const sozinha: LinhaComparacao = {
      ...linha("divergente_valor", -500, null),
      id: "sozinha",
      decisao: { tipo: "valor_do_banco_aceito", texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1, situacao: "aprovada" },
    };
    const resumo = resumir([conciliacao([linha("match_exato", 100, 100), sozinha])]);

    expect(resumo).toMatchObject({ processados: 2, batidos: 2, casadosPeloMotor: 1, divergentes: 0 });
  });
});

describe("origemDaLinha", () => {
  it("é Sistema quando o banco não tem a linha", () => {
    expect(origemDaLinha(linha("sem_correspondencia", null, 2150))).toBe("Sistema");
    expect(origemDaLinha(linha("match_exato", 100, 100))).toBe("Banco");
  });
});

it("mantém a data de Brasília nas duas pontas da virada de ano", () => {
  expect(formatarDataBrasilia("2027-01-01T02:59:59Z")).toBe("31/12/2026");
  expect(formatarDataBrasilia("2027-01-01T03:00:00Z")).toBe("01/01/2027");
});

describe("formatarDataHora", () => {
  it("mostra a hora de Brasília, não a do servidor", () => {
    // o histórico renderiza no servidor, que na Vercel roda em UTC
    expect(formatarDataHora("2026-09-24T17:02:11Z")).toBe("24/09/2026 14:02");
  });

  it("vira o dia junto com o fuso", () => {
    expect(formatarDataHora("2026-10-01T02:30:00Z")).toBe("30/09/2026 23:30");
  });
});

describe("formatarDiaMes", () => {
  it("usa o dia de Brasília", () => {
    expect(formatarDiaMes("2026-10-01T02:30:00Z")).toBe("30/09");
  });
});

describe("periodoDasLinhas", () => {
  function comData(dataISO: string | undefined): LinhaComparacao {
    return { ...linha("match_exato", 100, 100), dataISO };
  }

  it("escreve como o design quando tudo cai no mesmo mês", () => {
    const linhas = [comData("2026-09-30"), comData("2026-09-01"), comData("2026-09-14")];
    expect(periodoDasLinhas(linhas)).toBe("01–30 de setembro");
  });

  it("mostra as duas pontas quando o extrato atravessa o mês", () => {
    expect(periodoDasLinhas([comData("2026-08-28"), comData("2026-09-03")])).toBe("28/08 a 03/09");
  });

  it("não inventa período sem data", () => {
    expect(periodoDasLinhas([comData(undefined)])).toBeNull();
    expect(periodoDasLinhas([])).toBeNull();
  });
});

describe("pedeDecisao e a aprovação das justificativas (backend #132)", () => {
  const divergente = linha("divergente_valor", -100, -90);
  const justificada = { tipo: "justificada" as const, texto: "Juros.", autor: "Bia", em: "2026-10-20T10:00:00Z", rodada: 1 };

  it("o que bateu não pede decisão, e a divergência sem decisão pede", () => {
    expect(pedeDecisao(linha("match_exato", 100, 100))).toBe(false);
    expect(pedeDecisao(divergente)).toBe(true);
  });

  it("a justificada aprovada, ou de um backend sem aprovação, já foi decidida", () => {
    expect(pedeDecisao({ ...divergente, decisao: justificada })).toBe(false);
    expect(pedeDecisao({ ...divergente, decisao: { ...justificada, situacao: "aprovada" } })).toBe(false);
  });

  it("a justificada que espera aprovação ainda segura o mês", () => {
    expect(pedeDecisao({ ...divergente, decisao: { ...justificada, situacao: "pendente" } })).toBe(true);
  });
});

describe("match_agrupado (backend #131)", () => {
  it("é resolvido: não pede decisão e tem o selo verde de conciliado", () => {
    expect(estaResolvida("match_agrupado")).toBe(true);
    expect(pedeDecisao(linha("match_agrupado", -150000, null))).toBe(false);
    expect(seloDoStatus("match_agrupado")).toEqual({ rotulo: "Conciliado por agrupamento", tom: "ok" });
    expect(rotuloCurto(linha("match_agrupado", null, -5000))).toBe("Conciliado");
  });

  it("os três jeitos de conciliar têm o mesmo nome curto, e o inteiro diz qual foi (#734)", () => {
    const tipos = ["match_exato", "match_tolerancia", "match_agrupado"] as const;
    expect(tipos.map((tipo) => rotuloCurto(linha(tipo, 10, 10)))).toEqual(["Conciliado", "Conciliado", "Conciliado"]);
    expect(tipos.map((tipo) => seloDoStatus(tipo).rotulo)).toEqual([
      "Conciliado por valor e data",
      "Conciliado por tolerância de data",
      "Conciliado por agrupamento",
    ]);
  });
});

describe("plural", () => {
  it("usa o singular só quando a contagem é 1", () => {
    expect(plural(0, "linha", "linhas")).toBe("0 linhas");
    expect(plural(1, "linha", "linhas")).toBe("1 linha");
    expect(plural(1, "linha", "linhas")).not.toBe("1 linhas");
    expect(plural(2, "linha", "linhas")).toBe("2 linhas");
  });

  it("separa o milhar como em pt-BR", () => {
    expect(plural(1234, "linha", "linhas")).toBe("1.234 linhas");
    expect(plural(1234, "linha", "linhas")).not.toBe("1234 linhas");
  });
});

describe("o % conciliado da Visão geral e o de Fechamentos (backend #217)", () => {
  it("dão o mesmo número com um par aceito: os dois contam o par", () => {
    const aprovado = { tipo: "valor_do_banco_aceito" as const, texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1, situacao: "aprovada" as const, loteId: "l1", loteTamanho: 2 };
    const linhas: LinhaComparacao[] = [
      { ...linha("match_exato", 100, 100), id: "m1" },
      { ...linha("match_exato", 200, 200), id: "m2" },
      { ...linha("divergente_valor", -12640, null), id: "b1", decisao: aprovado },
      { ...linha("divergente_valor", null, -12604), id: "s1", decisao: aprovado },
      { ...linha("divergente_valor", -50, null), id: "x1" },
    ];
    const resumo = resumir([conciliacao(linhas)]);

    const execucao = {
      id: "e1", extratoBancoId: "b", extratoSistemaId: "s", arquivoBanco: "b.ofx", arquivoSistema: "s.csv",
      executadaEm: "2026-10-02T14:00:00Z", lancamentos: 5, acerto: 40, divergencias: { divergente_valor: 3 },
      toleranciaDias: 1, atual: true, justificadas: 0, periodoInicio: "2026-09-01", valoresAceitos: 2, valoresAceitosPares: 1,
    } as Execucao;
    const [mes] = agruparPorMes([{ execucao, naoLidas: [] }]);

    expect(resumo.taxaMatch).toBe(60);
    expect((mes.conciliados / mes.lancamentos) * 100).toBe(resumo.taxaMatch);
  });
});
