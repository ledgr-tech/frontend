import { describe, it, expect } from "vitest";
import type { Decisao, LinhaComparacao, StatusLinha } from "@/lib/mock-data";
import { juntarGrupos } from "./grupos";
import { buscarLinhas, filtrarDirecao, filtrarLinhas, linhasNaOrdemDaComparacao, ordenarLinhas, recorteDaComparacao } from "./ordenar";

function linha(
  id: string,
  data: string,
  descricao: string,
  valorBanco: number | null,
  valorSistema: number | null,
  status: StatusLinha = "match_exato",
): LinhaComparacao {
  return { id, descricao, data, valorBanco, valorSistema, status, explicacao: null, historico: [] };
}

const lista = [
  linha("b", "15/09", "Folha de pagamento", 48200, 48200),
  linha("a", "04/09", "Aço Norte", 12640, 12604, "divergente_valor"),
  linha("c", "02/10", "Energia elétrica", 2104, 2104),
  linha("d", "08/09", "TED sem par", 3150, null, "sem_correspondencia"),
];

describe("ordenarLinhas", () => {
  it("não muta a lista recebida", () => {
    const antes = lista.map((l) => l.id);
    ordenarLinhas(lista, { coluna: "data", crescente: true });
    expect(lista.map((l) => l.id)).toEqual(antes);
  });

  it("ordena por data respeitando o mês, não a ordem do texto", () => {
    const ids = ordenarLinhas(lista, { coluna: "data", crescente: true }).map((l) => l.id);
    // 02/10 vem depois de 15/09, embora "02" seja menor que "15" como texto
    expect(ids).toEqual(["a", "d", "b", "c"]);
  });

  it("inverte a ordem por data", () => {
    const ids = ordenarLinhas(lista, { coluna: "data", crescente: false }).map((l) => l.id);
    expect(ids).toEqual(["c", "b", "d", "a"]);
  });

  it("ordena descrição em pt-BR, ignorando caixa e acento", () => {
    const ids = ordenarLinhas(lista, { coluna: "descricao", crescente: true }).map((l) => l.id);
    expect(ids).toEqual(["a", "c", "b", "d"]);
  });

  it("ordena por valor numericamente", () => {
    const ids = ordenarLinhas(lista, { coluna: "valorBanco", crescente: true }).map((l) => l.id);
    expect(ids).toEqual(["c", "d", "a", "b"]);
  });

  it("joga a linha sem valor para o fim, nas duas direções", () => {
    const crescente = ordenarLinhas(lista, { coluna: "valorSistema", crescente: true });
    const decrescente = ordenarLinhas(lista, { coluna: "valorSistema", crescente: false });
    expect(crescente.at(-1)?.id).toBe("d");
    expect(decrescente.at(-1)?.id).toBe("d");
  });

  it("ordena por status pelo rótulo que aparece na tela", () => {
    const rotulos = ordenarLinhas(lista, { coluna: "status", crescente: true }).map((l) => l.status);
    // "Conciliado por valor e data" < "Sem correspondência no sistema" < "Valor diverge na mesma data"
    expect(rotulos).toEqual(["match_exato", "match_exato", "sem_correspondencia", "divergente_valor"]);
  });

  it("aguenta data malformada sem quebrar a ordenação", () => {
    const comLixo = [...lista, linha("x", "sem data", "Estranho", 1, 1)];
    expect(() => ordenarLinhas(comLixo, { coluna: "data", crescente: true })).not.toThrow();
    expect(ordenarLinhas(comLixo, { coluna: "data", crescente: true })).toHaveLength(5);
  });
});

describe("ordenarLinhas pelo maior valor em aberto (#558)", () => {
  const maior = { coluna: "valorEmAberto", crescente: false } as const;
  const emAberto = [
    linha("tarifa", "05/09", "Tarifa TED", -2.5, null, "tarifa_bancaria"),
    linha("batida", "01/09", "Folha de pagamento", -48200, -48200),
    linha("saida", "10/09", "Pagamento fornecedor", -45000, null, "sem_correspondencia"),
    linha("entrada", "12/09", "Recebimento cliente", null, 30000, "sem_correspondencia"),
    linha("juros", "04/09", "Aço Norte", -12640, -12604, "divergente_valor"),
    linha("data", "03/09", "Aluguel", -9000, -9000, "divergente_data"),
  ];

  it("põe o débito e o crédito grandes no topo, pelo tamanho e não pelo sinal", () => {
    const ids = ordenarLinhas(emAberto, maior).map((l) => l.id);
    expect(ids.slice(0, 3)).toEqual(["saida", "entrada", "juros"]);
    expect(ids.indexOf("tarifa")).toBeGreaterThan(ids.indexOf("juros"));
  });

  it("com os dois lados, pesa a diferença |banco − sistema|, não o valor da linha", () => {
    const ids = ordenarLinhas(emAberto, maior).map((l) => l.id);
    // R$ 36 de diferença numa linha de R$ 12.640 fica atrás da saída órfã e antes da tarifa de R$ 2,50
    expect(ids.indexOf("juros")).toBe(2);
    expect(ids.indexOf("tarifa")).toBe(3);
  });

  it("joga a resolvida e a que só diverge na data para o fim, nas duas direções", () => {
    for (const crescente of [false, true]) {
      const ids = ordenarLinhas(emAberto, { coluna: "valorEmAberto", crescente }).map((l) => l.id);
      expect(ids.slice(-2).sort()).toEqual(["batida", "data"]);
    }
  });

  it("joga para o fim a linha já decidida, justificada ou com o valor do banco aceito", () => {
    const decisao = (tipo: Decisao["tipo"]): Decisao => ({ tipo, texto: "Ok.", autor: "Marina", em: "2026-09-10T12:00:00Z", rodada: 1 });
    const justificada = { ...linha("justificada", "02/09", "Imposto", -50000, null, "sem_correspondencia"), decisao: decisao("justificada") };
    const aceita = { ...linha("aceita", "02/09", "Boleto", -20000, -19000, "divergente_valor"), decisao: decisao("valor_do_banco_aceito") };
    const ids = ordenarLinhas([...emAberto, justificada, aceita], maior).map((l) => l.id);
    expect(ids.slice(0, 3)).toEqual(["saida", "entrada", "juros"]);
    expect(ids.indexOf("justificada")).toBeGreaterThan(ids.indexOf("tarifa"));
    expect(ids.indexOf("aceita")).toBeGreaterThan(ids.indexOf("tarifa"));
  });

  it("desempata pela data, da mais antiga para a mais nova", () => {
    const iguais = [
      linha("depois", "20/09", "Boleto B", -500, null, "sem_correspondencia"),
      linha("antes", "02/09", "Boleto A", null, 500, "sem_correspondencia"),
    ];
    expect(ordenarLinhas(iguais, maior).map((l) => l.id)).toEqual(["antes", "depois"]);
  });

  it("mantém o lote conciliado por soma junto depois de ordenar", () => {
    const comLote = [
      ...emAberto,
      { ...linha("lote", "13/09", "PAGTO LOTE", -300, null, "match_agrupado"), grupoId: "g1" },
      { ...linha("m1", "13/09", "Fornecedor Alfa", null, -100, "match_agrupado"), grupoId: "g1" },
      { ...linha("m2", "14/09", "Fornecedor Beta", null, -200, "match_agrupado"), grupoId: "g1" },
    ];
    const ids = juntarGrupos(ordenarLinhas(comLote, maior)).map((l) => l.id);
    const inicio = ids.indexOf("lote");
    expect(ids.slice(inicio, inicio + 3)).toEqual(["lote", "m1", "m2"]);
    expect(ids.slice(0, 3)).toEqual(["saida", "entrada", "juros"]);
  });
});

describe("filtrarLinhas", () => {
  it("devolve tudo em 'todos'", () => {
    expect(filtrarLinhas(lista, "todos")).toHaveLength(4);
  });

  it("esconde as linhas que já bateram em 'revisão'", () => {
    const ids = filtrarLinhas(lista, "revisao").map((l) => l.id);
    expect(ids).toEqual(["a", "d"]);
  });

  it("deixa só a categoria escolhida no relatório", () => {
    expect(filtrarLinhas(lista, "sem_correspondencia").map((l) => l.id)).toEqual(["d"]);
    expect(filtrarLinhas(lista, "duplicado")).toEqual([]);
  });

  describe("com decisões, vistas na rodada 2", () => {
    const decisao = (tipo: Decisao["tipo"], rodada: number): Decisao => ({
      tipo,
      texto: tipo === "justificada" ? "Juros de dois dias de atraso." : null,
      autor: "Eduardo Sichelero",
      em: "2026-09-30T13:12:00Z",
      rodada,
    });

    const comDecisoes = [
      linha("b", "15/09", "Folha de pagamento", 48200, 48200),
      { ...linha("a", "04/09", "Aço Norte", 12640, 12604, "divergente_valor"), decisao: decisao("justificada", 1) },
      // conferida nesta rodada, e conferida na anterior sem resolver: as duas ainda pedem revisão
      { ...linha("d", "08/09", "TED sem par", 3150, null, "sem_correspondencia"), decisao: decisao("conferida", 2) },
      { ...linha("e", "10/09", "PIX sem par", 500, null, "sem_correspondencia"), decisao: decisao("conferida", 1) },
      linha("f", "12/09", "Juros Aço Sul", 990, 980, "divergente_valor"),
      // justificada na rodada 1 e batida na 2: bateu, não é mais justificada
      { ...linha("g", "20/09", "Energia elétrica", 2104, 2104), decisao: decisao("justificada", 1) },
    ];

    it("'revisão' é o que ainda impede o fechamento: a conferir e conferidas, sem as justificadas", () => {
      expect(filtrarLinhas(comDecisoes, "revisao", 2).map((l) => l.id)).toEqual(["d", "e", "f"]);
    });

    it("'justificadas' traz só as divergências justificadas", () => {
      expect(filtrarLinhas(comDecisoes, "justificadas", 2).map((l) => l.id)).toEqual(["a"]);
    });

    it("a categoria deixa a justificada de fora: ela tem o filtro dela", () => {
      expect(filtrarLinhas(comDecisoes, "divergente_valor", 2).map((l) => l.id)).toEqual(["f"]);
    });
  });
});

describe("filtrarDirecao", () => {
  const movimentos: LinhaComparacao[] = [
    linha("entrada", "01/10", "Recebimento", 120, 120),
    linha("saida", "02/10", "Pagamento", -80, -80),
    linha("zero", "03/10", "Saldo zerado", 0, 0),
    linha("sistema", "04/10", "Crédito no sistema", null, 25),
  ];

  it("filtra entradas e saídas pelo valor do banco ou, se ausente, pelo do sistema", () => {
    expect(filtrarDirecao(movimentos, "entradas").map((l) => l.id)).toEqual(["entrada", "sistema"]);
    expect(filtrarDirecao(movimentos, "saidas").map((l) => l.id)).toEqual(["saida"]);
  });

  it("mantém o valor zero apenas em todas", () => {
    expect(filtrarDirecao(movimentos, "todas")).toEqual(movimentos);
    expect(filtrarDirecao(movimentos, "entradas").map((l) => l.id)).not.toContain("zero");
    expect(filtrarDirecao(movimentos, "saidas").map((l) => l.id)).not.toContain("zero");
  });

  it("filtra o lote conciliado por soma pelo sinal da ponta única e mantém todos os membros", () => {
    const lote: LinhaComparacao[] = [
      {
        ...linha("ponta", "05/10", "Recebimento agrupado", null, 1000, "match_agrupado"),
        grupoId: "lote-1",
        grupo: { quantidadeBanco: 3, quantidadeSistema: 1, valorUnico: 1000, maiorDesvioDias: 0 },
      },
      {
        ...linha("membro-a", "05/10", "Crédito A", 500, null, "match_agrupado"),
        grupoId: "lote-1",
        grupo: { quantidadeBanco: 3, quantidadeSistema: 1, valorUnico: 1000, maiorDesvioDias: 0 },
      },
      {
        ...linha("membro-b", "05/10", "Crédito B", 600, null, "match_agrupado"),
        grupoId: "lote-1",
        grupo: { quantidadeBanco: 3, quantidadeSistema: 1, valorUnico: 1000, maiorDesvioDias: 0 },
      },
      {
        ...linha("membro-c", "05/10", "Crédito C", -100, null, "match_agrupado"),
        grupoId: "lote-1",
        grupo: { quantidadeBanco: 3, quantidadeSistema: 1, valorUnico: 1000, maiorDesvioDias: 0 },
      },
      linha("debito", "06/10", "Pagamento", -10, -10),
    ];

    expect(filtrarDirecao(lote, "entradas").map((l) => l.id)).toEqual([
      "ponta",
      "membro-a",
      "membro-b",
      "membro-c",
    ]);
    expect(filtrarDirecao(lote, "saidas").map((l) => l.id)).toEqual(["debito"]);
    // a busca deixou à vista só o estorno do lote: ele segue a ponta única, não o próprio sinal
    expect(filtrarDirecao([lote[3]], "entradas").map((l) => l.id)).toEqual(["membro-c"]);
    expect(filtrarDirecao([lote[3]], "saidas")).toEqual([]);
  });
});

describe("filtrarLinhas com justificativas aguardando aprovação (backend #132)", () => {
  const justificada = { tipo: "justificada" as const, texto: "Juros.", autor: "Bia", em: "2026-10-20T10:00:00Z", rodada: 1 };
  const comDecisao = (id: string, situacao?: "pendente" | "aprovada"): LinhaComparacao => ({
    ...linha(id, "04/09", "Aço Norte", 100, 90, "divergente_valor"),
    decisao: { ...justificada, ...(situacao ? { situacao } : {}) },
  });
  const linhas = [comDecisao("espera", "pendente"), comDecisao("aprovada", "aprovada"), comDecisao("antiga")];

  it("a que espera aprovação fica em revisão e na categoria; só as aprovadas são justificadas", () => {
    expect(filtrarLinhas(linhas, "revisao").map((l) => l.id)).toEqual(["espera"]);
    expect(filtrarLinhas(linhas, "justificadas").map((l) => l.id)).toEqual(["aprovada", "antiga"]);
    expect(filtrarLinhas(linhas, "divergente_valor").map((l) => l.id)).toEqual(["espera"]);
  });
});

describe("filtrarLinhas com o valor do banco aceito (#646)", () => {
  const base = { texto: null, autor: "Bia", em: "2026-10-20T10:00:00Z", rodada: 1 };
  const aceite = (
    id: string,
    situacao?: "pendente" | "aprovada",
    status: StatusLinha = "divergente_valor",
  ): LinhaComparacao => ({
    ...linha(id, "04/09", "Aço Norte", 100, 90, status),
    decisao: { ...base, tipo: "valor_do_banco_aceito", ...(situacao ? { situacao } : {}) },
  });
  const justificada = (id: string): LinhaComparacao => ({
    ...linha(id, "05/09", "Fornecedor Sul", 200, 180, "divergente_valor"),
    decisao: { ...base, tipo: "justificada", texto: "Juros." },
  });

  it("traz em 'aceitas' só as que valem, com situação aprovada ou sem situação", () => {
    const linhas = [
      aceite("sem-situacao"),
      aceite("aprovada", "aprovada"),
      aceite("pendente", "pendente"),
      linha("aberta", "06/09", "Boleto em aberto", 300, 250, "divergente_valor"),
    ];
    expect(filtrarLinhas(linhas, "aceitas").map((l) => l.id)).toEqual(["sem-situacao", "aprovada"]);
  });

  it("deixa fora de 'aceitas' a aceita pendente, a justificada e a linha que já bateu", () => {
    const linhas = [
      aceite("pendente", "pendente"),
      justificada("justificada"),
      aceite("batida", "aprovada", "match_exato"),
    ];
    expect(filtrarLinhas(linhas, "aceitas")).toEqual([]);
    expect(filtrarLinhas(linhas, "aguardando").map((l) => l.id)).toEqual(["pendente"]);
    expect(filtrarLinhas(linhas, "revisao").map((l) => l.id)).toEqual(["pendente"]);
  });

  it("não conta nenhuma linha duas vezes e cobre todas junto com a batida", () => {
    const linhas = [
      linha("batida", "01/09", "Folha de pagamento", 48200, 48200),
      linha("a-conferir", "02/09", "Boleto em aberto", 300, 250, "divergente_valor"),
      justificada("justificada"),
      aceite("aceita", "aprovada"),
      aceite("aceita-pendente", "pendente"),
    ];
    const revisao = filtrarLinhas(linhas, "revisao").map((l) => l.id);
    const justificadas = filtrarLinhas(linhas, "justificadas").map((l) => l.id);
    const aceitas = filtrarLinhas(linhas, "aceitas").map((l) => l.id);
    const combinados = [...revisao, ...justificadas, ...aceitas];

    expect(new Set(combinados).size).toBe(combinados.length);
    expect([...combinados, "batida"].sort()).toEqual(filtrarLinhas(linhas, "todos").map((l) => l.id).sort());
  });
});

describe("buscarLinhas", () => {
  const linhasBusca: LinhaComparacao[] = [
    linha("a", "01/10", "PIX RECEBIDO MADEIREIRA PINHEIRAL", 1183.9, 1183.9),
    {
      ...linha("b", "13/10", "Boleto Aço Norte Bobinas", 12640, 12604, "divergente_valor"),
      dataSistema: "14/10",
      descricaoSistema: "Pagamento fornecedor Aço Norte",
    },
    linha("c", "04/10", "Tarifa pacote de serviços", -86.44, null, "tarifa_bancaria"),
    linha("d", "07/10", "TARIFA BOLETO COBRANCA", -25.39, null, "tarifa_bancaria"),
  ];

  it("termo vazio ou só espaços devolve todas as linhas sem mutar", () => {
    const antes = linhasBusca.map((l) => l.id);
    expect(buscarLinhas(linhasBusca, "")).toEqual(linhasBusca);
    expect(buscarLinhas(linhasBusca, "   ")).toEqual(linhasBusca);
    expect(linhasBusca.map((l) => l.id)).toEqual(antes);
  });

  it("acha pela descrição ignorando acento e maiúscula, inclusive na descrição do sistema", () => {
    expect(buscarLinhas(linhasBusca, "aço norte").map((l) => l.id)).toEqual(["b"]);
    expect(buscarLinhas(linhasBusca, "ACO NORTE").map((l) => l.id)).toEqual(["b"]);
    expect(buscarLinhas(linhasBusca, "servicos").map((l) => l.id)).toEqual(["c"]);
    expect(buscarLinhas(linhasBusca, "TARIFA").map((l) => l.id)).toEqual(["c", "d"]);
    expect(buscarLinhas(linhasBusca, "fornecedor aco").map((l) => l.id)).toEqual(["b"]);
  });

  it("acha pelo valor do banco ou do sistema como a tela mostra, com ou sem R$", () => {
    expect(buscarLinhas(linhasBusca, "1.183,90").map((l) => l.id)).toEqual(["a"]);
    expect(buscarLinhas(linhasBusca, "R$ 1.183,90").map((l) => l.id)).toEqual(["a"]);
    expect(buscarLinhas(linhasBusca, "r$1.183,90").map((l) => l.id)).toEqual(["a"]);
    // sem o ponto de milhar também; com ele fora do lugar, não
    expect(buscarLinhas(linhasBusca, "1183,90").map((l) => l.id)).toEqual(["a"]);
    expect(buscarLinhas(linhasBusca, "R$ 12604").map((l) => l.id)).toEqual(["b"]);
    expect(buscarLinhas(linhasBusca, "11.83,90")).toEqual([]);
    // valor só do lado do sistema
    expect(buscarLinhas(linhasBusca, "12.604,00").map((l) => l.id)).toEqual(["b"]);
    // valor negativo: com ou sem sinal e com ou sem R$
    expect(buscarLinhas(linhasBusca, "86,44").map((l) => l.id)).toEqual(["c"]);
    expect(buscarLinhas(linhasBusca, "-86,44").map((l) => l.id)).toEqual(["c"]);
    expect(buscarLinhas(linhasBusca, "-R$ 86,44").map((l) => l.id)).toEqual(["c"]);
    expect(buscarLinhas(linhasBusca, "R$ 86,44").map((l) => l.id)).toEqual(["c"]);
  });

  it("acha pela data como a tabela mostra, no banco ou no sistema", () => {
    expect(buscarLinhas(linhasBusca, "13/10").map((l) => l.id)).toEqual(["b"]);
    expect(buscarLinhas(linhasBusca, "14/10").map((l) => l.id)).toEqual(["b"]);
    expect(buscarLinhas(linhasBusca, "01/10").map((l) => l.id)).toEqual(["a"]);
  });

  it("combina com filtrarLinhas", () => {
    const revisao = filtrarLinhas(linhasBusca, "revisao");
    expect(buscarLinhas(revisao, "1.183,90")).toEqual([]);
    expect(buscarLinhas(revisao, "tarifa").map((l) => l.id)).toEqual(["c", "d"]);
  });

  it("traz o lote conciliado por soma inteiro quando um lançamento dele casa, e nenhum quando nenhum casa", () => {
    const lote: LinhaComparacao[] = [
      { ...linha("p", "13/10", "PAGTO LOTE FORNECEDORES", -300, null, "match_agrupado"), grupoId: "g1" },
      { ...linha("m1", "13/10", "Fornecedor Alfa", null, -100, "match_agrupado"), grupoId: "g1" },
      { ...linha("m2", "14/10", "Fornecedor Beta", null, -200, "match_agrupado"), grupoId: "g1" },
      linha("x", "13/10", "Tarifa TED", -12.5, null, "tarifa_bancaria"),
    ];
    // a ponta casa pelo total; um membro só, pelo nome; a data pega a ponta e um membro
    expect(buscarLinhas(lote, "300,00").map((l) => l.id)).toEqual(["p", "m1", "m2"]);
    expect(buscarLinhas(lote, "beta").map((l) => l.id)).toEqual(["p", "m1", "m2"]);
    expect(buscarLinhas(lote, "13/10").map((l) => l.id)).toEqual(["p", "m1", "m2", "x"]);
    expect(buscarLinhas(lote, "ted").map((l) => l.id)).toEqual(["x"]);
  });
});

describe("linhasNaOrdemDaComparacao", () => {
  it("segue o filtro e a ordem da tabela", () => {
    const recorte = recorteDaComparacao(new URLSearchParams("status=revisao&ordem=-data"));
    expect(recorte.filtro).toBe("revisao");
    expect(linhasNaOrdemDaComparacao(lista, recorte).map((l) => l.id)).toEqual(["d", "a"]);
  });

  it("valor estranho no endereço cai no padrão: todas as linhas, por data", () => {
    const recorte = recorteDaComparacao(new URLSearchParams("status=nao-existe&ordem=xyz"));
    expect(recorte).toMatchObject({ filtro: "todos", direcao: "todas" });
    expect(linhasNaOrdemDaComparacao(lista, recorte).map((l) => l.id)).toEqual(["a", "d", "b", "c"]);
  });
});
