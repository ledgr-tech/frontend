import { describe, expect, it } from "vitest";
import type { Execucao } from "@/lib/adaptadores";
import type { LinhaComparacao, StatusLinha } from "@/lib/mock-data";
import type { VisaoGeral } from "../conciliacoes/acoes";
import { assuntoDoMes, foraDoRoteiro, montarContexto, perguntaSoDoMes, responder, saudacao, sugestoes, type Contexto } from "./respostas";

describe("perguntaSoDoMes", () => {
  it("reconhece o mês sozinho, e não a pergunta de uso nem o nome de uma pessoa", () => {
    expect(perguntaSoDoMes("setembro")).toBe(true);
    expect(perguntaSoDoMes("E março?")).toBe(true);
    expect(perguntaSoDoMes("como foi agosto")).toBe(true);
    expect(perguntaSoDoMes("Como envio o extrato de agosto?")).toBe(false);
    expect(perguntaSoDoMes("Como convido o Marco para a equipe?")).toBe(false);
    expect(perguntaSoDoMes("E o Marco?")).toBe(false);
    expect(perguntaSoDoMes("Como fecho o mês?")).toBe(false);
  });

  it("vira pergunta sobre os números só quando há um mês para conferir", () => {
    expect(assuntoDoMes("e agosto?", "setembro")).toBe("resumo");
    expect(assuntoDoMes("e agosto?")).toBeNull();
    // o cedilha: a pergunta é comparada sem acento, e o mês também
    expect(assuntoDoMes("Quanto bateu em março?", "março")).toBe("resumo");
    expect(assuntoDoMes("Quanto bateu com o Marco?", "março")).toBeNull();
    // com dois meses na pergunta continua sendo sobre os números, e a trava de dados do assistente vale
    expect(assuntoDoMes("Paguei 12.604,00 em setembro, e em agosto?", "setembro")).toBe("resumo");
  });
});

function linha(id: string, status: StatusLinha, valorBanco: number | null, valorSistema: number | null): LinhaComparacao {
  return {
    id,
    descricao: `Lançamento ${id}`,
    data: "04/09",
    dataISO: "2026-09-04",
    valorBanco,
    valorSistema,
    status,
    explicacao: null,
    historico: [],
  };
}

const EXECUCAO = { id: "e1", executadaEm: "2026-09-24T17:02:11Z" } as Execucao;

function visao(linhas: LinhaComparacao[], naoLidas: VisaoGeral["arquivosComLinhasNaoLidas"] = []): VisaoGeral {
  return {
    execucoes: [EXECUCAO],
    total: 1,
    recente: {
      execucao: EXECUCAO,
      conciliacao: { id: "banco-1", extratoSistemaId: "sistema-1", mes: "Setembro/2026", status: "em_andamento", linhas },
    },
    arquivosComLinhasNaoLidas: naoLidas,
  };
}

const LINHAS = [
  linha("l1", "match_exato", 100, 100),
  linha("l2", "match_exato", 200, 200),
  linha("l3", "match_tolerancia", 300, 300),
  linha("l4", "sem_correspondencia", 4180, null),
  linha("l5", "divergente_valor", -12640, -12604),
  linha("l6", "tarifa_bancaria", -45, null),
];

/** O Intl separa "R$" do valor com espaço não separável. */
function texto(pergunta: string, ctx: Contexto): string {
  return responder(pergunta, ctx)!.texto.replaceAll("\u00a0", " ");
}

function contexto(linhas = LINHAS, naoLidas: VisaoGeral["arquivosComLinhasNaoLidas"] = []): Contexto {
  return montarContexto(visao(linhas, naoLidas))!;
}

describe("montarContexto", () => {
  it("não tem contexto sem conciliação", () => {
    expect(montarContexto({ recente: null, arquivosComLinhasNaoLidas: [] })).toBeNull();
  });

  it("lê o mês e os números da conciliação mais recente", () => {
    expect(contexto()).toMatchObject({
      mes: "setembro",
      Mes: "Setembro",
      processados: 6,
      batidos: 3,
      taxa: 50,
      divergentes: 3,
      valorAberto: 4261,
      caminho: "/conciliacoes/banco-1?sistema=sistema-1",
    });
  });

  it("'conciliados automaticamente' e a taxa contam só o motor, sem o par com o valor do banco aceito (backend #217)", () => {
    const aceito = { tipo: "valor_do_banco_aceito" as const, texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1, situacao: "aprovada" as const, loteId: "lote-1", loteTamanho: 2 };
    const ctx = contexto([
      linha("m1", "match_exato", 100, 100),
      { ...linha("b1", "divergente_valor", -12640, null), decisao: aceito },
      { ...linha("s1", "divergente_valor", null, -12604), decisao: aceito },
      linha("x1", "sem_correspondencia", 50, null),
    ]);
    // o "% conciliado" conta o par aceito (2 de 4); o "conciliados automaticamente", só o motor (1 de 4)
    expect(ctx).toMatchObject({ processados: 4, batidos: 1, taxa: 50, taxaDoMotor: 25 });
    expect(texto("resumo do mês", ctx)).toContain("1 conciliado automaticamente (25,0%)");
    expect(saudacao(ctx)).toContain("Setembro está 50,0% conciliado.");
  });

  it("aponta a divergência que mais deixa dinheiro em aberto, com o link direto para ela", () => {
    expect(contexto().maior).toEqual({
      id: "l4",
      descricao: "Lançamento l4",
      rotulo: "Sem correspondência no sistema",
      valor: 4180,
      href: "/conciliacoes/banco-1/l4?sistema=sistema-1",
    });
  });
});

describe("saudacao e sugestoes", () => {
  it("abrem com o mês em uma frase e os atalhos do design com os números de agora", () => {
    expect(saudacao(contexto())).toBe(
      "Setembro está 50,0% conciliado. Sobraram 3 pendências, a maior parte em “Valor diverge na mesma data”.",
    );
    expect(sugestoes(contexto()).map((item) => item.replaceAll("\u00a0", " "))).toEqual([
      "Por que sobrou R$ 4.261?",
      "Resumo de setembro",
      "O que falta para fechar?",
      "Explique a maior divergência",
    ]);
  });

  it("não sugerem explicar nem perguntar o que sobrou quando nada sobrou", () => {
    const tudoCasado = contexto([linha("l1", "match_exato", 100, 100)]);
    expect(saudacao(tudoCasado)).toBe("Setembro está 100,0% conciliado. Nenhuma pendência.");
    expect(sugestoes(tudoCasado)).toEqual(["Resumo de setembro", "O que falta para fechar?"]);
  });
});

describe("responder", () => {
  it("resume o mês com os números reais", () => {
    const resposta = responder("Resumo de setembro", contexto())!;
    expect(texto("Resumo de setembro", contexto())).toBe(
      "Setembro: 6 lançamentos. 3 conciliados automaticamente (50,0%). Ficaram R$ 4.261 em aberto, em 3 linhas.",
    );
    expect(resposta.link).toEqual({ href: "/conciliacoes/banco-1?sistema=sistema-1", rotulo: "Abrir a conciliação" });
  });

  it("diz de onde sai o dinheiro em aberto, grupo a grupo", () => {
    expect(texto("Por que sobrou R$ 4.261?", contexto())).toBe(
      "Os R$ 4.261 em aberto saem de 3 linhas. Valor diverge na mesma data: 1 (R$ 36); Sem correspondência no sistema: 1 (R$ 4.180) e Tarifa bancária: 1 (R$ 45).",
    );
  });

  it("diz de onde sai o dinheiro em aberto quando sobrou uma linha só", () => {
    const linhas = [linha("l1", "match_exato", 100, 100), linha("l6", "tarifa_bancaria", -45, null)];
    expect(texto("Por que sobrou R$ 45?", contexto(linhas))).toBe(
      "Os R$ 45 em aberto saem de 1 linha. Tarifa bancária: 1 (R$ 45).",
    );
  });

  it("diz o que falta para fechar, começando pelo que mais pesa", () => {
    const resposta = responder("o que falta pra fechar", contexto())!;
    expect(texto("o que falta pra fechar", contexto())).toBe(
      "Faltam 3 decisões suas. Comece por “Sem correspondência no sistema”: 1 linha, R$ 4.180 dos R$ 4.261 em aberto.",
    );
    // a categoria inteira, como o "Revisar" do hub; só a explicação aponta uma linha
    expect(resposta.link).toEqual({
      href: "/conciliacoes/banco-1?sistema=sistema-1&status=sem_correspondencia",
      rotulo: "Revisar",
    });
  });

  it("indica que o mês em foco já foi fechado", () => {
    expect(responder("O que falta para fechar?", { ...contexto(), fechado: true })?.texto).toBe("Mês fechado.");
  });

  it("não declara o mês pronto quando há aprovações ou outras conciliações sem linhas detalhadas", () => {
    const resolvida = contexto([linha("l1", "match_exato", 100, 100)]);
    const pendente = { ...resolvida, aguardandoAprovacao: 1 };
    expect(saudacao(pendente)).toContain("1 decisão aguarda aprovação");
    expect(responder("O que falta para fechar?", pendente)?.texto).toContain("1 decisão aguarda aprovação");

    // com decisão por tomar, a aprovação pendente não a esconde
    const asDuas = { ...contexto(), aguardandoAprovacao: 1 };
    for (const dita of [saudacao(asDuas), texto("O que falta para fechar?", asDuas)]) {
      expect(dita).toContain("1 decisão aguarda aprovação");
    }
    expect(saudacao(asDuas)).toContain(saudacao(contexto()));
    expect(texto("O que falta para fechar?", asDuas)).toContain(texto("O que falta para fechar?", contexto()));

    const varias = { ...resolvida, pendenciasEmOutras: 0 };
    expect(responder("O que falta para fechar?", varias)).toMatchObject({
      texto: expect.stringContaining("Confira o mês em Fechamentos"),
      link: { href: "/fechamentos" },
    });
    for (const pergunta of ["Tarifas", "Duplicidades", "Explique a maior divergência"]) {
      expect(texto(pergunta, varias)).toContain("na conciliação mais recente de setembro");
    }
  });

  it("preserva valores e categorias do par identificado mesmo com pendências em outras conciliações", () => {
    const varias = { ...contexto(), pendenciasEmOutras: 2 };
    const resposta = texto("Por que sobrou R$ 4.261?", varias);
    expect(resposta).toContain("2 pendências nas demais");
    expect(resposta).toContain("R$ 4.261 em aberto");
    expect(resposta).toContain("Tarifa bancária");
  });

  it("lembra das linhas não lidas, que ficam fora da conta", () => {
    const resposta = responder("falta algo?", contexto(LINHAS, [{ nome: "erp.csv", linhas: 2 }]))!;
    expect(resposta.texto).toContain("Atenção: 2 linhas de erp.csv não foram lidas e ficaram fora da conta.");
  });

  it("diz que o mês está pronto quando nada pede decisão", () => {
    const resposta = responder("O que falta para fechar?", contexto([linha("l1", "match_exato", 100, 100)]))!;
    expect(resposta).toEqual({
      texto: "Nada: setembro está pronto para fechar.",
      link: { href: "/fechamentos", rotulo: "Ir aos fechamentos" },
    });
  });

  it("conta a divergência justificada como decidida: o mês fica pronto", () => {
    const justificada: LinhaComparacao = {
      ...linha("l5", "divergente_valor", -12640, -12604),
      decisao: { tipo: "justificada", texto: "Juros de atraso.", autor: "Eduardo", em: "2026-09-30T13:12:00Z", rodada: 1 },
    };
    const ctx = contexto([linha("l1", "match_exato", 100, 100), justificada]);

    expect(saudacao(ctx)).toBe("Setembro está 50,0% conciliado. Nenhuma pendência.");
    expect(responder("O que falta para fechar?", ctx)!.texto).toBe("Nada: setembro está pronto para fechar.");
    // e não há o que explicar: a justificada já tem o porquê
    expect(responder("Explique a maior divergência", ctx)!.texto).toBe(
      "Nenhuma divergência em aberto em setembro: não há o que explicar.",
    );
  });

  it("fala das tarifas e das duplicidades, ou diz que não há", () => {
    expect(texto("e as tarifas?", contexto())).toMatch(/^1 tarifa bancária em setembro, somando R\$ 45\./);
    expect(responder("tem duplicidade?", contexto())!.texto).toBe("Nenhuma possível duplicidade em setembro.");
  });

  it("entende a pergunta sem acento", () => {
    expect(texto("divergencias", contexto())).toMatch(/^Os R\$ 4\.261 em aberto/);
  });

  it("responde localmente sobre as pendências mesmo com uma pergunta iniciada por Como", () => {
    expect(responder("Como estão as pendências de R$ 500?", contexto())?.texto).toMatch(/^Os R\$.*em aberto/);
  });

  it("pede a explicação à IA só quando há divergência para explicar", () => {
    expect(responder("Explique a maior divergência", contexto())).toEqual({ texto: "", explicar: true });
    expect(responder("explica", contexto([linha("l1", "match_exato", 100, 100)]))!.texto).toBe(
      "Nenhuma divergência em aberto em setembro: não há o que explicar.",
    );
  });

  it("sobre outro mês, diz que só lê a conciliação mais recente, e a pergunta de uso segue para a Central", () => {
    expect(responder("e agosto?", contexto())).toEqual({
      texto: "Por enquanto eu leio só a conciliação mais recente, a de setembro. Se agosto foi conciliado, ele está no Histórico.",
      link: { href: "/historico", rotulo: "Abrir o Histórico" },
      naoSabe: true,
    });
    expect(responder("E março?", contexto())!.texto).toContain("Se março foi conciliado");
    expect(responder("Como envio o extrato de agosto?", contexto())).toBeNull();
  });

  it("não confunde o Marco da equipe com março", () => {
    expect(texto("O Marco pode fechar o mês?", contexto())).toMatch(/^Faltam 3 decisões suas/);
    expect(texto("O que o Marco deixou em aberto?", contexto())).toMatch(/^Os R\$ 4\.261 em aberto/);
    expect(responder("E o Marco?", contexto())).toBeNull();
  });

  it("o que não é do roteiro fica para o assistente da Central (null), em vez de inventar", () => {
    expect(responder("como convido alguém da equipe?", contexto())).toBeNull();
    expect(responder("Onde altero a senha da minha conta?", contexto())).toBeNull();
    // "previsão" não é pergunta sobre revisão
    expect(responder("qual a previsão do tempo?", contexto())).toBeNull();
  });

  it("fora do ar o assistente, diz o que o roteiro sabe e aponta a Central", () => {
    expect(foraDoRoteiro(contexto())).toMatch(/^Por enquanto eu respondo sobre setembro.*Central de ajuda\.$/);
  });
});

describe("concordância", () => {
  const casada = (id: string) => linha(id, "match_exato", 100, 100);
  const semDinheiro = (id: string) => linha(id, "divergente_data", 100, 100);
  const tarifa = (id: string) => linha(id, "tarifa_bancaria", -45, null);
  const umaNaoLida = [{ nome: "erp.csv", linhas: 1 }];
  const duasNaoLidas = [{ nome: "erp.csv", linhas: 2 }];

  it("abre no singular com uma pendência, sem falar em maior parte", () => {
    expect(saudacao(contexto([casada("l1"), semDinheiro("l2")]))).toBe(
      "Setembro está 50,0% conciliado. Sobrou 1 pendência, em “Mesmo valor em outra data”.",
    );
  });

  it("abre no plural com duas pendências", () => {
    expect(saudacao(contexto([casada("l1"), casada("l2"), semDinheiro("l3"), semDinheiro("l4")]))).toBe(
      "Setembro está 50,0% conciliado. Sobraram 2 pendências, a maior parte em “Mesmo valor em outra data”.",
    );
  });

  it("diz o que sobrou sem dinheiro em aberto, com uma linha e com duas", () => {
    expect(texto("O que sobrou?", contexto([casada("l1"), semDinheiro("l2")]))).toBe(
      "Sobrou 1 linha, sem dinheiro em aberto. Mesmo valor em outra data: 1.",
    );
    expect(texto("O que sobrou?", contexto([semDinheiro("l1"), semDinheiro("l2")]))).toBe(
      "Sobraram 2 linhas, sem dinheiro em aberto. Mesmo valor em outra data: 2.",
    );
  });

  it("resume no singular uma linha casada, uma sobra sem dinheiro e uma linha não lida", () => {
    expect(texto("Resumo de setembro", contexto([casada("l1"), semDinheiro("l2")], umaNaoLida))).toBe(
      "Setembro: 2 lançamentos. 1 conciliado automaticamente (50,0%). Sobrou 1 linha, sem dinheiro em aberto. Atenção: 1 linha de erp.csv não foi lida e ficou fora da conta.",
    );
  });

  it("resume no plural com duas linhas de cada", () => {
    const linhas = [casada("l1"), casada("l2"), semDinheiro("l3"), semDinheiro("l4")];
    expect(texto("Resumo de setembro", contexto(linhas, duasNaoLidas))).toBe(
      "Setembro: 4 lançamentos. 2 conciliados automaticamente (50,0%). Sobraram 2 linhas, sem dinheiro em aberto. Atenção: 2 linhas de erp.csv não foram lidas e ficaram fora da conta.",
    );
  });

  it("resume com zero linhas casadas no plural, sem aviso quando tudo foi lido", () => {
    expect(texto("Resumo de setembro", contexto([semDinheiro("l1"), semDinheiro("l2")]))).toBe(
      "Setembro: 2 lançamentos. 0 conciliados automaticamente (0,0%). Sobraram 2 linhas, sem dinheiro em aberto.",
    );
  });

  it("avisa de uma linha não lida no que falta para fechar", () => {
    expect(texto("O que falta para fechar?", contexto([casada("l1")], umaNaoLida))).toBe(
      "Nenhuma pendência. Atenção: 1 linha de erp.csv não foi lida e ficou fora da conta.",
    );
    expect(texto("O que falta para fechar?", contexto([casada("l1"), semDinheiro("l2")], umaNaoLida))).toBe(
      "Falta 1 decisão sua. Comece por “Mesmo valor em outra data”: 1 linha. Atenção: 1 linha de erp.csv não foi lida e ficou fora da conta.",
    );
  });

  it("só com linha não lida, leva a Extratos já em \"Com problema\" (#714)", () => {
    expect(responder("O que falta para fechar?", contexto([casada("l1")], umaNaoLida))?.link).toEqual({
      href: "/extratos?filtro=problema",
      rotulo: "Ver os extratos",
    });
  });

  it("avisa de duas linhas não lidas no que falta para fechar", () => {
    expect(texto("O que falta para fechar?", contexto([casada("l1")], duasNaoLidas))).toBe(
      "Nenhuma pendência. Atenção: 2 linhas de erp.csv não foram lidas e ficaram fora da conta.",
    );
  });

  it("fala de uma tarifa no singular e de duas no plural", () => {
    expect(texto("e as tarifas?", contexto([tarifa("l1")]))).toBe(
      "1 tarifa bancária em setembro, somando R$ 45. Está no extrato do banco e não no extrato do sistema. É a sobra que o Ledgr já sabe explicar, por isso tem categoria própria.",
    );
    expect(texto("e as tarifas?", contexto([tarifa("l1"), tarifa("l2")]))).toBe(
      "2 tarifas bancárias em setembro, somando R$ 90. Estão no extrato do banco e não no extrato do sistema. É a sobra que o Ledgr já sabe explicar, por isso tem categoria própria.",
    );
  });
});
