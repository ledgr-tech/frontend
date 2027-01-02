import { describe, expect, it } from "vitest";
import type { Conciliacao, Decisao, LinhaComparacao } from "@/lib/mock-data";
import { montarRevisao, motivoPoucoClaro, saldoDaRevisao } from "./revisao";

let proximo = 0;
function linha(parcial: Partial<LinhaComparacao> = {}): LinhaComparacao {
  proximo += 1;
  return {
    id: `l${proximo}`,
    descricao: "Tarifa",
    data: "10/09",
    dataISO: "2026-09-10",
    valorBanco: -12,
    valorSistema: null,
    status: "sem_correspondencia",
    explicacao: null,
    historico: [],
    ...parcial,
  };
}

/** Uma linha só do sistema: a data de referência também é a dele, como o adaptador monta. */
function soNoSistema(valorSistema: number, data = "2026-09-10"): Partial<LinhaComparacao> {
  return { valorBanco: null, valorSistema, dataISO: data, dataSistemaISO: data };
}

function decisao(parcial: Partial<Decisao> = {}): Decisao {
  return { tipo: "justificada", texto: "tarifa do pacote", autor: "Ana", em: "2026-10-02T12:00:00Z", rodada: 1, ...parcial };
}

const FIM = "2026-09-30";

function comSaldo(
  linhas: LinhaComparacao[],
  inicialBanco: number | null,
  inicialSistema: number | null,
  valor: number,
): Conciliacao {
  return {
    id: "c",
    mes: "Setembro",
    status: "em_andamento",
    linhas,
    saldo: { inicial: inicialBanco, final: 0, data: FIM },
    saldoSistema: { inicial: inicialSistema, final: 0, data: FIM },
    diferencaSaldo: { valor, motivo: null },
  };
}

function conciliacao(linhas: LinhaComparacao[]): Conciliacao {
  return { id: "c", mes: "Setembro", status: "em_andamento", linhas };
}

describe("motivoPoucoClaro", () => {
  it.each([
    "ok", "OK!", " Okay ", "sim", "certo", "Correto.", "justificado", "conferido", "visto", "feito", "teste", "nada", "x", "..", "",
  ])("motivo pouco claro: %j", (texto) => expect(motivoPoucoClaro(texto)).toBe(true));

  it.each(["IOF", "IOF.", "juros", "NF 45", "tarifa cobrada pelo banco", "ok, tarifa do pacote", "não lançado"])(
    "motivo claro: %j",
    (texto) => expect(motivoPoucoClaro(texto)).toBe(false),
  );
});

describe("saldoDaRevisao", () => {
  it("a tarifa justificada explica toda a diferença", () => {
    expect(saldoDaRevisao(comSaldo([linha()], 100, 100, -12))).toEqual({ tipo: "explicada", diferenca: -1200 });
  });

  it("um lançamento só no sistema explica com o sinal contrário", () => {
    expect(saldoDaRevisao(comSaldo([linha(soNoSistema(-12))], 100, 100, 12))).toEqual({
      tipo: "explicada",
      diferenca: 1200,
    });
  });

  it("separa a diferença que já vinha de antes do período", () => {
    expect(saldoDaRevisao(comSaldo([linha()], 238, 100, 126))).toEqual({
      tipo: "com_sobra", diferenca: 12600, sobra: 13800, deAntes: true,
    });
  });

  it("sem um dos saldos iniciais, não diz que a sobra vem de antes", () => {
    expect(saldoDaRevisao(comSaldo([linha()], null, 100, 126))).toEqual({
      tipo: "com_sobra", diferenca: 12600, sobra: 13800, deAntes: false,
    });
  });

  it.each([
    ["com sobra", 150, 126],
    ["sem sobra", 150, -12],
  ])("se os saldos iniciais desmentem a conta das linhas, não julga: %s", (_caso, inicialBanco, valor) => {
    expect(saldoDaRevisao(comSaldo([linha()], inicialBanco, 100, valor))).toEqual({
      tipo: "sem_julgar", diferenca: valor * 100,
    });
  });

  it("sobra no sentido contrário ao da diferença: sem o sinal, os dois valores juntos enganariam", () => {
    expect(saldoDaRevisao(comSaldo([linha({ valorBanco: 500 })], 100, 590, 10))).toEqual({
      tipo: "sem_julgar", diferenca: 1000,
    });
  });

  it("lançamento depois da data do saldo não conta", () => {
    expect(saldoDaRevisao(comSaldo([linha({ dataISO: "2026-10-01" })], 105, 100, 5))).toEqual({
      tipo: "com_sobra", diferenca: 500, sobra: 500, deAntes: true,
    });
  });

  it("num par conciliado com um lado depois do saldo, a diferença não é das divergências", () => {
    const par = linha({
      status: "match_tolerancia", valorBanco: -50, valorSistema: -50, dataISO: FIM, dataSistemaISO: "2026-10-01",
    });
    expect(saldoDaRevisao(comSaldo([par], 100, 100, -50))).toEqual({ tipo: "sem_julgar", diferenca: -5000 });
    // a conta usa a data de cada lado: com a mesma para os dois, estas linhas não dariam a diferença
    expect(saldoDaRevisao(comSaldo([par, linha()], 238, 100, 76))).toEqual({
      tipo: "com_sobra", diferenca: 7600, sobra: 13800, deAntes: true,
    });
  });

  it("o lote somado do motor fecha a conta", () => {
    const lote = [
      linha({ status: "match_agrupado", valorBanco: -30 }),
      linha({ status: "match_agrupado", ...soNoSistema(-10) }),
      linha({ status: "match_agrupado", ...soNoSistema(-20) }),
    ];
    expect(saldoDaRevisao(comSaldo(lote, 100, 100, 0))).toEqual({ tipo: "batem" });
  });

  it("o valor do banco aceito continua explicando a diferença", () => {
    const pontas = [linha({ valorBanco: -12.6 }), linha(soNoSistema(-12))].map((ponta) => ({
      ...ponta,
      decisao: decisao({ tipo: "valor_do_banco_aceito", texto: null }),
    }));
    expect(saldoDaRevisao(comSaldo(pontas, 100, 100, -0.6))).toEqual({ tipo: "explicada", diferenca: -60 });
  });

  it("soma em centavos, sem erro de ponto flutuante", () => {
    const linhas = [linha({ valorBanco: -0.1 }), linha({ valorBanco: -0.2 })];
    expect(saldoDaRevisao(comSaldo(linhas, 100, 100, -0.3))).toEqual({ tipo: "explicada", diferenca: -30 });
  });

  it("linha sem data: mostra a diferença sem julgar", () => {
    expect(saldoDaRevisao(comSaldo([linha({ dataISO: undefined })], 100, 100, -12))).toEqual({
      tipo: "sem_julgar", diferenca: -1200,
    });
  });

  it.each([
    ["datas_diferentes", { tipo: "datas_diferentes" }],
    ["sem_saldo_banco", { tipo: "sem_saldo" }],
    ["sem_saldo_sistema", { tipo: "sem_saldo" }],
  ] as const)("sem diferença por %s", (motivo, esperado) => {
    expect(saldoDaRevisao({ ...conciliacao([linha()]), diferencaSaldo: { valor: null, motivo } })).toEqual(esperado);
  });

  it("motivo que o front não conhece: não inventa que falta saldo no arquivo", () => {
    expect(saldoDaRevisao({ ...conciliacao([linha()]), diferencaSaldo: { valor: null, motivo: null } })).toBeNull();
  });

  it("backend que não manda a diferença: null", () => {
    expect(saldoDaRevisao(conciliacao([linha()]))).toBeNull();
  });
});

describe("montarRevisao", () => {
  const justificada = (parcial: Partial<LinhaComparacao> = {}, dados: Partial<Decisao> = {}) =>
    linha({ decisao: decisao(dados), ...parcial });

  it("é null com uma divergência sem decisão", () => {
    expect(montarRevisao(conciliacao([justificada(), linha({ decisao: null })]), 1)).toBeNull();
  });

  it("é null com uma divergência só conferida", () => {
    const conferida = linha({ decisao: decisao({ tipo: "conferida", texto: null }) });
    expect(montarRevisao(conciliacao([justificada(), conferida]), 1)).toBeNull();
  });

  it("a que aguarda aprovação não impede, e não conta como justificada", () => {
    const revisao = montarRevisao(conciliacao([justificada(), justificada({}, { situacao: "pendente" })]), 1);
    expect(revisao).toMatchObject({ divergencias: 2, justificadas: 1, valorJustificado: 12, aguardando: 1, aceitas: 0 });
  });

  it("sem divergência nenhuma, tudo zerado", () => {
    const bate = linha({ status: "match_exato", valorSistema: -12 });
    expect(montarRevisao(conciliacao([bate]), 1)).toEqual({
      divergencias: 0, justificadas: 0, valorJustificado: 0, motivoRepetido: null, aceitas: 0, aguardando: 0, paraRever: [], saldo: null,
    });
  });

  it("o motivo repetido ignora acento e caixa e mostra o texto da primeira", () => {
    const linhas = [
      justificada({}, { texto: "Tarifa bancária" }),
      justificada({}, { texto: "juros" }),
      justificada({}, { texto: "TARIFA BANCARIA " }),
    ];
    expect(montarRevisao(conciliacao(linhas), 1)?.motivoRepetido).toEqual({ texto: "Tarifa bancária", linhas: 2 });
  });

  it("motivos todos diferentes: nenhum repetido", () => {
    const linhas = [justificada({}, { texto: "juros" }), justificada({}, { texto: "tarifa" })];
    expect(montarRevisao(conciliacao(linhas), 1)?.motivoRepetido).toBeNull();
  });

  it("duplicidade justificada com motivo vago é um item só, com as duas marcas", () => {
    const duplicada = justificada({ status: "duplicado" }, { texto: "ok" });
    expect(montarRevisao(conciliacao([duplicada]), 1)?.paraRever).toEqual([
      { linha: duplicada, duplicidade: true, motivoVago: true },
    ]);
  });

  it("a duplicidade vem antes do motivo vago; em cada grupo, pela data", () => {
    const linhas = [
      justificada({ id: "vaga-20", dataISO: "2026-09-20" }, { texto: "ok" }),
      justificada({ id: "vaga-05", dataISO: "2026-09-05" }, { texto: "ok" }),
      justificada({ id: "dup-25", dataISO: "2026-09-25", status: "duplicado" }),
      justificada({ id: "dup-02", dataISO: "2026-09-02", status: "duplicado" }),
    ];
    expect(montarRevisao(conciliacao(linhas), 1)?.paraRever.map((item) => item.linha.id)).toEqual([
      "dup-02", "dup-25", "vaga-05", "vaga-20",
    ]);
  });

  it("valor do banco aceito sem observação não é para rever", () => {
    const aceita = linha({ decisao: decisao({ tipo: "valor_do_banco_aceito", texto: null }) });
    expect(montarRevisao(conciliacao([aceita]), 1)).toMatchObject({ aceitas: 1, paraRever: [] });
  });

  it("a justificada que aguarda aprovação também é para rever", () => {
    const pendente = justificada({}, { texto: "ok", situacao: "pendente" });
    expect(montarRevisao(conciliacao([pendente]), 1)?.paraRever).toEqual([
      { linha: pendente, duplicidade: false, motivoVago: true },
    ]);
  });
});
