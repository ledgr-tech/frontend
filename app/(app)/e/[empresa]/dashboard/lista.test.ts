import { describe, expect, it } from "vitest";
import type { Execucao, Fechamento } from "@/lib/adaptadores";
import type { StatusLinha } from "@/lib/mock-data";
import {
  agruparPorMes,
  buscarConciliacoes,
  ordemDeTrabalho,
  passaNoFiltro,
  pedemDecisao,
  seloDaConciliacao,
  type ConciliacaoNaLista,
} from "./lista";

function conciliacao(
  id: string,
  competencia: string,
  executadaEm: string,
  divergencias: Partial<Record<StatusLinha, number>> = {},
  justificadas = 0,
): ConciliacaoNaLista {
  const execucao: Execucao = {
    id,
    extratoBancoId: `banco-${id}`,
    extratoSistemaId: `sistema-${id}`,
    arquivoBanco: `${id}.ofx`,
    arquivoSistema: `${id}.csv`,
    executadaEm,
    lancamentos: 100,
    acerto: 90,
    divergencias,
    toleranciaDias: 1,
    atual: true,
    justificadas,
    periodoInicio: null,
  };
  return {
    extratoBancoId: execucao.extratoBancoId,
    extratoSistemaId: execucao.extratoSistemaId,
    arquivoBanco: execucao.arquivoBanco,
    arquivoSistema: execucao.arquivoSistema,
    competencia,
    rodada: 1,
    rodadas: 1,
    execucao,
  };
}

describe("pedemDecisao", () => {
  it("é o que diverge e ninguém justificou", () => {
    expect(pedemDecisao(conciliacao("a", "2026-09", "2026-09-24T12:00:00Z", { divergente_valor: 6, sem_correspondencia: 4 }, 2))).toBe(8);
  });
});

describe("ordemDeTrabalho", () => {
  it("o que pede decisão primeiro, cada grupo do mês do extrato mais recente para o mais antigo", () => {
    const lista = [
      conciliacao("pronta-set", "2026-09", "2026-09-30T12:00:00Z"),
      conciliacao("aberta-ago", "2026-08", "2026-09-02T12:00:00Z", { duplicado: 1 }),
      conciliacao("aberta-set", "2026-09", "2026-09-24T12:00:00Z", { divergente_data: 2 }),
      conciliacao("pronta-jul", "2026-07", "2026-08-05T12:00:00Z"),
      // mesmo mês: a que rodou por último antes
      conciliacao("aberta-set-2", "2026-09", "2026-09-25T12:00:00Z", { divergente_data: 1 }),
    ];
    expect(ordemDeTrabalho(lista).map((item) => item.execucao.id)).toEqual([
      "aberta-set-2",
      "aberta-set",
      "aberta-ago",
      "pronta-set",
      "pronta-jul",
    ]);
  });

  it("uma divergência justificada não segura a conciliação entre as abertas", () => {
    const justificada = conciliacao("j", "2026-09", "2026-09-24T12:00:00Z", { sem_correspondencia: 1 }, 1);
    const aberta = conciliacao("a", "2026-08", "2026-09-02T12:00:00Z", { sem_correspondencia: 1 });
    expect(ordemDeTrabalho([justificada, aberta]).map((item) => item.execucao.id)).toEqual(["a", "j"]);
  });
});

describe("seloDaConciliacao", () => {
  it("terracota quando o que falta custa dinheiro, dourado quando é só incompleto, verde sem pendência", () => {
    expect(seloDaConciliacao(conciliacao("a", "2026-09", "2026-09-24T12:00:00Z", { divergente_valor: 1, divergente_data: 2 }))).toEqual({
      rotulo: "3 pendências",
      tom: "risco",
    });
    expect(seloDaConciliacao(conciliacao("b", "2026-09", "2026-09-24T12:00:00Z", { divergente_data: 1 }))).toEqual({
      rotulo: "1 pendência",
      tom: "atencao",
    });
    expect(seloDaConciliacao(conciliacao("c", "2026-09", "2026-09-24T12:00:00Z", { tarifa_bancaria: 1 }, 1))).toEqual({
      rotulo: "Sem pendência",
      tom: "ok",
    });
  });
});

function fechamento(competencia: string, estado: "fechado" | "reaberto" = "fechado"): Fechamento {
  return {
    competencia,
    estado,
    ressalva: null,
    fechadoPor: "Maria Financeiro",
    fechadoEm: "2026-10-09T16:33:00Z",
    reabertoPor: null,
    reabertoEm: null,
  };
}

describe("agruparPorMes", () => {
  const julhoAberta = conciliacao("jul-a", "2026-07", "2026-10-09T14:38:00Z", { divergente_valor: 9 });
  const julhoPronta = conciliacao("jul-p", "2026-07", "2026-10-09T16:29:00Z");
  const setembro = conciliacao("set", "2026-09", "2026-10-08T15:24:00Z");
  const agosto = conciliacao("ago", "2026-08", "2026-10-08T15:25:00Z");

  it("um grupo por mês: os abertos primeiro, depois os fechados, cada lado do mais recente ao mais antigo", () => {
    const meses = agruparPorMes([setembro, julhoPronta, agosto, julhoAberta], [fechamento("2026-09"), fechamento("2026-08")]);
    expect(meses.map((mes) => mes.titulo)).toEqual(["Julho de 2026", "Setembro de 2026", "Agosto de 2026"]);
    expect(meses[0]).toMatchObject({ fechamento: null, pedemDecisao: 9 });
    // no mês, o que pede decisão primeiro
    expect(meses[0].conciliacoes.map((item) => item.execucao.id)).toEqual(["jul-a", "jul-p"]);
    expect(meses[1].fechamento?.fechadoPor).toBe("Maria Financeiro");
  });

  it("vale o registro mais recente do mês: reaberto é aberto", () => {
    const [mes] = agruparPorMes([setembro], [fechamento("2026-09", "reaberto"), fechamento("2026-09")]);
    expect(mes.fechamento).toBeNull();
  });

  it("sem a lista de fechamentos, nenhum mês aparece fechado", () => {
    expect(agruparPorMes([setembro], null)[0].fechamento).toBeNull();
  });
});

describe("passaNoFiltro", () => {
  it("sem conhecer o fechamento, só inclui a conciliação em Todas", () => {
    const item = conciliacao("a", "2026-07", "2026-10-09T14:38:00Z", { divergente_valor: 9 });
    expect(passaNoFiltro(item, null, "todas")).toBe(true);
    expect(passaNoFiltro(item, null, "pendentes")).toBe(false);
    expect(passaNoFiltro(item, null, "prontas")).toBe(false);
    expect(passaNoFiltro(item, null, "fechadas")).toBe(false);
  });

  it("separa o que pede decisão, o que não pede e o que está em mês fechado", () => {
    const aberta = conciliacao("a", "2026-07", "2026-10-09T14:38:00Z", { divergente_valor: 9 });
    const pronta = conciliacao("p", "2026-07", "2026-10-09T16:29:00Z");
    expect(passaNoFiltro(aberta, false, "pendentes")).toBe(true);
    expect(passaNoFiltro(pronta, false, "prontas")).toBe(true);
    // num mês fechado nada mais pede decisão: a conciliação vai para "Mês fechado"
    expect(passaNoFiltro(aberta, true, "pendentes")).toBe(false);
    expect(passaNoFiltro(aberta, true, "fechadas")).toBe(true);
    expect(passaNoFiltro(pronta, true, "todas")).toBe(true);
  });
});

describe("buscarConciliacoes (#647)", () => {
  const lista = [
    {
      ...conciliacao("itau-10", "2026-10", "2026-10-15T12:00:00Z"),
      arquivoBanco: "Extrato Itaú 10.ofx",
      arquivoSistema: "conta-azul-10.csv",
    },
    {
      ...conciliacao("itau-11", "2026-11", "2026-11-10T12:00:00Z"),
      arquivoBanco: "extrato-itau-11.ofx",
      arquivoSistema: "bling-11.csv",
    },
    {
      ...conciliacao("sicredi-09", "2026-09", "2026-09-20T12:00:00Z"),
      arquivoBanco: "sicredi_0926.ofx",
      arquivoSistema: "omie_0926.csv",
    },
    {
      ...conciliacao("bradesco-03", "2026-03", "2026-03-25T12:00:00Z"),
      arquivoBanco: "bradesco_0326.ofx",
      arquivoSistema: "erp_0326.csv",
    },
  ];

  it("acha pelo arquivo do banco sem diferença de acento nem maiúsculas", () => {
    expect(buscarConciliacoes(lista, "itau").map((item) => item.execucao.id)).toEqual(["itau-10", "itau-11"]);
    expect(buscarConciliacoes(lista, "ITAÚ").map((item) => item.execucao.id)).toEqual(["itau-10", "itau-11"]);
  });

  it("acha pelo arquivo do sistema", () => {
    expect(buscarConciliacoes(lista, "bling").map((item) => item.execucao.id)).toEqual(["itau-11"]);
  });

  it("acha pelo mês mesmo quando os arquivos não citam o mês", () => {
    expect(buscarConciliacoes(lista, "setembro").map((item) => item.execucao.id)).toEqual(["sicredi-09"]);
    expect(buscarConciliacoes(lista, "Setembro de 2026").map((item) => item.execucao.id)).toEqual(["sicredi-09"]);
    expect(buscarConciliacoes(lista, "marco").map((item) => item.execucao.id)).toEqual(["bradesco-03"]);
  });

  it("termo vazio ou só com espaços devolve a lista inteira na ordem, e espaços nas pontas são ignorados", () => {
    expect(buscarConciliacoes(lista, "")).toBe(lista);
    expect(buscarConciliacoes(lista, "   ")).toBe(lista);
    expect(buscarConciliacoes(lista, "  itau  ")).toEqual(buscarConciliacoes(lista, "itau"));
  });

  it("não encontra termo ausente nem a chave numérica do mês", () => {
    expect(buscarConciliacoes(lista, "santander")).toEqual([]);
    expect(buscarConciliacoes(lista, "2026-09")).toEqual([]);
  });
});
