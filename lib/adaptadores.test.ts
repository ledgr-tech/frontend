import { describe, it, expect } from "vitest";
import {
  adaptarConsultaConvite,
  adaptarEmpresaCliente,
  adaptarIntegracaoSistema,
  integracaoSistemaConfigurada,
  integracaoSistemaLigada,
  nomeDaEmpresa,
  adaptarConvite,
  adaptarPessoa,
  formatarDia,
  adaptarConciliacao,
  adaptarDecisao,
  adaptarExecucao,
  adaptarLinha,
  adaptarResumoDoFechamento,
  adaptarSaldo,
  extratosDasExecucoes,
  pareceUuid,
  type Execucao,
  type ExecucaoAPI,
  type ItemConciliacaoAPI,
  type ListaConciliacaoAPI,
} from "./adaptadores";

function item(parcial: Partial<ItemConciliacaoAPI> = {}): ItemConciliacaoAPI {
  return {
    id: "c1",
    extrato_sistema_id: "e-sistema",
    status: "match_exato",
    regra_aplicada: "exata",
    score_confianca: "1.00",
    lancamento_banco: {
      id: "lb-1",
      data: "2026-09-04",
      valor: "12640.00",
      descricao: "Boleto Aço Norte",
      tipo: "debito",
    },
    lancamento_sistema: {
      id: "ls-1",
      data: "2026-09-04",
      valor: "12640.00",
      descricao: "Boleto Aço Norte",
      tipo: "debito",
    },
    ...parcial,
  };
}

describe("adaptarLinha", () => {
  it("converte o decimal em string para número e a data para DD/MM", () => {
    const linha = adaptarLinha(item());
    expect(linha.valorBanco).toBe(12640);
    expect(linha.valorSistema).toBe(12640);
    expect(linha.data).toBe("04/09");
    // a data completa fica junto: é ela que ordena certo quando o extrato
    // atravessa a virada do ano
    expect(linha.dataISO).toBe("2026-09-04");
  });

  it("não mostra o id interno do lançamento e escreve o tipo como se lê", () => {
    const linha = adaptarLinha(
      item({
        lancamento_banco: {
          id: "3cf85879-9a0d-4448-992e-d123a5c374cd",
          data: "2026-09-04",
          valor: "12640.00",
          descricao: "Boleto",
          tipo: "debito",
        },
      }),
    );
    // o id é do banco de dados do Ledgr: não diz nada a quem concilia (revisão de 15/10)
    expect(linha.camposBanco?.map((campo) => campo.rotulo)).toEqual(["Data do lançamento", "Tipo"]);
    expect(linha.camposBanco?.find((campo) => campo.rotulo === "Tipo")?.valor).toBe("Débito");
    expect(adaptarLinha(item({ lancamento_sistema: { ...item().lancamento_sistema!, tipo: "credito" } })).camposSistema?.[1].valor).toBe("Crédito");
  });

  it("deixa null o lado que o motor não pareou", () => {
    // as cinco categorias de divergência descrevem um lançamento só: o backend
    // sub-classifica a sobra olhando o outro extrato, mas não forma par
    const linha = adaptarLinha(
      item({
        status: "divergente_valor",
        regra_aplicada: null,
        score_confianca: null,
        lancamento_sistema: null,
      }),
    );
    expect(linha.valorBanco).toBe(12640);
    expect(linha.valorSistema).toBeNull();
    expect(linha.explicacao).toBeNull();
    expect(linha.camposSistema).toBeUndefined();
  });

  it("usa o lançamento do sistema quando o banco não tem a linha", () => {
    const linha = adaptarLinha(
      item({
        status: "sem_correspondencia",
        regra_aplicada: null,
        score_confianca: null,
        lancamento_banco: null,
      }),
    );
    expect(linha.descricao).toBe("Boleto Aço Norte");
    expect(linha.valorBanco).toBeNull();
    expect(linha.dataISO).toBe("2026-09-04");
  });

  it("guarda a data e a descrição do sistema, que podem não ser as do banco", () => {
    // tolerância de data: o mesmo pagamento caiu um dia depois no ERP, com outro nome
    const linha = adaptarLinha(
      item({
        status: "match_tolerancia",
        lancamento_sistema: {
          id: "ls-1",
          data: "2026-09-05",
          valor: "12640.00",
          descricao: "Pagamento fornecedor Aço Norte",
          tipo: "debito",
        },
      }),
    );
    expect(linha.data).toBe("04/09");
    expect(linha.descricao).toBe("Boleto Aço Norte");
    expect(linha.dataSistema).toBe("05/09");
    expect(linha.dataSistemaISO).toBe("2026-09-05");
    expect(linha.descricaoSistema).toBe("Pagamento fornecedor Aço Norte");
  });

  it("não tem data nem descrição do sistema quando o sistema não tem a linha", () => {
    const linha = adaptarLinha(item({ lancamento_sistema: null }));
    expect(linha.dataSistema).toBeUndefined();
    expect(linha.descricaoSistema).toBeUndefined();
  });

  it("explica o match em português, com a diferença de dias da tolerância", () => {
    const linha = adaptarLinha(
      item({
        status: "match_tolerancia",
        regra_aplicada: "tolerancia",
        score_confianca: "0.67",
        lancamento_banco: { ...item().lancamento_banco!, data: "2026-07-08" },
        lancamento_sistema: { ...item().lancamento_sistema!, data: "2026-07-07" },
      }),
    );
    expect(linha.explicacao).toBe(
      "Bateu com 1 dia de diferença (08/07 no banco, 07/07 no sistema), dentro da tolerância da empresa.",
    );
    expect(linha.explicacaoPorIa).toBe(false);
  });

  it("mostra a explicação que o backend gerou na conciliação, com o selo quando veio da IA", () => {
    const divergente = item({
      status: "divergente_valor",
      regra_aplicada: null,
      score_confianca: null,
      explicacao: "O banco cobrou R$ 36 de juros pelo atraso, que o sistema não lançou.",
      gerada_por_ia: true,
    });
    const linha = adaptarLinha(divergente);
    expect(linha.explicacao).toBe("O banco cobrou R$ 36 de juros pelo atraso, que o sistema não lançou.");
    expect(linha.explicacaoPorIa).toBe(true);

    // o texto fixo do motor, quando a IA não respondeu, sai sem o selo
    expect(adaptarLinha({ ...divergente, gerada_por_ia: false }).explicacaoPorIa).toBe(false);
  });

  it("lê a decisão e os eventos que o backend mandar", () => {
    const decisao = {
      tipo: "justificada" as const,
      texto: "Juros de dois dias de atraso.",
      autor: "Eduardo Sichelero",
      em: "2026-09-30T13:12:00Z",
      rodada: 2,
    };
    const eventos = [{ ...decisao, tipo: "conferida" as const, texto: null, rodada: 1 }, decisao];
    const linha = adaptarLinha(item({ status: "divergente_valor", decisao, eventos }));
    expect(linha.decisao).toEqual(decisao);
    expect(linha.eventos).toEqual(eventos);
    // sem decisão nenhuma ainda, o backend manda null: a tela sabe que pode decidir
    expect(adaptarLinha(item({ decisao: null })).decisao).toBeNull();
  });

  it("lê a justificativa que espera aprovação, e a aprovada com quem aprovou (campos em snake_case)", () => {
    const base = { tipo: "justificada" as const, texto: "Juros.", autor: "Bia", em: "2026-10-20T10:00:00Z", rodada: 1 };
    const pendente = adaptarLinha(item({ status: "divergente_valor", decisao: { ...base, situacao: "pendente" } }));
    expect(pendente.decisao).toEqual({ ...base, situacao: "pendente" });

    const aprovada = adaptarLinha(
      item({
        status: "divergente_valor",
        decisao: { ...base, situacao: "aprovada", aprovada_por: "Gil", aprovada_em: "2026-10-21T09:00:00Z" },
      }),
    );
    expect(aprovada.decisao).toEqual({
      ...base,
      situacao: "aprovada",
      aprovadaPor: "Gil",
      aprovadaEm: "2026-10-21T09:00:00Z",
    });
  });

  it("lê se quem está logado pode desfazer a aprovação (backend #174), e não inventa o campo quando ele não vem", () => {
    const base = { tipo: "justificada" as const, texto: "Juros.", autor: "Bia", em: "2026-10-20T10:00:00Z", rodada: 1 };
    const decisao = { ...base, situacao: "aprovada" as const, aprovada_por: "Gil", aprovada_em: "2026-10-21T09:00:00Z" };

    const comCampo = adaptarLinha(item({ status: "divergente_valor", decisao: { ...decisao, pode_desfazer_aprovacao: false } }));
    expect(comCampo.decisao).toMatchObject({ aprovadaPor: "Gil", podeDesfazerAprovacao: false });

    const semCampo = adaptarLinha(item({ status: "divergente_valor", decisao }));
    expect(semCampo.decisao && "podeDesfazerAprovacao" in semCampo.decisao).toBe(false);
  });

  it("lê o lote da justificativa (backend #237), e não inventa os campos sem lote ou no backend antigo", () => {
    const base = { tipo: "justificada" as const, texto: "Juros.", autor: "Bia", em: "2026-10-20T10:00:00Z", rodada: 1 };
    const lote = "5b1c0b4e-7a7e-4c39-9a51-0c4f1d2e3a4b";
    const comLote = adaptarLinha(item({ status: "divergente_valor", decisao: { ...base, lote_id: lote, lote_tamanho: 3 } }));
    expect(comLote.decisao).toEqual({ ...base, loteId: lote, loteTamanho: 3 });

    const semLote = adaptarLinha(item({ status: "divergente_valor", decisao: { ...base, lote_id: null, lote_tamanho: null } }));
    expect(semLote.decisao).toEqual(base);

    const antigo = adaptarLinha(item({ status: "divergente_valor", decisao: base }));
    expect(antigo.decisao).toEqual(base);
  });

  it("sem o campo, a linha não tem decisão (undefined, não null)", () => {
    const linha = adaptarLinha(item());
    expect(linha.decisao).toBeUndefined();
    expect("decisao" in linha).toBe(false);
  });

  it("diz que não há descrição quando o extrato não trouxe uma, nos dois lados", () => {
    // OFX sem MEMO: a descrição chega vazia, e a linha não pode ficar sem ter onde clicar
    const linha = adaptarLinha(
      item({
        lancamento_banco: { ...item().lancamento_banco!, descricao: "" },
        lancamento_sistema: { ...item().lancamento_sistema!, descricao: "   " },
      }),
    );
    expect(linha.descricao).toBe("Sem descrição");
    expect(linha.descricaoSistema).toBe("Sem descrição");
  });

  it("prefere a explicação do backend à frase da regra, e ignora uma explicação em branco", () => {
    expect(adaptarLinha(item({ explicacao: "Mesmo boleto nos dois lados.", gerada_por_ia: true })).explicacao).toBe(
      "Mesmo boleto nos dois lados.",
    );
    const emBranco = adaptarLinha(item({ explicacao: "  ", gerada_por_ia: true }));
    expect(emBranco.explicacao).toBe("Bateu: mesmo valor e mesma data nos dois extratos.");
    expect(emBranco.explicacaoPorIa).toBe(false);
  });

  it("não inventa histórico: o backend não guarda linha do tempo por lançamento", () => {
    expect(adaptarLinha(item()).historico).toEqual([]);
  });
});

describe("adaptarSaldo", () => {
  it("sem as chaves é o backend de antes da #118: undefined, e a tela não fala de saldo", () => {
    expect(adaptarSaldo({})).toBeUndefined();
  });

  it("com os três nulos o arquivo não trouxe saldo: null, nunca R$ 0,00", () => {
    expect(adaptarSaldo({ saldo_inicial: null, saldo_final: null, saldo_data: null })).toBeNull();
  });

  it("converte o decimal em texto, com sinal quando negativo", () => {
    expect(adaptarSaldo({ saldo_inicial: "1000.00", saldo_final: "-250.75", saldo_data: "2026-09-30" })).toEqual({
      inicial: 1000,
      final: -250.75,
      data: "2026-09-30",
    });
  });

  it("com linhas não lidas vem o final sem o inicial, e o front não calcula o inicial", () => {
    expect(adaptarSaldo({ saldo_inicial: null, saldo_final: "1249.25", saldo_data: "2026-09-10" })).toEqual({
      inicial: null,
      final: 1249.25,
      data: "2026-09-10",
    });
  });
});

describe("adaptarConciliacao", () => {
  const lista: ListaConciliacaoAPI = {
    extrato_id: "e-banco",
    total: 2,
    limit: 100,
    offset: 0,
    itens: [item(), item({ id: "c2", status: "tarifa_bancaria", lancamento_sistema: null })],
  };

  it("conta as justificativas que aguardam aprovação: a contagem do backend, ou as linhas se ele não manda", () => {
    const pendente = (id: string) =>
      item({
        id,
        status: "divergente_valor",
        decisao: { tipo: "justificada", texto: "Juros.", autor: "Bia", em: "2026-10-20T10:00:00Z", rodada: 1, situacao: "pendente" },
      });
    const itens = [item(), pendente("p1"), pendente("p2")];
    expect(adaptarConciliacao({ ...lista, itens }).aguardandoAprovacao).toBe(2);
    // a conciliação inteira pode ter mais que as linhas carregadas: o número do backend manda
    expect(adaptarConciliacao({ ...lista, itens, aguardando_aprovacao: 5 }).aguardandoAprovacao).toBe(5);
    expect(adaptarConciliacao(lista).aguardandoAprovacao).toBe(0);
  });

  it("mantém o id do extrato do banco como id da conciliação", () => {
    expect(adaptarConciliacao(lista).id).toBe("e-banco");
  });

  it("tira a competência da primeira data com ano", () => {
    expect(adaptarConciliacao(lista).mes).toBe("Setembro/2026");
  });

  it("tira a competência do extrato do banco, mesmo com uma linha só do sistema mais antiga", () => {
    // a regra do fechamento do backend: o mês em que o extrato do banco começa
    const agostoSoNoSistema = item({
      id: "c0",
      status: "sem_correspondencia",
      lancamento_banco: null,
      lancamento_sistema: { id: "ls-0", data: "2026-08-29", valor: "-80", descricao: "Despesa", tipo: "debito" },
    });
    const comAgosto = { ...lista, total: 3, itens: [agostoSoNoSistema, ...lista.itens] };
    expect(adaptarConciliacao(comAgosto).mes).toBe("Setembro/2026");
  });

  it("sobrevive a uma conciliação vazia", () => {
    const vazia = adaptarConciliacao({ ...lista, total: 0, itens: [] });
    expect(vazia.linhas).toEqual([]);
    expect(vazia.mes).toBe("Conciliação");
  });

  it("traz o saldo do extrato do banco da raiz, e nada quando o backend não manda (#118)", () => {
    const comSaldo = { ...lista, saldo_inicial: "750.25", saldo_final: "1000.00", saldo_data: "2026-09-10" };
    expect(adaptarConciliacao(comSaldo).saldo).toEqual({ inicial: 750.25, final: 1000, data: "2026-09-10" });
    expect(adaptarConciliacao(lista)).not.toHaveProperty("saldo");
  });

  describe("o saldo do sistema e a diferença (#238)", () => {
    const nulos = { saldo_inicial: null, saldo_final: null, saldo_data: null };
    const com = (extra: object) => adaptarConciliacao({ ...lista, ...extra } as typeof lista);

    it("backend sem as chaves: nenhum dos dois campos", () => {
      expect(adaptarConciliacao(lista)).not.toHaveProperty("saldoSistema");
      expect(adaptarConciliacao(lista)).not.toHaveProperty("diferencaSaldo");
    });

    it("saldo_sistema com os três nulos: null", () => {
      expect(com({ saldo_sistema: nulos }).saldoSistema).toBeNull();
    });

    it("saldo completo", () => {
      const saldo_sistema = { saldo_inicial: "10.00", saldo_final: "20.50", saldo_data: "2026-09-30" };
      expect(com({ saldo_sistema }).saldoSistema).toEqual({ inicial: 10, final: 20.5, data: "2026-09-30" });
    });

    it('diferença "0.00": valor 0', () => {
      const conc = com({ diferenca_saldo_final: "0.00", diferenca_saldo_motivo: null });
      expect(conc.diferencaSaldo).toEqual({ valor: 0, motivo: null });
    });

    it("diferença null com datas_diferentes", () => {
      const conc = com({ diferenca_saldo_final: null, diferenca_saldo_motivo: "datas_diferentes" });
      expect(conc.diferencaSaldo).toEqual({ valor: null, motivo: "datas_diferentes" });
    });

    it("motivo desconhecido: null", () => {
      const conc = com({ diferenca_saldo_final: null, diferenca_saldo_motivo: "outro" });
      expect(conc.diferencaSaldo).toEqual({ valor: null, motivo: null });
    });
  });

  describe("a chave de cada linha, a mesma em todas as rodadas", () => {
    const soDoSistema = (id: string, descricao = "  Estorno  Maquininha ") =>
      item({
        id,
        status: "sem_correspondencia",
        lancamento_banco: null,
        lancamento_sistema: { id: `ls-${id}`, data: "2026-09-12", valor: "-980", descricao, tipo: "debito" },
      });
    const comItens = (itens: ItemConciliacaoAPI[]) => adaptarConciliacao({ ...lista, total: itens.length, itens });

    it("a chave é o lançamento do banco, que é o mesmo em todas as rodadas", () => {
      expect(comItens([item()]).linhas[0].chave).toBe("b:lb-1");
    });

    it("sem banco, a chave é data, valor e descrição do sistema", () => {
      expect(comItens([soDoSistema("c1")]).linhas[0].chave).toBe("s:2026-09-12|-980.00|estorno maquininha");
    });

    it("duas linhas só do sistema iguais não dividem a chave", () => {
      expect(comItens([soDoSistema("c1"), soDoSistema("c2", "Estorno maquininha")]).linhas.map((l) => l.chave)).toEqual([
        "s:2026-09-12|-980.00|estorno maquininha",
        "s:2026-09-12|-980.00|estorno maquininha#2",
      ]);
    });

    it("prefere a chave que o backend mandar", () => {
      expect(comItens([item({ chave: "k-1" })]).linhas[0].chave).toBe("k-1");
    });

    it("monta a chave de uma linha só do sistema sem descrição, sem derrubar a conciliação", () => {
      // a descrição nula é a mesma que o adaptador já trata como "Sem descrição"
      const semDescricao = soDoSistema("c1", null as unknown as string);
      const conciliacao = comItens([semDescricao]);
      expect(conciliacao.linhas[0].chave).toBe("s:2026-09-12|-980.00|");
      expect(conciliacao.linhas[0].descricao).toBe("Sem descrição");
    });
  });
});

describe("pareceUuid", () => {
  it("separa id do backend de id do mock", () => {
    expect(pareceUuid("3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20")).toBe(true);
    expect(pareceUuid("conc-1")).toBe(false);
  });
});

/** Uma execução como `GET /execucoes` devolve (ItemExecucaoResponse no backend). */
function execucao(parcial: Partial<ExecucaoAPI> = {}): ExecucaoAPI {
  return {
    id: "a1b2c3d4-0000-4000-8000-000000000001",
    extrato_banco_id: "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20",
    extrato_sistema_id: "7a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d",
    nome_arquivo_banco: "sicredi-setembro.ofx",
    nome_arquivo_sistema: "erp-setembro.csv",
    executada_em: "2026-09-24T17:02:11.482913Z",
    tolerancia_dias: 2,
    contagens: {
      total: 4218,
      match_exato: 3900,
      match_tolerancia: 162,
      duplicado: 4,
      sem_correspondencia: 98,
      tarifa_bancaria: 21,
      divergente_valor: 22,
      divergente_data: 11,
    },
    percentual_acerto: "96.30",
    atual: true,
    periodo_inicio: "2026-09-01",
    periodo_fim: "2026-09-30",
    ...parcial,
  };
}

describe("adaptarExecucao", () => {
  it("traz o que a tela mostra de cada execução", () => {
    expect(adaptarExecucao(execucao())).toEqual({
      id: "a1b2c3d4-0000-4000-8000-000000000001",
      extratoBancoId: "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20",
      extratoSistemaId: "7a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d",
      arquivoBanco: "sicredi-setembro.ofx",
      arquivoSistema: "erp-setembro.csv",
      executadaEm: "2026-09-24T17:02:11.482913Z",
      lancamentos: 4218,
      acerto: 96.3,
      divergencias: {
        duplicado: 4,
        sem_correspondencia: 98,
        tarifa_bancaria: 21,
        divergente_valor: 22,
        divergente_data: 11,
      },
      toleranciaDias: 2,
      atual: true,
      // o backend que ainda não guarda decisões não manda a contagem: nenhuma justificada
      justificadas: 0,
      aguardandoAprovacao: 0,
      agrupamentos: 0,
      // nem o valor do banco aceito (backend #217): ausente, zero
      valoresAceitos: 0,
      valoresAceitosPares: 0,
      periodoInicio: "2026-09-01",
    });
  });

  it("traz o código do banco como veio (backend #321), também no arquivo do banco; null e ausente ficam fora", () => {
    const comBanco = adaptarExecucao(execucao({ banco_codigo: "001" }));
    expect(comBanco.bancoCodigo).toBe("001");
    expect(extratosDasExecucoes([comBanco]).map((arquivo) => arquivo.bancoCodigo)).toEqual(["001", undefined]);
    expect(adaptarExecucao(execucao({ banco_codigo: null }))).not.toHaveProperty("bancoCodigo");
  });

  it("lê as linhas com o valor do banco aceito e os pares que formam (backend #217)", () => {
    const comAceitos = execucao();
    comAceitos.contagens = { ...comAceitos.contagens, valores_aceitos: 2, valores_aceitos_pares: 1 };
    const adaptada = adaptarExecucao(comAceitos);
    expect(adaptada.valoresAceitos).toBe(2);
    expect(adaptada.valoresAceitosPares).toBe(1);
  });

  it("não inventa período para extrato do banco que ainda não tem, nem para backend que não o manda", () => {
    expect(adaptarExecucao(execucao({ periodo_inicio: null })).periodoInicio).toBeNull();
    const semPeriodo = execucao();
    delete semPeriodo.periodo_inicio;
    expect(adaptarExecucao(semPeriodo).periodoInicio).toBeNull();
  });

  it("lê quantas justificativas aguardam aprovação", () => {
    const comPendentes = execucao();
    comPendentes.contagens = { ...comPendentes.contagens, justificadas: 3, aguardando_aprovacao: 2 };
    const adaptada = adaptarExecucao(comPendentes);
    // as justificadas passam a contar só as aprovadas; as pendentes vêm à parte
    expect(adaptada.justificadas).toBe(3);
    expect(adaptada.aguardandoAprovacao).toBe(2);
  });

  it("lê quantas divergências estão justificadas", () => {
    const comJustificadas = execucao();
    comJustificadas.contagens = { ...comJustificadas.contagens, justificadas: 3 };
    expect(adaptarExecucao(comJustificadas).justificadas).toBe(3);
  });

  it("deixa de fora das divergências as categorias sem nenhuma linha", () => {
    const tudoCasado = execucao({
      contagens: {
        total: 10,
        match_exato: 9,
        match_tolerancia: 0,
        duplicado: 0,
        sem_correspondencia: 1,
        tarifa_bancaria: 0,
        divergente_valor: 0,
        divergente_data: 0,
      },
    });
    expect(adaptarExecucao(tudoCasado).divergencias).toEqual({ sem_correspondencia: 1 });
  });

  it("aceita o percentual como número, caso o backend deixe de mandar string", () => {
    expect(adaptarExecucao(execucao({ percentual_acerto: 87.5 })).acerto).toBe(87.5);
  });

  it("não inventa percentual para execução sem lançamento", () => {
    // o backend devolve null quando total é zero: não existe acerto de nada
    expect(adaptarExecucao(execucao({ percentual_acerto: null })).acerto).toBeNull();
  });

  it("marca a execução refeita depois como não atual", () => {
    expect(adaptarExecucao(execucao({ atual: false })).atual).toBe(false);
  });
});

describe("extratosDasExecucoes", () => {
  function rodada(
    id: string,
    banco: [string, string],
    sistema: [string, string],
    executadaEm: string,
  ): Execucao {
    return {
      id,
      extratoBancoId: banco[0],
      arquivoBanco: banco[1],
      extratoSistemaId: sistema[0],
      arquivoSistema: sistema[1],
      executadaEm,
      lancamentos: 10,
      acerto: 90,
      divergencias: {},
      toleranciaDias: 1,
      atual: true,
      justificadas: 0,
      periodoInicio: null,
    };
  }

  // da mais recente para a mais antiga, como /execucoes devolve
  const execucoes = [
    rodada("e3", ["b-set", "sicredi-set.ofx"], ["s-set-v2", "erp-set-v2.csv"], "2026-09-24T17:00:00Z"),
    rodada("e2", ["b-set", "sicredi-set.ofx"], ["s-set", "erp-set.csv"], "2026-09-23T12:00:00Z"),
    rodada("e1", ["b-ago", "sicredi-ago.ofx"], ["s-ago", "erp-ago.csv"], "2026-09-02T19:00:00Z"),
  ];

  it("lista cada arquivo uma vez só, do uso mais recente para o mais antigo", () => {
    expect(extratosDasExecucoes(execucoes).map((arquivo) => arquivo.id)).toEqual([
      "b-set",
      "s-set-v2",
      "s-set",
      "b-ago",
      "s-ago",
    ]);
  });

  it("guarda a origem, o nome e a conciliação mais recente de cada arquivo", () => {
    const [bancoSetembro, sistemaNovo, sistemaAntigo] = extratosDasExecucoes(execucoes);
    // o extrato do banco é a conciliação: abre pelo endereço só dele, na rodada que vale
    expect(bancoSetembro).toEqual({
      id: "b-set",
      nome: "sicredi-set.ofx",
      origem: "banco",
      conciliadoEm: "2026-09-24T17:00:00Z",
      resultado: "/conciliacoes/b-set",
    });
    expect(sistemaNovo.origem).toBe("sistema");
    // o extrato do banco de setembro entrou em dois pares: cada arquivo do
    // sistema abre o seu, e não as linhas dos dois misturadas
    expect(sistemaAntigo).toMatchObject({
      nome: "erp-set.csv",
      conciliadoEm: "2026-09-23T12:00:00Z",
      resultado: "/conciliacoes/b-set?sistema=s-set",
    });
  });

  it("diz em que rodada cada extrato do sistema entrou, e quantas a conciliação tem", () => {
    const [, sistemaNovo, sistemaAntigo, , sistemaAgosto] = extratosDasExecucoes(execucoes);
    expect(sistemaNovo.rodada).toEqual({ numero: 2, total: 2 });
    expect(sistemaAntigo.rodada).toEqual({ numero: 1, total: 2 });
    expect(sistemaAgosto.rodada).toEqual({ numero: 1, total: 1 });
  });

  it("não tem arquivo nenhum sem execução", () => {
    expect(extratosDasExecucoes([])).toEqual([]);
  });
});

describe("adaptarResumoDoFechamento", () => {
  const resumo = {
    pares: [],
    contagens: { total: 10, match_exato: 8, match_tolerancia: 0, duplicado: 0, sem_correspondencia: 2, tarifa_bancaria: 0, divergente_valor: 0, divergente_data: 0 },
    justificadas: 1,
    pendentes: 1,
    linhas_nao_lidas: 0,
    valor_em_aberto: "100.00",
  };

  it("lê as justificativas que aguardavam aprovação, e 0 no resumo gravado antes do #132", () => {
    expect(adaptarResumoDoFechamento({ ...resumo, aguardando_aprovacao: 3 }).aguardandoAprovacao).toBe(3);
    expect(adaptarResumoDoFechamento(resumo).aguardandoAprovacao).toBe(0);
  });

  it("lê o valor do banco aceito (backend #217), e 0 no resumo gravado antes dele", () => {
    const lido = adaptarResumoDoFechamento({ ...resumo, valores_aceitos: 2, valores_aceitos_pares: 1 });
    expect([lido.valoresAceitos, lido.valoresAceitosPares]).toEqual([2, 1]);
    const antigo = adaptarResumoDoFechamento(resumo);
    expect([antigo.valoresAceitos, antigo.valoresAceitosPares]).toEqual([0, 0]);
  });
});

describe("equipe e convites", () => {
  it("formata o dia em dd/mm/aaaa no fuso de Brasília", () => {
    expect(formatarDia("2026-10-23T02:30:00Z")).toBe("22/10/2026"); // 23h30 em Brasília
    expect(formatarDia("2026-10-23T15:00:00+00:00")).toBe("23/10/2026");
  });

  it("adapta convite e consulta com as datas formatadas", () => {
    expect(
      adaptarConvite({ id: "c1", email: "ana@x.com", criado_em: "2026-10-16T12:00:00Z", expira_em: "2026-10-23T12:00:00Z" }),
    ).toEqual({ id: "c1", email: "ana@x.com", papel: null, enviadoEm: "16/10/2026", valeAte: "23/10/2026" });
    expect(
      adaptarConsultaConvite({ email: "ana@x.com", razao_social: "Padaria Ltda", expira_em: "2026-10-23T12:00:00Z" }),
    ).toEqual({ email: "ana@x.com", razaoSocial: "Padaria Ltda", valeAte: "23/10/2026" });
  });

  it("adapta o convite com o papel dado, e ignora um papel que não conhece", () => {
    const base = { id: "c1", email: "ana@x.com", criado_em: "2026-10-16T12:00:00Z", expira_em: "2026-10-23T12:00:00Z" };
    expect(adaptarConvite({ ...base, papel: "gestor" }).papel).toBe("gestor");
    expect(adaptarConvite({ ...base, papel: "dono" }).papel).toBeNull();
  });

  it("adapta a pessoa sem o criado_em, com o papel do backend", () => {
    expect(
      adaptarPessoa({ id: "u1", nome: "Ana", email: "ana@x.com", papel: "gestor", criado_em: "2026-10-01T00:00:00Z" }),
    ).toEqual({ id: "u1", nome: "Ana", email: "ana@x.com", papel: "gestor" });
  });

  it("sem papel, a pessoa do backend anterior ao #133 vira admin ou analista pelo administrador", () => {
    const base = { id: "u1", nome: "Ana", email: "ana@x.com", criado_em: "2026-10-01T00:00:00Z" };
    expect(adaptarPessoa({ ...base, administrador: true }).papel).toBe("admin");
    expect(adaptarPessoa({ ...base, administrador: false }).papel).toBe("analista");
  });
});

// backend #131: o lote pago de uma vez (um lançamento de um lado = a soma de vários do outro)
describe("o agrupamento por soma (backend #131)", () => {
  const LOTE = { quantidade_banco: 1, quantidade_sistema: 10, valor_unico: "-150000.00", maior_desvio_dias: 0 };
  const DO_BANCO = { id: "lb-9", data: "2026-09-10", valor: "-150000.00", descricao: "Pagamento lote", tipo: "debito" };
  const DO_SISTEMA = { id: "ls-9", data: "2026-09-10", valor: "-5000.00", descricao: "Fornecedor A", tipo: "debito" };

  function agrupado(parcial: Partial<ItemConciliacaoAPI>): ItemConciliacaoAPI {
    return item({ status: "match_agrupado", regra_aplicada: "agrupamento", score_confianca: "0.900", grupo_id: "g1", grupo: LOTE, ...parcial });
  }

  it("lê o grupo da linha, com o valor único em número", () => {
    const linha = adaptarLinha(agrupado({ lancamento_banco: DO_BANCO, lancamento_sistema: null }));
    expect(linha.status).toBe("match_agrupado");
    expect(linha.grupoId).toBe("g1");
    expect(linha.grupo).toEqual({ quantidadeBanco: 1, quantidadeSistema: 10, valorUnico: -150000, maiorDesvioDias: 0 });
  });

  it("explica a ponta única como o total, e a outra como parte dele", () => {
    expect(adaptarLinha(agrupado({ lancamento_banco: DO_BANCO, lancamento_sistema: null })).explicacao).toBe(
      "Conciliado por soma: este lançamento do banco é o total de 10 lançamentos do sistema.",
    );
    expect(adaptarLinha(agrupado({ lancamento_banco: null, lancamento_sistema: DO_SISTEMA })).explicacao).toBe(
      "Conciliado por soma: este lançamento do sistema entra num total de R$ 150.000,00 do banco, junto com outros 9.",
    );
  });

  it("conta os dias de diferença quando há", () => {
    const linha = adaptarLinha(
      agrupado({ lancamento_banco: DO_BANCO, lancamento_sistema: null, grupo: { ...LOTE, maior_desvio_dias: 2 } }),
    );
    expect(linha.explicacao).toBe(
      "Conciliado por soma: este lançamento do banco é o total de 10 lançamentos do sistema. Datas até 2 dias distantes, dentro da tolerância.",
    );
  });

  it("a linha sem grupo não ganha grupoId nem grupo", () => {
    const linha = adaptarLinha(item({ grupo_id: null, grupo: null }));
    expect("grupoId" in linha).toBe(false);
    expect("grupo" in linha).toBe(false);
  });

  it("as contagens da execução trazem os agrupamentos, 0 nas execuções de antes", () => {
    const comLote = adaptarExecucao(
      execucao({
        contagens: {
          total: 13, match_exato: 0, match_tolerancia: 0, match_agrupado: 11, agrupamentos: 1, duplicado: 0,
          sem_correspondencia: 2, tarifa_bancaria: 0, divergente_valor: 0, divergente_data: 0,
        },
      }),
    );
    expect(comLote.agrupamentos).toBe(1);
    expect(adaptarExecucao(execucao()).agrupamentos).toBe(0);
  });

  it("o fechamento gravado antes da #131 lê 0 nas duas chaves", () => {
    const resumo = adaptarResumoDoFechamento({
      pares: [],
      contagens: { total: 6, match_exato: 5, match_tolerancia: 1, duplicado: 0, sem_correspondencia: 0, tarifa_bancaria: 0, divergente_valor: 0, divergente_data: 0 },
      justificadas: 0,
      pendentes: 0,
      linhas_nao_lidas: 0,
      valor_em_aberto: "0",
    });
    expect(resumo.contagens.match_agrupado).toBe(0);
    expect(resumo.agrupamentos).toBe(0);
  });
});

describe("nome de exibição da empresa (backend #236)", () => {
  const api = { id: "e1", razao_social: " Padaria Pão Quente Ltda ", cnpj: "12345678000190", cnpj_verificado_em: null, criado_em: "2026-10-20T10:00:00Z" };

  it("sem a chave (backend antigo), mostra a razão social e não traz nomeExibicao", () => {
    const empresa = adaptarEmpresaCliente(api);
    expect(empresa.nome).toBe("Padaria Pão Quente Ltda");
    expect("nomeExibicao" in empresa).toBe(false);
  });

  it("com nome, mostra o nome aparado e guarda os dois", () => {
    const empresa = adaptarEmpresaCliente({ ...api, nome_exibicao: "  Pão Quente " });
    expect(empresa).toMatchObject({ nome: "Pão Quente", nomeExibicao: "Pão Quente", razaoSocial: "Padaria Pão Quente Ltda" });
  });

  it("null ou só espaços voltam à razão social, com nomeExibicao null", () => {
    expect(nomeDaEmpresa("Razão Ltda", null)).toEqual({ nome: "Razão Ltda", nomeExibicao: null });
    expect(nomeDaEmpresa("Razão Ltda", "   ")).toEqual({ nome: "Razão Ltda", nomeExibicao: null });
    expect(nomeDaEmpresa("Razão Ltda", 7)).toEqual({ nome: "Razão Ltda", nomeExibicao: null });
  });
});

describe("integração com o sistema de gestão (backend #253)", () => {
  it("só true liga a flag ou marca a empresa como configurada", () => {
    expect(integracaoSistemaLigada({ integracao_sistema_habilitada: true })).toBe(true);
    expect(integracaoSistemaLigada({ integracao_sistema_habilitada: false })).toBe(false);
    expect(integracaoSistemaLigada({ integracao_sistema_habilitada: "true" })).toBe(false);
    expect(integracaoSistemaLigada({})).toBe(false);

    expect(integracaoSistemaConfigurada({ integracao_sistema_configurada: true })).toBe(true);
    expect(integracaoSistemaConfigurada({ integracao_sistema_configurada: false })).toBe(false);
    expect(integracaoSistemaConfigurada({ integracao_sistema_configurada: 1 })).toBe(false);
    expect(integracaoSistemaConfigurada({})).toBe(false);
  });

  it("adapta a configuração sem jamais repassar chave extra do corpo", () => {
    const configurada = adaptarIntegracaoSistema({
      configurada: true,
      adaptador: "ledgr_v1",
      url: "https://erp.exemplo.com.br/ledgr",
      chave_prefixo: "sk_live_12",
      atualizada_em: "2026-11-22T14:30:00Z",
      atualizada_por: "Ana",
      ...({ chave: "segredo-que-nao-deve-passar" } as Record<string, unknown>),
    });
    expect(configurada).toEqual({
      configurada: true,
      adaptador: "ledgr_v1",
      url: "https://erp.exemplo.com.br/ledgr",
      chavePrefixo: "sk_live_12",
      atualizadaEm: "2026-11-22T14:30:00Z",
      atualizadaPor: "Ana",
    });
    expect("chave" in configurada).toBe(false);

    expect(
      adaptarIntegracaoSistema({
        configurada: false,
        adaptador: null,
        url: null,
        chave_prefixo: null,
        atualizada_em: null,
        atualizada_por: null,
      }),
    ).toEqual({
      configurada: false,
      adaptador: null,
      url: null,
      chavePrefixo: null,
      atualizadaEm: null,
      atualizadaPor: null,
    });
  });
});

describe("adaptarDecisao com o valor do banco aceito (backend #217)", () => {
  const base = { tipo: "valor_do_banco_aceito" as const, texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1, situacao: "pendente" as const };

  it("o valor aceito vira número, e o lote vem junto", () => {
    expect(adaptarDecisao({ ...base, valor_aceito: "12640.00", lote_id: "l1", lote_tamanho: 2 })).toEqual({
      ...base,
      valorAceito: 12640,
      loteId: "l1",
      loteTamanho: 2,
    });
  });

  it("a ponta só do sistema traz null, e a decisão sem o campo fica sem ele", () => {
    expect(adaptarDecisao({ ...base, valor_aceito: null }).valorAceito).toBeNull();
    expect("valorAceito" in adaptarDecisao(base)).toBe(false);
  });
});
