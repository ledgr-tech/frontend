import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { SO_O_GESTOR_APROVA, SO_O_GESTOR_FECHA, SO_QUEM_APROVOU } from "@/lib/gestor";
import type { Papel } from "@/lib/papel";
import type { ExecucaoAPI, ItemConciliacaoAPI, ItemExtratoAPI } from "@/lib/adaptadores";
import { ErroBackend, SEM_EXPLICACAO } from "@/lib/backend";
import {
  aprovarLote,
  aprovarPendentes,
  rejeitarLote,
  decidirLinhas,
  justificarLinhas,
  rejeitarPendentes,
  carregarAvisos,
  carregarConciliacao,
  carregarMaisLinhas,
  carregarConciliacaoEmRodadas,
  carregarFechamentos,
  carregarFechamentosAnteriores,
  carregarConciliacoes,
  carregarConciliacoesAnteriores,
  carregarContextoDoAssistente,
  carregarContextoDoReenvio,
  carregarRegras,
  carregarRoteiro,
  carregarRelatorioDoFechamento,
  carregarVisaoGeral,
  conciliar,
  enviarExtrato,
  explicarDivergencia,
  carregarDetalhesDaDivergencia,
  fecharMes,
  listarExecucoes,
  buscarNoHistorico,
  listarMesesDoHistorico,
  listarExtratos,
  listarMesesFechados,
  reabrirMes,
  registrarDecisao,
  salvarToleranciaDias,
  situacaoDoExtrato,
} from "./acoes";

import { avisosDoMes } from "../avisos";
import { montarContexto, responder, saudacao, sugestoes } from "../assistente/respostas";
import { formatarPercentual } from "../dashboard/resumo";

// A rede é a fronteira: o que se testa é o caminho pedido e o que as actions
// fazem com a resposta. ErroBackend e a tradução de erro rodam de verdade.
const chamarBackend = vi.fn();
const emailDaSessao = vi.fn(async (): Promise<string | null> => "ana@x.com");
vi.mock("@/lib/backend", async (original) => ({
  ...(await original<typeof import("@/lib/backend")>()),
  chamarBackend: (...args: unknown[]) => chamarBackend(...args),
  emailDaSessao: () => emailDaSessao(),
}));

// o papel vem do GET /me, lido por contaDaSessao; os testes do #168 e do #133 trocam o papel
const conta = vi.hoisted(() => ({ papel: "admin" as Papel }));
vi.mock("../../../../(auth)/acoes", () => ({
  contaDaSessao: async () => ({
    empresa: "",
    temSenha: true,
    papel: conta.papel,
    preferencias: null,
    assinatura: null,
  }),
}));

// a empresa da aba, que o proxy deixa no pedido; fora de uma requisição é null
const rotas = vi.hoisted(() => ({ empresa: null as string | null }));
vi.mock("@/lib/rotas-servidor", async (original) => ({
  ...(await original<typeof import("@/lib/rotas-servidor")>()),
  empresaDaRequisicao: async () => rotas.empresa,
}));

const BANCO_RECENTE = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const BANCO_ANTERIOR = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const SISTEMA = "7a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d";

function execucao(id: string, extratoBancoId: string, atual = true): ExecucaoAPI {
  return {
    id,
    extrato_banco_id: extratoBancoId,
    extrato_sistema_id: SISTEMA,
    nome_arquivo_banco: `${id}-banco.ofx`,
    nome_arquivo_sistema: `${id}-sistema.csv`,
    executada_em: "2026-09-24T17:02:11Z",
    tolerancia_dias: 2,
    contagens: {
      total: 2,
      match_exato: 1,
      match_tolerancia: 0,
      duplicado: 0,
      sem_correspondencia: 1,
      tarifa_bancaria: 0,
      divergente_valor: 0,
      divergente_data: 0,
    },
    percentual_acerto: "50.00",
    atual,
    // o período é sempre o do extrato do banco (backend #82)
    periodo_inicio: "2026-09-01",
    periodo_fim: "2026-09-30",
  };
}

const itemConciliacao: ItemConciliacaoAPI = {
  id: "c-1",
  extrato_sistema_id: "7a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d",
  status: "sem_correspondencia",
  regra_aplicada: null,
  score_confianca: null,
  lancamento_banco: {
    id: "lb-1",
    data: "2026-09-04",
    valor: "4180.00",
    descricao: "Transferência recebida",
    tipo: "credito",
  },
  lancamento_sistema: null,
};

const SISTEMA_V1 = "1a1a1a1a-1e3f-4a5b-8c6d-9e0f1a2b3c4d";
const SISTEMA_V2 = "2b2b2b2b-1e3f-4a5b-8c6d-9e0f1a2b3c4d";

/**
 * O mesmo extrato do banco em duas rodadas: a v1 do sistema em 23/09 e a v2 em 24/09,
 * as duas `atual` do próprio par. Da mais recente para a mais antiga, como o backend.
 */
function duasRodadas(): ExecucaoAPI[] {
  return [
    { ...execucao("e-v2", BANCO_RECENTE), extrato_sistema_id: SISTEMA_V2, executada_em: "2026-09-24T17:02:11Z" },
    { ...execucao("e-v1", BANCO_RECENTE), extrato_sistema_id: SISTEMA_V1, executada_em: "2026-09-23T12:00:00Z" },
  ];
}

/** Um fechamento como `/fechamentos` devolve (backend #86). */
function fechamento(competencia: string, parcial: Record<string, unknown> = {}) {
  return {
    id: `f-${competencia}`,
    competencia,
    estado: "fechado",
    ressalva: null,
    fechado_por: "Maria Financeiro",
    fechado_em: "2026-10-06T15:20:00.123456Z",
    reaberto_por: null,
    reaberto_em: null,
    resumo: {
      pares: [],
      contagens: {},
      justificadas: 0,
      pendentes: 0,
      linhas_nao_lidas: 0,
      valor_em_aberto: "0.00",
    },
    ...parcial,
  };
}

/** O backend com as duas rodadas: linhas, situação dos arquivos, execuções e fechamentos (nenhum). */
function backendComRodadas(execucoes: ExecucaoAPI[] = duasRodadas(), fechamentos: unknown[] = []) {
  chamarBackend.mockImplementation(async (caminho: string) => {
    if (caminho.startsWith("/fechamentos")) {
      const competencia = new URLSearchParams(caminho.split("?")[1]).get("competencia");
      return { itens: fechamentos.filter((item) => !competencia || (item as { competencia: string }).competencia === competencia) };
    }
    if (caminho.startsWith("/execucoes")) {
      // com `?extrato_banco_id=`, só as daquele extrato, e o total conta só elas
      const banco = new URLSearchParams(caminho.split("?")[1]).get("extrato_banco_id");
      const itens = banco ? execucoes.filter((item) => item.extrato_banco_id === banco) : execucoes;
      return { total: itens.length, limit: 50, offset: 0, itens };
    }
    if (caminho.startsWith(`/conciliacoes/${BANCO_RECENTE}`)) {
      return { extrato_id: BANCO_RECENTE, total: 1, limit: 1000, offset: 0, itens: [itemConciliacao] };
    }
    if (caminho.startsWith("/extratos/")) {
      const id = caminho.replace("/extratos/", "");
      return { extrato_id: id, status: "concluido", origem: "banco", quantidade_lancamentos: 2, erros: [] };
    }
    throw new Error(`caminho inesperado: ${caminho}`);
  });
}

/** Responde como o backend, pelo caminho pedido. */
function backendCom(execucoes: ExecucaoAPI[]) {
  chamarBackend.mockImplementation(async (caminho: string) => {
    if (caminho.startsWith("/execucoes")) {
      return { total: execucoes.length, limit: 50, offset: 0, itens: execucoes };
    }
    if (caminho.startsWith(`/conciliacoes/${BANCO_RECENTE}`)) {
      return { extrato_id: BANCO_RECENTE, total: 1, limit: 1000, offset: 0, itens: [itemConciliacao] };
    }
    throw new Error(`caminho inesperado: ${caminho}`);
  });
}

describe("listarExecucoes", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("pede as execuções mais recentes e devolve já adaptadas, com o total", async () => {
    backendCom([execucao("e-2", BANCO_RECENTE), execucao("e-1", BANCO_ANTERIOR)]);

    const resultado = await listarExecucoes();

    expect(chamarBackend).toHaveBeenCalledWith("/execucoes?limit=50&offset=0");
    expect(resultado).toMatchObject({
      ok: true,
      dados: {
        total: 2,
        execucoes: [
          { id: "e-2", extratoBancoId: BANCO_RECENTE, acerto: 50 },
          { id: "e-1", extratoBancoId: BANCO_ANTERIOR, acerto: 50 },
        ],
      },
    });
  });

  it("vira a página em offset de 50, e não deixa página inválida chegar ao backend", async () => {
    backendCom([]);

    await listarExecucoes(2);
    expect(chamarBackend).toHaveBeenLastCalledWith("/execucoes?limit=50&offset=100");

    await listarExecucoes(-1);
    expect(chamarBackend).toHaveBeenLastCalledWith("/execucoes?limit=50&offset=0");

    await listarExecucoes(1.5);
    expect(chamarBackend).toHaveBeenLastCalledWith("/execucoes?limit=50&offset=0");
  });

  it("traduz a sessão vencida para a mensagem da tela", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(401, "Token expirado"));

    expect(await listarExecucoes()).toEqual({
      ok: false,
      status: 401,
      erro: "Sua sessão expirou. Entre de novo para continuar.",
    });
  });

  it("pede o mês pelo filtro competencia do backend e recusa competência inválida", async () => {
    backendCom([]);
    await listarExecucoes(0, "2026-08");
    expect(chamarBackend).toHaveBeenLastCalledWith("/execucoes?limit=50&offset=0&competencia=2026-08");

    expect(await listarExecucoes(0, "agosto")).toEqual({
      ok: false,
      status: 422,
      erro: "A competência deve estar no formato AAAA-MM, com mês de 01 a 12.",
    });
  });
});

describe("buscarNoHistorico", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("lê as páginas e devolve a conciliação cujo arquivo casa, sem ir ao endereço", async () => {
    backendCom([
      { ...execucao("e-2", BANCO_RECENTE), nome_arquivo_banco: "sicredi-setembro.ofx" },
      { ...execucao("e-1", BANCO_ANTERIOR), nome_arquivo_banco: "itau-agosto.ofx" },
    ]);

    const resultado = await buscarNoHistorico("itau");
    expect(chamarBackend).toHaveBeenCalledWith("/execucoes?limit=100&offset=0");
    expect(resultado).toMatchObject({
      ok: true,
      dados: { incompleto: false, execucoes: [{ arquivoBanco: "itau-agosto.ofx" }] },
    });
  });

  it("recusa termo que não é texto", async () => {
    expect(await buscarNoHistorico(12)).toEqual({
      ok: false,
      status: 422,
      erro: "Não foi possível buscar no histórico.",
    });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("listarMesesDoHistorico", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("junta os meses das execuções, do mais recente ao mais antigo", async () => {
    backendCom([
      execucao("e-2", BANCO_RECENTE),
      { ...execucao("e-1", BANCO_ANTERIOR), periodo_inicio: "2026-08-01", executada_em: "2026-08-02T19:20:00Z" },
    ]);
    expect(await listarMesesDoHistorico()).toEqual({
      ok: true,
      dados: { meses: ["2026-09", "2026-08"], incompleto: false },
    });
  });

  it("não oferece o mês de execução de um extrato sem período, que o filtro do backend exclui", async () => {
    backendCom([{ ...execucao("sem-periodo", BANCO_RECENTE), periodo_inicio: null }]);
    expect(await listarMesesDoHistorico()).toEqual({
      ok: true,
      dados: { meses: [], incompleto: false },
    });
  });
});

describe("carregarMaisLinhas", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  function servir(total: number) {
    chamarBackend.mockImplementation(async (caminho: string) => {
      const offset = Number(new URLSearchParams(caminho.split("?")[1]).get("offset"));
      const itens = Array.from({ length: Math.min(1000, total - offset) }, (_, i) => ({
        ...itemConciliacao, id: `linha-${offset + i}`,
      }));
      return { total, itens, offset, limit: 1000, extrato_id: BANCO_RECENTE, aguardando_aprovacao: 3 };
    });
  }

  it("abre dez páginas e busca só a borda e a última linha do par a pedido", async () => {
    servir(10001);
    const primeira = await carregarConciliacao(BANCO_RECENTE, SISTEMA);
    expect(primeira).toMatchObject({ ok: true, dados: { truncada: true, totalLinhas: 10001 } });
    expect(chamarBackend).toHaveBeenCalledTimes(10);
    const fim = await carregarMaisLinhas(BANCO_RECENTE, SISTEMA, 10000, 10001);
    expect(chamarBackend).toHaveBeenLastCalledWith(
      `/conciliacoes/${BANCO_RECENTE}?limit=1000&offset=9999&extrato_sistema_id=${SISTEMA}`,
    );
    expect(fim).toMatchObject({ ok: true, dados: {
      anterior: "linha-9999", linhas: [{ id: "linha-10000" }], aguardandoAprovacao: 3,
    } });
  });

  it("limita o trabalho por clique sem pular ou repetir a borda seguinte", async () => {
    servir(15001);
    const trecho = await carregarMaisLinhas(BANCO_RECENTE, undefined, 10000, 15001);
    expect(chamarBackend).toHaveBeenCalledTimes(5);
    expect(trecho.ok && trecho.dados.linhas.map((linha) => linha.id))
      .toEqual(Array.from({ length: 4999 }, (_, i) => `linha-${10000 + i}`));
    expect(await carregarMaisLinhas(BANCO_RECENTE, undefined, 14999, 15001))
      .toMatchObject({ ok: true, dados: { anterior: "linha-14998", linhas: [{ id: "linha-14999" }, { id: "linha-15000" }] } });
  });

  it("interrompe ao mudar o total ou faltar uma linha", async () => {
    servir(10002);
    expect(await carregarMaisLinhas(BANCO_RECENTE, SISTEMA, 10000, 10001)).toMatchObject({ ok: false, status: 409 });
    chamarBackend.mockResolvedValueOnce({ extrato_id: BANCO_RECENTE, total: 10001, offset: 9999, itens: [itemConciliacao] });
    expect(await carregarMaisLinhas(BANCO_RECENTE, SISTEMA, 10000, 10001)).toMatchObject({ ok: false, status: 409 });
  });

  it("recusa ids, contagens e offsets inválidos antes de chamar a API", async () => {
    for (const args of [
      ["../", SISTEMA, 10000, 10001],
      [BANCO_RECENTE, "x&offset=0", 10000, 10001],
      [BANCO_RECENTE, SISTEMA, 10000.5, 10001],
      [BANCO_RECENTE, SISTEMA, -1, 10001],
      [BANCO_RECENTE, SISTEMA, 10000, 10000],
    ] as const) {
      expect(await carregarMaisLinhas(args[0], args[1], args[2], args[3])).toMatchObject({ ok: false, status: 400 });
    }
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("carregarConciliacao", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  /** Cada página com uma linha, e o total pede duas páginas. */
  function backendEmDuasPaginas() {
    chamarBackend.mockImplementation(async (caminho: string) => {
      const offset = new URLSearchParams(caminho.split("?")[1]).get("offset");
      const item = { ...itemConciliacao, id: `c-${offset}` };
      return { extrato_id: BANCO_RECENTE, total: 2, limit: 1000, offset: Number(offset), itens: [item] };
    });
  }

  it("pede só as linhas do par, em todas as páginas", async () => {
    backendEmDuasPaginas();

    const resultado = await carregarConciliacao(BANCO_RECENTE, SISTEMA);

    expect(chamarBackend.mock.calls.map(([caminho]) => caminho)).toEqual([
      `/conciliacoes/${BANCO_RECENTE}?limit=1000&offset=0&extrato_sistema_id=${SISTEMA}`,
      `/conciliacoes/${BANCO_RECENTE}?limit=1000&offset=1000&extrato_sistema_id=${SISTEMA}`,
    ]);
    if (!resultado.ok) throw new Error(resultado.erro);
    // a tela precisa do par para montar os links das linhas
    expect(resultado.dados.conciliacao.extratoSistemaId).toBe(SISTEMA);
  });

  it("ao repetir a comparação, usa as linhas e as aprovações da mesma leitura", async () => {
    chamarBackend.mockImplementation(async (caminho: string, opcoes?: unknown) => ({
      extrato_id: BANCO_RECENTE, total: 2, aguardando_aprovacao: opcoes ? 1 : 0,
      itens: [{ ...itemConciliacao, id: opcoes ? caminho : "repetida" }],
    }));
    const resultado = await carregarConciliacao(BANCO_RECENTE, SISTEMA);
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.truncada).toBe(false);
    expect(resultado.dados.conciliacao.aguardandoAprovacao).toBe(1);
    expect(resultado.dados.conciliacao.linhas).toHaveLength(2);
    expect(chamarBackend).toHaveBeenCalledTimes(4);
  });

  it("sem o extrato do sistema, pede todas as linhas do extrato do banco", async () => {
    backendEmDuasPaginas();

    const resultado = await carregarConciliacao(BANCO_RECENTE);

    expect(chamarBackend).toHaveBeenCalledWith(`/conciliacoes/${BANCO_RECENTE}?limit=1000&offset=0`);
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.conciliacao.extratoSistemaId).toBeUndefined();
  });

  it("recusa um extrato do banco que não é UUID, sem chamar o backend", async () => {
    // Server Action é endpoint público: o id entra no caminho da chamada ao
    // backend, e "../execucoes" levaria o token da sessão a outra rota
    const resultado = await carregarConciliacao("../execucoes");

    expect(resultado).toEqual({ ok: false, status: 404, erro: "Conciliação não encontrada." });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("recusa um extrato do sistema que não é UUID, sem chamar o backend", async () => {
    // o parâmetro vem da URL: não vai para a query do backend sem conferir
    const resultado = await carregarConciliacao(BANCO_RECENTE, "x&status=duplicado");

    expect(resultado).toEqual({ ok: false, status: 404, erro: "Conciliação não encontrada." });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("carregarConciliacoes", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("sem execução nenhuma, não tem o que listar", async () => {
    backendCom([]);
    // os fechamentos vêm junto (aqui o backend não os tem: a lista segue sem saber os meses fechados)
    expect(await carregarConciliacoes()).toEqual({
      ok: true,
      dados: { conciliacoes: [], fechamentos: null, emAndamento: null, corte: null },
    });
    expect(chamarBackend.mock.calls.map(([caminho]) => String(caminho).split("?")[0]).sort()).toEqual(["/execucoes", "/fechamentos"]);
  });

  it("lista cada extrato do banco uma vez, na rodada que vale, com o mês do extrato", async () => {
    // o banco recente em duas rodadas; o anterior, de agosto, com uma refeita, que não conta
    const deAgosto = { periodo_inicio: "2026-08-01", periodo_fim: "2026-08-31" };
    backendComRodadas([
      ...duasRodadas(),
      { ...execucao("e-a2", BANCO_ANTERIOR), ...deAgosto, executada_em: "2026-09-02T12:00:00Z" },
      { ...execucao("e-a1", BANCO_ANTERIOR, false), ...deAgosto, executada_em: "2026-09-01T12:00:00Z" },
    ]);

    const resultado = await carregarConciliacoes();
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(
      resultado.dados.conciliacoes.map((item) => [item.extratoBancoId, item.execucao.id, item.rodada, item.rodadas, item.competencia]),
    ).toEqual([
      // o mês é o do período do extrato do banco, não o de quando rodou
      [BANCO_RECENTE, "e-v2", 2, 2, "2026-09"],
      [BANCO_ANTERIOR, "e-a2", 1, 1, "2026-08"],
    ]);
    // o mês vem de /execucoes: nenhuma conciliação é aberta só para saber a primeira data
    expect(chamarBackend).not.toHaveBeenCalledWith(expect.stringContaining("?limit=1&"));
    // as quatro execuções vieram numa página só
    expect(resultado.dados.corte).toBeNull();
  });

  it("abre as linhas da que está em andamento, para contar o que já foi decidido", async () => {
    // a única linha do backend: sem par no sistema, ainda sem decisão
    backendComRodadas(duasRodadas());

    const resultado = await carregarConciliacoes();
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(chamarBackend).toHaveBeenCalledWith(
      `/conciliacoes/${BANCO_RECENTE}?limit=1000&offset=0&extrato_sistema_id=${SISTEMA_V2}`,
    );
    expect(resultado.dados.emAndamento).toEqual({
      extratoBancoId: BANCO_RECENTE,
      batem: 0,
      pedemDecisao: 1,
      justificadas: 0,
      // o backend não manda `decisao`: não há conferência para contar
      conferidas: null,
    });
  });

  it("com as linhas pela metade, conta pelo que /execucoes sabe", async () => {
    backendComRodadas(duasRodadas());
    const completo = chamarBackend.getMockImplementation()!;
    chamarBackend.mockImplementation(async (caminho: string) => {
      const resposta = await completo(caminho);
      return caminho.startsWith(`/conciliacoes/${BANCO_RECENTE}`) ? { ...resposta, total: 12000 } : resposta;
    });

    const resultado = await carregarConciliacoes();
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.emAndamento?.batem).toBe(1); // o match_exato da execução; as linhas lidas não têm nenhum
    expect(resultado.dados.emAndamento?.conferidas).toBeNull();
  });

  it("não tem nada em andamento quando nada pede decisão", async () => {
    backendCom([{ ...execucao("e-1", BANCO_RECENTE), contagens: { ...execucao("e-1", BANCO_RECENTE).contagens, match_exato: 2, sem_correspondencia: 0 } }]);

    const resultado = await carregarConciliacoes();
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.emAndamento).toBeNull();
    expect(resultado.dados.conciliacoes).toHaveLength(1);
  });

  it("devolve a falha da lista", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(401, "Sessão expirada."));
    expect(await carregarConciliacoes()).toMatchObject({ ok: false, status: 401 });
  });
});

describe("os meses anteriores de Conciliações e Fechamentos (#730)", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  /** A conciliação do extrato de `mes`, feita em `dia`. */
  function feita(id: string, mes: string, dia: string, extra: Partial<ExecucaoAPI> = {}): ExecucaoAPI {
    return {
      ...execucao(id, `banco-${id}`),
      extrato_sistema_id: `sistema-${id}`,
      periodo_inicio: `${mes}-01`,
      periodo_fim: `${mes}-28`,
      executada_em: `${dia}T12:00:00Z`,
      ...extra,
    };
  }

  const mesAntes = (mes: string, quantos = 1) => new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1 - quantos, 1)).toISOString().slice(0, 7);

  /** `porMes` conciliações de cada um dos `quantos` meses até novembro de 2026, feitas nos primeiros dias do mês seguinte. */
  function historico(quantos: number, porMes: number): ExecucaoAPI[] {
    return Array.from({ length: quantos * porMes }, (_, i) => {
      const mes = mesAntes("2026-11", Math.floor(i / porMes));
      return feita(`${mes}-${i % porMes}`, mes, `${mesAntes(mes, -1)}-${String(porMes - (i % porMes)).padStart(2, "0")}`);
    });
  }

  /** `/execucoes` e `/extratos` paginados, da execução mais recente para a mais antiga, como no backend. */
  function backendPaginado(execucoes: ExecucaoAPI[], extratos: Partial<ItemExtratoAPI>[] = []) {
    const listas: Record<string, unknown[]> = {
      "/execucoes": [...execucoes].sort((a, b) => b.executada_em.localeCompare(a.executada_em)),
      "/extratos": extratos,
    };
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho === "/fechamentos") return { itens: [] };
      const [rota, query] = caminho.split("?");
      const busca = new URLSearchParams(query);
      const [limit, offset] = [Number(busca.get("limit")), Number(busca.get("offset"))];
      return { total: listas[rota].length, limit, offset, itens: listas[rota].slice(offset, offset + limit) };
    });
  }

  const lidas = (rota: string) => chamarBackend.mock.calls.map(([caminho]) => String(caminho)).filter((caminho) => caminho.startsWith(rota));

  async function abrir() {
    const resultado = await carregarConciliacoes();
    if (!resultado.ok) throw new Error(resultado.erro);
    return resultado.dados;
  }

  async function anteriores(alcance = 1) {
    const resultado = await carregarConciliacoesAnteriores(alcance);
    if (!resultado.ok) throw new Error(resultado.erro);
    return resultado.dados;
  }

  /** Quantas conciliações de cada mês. */
  function porMes(conciliacoes: { competencia: string }[]) {
    const contagem: Record<string, number> = {};
    for (const { competencia } of conciliacoes) contagem[competencia] = (contagem[competencia] ?? 0) + 1;
    return contagem;
  }

  describe("Conciliações, com 60 execuções", () => {
    // 20 meses com 3 conciliações cada: as 50 mais recentes param em 2 de agosto de 2025, no meio das de julho (2 das 3)
    it("abre com a mesma leitura de sempre, e o que a leitura pode ter cortado espera a carga", async () => {
      backendPaginado(historico(20, 3));

      const { conciliacoes, corte } = await abrir();

      expect(lidas("/execucoes")).toEqual(["/execucoes?limit=50&offset=0"]);
      expect(conciliacoes).toHaveLength(45);
      expect(new Set(Object.values(porMes(conciliacoes)))).toEqual(new Set([3]));
      expect(corte).toEqual({ mesInteiro: "2025-09", lidoAte: "2025-08-02T12:00:00Z" });
    });

    it("com exatamente 50 execuções não há corte: a lista está inteira", async () => {
      backendPaginado(historico(10, 5));

      const { conciliacoes, corte } = await abrir();

      expect(conciliacoes).toHaveLength(50);
      expect(corte).toBeNull();
    });

    it("carregar os anteriores relê do começo, e cada mês e cada conciliação aparecem uma vez, inteiros", async () => {
      // a de julho tem uma rodada de cada lado da fronteira entre as páginas
      const dasDuas = { extrato_banco_id: "banco-das-duas" };
      backendPaginado([
        ...historico(20, 3),
        feita("rodada-1", "2025-07", "2025-08-01", dasDuas),
        feita("rodada-2", "2025-07", "2025-08-09", dasDuas),
      ]);
      expect((await abrir()).conciliacoes.map((item) => item.extratoBancoId)).not.toContain("banco-das-duas");
      chamarBackend.mockClear();

      const { conciliacoes, corte } = await anteriores();

      expect(lidas("/")).toEqual(["/execucoes?limit=100&offset=0"]);
      expect(corte).toBeNull();
      expect(conciliacoes).toHaveLength(61);
      expect(new Set(conciliacoes.map((item) => item.extratoBancoId)).size).toBe(61);
      expect(porMes(conciliacoes)).toMatchObject({ "2026-11": 3, "2025-07": 4, "2025-04": 3 });
      expect(conciliacoes.find((item) => item.extratoBancoId === "banco-das-duas")).toMatchObject({ rodada: 2, rodadas: 2 });
    });

    it("um mês antigo refeito há pouco também espera: as outras conciliações dele ficaram para trás", async () => {
      backendPaginado([...historico(20, 3), feita("refeita", "2025-04", "2026-11-20")]);

      expect(porMes((await abrir()).conciliacoes)).not.toHaveProperty("2025-04");
      expect(porMes((await anteriores()).conciliacoes)).toHaveProperty("2025-04", 4);
    });

    it("o mês em que a leitura parou também espera: pode faltar um extrato dele, conciliado antes de ele acabar", async () => {
      const em = (quantas: number, mes: string, dia: string) => Array.from({ length: quantas }, (_, i) => feita(`${mes}-${i}`, mes, dia));
      backendPaginado([
        ...em(4, "2026-11", "2026-12-03"),
        ...em(45, "2026-10", "2026-11-05"),
        feita("setembro", "2026-09", "2026-10-20"),
        // a 51ª: outubro parecia inteiro, e nada do que foi lido diz que falta esta
        feita("outubro-semana-1", "2026-10", "2026-10-10"),
      ]);

      const { conciliacoes, corte } = await abrir();

      expect(porMes(conciliacoes)).toEqual({ "2026-11": 4 });
      expect(corte).toMatchObject({ mesInteiro: "2026-11" });
    });

    it("quando nenhum mês lido é certo, mostra o que veio e avisa que falta, em vez de esconder o trabalho", async () => {
      const deNovembro = Array.from({ length: 60 }, (_, i) => feita(`nov-${i}`, "2026-11", `2026-12-${String(28 - Math.floor(i / 3)).padStart(2, "0")}`));
      backendPaginado(deNovembro);

      const { conciliacoes, corte } = await abrir();

      expect(conciliacoes).toHaveLength(50);
      expect(corte).toEqual({ mesInteiro: null, lidoAte: "2026-12-12T12:00:00Z" });
    });

    it("a primeira da fila sai dos meses mostrados, e não do que ficou de fora", async () => {
      const semPendencia = { ...execucao("x", "x").contagens, match_exato: 2, sem_correspondencia: 0 };
      // só o mês cortado pede decisão
      backendPaginado(historico(20, 3).map((item) => (item.periodo_inicio === "2025-07-01" ? item : { ...item, contagens: semPendencia })));

      expect((await abrir()).emAndamento).toBeNull();
    });

    it("não deixa alcance inválido virar leitura: Server Action é endpoint público", async () => {
      for (const alcance of [0, -3, 1.5, Number.NaN, "9" as unknown as number]) {
        backendPaginado(historico(20, 3));
        chamarBackend.mockClear();
        expect((await anteriores(alcance)).conciliacoes).toHaveLength(60);
        expect(lidas("/")).toEqual(["/execucoes?limit=100&offset=0"]);
      }
    });

    it("devolve a falha da leitura, para a tela manter o que tinha", async () => {
      chamarBackend.mockRejectedValue(new ErroBackend(503, "Indisponível"));
      expect(await carregarConciliacoesAnteriores(1)).toMatchObject({ ok: false, status: 503 });
    });
  });

  it("Conciliações lê mais mil execuções a cada pedido", async () => {
    // 70 meses com 15 cada: as mil primeiras param em junho de 2021, no meio das do 67º mês
    backendPaginado(historico(70, 15));

    const primeira = await anteriores(1);
    expect(lidas("/execucoes")).toHaveLength(10);
    expect(primeira.conciliacoes).toHaveLength(65 * 15);
    expect(primeira.corte).toMatchObject({ mesInteiro: "2021-07" });

    chamarBackend.mockClear();
    const segunda = await anteriores(2);
    expect(lidas("/execucoes")).toHaveLength(11);
    expect(segunda.conciliacoes).toHaveLength(70 * 15);
    expect(segunda.corte).toBeNull();
  });

  describe("Fechamentos, que já abre com mil execuções", () => {
    it("deixa o mês cortado de fora na abertura, e ele vem inteiro na carga", async () => {
      backendPaginado(historico(70, 15));

      const abertura = await carregarFechamentos();

      if (!abertura.ok) throw new Error(abertura.erro);
      expect(lidas("/execucoes")).toHaveLength(10);
      expect(abertura.dados.pares).toHaveLength(65 * 15);
      expect(abertura.dados.corte).toMatchObject({ mesInteiro: "2021-07" });

      chamarBackend.mockClear();
      const carga = await carregarFechamentosAnteriores(2);

      if (!carga.ok) throw new Error(carga.erro);
      expect(lidas("/execucoes")).toHaveLength(11);
      // a situação dos meses continua sendo a da tela: a carga não a relê
      expect(lidas("/fechamentos")).toEqual([]);
      expect(carga.dados.pares).toHaveLength(70 * 15);
      expect(carga.dados.corte).toBeNull();
    });

    it("com exatamente mil execuções não há corte", async () => {
      backendPaginado(historico(50, 20));

      const abertura = await carregarFechamentos();

      if (!abertura.ok) throw new Error(abertura.erro);
      expect(lidas("/execucoes")).toHaveLength(10);
      expect(abertura.dados.pares).toHaveLength(1000);
      expect(abertura.dados.corte).toBeNull();
    });

    it("nunca mostra um mês pela metade, nem quando é o único: metade poderia parecer pronta para fechar", async () => {
      backendPaginado(Array.from({ length: 1001 }, (_, i) => feita(`e-${i}`, "2026-11", "2026-12-10")));

      expect(await carregarFechamentos()).toMatchObject({
        ok: true,
        dados: { pares: [], corte: { mesInteiro: null, lidoAte: "2026-12-10T12:00:00Z" } },
      });
    });

    it("a carga lê também os extratos dos pares mais antigos, e diz com todas as letras se conferiu", async () => {
      const execucoes = historico(70, 15);
      const extratos = execucoes.flatMap((item) => [
        { extrato_id: item.extrato_banco_id, nome_arquivo: "banco.ofx", linhas_nao_lidas: 0 },
        { extrato_id: item.extrato_sistema_id, nome_arquivo: "sistema.csv", linhas_nao_lidas: item.id === "2021-02-0" ? 3 : 0 },
      ]);
      backendPaginado(execucoes, extratos);

      const carga = await carregarFechamentosAnteriores(2);

      if (!carga.ok) throw new Error(carga.erro);
      // 2.100 extratos: na abertura a lista para nos mil primeiros
      expect(lidas("/extratos")).toHaveLength(21);
      expect(carga.dados.naoLidasIndisponivel).toBe(false);
      expect(carga.dados.pares.find((par) => par.execucao.id === "2021-02-0")?.naoLidas).toEqual([{ nome: "sistema.csv", linhas: 3 }]);
    });
  });
});

describe("listarExtratos", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  const NAO_CONCILIADO = "5c5c5c5c-1e3f-4a5b-8c6d-9e0f1a2b3c4d";

  /** Um item de `GET /extratos` (backend #70). */
  function extrato(id: string, parcial: Record<string, unknown> = {}) {
    return {
      extrato_id: id,
      nome_arquivo: `${id}.csv`,
      origem: "sistema",
      formato: "csv",
      status: "concluido",
      quantidade_lancamentos: 12,
      linhas_nao_lidas: 0,
      periodo_inicio: "2026-09-01",
      periodo_fim: "2026-09-30",
      enviado_em: "2026-09-24T17:00:00Z",
      conciliado: true,
      ...parcial,
    };
  }

  /**
   * `GET /extratos` com `extratos` (paginado de 100 em 100), `/execucoes` com a rodada do banco
   * recente. Nenhum arquivo é aberto: `GET /extratos/{id}` cai no "caminho inesperado".
   */
  function backendComExtratos(extratos: unknown[]) {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/extratos?")) {
        const offset = Number(new URLSearchParams(caminho.split("?")[1]).get("offset"));
        return { total: extratos.length, limit: 100, offset, itens: extratos.slice(offset, offset + 100) };
      }
      if (caminho.startsWith("/execucoes")) {
        return { total: 1, limit: 50, offset: 0, itens: [execucao("e-2", BANCO_RECENTE)] };
      }
      throw new Error(`caminho inesperado: ${caminho}`);
    });
  }

  it("lista todos os extratos enviados, inclusive os que ainda não entraram em conciliação", async () => {
    backendComExtratos([
      extrato(NAO_CONCILIADO, { nome_arquivo: "erp-outubro.csv", conciliado: false, periodo_inicio: "2026-10-01" }),
      extrato(SISTEMA, { nome_arquivo: "erp-setembro.csv" }),
    ]);

    const resultado = await listarExtratos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(chamarBackend).toHaveBeenCalledWith("/extratos?limit=100&offset=0");
    expect(resultado.dados.total).toBe(2);
    expect(resultado.dados.arquivos[0]).toEqual({
      id: NAO_CONCILIADO,
      nome: "erp-outubro.csv",
      origem: "sistema",
      situacao: "concluido",
      lancamentos: 12,
      naoLidas: 0,
      competencia: "2026-10",
      enviadoEm: "2026-09-24T17:00:00Z",
      conciliado: false,
      arquivoOriginal: false,
      periodo: { inicio: "2026-10-01", fim: "2026-09-30" },
    });
  });

  it("diz quando o original do extrato está guardado (backend #139)", async () => {
    backendComExtratos([extrato(NAO_CONCILIADO, { conciliado: false, arquivo_original: true })]);
    const resultado = await listarExtratos();
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.arquivos[0].arquivoOriginal).toBe(true);
  });

  it("resume a rodada de cada arquivo conciliado para o painel: o par, quanto bateu e o que diverge", async () => {
    // a rodada e-2 (fixture): 50% de acerto, 1 sem correspondência, tolerância de 2 dias
    backendComExtratos([
      extrato(SISTEMA, { nome_arquivo: "erp-setembro.csv" }),
      extrato(BANCO_RECENTE, { origem: "banco" }),
      // conciliado, mas fora da página de /execucoes: sem resumo, em vez de um inventado
      extrato(BANCO_ANTERIOR, { origem: "banco" }),
      extrato(NAO_CONCILIADO, { conciliado: false, periodo_inicio: null, periodo_fim: null }),
    ]);

    const resultado = await listarExtratos();

    if (!resultado.ok) throw new Error(resultado.erro);
    const [sistema, banco, anterior, solto] = resultado.dados.arquivos;
    const rodada = { acerto: 50, divergencias: 1, tomPendencias: "atencao", justificadas: 0, valoresAceitos: 0, toleranciaDias: 2 };
    expect(sistema.ultimaRodada).toEqual({ com: "e-2-banco.ofx", ...rodada });
    expect(banco.ultimaRodada).toEqual({ com: "e-2-sistema.csv", ...rodada });
    expect(anterior).not.toHaveProperty("ultimaRodada");
    expect(solto).not.toHaveProperty("ultimaRodada");
    expect(sistema.periodo).toEqual({ inicio: "2026-09-01", fim: "2026-09-30" });
    expect(solto.periodo).toBeNull();
  });

  it("calcula quanto bateu pelas contagens, como as outras telas, e não pelo percentual já arredondado do backend", async () => {
    // 12 de 22 são 54,545%: o 54,55 do backend, arredondado de novo, viraria 54,6%
    const contagens = { ...execucao("e-2", BANCO_RECENTE).contagens, total: 22, match_exato: 12, sem_correspondencia: 10 };
    chamarBackend.mockImplementation(async (caminho: string) =>
      caminho.startsWith("/extratos?")
        ? { total: 1, itens: [extrato(BANCO_RECENTE, { origem: "banco" })] }
        : { total: 1, itens: [{ ...execucao("e-2", BANCO_RECENTE), contagens, percentual_acerto: "54.55" }] },
    );

    const resultado = await listarExtratos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(formatarPercentual(resultado.dados.arquivos[0].ultimaRodada!.acerto!)).toBe("54,5%");
  });

  it("traz o saldo de cada arquivo quando o backend manda (#118), e nada sem os campos", async () => {
    backendComExtratos([
      extrato(BANCO_RECENTE, {
        origem: "banco",
        saldo_inicial: "750.25",
        saldo_final: "1000.00",
        saldo_data: "2026-09-10",
      }),
      extrato(BANCO_ANTERIOR, { origem: "banco", saldo_inicial: null, saldo_final: null, saldo_data: null }),
      extrato(SISTEMA),
    ]);

    const resultado = await listarExtratos();

    if (!resultado.ok) throw new Error(resultado.erro);
    const [comSaldo, semSaldo, antigo] = resultado.dados.arquivos;
    expect(comSaldo.saldo).toEqual({ inicial: 750.25, final: 1000, data: "2026-09-10" });
    expect(semSaldo.saldo).toBeNull();
    expect(antigo).not.toHaveProperty("saldo");
  });

  it("liga cada arquivo conciliado à conciliação em que ele abre", async () => {
    // o banco anterior não está na página de /execucoes, mas o extrato do banco abre pelo próprio id
    backendComExtratos([
      extrato(SISTEMA, { nome_arquivo: "erp-setembro.csv" }),
      extrato(BANCO_RECENTE, { origem: "banco", nome_arquivo: "sicredi-setembro.ofx" }),
      extrato(BANCO_ANTERIOR, { origem: "banco", nome_arquivo: "sicredi-agosto.ofx" }),
    ]);

    const resultado = await listarExtratos();

    if (!resultado.ok) throw new Error(resultado.erro);
    const [sistema, banco, anterior] = resultado.dados.arquivos;
    expect(sistema).toMatchObject({
      resultado: `/conciliacoes/${BANCO_RECENTE}?sistema=${SISTEMA}`,
      conciliadoEm: "2026-09-24T17:02:11Z",
      rodada: { numero: 1, total: 1 },
    });
    expect(banco).toMatchObject({ resultado: `/conciliacoes/${BANCO_RECENTE}`, conciliadoEm: "2026-09-24T17:02:11Z" });
    expect(anterior.resultado).toBe(`/conciliacoes/${BANCO_ANTERIOR}`);
    expect(anterior.conciliadoEm).toBeUndefined();
  });

  it("traz a contagem de linhas não lidas da lista, sem abrir arquivo nenhum", async () => {
    backendComExtratos([
      extrato(SISTEMA, { status: "concluido_com_erros", linhas_nao_lidas: 1234 }),
      extrato(NAO_CONCILIADO, { status: "concluido_com_erros", linhas_nao_lidas: 3, conciliado: false }),
      extrato(BANCO_RECENTE, { origem: "banco" }),
    ]);

    const resultado = await listarExtratos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.arquivos.map((arquivo) => [arquivo.situacao, arquivo.naoLidas])).toEqual([
      ["concluido_com_erros", 1234],
      ["concluido_com_erros", 3],
      ["concluido", 0],
    ]);
    expect(chamarBackend.mock.calls.map(([caminho]) => caminho)).toEqual([
      "/extratos?limit=100&offset=0",
      "/execucoes?limit=100&offset=0",
    ]);
  });

  it("põe o extrato do sistema no mês da conciliação em que entrou, que é o do extrato do banco", async () => {
    // o sistema tem uma linha de 29/08 que o banco não tem: o período dele começa em agosto, mas a
    // conciliação (e o fechamento) é de setembro, o mês do extrato do banco
    backendComExtratos([
      extrato(SISTEMA, { periodo_inicio: "2026-08-29" }),
      extrato(NAO_CONCILIADO, { periodo_inicio: "2026-08-29", conciliado: false }),
    ]);

    const resultado = await listarExtratos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.arquivos.map(({ competencia }) => competencia)).toEqual(["2026-09", "2026-08"]);
  });

  it("deixa sem mês o extrato que ainda não tem período", async () => {
    backendComExtratos([
      extrato(NAO_CONCILIADO, {
        status: "processando",
        quantidade_lancamentos: null,
        periodo_inicio: null,
        periodo_fim: null,
        conciliado: false,
      }),
    ]);

    const resultado = await listarExtratos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.arquivos[0]).toMatchObject({ competencia: null, situacao: "processando", lancamentos: null });
  });

  it("vira a página até trazer todos", async () => {
    const muitos = Array.from({ length: 150 }, (_, i) =>
      extrato(`${String(i).padStart(8, "0")}-1e3f-4a5b-8c6d-9e0f1a2b3c4d`, { conciliado: false }),
    );
    backendComExtratos(muitos);

    const resultado = await listarExtratos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(chamarBackend).toHaveBeenCalledWith("/extratos?limit=100&offset=100");
    expect(resultado.dados.arquivos).toHaveLength(150);
  });

  describe("com várias páginas", () => {
    const idDe = (i: number) => `${String(i).padStart(8, "0")}-1e3f-4a5b-8c6d-9e0f1a2b3c4d`;
    const enviados = (de: number, ate: number) =>
      Array.from({ length: ate - de }, (_, i) => extrato(idDe(de + i), { conciliado: false }));
    const deslocamento = (caminho: string) => Number(new URLSearchParams(caminho.split("?")[1]).get("offset"));
    const paginasPedidas = () =>
      chamarBackend.mock.calls.map(([caminho]) => caminho as string).filter((c) => c.startsWith("/extratos")).map(deslocamento);

    /** `GET /extratos` página a página: `pagina(offset)` devolve os itens ou falha. */
    function backendPaginado(total: number, pagina: (offset: number) => Promise<unknown[]> | unknown[]) {
      chamarBackend.mockImplementation(async (caminho: string) => {
        if (caminho.startsWith("/execucoes")) return { total: 0, limit: 50, offset: 0, itens: [] };
        const offset = deslocamento(caminho);
        return { total, limit: 100, offset, itens: await pagina(offset) };
      });
    }
    async function listar() {
      const resultado = await listarExtratos();
      if (!resultado.ok) throw new Error(resultado.erro);
      return resultado.dados;
    }

    it.each([
      [0, 1],
      [1, 1],
      [100, 1],
      [101, 2],
      [200, 2],
      [999, 10],
      [1000, 10],
    ])("com %i arquivos pede %i página(s) e traz todos, na ordem do backend", async (quantos, paginas) => {
      const todos = enviados(0, quantos);
      backendPaginado(quantos, (offset) => todos.slice(offset, offset + 100));
      const { arquivos, total } = await listar();
      expect(arquivos.map(({ id }) => id)).toEqual(todos.map((_, i) => idDe(i)));
      expect(paginasPedidas()).toEqual(Array.from({ length: paginas }, (_, i) => i * 100));
      expect(total).toBe(quantos);
    });

    it("para em 10 páginas e diz o total de verdade, para a tela avisar que há mais", async () => {
      const todos = enviados(0, 2500);
      backendPaginado(2500, (offset) => todos.slice(offset, offset + 100));
      const { arquivos, total } = await listar();
      expect(paginasPedidas()).toHaveLength(10);
      expect([arquivos.length, total, arquivos.at(-1)!.id]).toEqual([1000, 2500, idDe(999)]);
    });

    it.each([401, 403, 404, 500])("uma página do meio com %i derruba a lista, sem mostrar a metade, e para de pedir", async (status) => {
      backendPaginado(1000, async (offset) => {
        if (offset === 200) throw new ErroBackend(status, "recusado");
        return enviados(offset, offset + 100);
      });
      expect(await listarExtratos()).toMatchObject({ ok: false, status });
      expect(paginasPedidas()).toEqual([0, 100, 200]);
    });

    it("relê sem cache após um envio entre páginas e entrega a lista nova inteira", async () => {
      const todos = enviados(0, 102);
      chamarBackend.mockImplementation(async (caminho: string, opcoes?: unknown) => {
        if (caminho.startsWith("/execucoes")) return { total: 0, itens: [] };
        const offset = deslocamento(caminho);
        const lista = !opcoes && offset === 0 ? todos.slice(1) : todos;
        return { total: lista.length, offset, itens: lista.slice(offset, offset + 100) };
      });
      const { arquivos, total } = await listar();
      expect(paginasPedidas()).toEqual([0, 100, 0, 100]);
      expect(total).toBe(102);
      expect(arquivos.map((a) => a.id)).toEqual(todos.map((a) => a.extrato_id));
      expect(chamarBackend).toHaveBeenCalledWith("/extratos?limit=100&offset=100", {});
    });

    it("uma segunda sobreposição mantém só os distintos e sinaliza a lista parcial", async () => {
      backendPaginado(101, (offset) => offset === 0 ? enviados(0, 100) : enviados(99, 100));
      const { arquivos, total } = await listar();
      expect(paginasPedidas()).toEqual([0, 100, 0, 100]);
      expect([arquivos.length, total, arquivos.at(-1)?.id]).toEqual([100, 101, idDe(99)]);
    });

    it("uma recusa ao reler descarta a tentativa anterior", async () => {
      let leituras = 0;
      backendPaginado(101, (offset) => {
        if (++leituras === 3) throw new ErroBackend(403, "recusado");
        return offset === 0 ? enviados(0, 100) : enviados(99, 100);
      });
      expect(await listarExtratos()).toMatchObject({ ok: false, status: 403 });
      expect(paginasPedidas()).toEqual([0, 100, 0]);
    });

    it("um descarte no meio da leitura deixa a lista menor que o total, e a tela avisa", async () => {
      const antes = enviados(0, 201);
      const depois = antes.slice(1);
      backendPaginado(201, (offset) => (offset === 0 ? antes : depois).slice(offset, offset + 100));
      const { arquivos, total } = await listar();
      // o 101º passou para a página já lida; a última página veio vazia
      expect(arquivos.map(({ id }) => id)).not.toContain(idDe(100));
      expect([arquivos.length, total]).toEqual([200, 201]);
    });
  });

  it("segue sem a conciliação do extrato do sistema quando as execuções não carregam", async () => {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/extratos?")) {
        return { total: 1, limit: 100, offset: 0, itens: [extrato(SISTEMA)] };
      }
      throw new ErroBackend(500, SEM_EXPLICACAO);
    });

    const resultado = await listarExtratos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.arquivos[0]).toMatchObject({ id: SISTEMA, conciliado: true });
    expect(resultado.dados.arquivos[0].resultado).toBeUndefined();
  });

  it("devolve a falha quando a lista de extratos não vem", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(401, "Token expirado"));

    expect(await listarExtratos()).toMatchObject({ ok: false, status: 401 });
  });
});

describe("os maços de Extratos: ligados e paresIncompletos", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });
  const BANCO = "b-1";
  const item = (id: string, origem: string) => ({
    extrato_id: id, nome_arquivo: `${id}.csv`, origem, formato: "csv", status: "concluido", quantidade_lancamentos: 3,
    linhas_nao_lidas: 0, periodo_inicio: "2026-09-01", periodo_fim: "2026-09-30", enviado_em: "2026-09-24T17:00:00Z", conciliado: true,
  });
  const rodada = (id: string, sistema: string) => ({ ...execucao(id, BANCO), extrato_sistema_id: sistema });

  it("junta o banco e as versões do sistema mesmo quando a rodada antiga está na segunda página de /execucoes", async () => {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/extratos?")) return { total: 3, itens: [item(BANCO, "banco"), item("s-2", "sistema"), item("s-1", "sistema")] };
      if (caminho.startsWith("/execucoes")) {
        const offset = Number(new URLSearchParams(caminho.split("?")[1]).get("offset"));
        return offset === 0 ? { total: 2, itens: [rodada("e-2", "s-2")] } : { total: 2, itens: [rodada("e-1", "s-1")] };
      }
      throw new Error(`caminho inesperado: ${caminho}`);
    });
    const resultado = await listarExtratos();
    if (!resultado.ok) throw new Error(resultado.erro);
    const banco = resultado.dados.arquivos.find((a) => a.id === BANCO)!;
    expect(new Set(banco.ligados)).toEqual(new Set(["s-2", "s-1"]));
    expect(resultado.dados.paresIncompletos).toBeUndefined();
  });

  it("o mesmo extrato do sistema com dois bancos leva a rodada de cada um (#681)", async () => {
    // o ERP foi a segunda versão do itau (1 divergência) e, depois, bateu inteiro com o bb
    const tudoBateu = { ...execucao("x", "bb").contagens, total: 2, match_exato: 2, sem_correspondencia: 0 };
    const comRisco = { ...tudoBateu, match_exato: 1, divergente_valor: 1 };
    const execucoes = [
      { ...execucao("e-3", "bb"), extrato_sistema_id: "erp", executada_em: "2026-10-03T10:00:00Z", contagens: tudoBateu },
      { ...execucao("e-2", "itau"), extrato_sistema_id: "erp", executada_em: "2026-10-02T10:00:00Z", contagens: comRisco },
      { ...execucao("e-1", "itau"), extrato_sistema_id: "erp-antigo", executada_em: "2026-10-01T10:00:00Z" },
    ];
    chamarBackend.mockImplementation(async (caminho: string) =>
      caminho.startsWith("/extratos?")
        ? { total: 4, itens: [item("itau", "banco"), item("bb", "banco"), item("erp", "sistema"), item("erp-antigo", "sistema")] }
        : { total: 3, itens: execucoes },
    );
    const resultado = await listarExtratos();
    if (!resultado.ok) throw new Error(resultado.erro);
    const daLista = (id: string) => resultado.dados.arquivos.find((a) => a.id === id)!;
    expect(daLista("erp").porBanco).toMatchObject({
      itau: {
        conciliadoEm: "2026-10-02T10:00:00Z",
        resultado: "/conciliacoes/itau?sistema=erp",
        rodada: { numero: 2, total: 2 },
        ultimaRodada: { com: "e-2-banco.ofx", acerto: 50, divergencias: 1, tomPendencias: "risco" },
      },
      bb: { resultado: "/conciliacoes/bb?sistema=erp", rodada: { numero: 1, total: 1 }, ultimaRodada: { com: "e-3-banco.ofx", acerto: 100, divergencias: 0 } },
    });
    // com um banco só, a rodada do arquivo já é a dele
    expect(daLista("erp-antigo")).not.toHaveProperty("porBanco");
  });

  it("com a lista de extratos cortada, avisa que os pares podem faltar: o do outro lado pode ter ficado fora", async () => {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/execucoes")) return { total: 1, itens: [rodada("e-1", "s-1")] };
      // o banco vem na primeira página, e o do sistema dele ficou depois do teto
      const offset = Number(new URLSearchParams(caminho.split("?")[1]).get("offset"));
      return { total: 1500, itens: Array.from({ length: 100 }, (_, i) => item(offset + i === 0 ? BANCO : `x-${offset + i}`, "banco")) };
    });
    const resultado = await listarExtratos();
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.arquivos).toHaveLength(1000);
    expect(resultado.dados.paresIncompletos).toBe(true);
  });

  it("sem /execucoes, avisa que os pares podem faltar em vez de deixar o maço pela metade em silêncio (#457)", async () => {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/extratos?")) return { total: 2, itens: [item(BANCO, "banco"), item("s-1", "sistema")] };
      throw new ErroBackend(502, SEM_EXPLICACAO);
    });
    const resultado = await listarExtratos();
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.paresIncompletos).toBe(true);
    expect(resultado.dados.arquivos.every((a) => a.ligados === undefined)).toBe(true);
  });
});

describe("listarMesesFechados", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("vale o registro mais recente de cada mês: o reaberto depois de fechado não conta como fechado", async () => {
    chamarBackend.mockResolvedValue({
      itens: [fechamento("2026-09", { estado: "reaberto" }), fechamento("2026-09"), fechamento("2026-08")],
    });
    expect(await listarMesesFechados()).toEqual(["2026-08"]);
  });

  it("sem a rota, null: a tela não supõe mês aberto", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(500, SEM_EXPLICACAO));
    expect(await listarMesesFechados()).toBeNull();
  });
});

describe("carregarVisaoGeral", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("abre a rodada vigente, mesmo que a versão antiga tenha sido reconciliada depois", async () => {
    // a v1 conciliada de novo em 25/09 é a execução mais recente, mas a rodada que vale é a da v2
    const [v2, v1] = duasRodadas();
    backendComRodadas([{ ...v1, id: "e-v1b", executada_em: "2026-09-25T09:00:00Z" }, v2, { ...v1, atual: false }]);

    const resultado = await carregarVisaoGeral();
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.recente?.execucao.extratoSistemaId).toBe(SISTEMA_V2);
    expect(chamarBackend.mock.calls.some(([caminho]) => caminho.startsWith("/execucoes?extrato_banco_id="))).toBe(false);
  });

  function situacao(id: string, erros: { identificador: string; motivo: string }[] = []) {
    return { extrato_id: id, status: "concluido", origem: "banco", quantidade_lancamentos: 2, erros };
  }

  /** /execucoes, as linhas da mais recente e o detalhe de cada arquivo pedido. */
  function backendComVisao(execucoes: ExecucaoAPI[], extratos: Record<string, unknown>) {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/execucoes")) {
        return { total: 7, limit: 50, offset: 0, itens: execucoes };
      }
      if (caminho.startsWith(`/conciliacoes/${BANCO_RECENTE}`)) {
        return { extrato_id: BANCO_RECENTE, total: 1, limit: 1000, offset: 0, itens: [itemConciliacao] };
      }
      const detalhe = extratos[caminho.replace("/extratos/", "")];
      if (detalhe instanceof Error) throw detalhe;
      if (detalhe) return detalhe;
      throw new Error(`caminho inesperado: ${caminho}`);
    });
  }

  it("olha o mês aberto inteiro, mesmo com um mês fechado mais recente", async () => {
    // setembro fechado; agosto aberto com duas conciliações
    const setembro = execucao("e-set", BANCO_RECENTE);
    const agostoA = { ...execucao("e-ago-a", BANCO_ANTERIOR), periodo_inicio: "2026-08-01", executada_em: "2026-09-20T10:00:00Z" };
    const agostoB = {
      ...execucao("e-ago-b", "5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f"),
      periodo_inicio: "2026-08-01",
      executada_em: "2026-09-19T10:00:00Z",
    };
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/fechamentos")) return { itens: [fechamento("2026-09")] };
      if (caminho.startsWith("/execucoes")) return { total: 3, limit: 50, offset: 0, itens: [setembro, agostoA, agostoB] };
      if (caminho.startsWith("/conciliacoes/")) {
        const id = caminho.split("/")[2].split("?")[0];
        return { extrato_id: id, total: 1, limit: 1000, offset: 0, itens: [itemConciliacao] };
      }
      if (caminho.startsWith("/extratos/")) {
        return { extrato_id: "x", status: "concluido", origem: "banco", quantidade_lancamentos: 2, erros: [] };
      }
      throw new Error(`caminho inesperado: ${caminho}`);
    });

    const resultado = await carregarVisaoGeral();
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.mes).toMatchObject({ competencia: "2026-08", fechado: false });
    expect(resultado.dados.mes?.conciliacoes).toHaveLength(2);
    // a recente é a mais nova do mês em foco, não a de setembro
    expect(resultado.dados.recente?.execucao.id).toBe("e-ago-a");
    // o fechado não é "outro mês aberto"
    expect(resultado.dados.outrosMesesAbertos).toBeUndefined();
  });

  it("diz quais outros meses seguem abertos, e nenhum sem saber quais fecharam (#714)", async () => {
    const doMes = (mes: string, banco: string) => ({ ...execucao(`e-${mes}`, banco), periodo_inicio: `${mes}-01` });
    const itens = [
      doMes("2026-10", BANCO_RECENTE),
      doMes("2026-07", BANCO_ANTERIOR),
      doMes("2026-08", "5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f"),
      doMes("2026-09", "6d7e8f9a-0b1c-4d2e-9f3a-4b5c6d7e8f9a"),
    ];
    let foraDoAr = false;
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/fechamentos")) {
        if (foraDoAr) throw new Error("fora do ar");
        return { itens: [fechamento("2026-08")] };
      }
      if (caminho.startsWith("/execucoes")) return { total: 4, limit: 50, offset: 0, itens };
      if (caminho.startsWith("/conciliacoes/")) return { extrato_id: BANCO_RECENTE, total: 1, limit: 1000, offset: 0, itens: [itemConciliacao] };
      return situacao("x");
    });

    const visao = await carregarVisaoGeral();
    if (!visao.ok) throw new Error(visao.erro);
    expect(visao.dados.mes?.competencia).toBe("2026-10");
    expect(visao.dados.outrosMesesAbertos).toEqual(["2026-09", "2026-07"]);

    foraDoAr = true;
    const semFechamentos = await carregarVisaoGeral();
    if (!semFechamentos.ok) throw new Error(semFechamentos.erro);
    expect(semFechamentos.dados.fechamentosIndisponiveis).toBe(true);
    expect(semFechamentos.dados.outrosMesesAbertos).toBeUndefined();
  });

  it("sem execução nenhuma, não tem o que abrir", async () => {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/fechamentos")) return { itens: [] };
      if (caminho.startsWith("/execucoes")) {
        return { total: 0, limit: 50, offset: 0, itens: [] };
      }
      throw new Error(`caminho inesperado: ${caminho}`);
    });

    expect(await carregarVisaoGeral()).toEqual({
      ok: true,
      dados: { execucoes: [], total: 0, recente: null, arquivosComLinhasNaoLidas: [] },
    });
    // as execuções e os fechamentos, e nada mais
    expect(chamarBackend.mock.calls.map(([caminho]) => String(caminho).split("?")[0]).sort()).toEqual(["/execucoes", "/fechamentos"]);
  });

  it("abre as linhas da mais recente e a situação dos arquivos de todos os pares do mês", async () => {
    backendComVisao(
      [
        execucao("e-3", BANCO_RECENTE),
        execucao("e-2", BANCO_ANTERIOR, false),
        execucao("e-1", BANCO_ANTERIOR),
      ],
      {
        [BANCO_RECENTE]: situacao(BANCO_RECENTE),
        [BANCO_ANTERIOR]: situacao(BANCO_ANTERIOR, [{ identificador: "linha 3", motivo: "data ilegível" }]),
        [SISTEMA]: situacao(SISTEMA, [
          { identificador: "linha 14", motivo: "valor ilegível" },
          { identificador: "linha 15", motivo: "data ilegível" },
        ]),
      },
    );

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.total).toBe(7);
    expect(resultado.dados.execucoes.map((item) => item.id)).toEqual(["e-3", "e-2", "e-1"]);
    expect(resultado.dados.recente?.execucao.id).toBe("e-3");
    expect(resultado.dados.recente?.conciliacao.linhas.map((linha) => linha.id)).toEqual(["c-1"]);
    expect(chamarBackend).toHaveBeenCalledWith(
      `/conciliacoes/${BANCO_RECENTE}?limit=1000&offset=0&extrato_sistema_id=${SISTEMA}`,
    );
    // o outro banco do mês também segura o fechamento: as linhas não lidas dele contam
    expect(resultado.dados.arquivosComLinhasNaoLidas).toEqual([
      { nome: "e-3-sistema.csv", linhas: 2 },
      { nome: "e-1-banco.ofx", linhas: 1 },
    ]);
    // o arquivo pedido uma vez só, mesmo sendo de dois pares
    expect(chamarBackend.mock.calls.filter(([caminho]) => caminho === `/extratos/${SISTEMA}`)).toHaveLength(1);
  });

  it("segue sem o aviso do arquivo quando o detalhe dele não carrega", async () => {
    backendComVisao([execucao("e-1", BANCO_RECENTE)], {
      [BANCO_RECENTE]: new ErroBackend(404, "Extrato não encontrado."),
      [SISTEMA]: situacao(SISTEMA),
    });

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.recente?.execucao.id).toBe("e-1");
    expect(resultado.dados.arquivosComLinhasNaoLidas).toEqual([]);
  });

  it("carregarVisaoGeral marca leituraIncompleta quando GET /extratos/{id} falha", async () => {
    backendComVisao([execucao("e-1", BANCO_RECENTE)], {
      [BANCO_RECENTE]: new ErroBackend(503, "Serviço indisponível."),
      [SISTEMA]: situacao(SISTEMA),
    });

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.leituraIncompleta).toBe(true);
  });

  it("carregarVisaoGeral marca fechamentosIndisponiveis quando listarFechamentos falha", async () => {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho === "/fechamentos") throw new ErroBackend(503, "Serviço indisponível.");
      if (caminho.startsWith("/execucoes")) {
        return { total: 1, limit: 50, offset: 0, itens: [execucao("e-1", BANCO_RECENTE)] };
      }
      if (caminho.startsWith("/conciliacoes/")) {
        return { extrato_id: BANCO_RECENTE, total: 1, limit: 1000, offset: 0, itens: [itemConciliacao] };
      }
      if (caminho.startsWith("/extratos/")) return situacao(BANCO_RECENTE);
      throw new Error(`caminho inesperado: ${caminho}`);
    });

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.fechamentosIndisponiveis).toBe(true);
  });

  it("devolve a falha quando as linhas da mais recente não carregam", async () => {
    backendComVisao([execucao("e-1", BANCO_ANTERIOR)], {});

    expect(await carregarVisaoGeral()).toMatchObject({ ok: false });
  });

  it("devolve a falha quando nem as execuções carregam", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(401, "Token expirado"));

    expect(await carregarVisaoGeral()).toMatchObject({ ok: false, status: 401 });
  });

  /** Dois pares de setembro (ou a primeira página de `lista`); as linhas de cada um saem de `linhas`, que pode lançar. */
  function backendDoMes(
    linhas: (banco: string) => { total: number; itens: ItemConciliacaoAPI[] },
    lista = { total: 2, itens: [execucao("e-2", BANCO_RECENTE), execucao("e-1", BANCO_ANTERIOR)] },
    doMes?: (offset: number) => typeof lista,
  ) {
    chamarBackend.mockImplementation(async (caminho: string) => {
      const [rota, query] = caminho.split("?");
      if (rota === "/execucoes") {
        const parametros = new URLSearchParams(query);
        if (parametros.get("competencia")) {
          if (!doMes) throw new ErroBackend(503, "Filtro indisponível.");
          return { limit: 100, ...doMes(Number(parametros.get("offset"))) };
        }
        if (parametros.get("extrato_banco_id")) throw new Error("a home não relê o histórico de cada banco");
        return { limit: 50, offset: 0, ...lista };
      }
      if (rota === "/fechamentos") return { itens: [] };
      if (rota.startsWith("/conciliacoes/")) {
        const banco = rota.split("/")[2];
        return { extrato_id: banco, limit: 1000, offset: Number(new URLSearchParams(query).get("offset")), ...linhas(banco) };
      }
      if (rota.startsWith("/extratos/")) return situacao(rota.split("/")[2]);
      throw new Error(`caminho inesperado: ${caminho}`);
    });
  }

  it.each([
    { filtroFalha: false, sistemaVigente: SISTEMA_V2 },
    { filtroFalha: true, sistemaVigente: SISTEMA_V1 },
  ])("recalcula a rodada com a página cortada (falha do filtro: $filtroFalha)", async ({ filtroFalha, sistemaVigente }) => {
    const v1 = {
      ...execucao("v1", BANCO_RECENTE, false),
      extrato_sistema_id: SISTEMA_V1,
      periodo_inicio: "2026-10-01",
      executada_em: "2026-10-01T12:00:00Z",
    };
    const v2 = { ...v1, id: "v2", atual: true, extrato_sistema_id: SISTEMA_V2, executada_em: "2026-10-05T12:00:00Z" };
    const refeita = { ...v1, id: "v1-refeita", atual: true, executada_em: "2026-10-10T12:00:00Z" };
    const outras = Array.from({ length: 48 }, (_, i) => ({
      ...execucao("outra-" + i, BANCO_ANTERIOR, false),
      executada_em: "2026-10-03T12:00:00Z",
    }));
    backendDoMes(
      () => ({ total: 1, itens: [itemConciliacao] }),
      { total: 51, itens: [refeita, v2, ...outras] },
      () => {
        if (filtroFalha) throw new ErroBackend(503, "Serviço indisponível.");
        // o filtro traz todas as rodadas do extrato do banco, a v1 fora da primeira página inclusive
        return { total: 3, itens: [refeita, v2, v1] };
      },
    );

    const resultado = await carregarVisaoGeral();

    expect(resultado).toMatchObject({
      ok: true,
      dados: {
        recente: { execucao: { extratoSistemaId: sistemaVigente } },
        // sem o mês inteiro, a home não soma
        mes: { competencia: "2026-10", conciliacoes: filtroFalha ? null : [expect.anything()] },
      },
    });
    const lidas = chamarBackend.mock.calls.map(([caminho]) => caminho).filter((caminho) => caminho.startsWith("/execucoes?"));
    expect(lidas.filter((caminho) => caminho.includes("extrato_banco_id="))).toEqual([]);
    expect(lidas).toContain("/execucoes?competencia=2026-10&limit=100&offset=0");
    expect(chamarBackend).toHaveBeenCalledWith(
      `/conciliacoes/${BANCO_RECENTE}?limit=1000&offset=0&extrato_sistema_id=${sistemaVigente}`,
    );
    expect(chamarBackend).toHaveBeenCalledWith(`/extratos/${sistemaVigente}`);
  });

  it.each([BANCO_RECENTE, BANCO_ANTERIOR])(
    "não soma o mês quando as linhas de %s passam do teto de páginas, e a home segue",
    async (cortado) => {
      // 10.001 linhas: a divergência da última ficaria fora do número do mês (revisão de 03/11)
      const pagina = Array.from({ length: 1000 }, (_, indice) => ({ ...itemConciliacao, id: `c-${indice}` }));
      backendDoMes((banco) => (banco === cortado ? { total: 10_001, itens: pagina } : { total: 1, itens: [itemConciliacao] }));

      const resultado = await carregarVisaoGeral();

      if (!resultado.ok) throw new Error(resultado.erro);
      expect(resultado.dados.recente?.execucao.id).toBe("e-2");
      expect(resultado.dados.mes).toMatchObject({ competencia: "2026-09", conciliacoes: null });
    },
  );

  it("não soma o mês quando a conciliação de outro par não carrega, e a home segue", async () => {
    backendDoMes((banco) => {
      if (banco === BANCO_ANTERIOR) throw new ErroBackend(503, "Serviço indisponível.");
      return { total: 1, itens: [itemConciliacao] };
    });

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.recente?.execucao.id).toBe("e-2");
    expect(resultado.dados.mes).toMatchObject({ competencia: "2026-09", conciliacoes: null });
  });

  /** Execuções de setembro de extratos do banco distintos, com ids no formato que as actions aceitam. */
  const deSetembro = (de: number, ate: number) =>
    Array.from({ length: ate - de }, (_, i) =>
      execucao(`m-${de + i}`, `00000000-0000-4000-8000-${String(de + i).padStart(12, "0")}`),
    );

  it("soma o mês em foco inteiro, paginando /execucoes?competencia= até o total (#309)", async () => {
    // 51 execuções na conta, 120 em setembro: a primeira página não alcança o mês todo
    backendDoMes(
      () => ({ total: 1, itens: [itemConciliacao] }),
      { total: 51, itens: deSetembro(0, 50) },
      (offset) => ({ total: 120, offset, itens: deSetembro(offset, Math.min(offset + 100, 120)) }),
    );

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.mes).toMatchObject({ competencia: "2026-09" });
    expect(resultado.dados.mes?.conciliacoes).toHaveLength(120);
    const doFiltro = chamarBackend.mock.calls.map(([caminho]) => caminho).filter((caminho) => caminho.includes("competencia="));
    expect(doFiltro).toEqual([
      "/execucoes?competencia=2026-09&limit=100&offset=0",
      "/execucoes?competencia=2026-09&limit=100&offset=100",
    ]);
  });

  it("não lê o filtro quando a primeira página já traz todas as execuções", async () => {
    backendDoMes(() => ({ total: 1, itens: [itemConciliacao] }));

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.mes?.conciliacoes).toHaveLength(2);
    expect(chamarBackend.mock.calls.some(([caminho]) => caminho.includes("competencia="))).toBe(false);
  });

  it("não soma o mês que passa do teto de páginas do filtro, e a home segue", async () => {
    backendDoMes(
      () => ({ total: 1, itens: [itemConciliacao] }),
      { total: 51, itens: deSetembro(0, 50) },
      (offset) => ({ total: 1001, offset, itens: deSetembro(offset, offset + 100) }),
    );

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.recente).not.toBeNull();
    expect(resultado.dados.mes).toMatchObject({ competencia: "2026-09", conciliacoes: null });
    // sem o mês inteiro, só os pares da página são lidos, não os mil do filtro
    expect(chamarBackend.mock.calls.filter(([caminho]) => caminho.startsWith("/conciliacoes/"))).toHaveLength(50);
  });

  it("um filtro vazio com execuções datadas do mês na página não soma o mês, e a home segue", async () => {
    backendDoMes(
      () => ({ total: 1, itens: [itemConciliacao] }),
      { total: 51, itens: deSetembro(0, 50) },
      (offset) => ({ total: 0, offset, itens: [] }),
    );

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.recente).not.toBeNull();
    expect(resultado.dados.mes).toMatchObject({ competencia: "2026-09", conciliacoes: null });
  });

  it("não soma o mês quando execuções sem período podem seguir depois da página (revisão do Codex)", async () => {
    // 51 conciliações sem período em setembro: o filtro não traz nenhuma, e a 51ª está fora da página
    const semPeriodo = (i: number) => ({
      ...execucao(`s-${i}`, `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`),
      periodo_inicio: null,
      periodo_fim: null,
    });
    backendDoMes(
      () => ({ total: 1, itens: [itemConciliacao] }),
      { total: 51, itens: Array.from({ length: 50 }, (_, i) => semPeriodo(i)) },
      (offset) => ({ total: 0, offset, itens: [] }),
    );

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.mes).toMatchObject({ competencia: "2026-09", conciliacoes: null });
  });

  it("soma o mês com execução sem período quando a página já chega a uma de antes do mês", async () => {
    const semPeriodo = { ...execucao("sem-periodo", BANCO_RECENTE), periodo_inicio: null, periodo_fim: null };
    const agosto = { ...execucao("agosto", BANCO_ANTERIOR), periodo_inicio: "2026-08-01", executada_em: "2026-08-31T12:00:00Z" };
    backendDoMes(
      () => ({ total: 1, itens: [itemConciliacao] }),
      { total: 51, itens: [semPeriodo, ...deSetembro(0, 48), agosto] },
      (offset) => ({ total: 48, offset, itens: offset === 0 ? deSetembro(0, 48) : [] }),
    );

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.mes?.conciliacoes).toHaveLength(49);
  });

  it("com um backend que ignora ?competencia=, não conta duas vezes a execução sem período", async () => {
    const semPeriodo = { ...execucao("sem-periodo", BANCO_RECENTE), periodo_inicio: null, periodo_fim: null };
    const agosto = { ...execucao("agosto", BANCO_ANTERIOR), periodo_inicio: "2026-08-01", executada_em: "2026-08-31T12:00:00Z" };
    const pagina = [semPeriodo, ...deSetembro(0, 48), agosto];
    // o backend antigo devolve a lista toda, de todos os meses, sem filtrar
    backendDoMes(() => ({ total: 1, itens: [itemConciliacao] }), { total: 51, itens: pagina }, (offset) => ({
      total: 51,
      offset,
      // a 51ª é de setembro pelo período (extrato que começa no mês) e só existe no filtro
      itens: offset === 0 ? [...pagina, ...deSetembro(48, 49), { ...execucao("julho", BANCO_ANTERIOR), periodo_inicio: "2026-07-01" }] : [],
    }));

    const resultado = await carregarVisaoGeral();

    if (!resultado.ok) throw new Error(resultado.erro);
    // 49 de setembro com período (uma só do filtro) e a sem período, uma vez só; agosto e julho ficam de fora
    expect(resultado.dados.mes?.conciliacoes).toHaveLength(50);
    expect(chamarBackend.mock.calls.filter(([caminho]) => caminho.startsWith(`/conciliacoes/${BANCO_RECENTE}`))).toHaveLength(1);
  });
});

describe("as leituras do mês em foco", () => {
  const id = (prefixo: string, n: number) => `${prefixo}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const pares = (quantos: number): ExecucaoAPI[] =>
    Array.from({ length: quantos }, (_, n) => ({
      ...execucao(`e${n}`, id("b", n)),
      extrato_sistema_id: id("5", n),
      executada_em: `2026-09-24T17:${String(59 - n).padStart(2, "0")}:00Z`,
    }));
  const daLista = (n: string, naoLidas = 0) => ({ extrato_id: n, linhas_nao_lidas: naoLidas }) as ItemExtratoAPI;
  let emCurso = 0;
  let pico = 0;

  /** `lista` são todos os extratos da empresa; null: GET /extratos fora do ar. */
  function backend(execucoes: ExecucaoAPI[], lista: ItemExtratoAPI[] | null, errosPorId = 0) {
    emCurso = pico = 0;
    chamarBackend.mockReset().mockImplementation(async (caminho: string) => {
      pico = Math.max(pico, ++emCurso);
      await new Promise((resolver) => setTimeout(resolver, 1));
      emCurso--;
      const url = new URL(caminho, "http://x");
      if (url.pathname === "/execucoes") return { itens: execucoes, total: execucoes.length };
      if (url.pathname === "/fechamentos") return { itens: [], total: 0 };
      if (url.pathname === "/extratos") {
        if (!lista) throw new ErroBackend(500, "fora");
        const de = Number(url.searchParams.get("offset"));
        return { itens: lista.slice(de, de + 100), total: lista.length };
      }
      if (url.pathname.startsWith("/extratos/")) return { erros: Array.from({ length: errosPorId }, () => ({})) };
      if (url.pathname.startsWith("/conciliacoes/")) return { itens: [itemConciliacao], total: 1 };
      throw new Error(`caminho inesperado: ${caminho}`);
    });
  }
  const pedidas = (inicio: string) => chamarBackend.mock.calls.map(([caminho]) => caminho as string).filter((caminho) => caminho.startsWith(inicio));
  const arquivosDe = (execucoes: ExecucaoAPI[]) => execucoes.flatMap((e) => [e.extrato_banco_id, e.extrato_sistema_id]);

  it("a visão geral conta as linhas não lidas pela lista e compartilha as oito vagas com os pares", async () => {
    const execucoes = pares(30);
    backend(execucoes, arquivosDe(execucoes).map((arquivo, i) => daLista(arquivo, i === 1 ? 3 : 0)));
    const visao = await carregarVisaoGeral();
    expect(visao).toMatchObject({ ok: true, dados: { arquivosComLinhasNaoLidas: [{ nome: "e0-sistema.csv", linhas: 3 }] } });
    expect(visao.ok && visao.dados.leituraIncompleta).toBeUndefined();
    expect(visao.ok && visao.dados.mes?.conciliacoes).toHaveLength(30);
    expect(pedidas("/extratos/")).toEqual([]);
    expect(pedidas("/conciliacoes/")).toHaveLength(30);
    expect(pico).toBe(8);
  });

  it("o arquivo que a lista não traz é lido pelo id", async () => {
    const execucoes = pares(2);
    backend(execucoes, arquivosDe(execucoes).slice(1).map((arquivo) => daLista(arquivo)), 2);
    expect(await carregarVisaoGeral()).toMatchObject({
      dados: { arquivosComLinhasNaoLidas: [{ nome: "e0-banco.ofx", linhas: 2 }] },
    });
    expect(pedidas("/extratos/")).toEqual([`/extratos/${id("b", 0)}`]);
  });

  it("sem a lista, lê todos pelo id sem somar outro lote de oito aos pares", async () => {
    const execucoes = pares(30);
    backend(execucoes, null, 1);
    const visao = await carregarVisaoGeral();
    expect(visao.ok && visao.dados.arquivosComLinhasNaoLidas).toHaveLength(60);
    expect(pedidas("/extratos/")).toHaveLength(60);
    expect(pedidas("/conciliacoes/")).toHaveLength(30);
    expect(pico).toBe(8);
  });

  it("os arquivos além da primeira página vêm das outras páginas quando isso custa menos", async () => {
    const execucoes = pares(30);
    const antigos = Array.from({ length: 950 }, (_, n) => daLista(id("a", n)));
    backend(execucoes, [...antigos, ...arquivosDe(execucoes).map((arquivo) => daLista(arquivo, 1))]);
    const visao = await carregarVisaoGeral();
    expect(visao.ok && visao.dados.arquivosComLinhasNaoLidas).toHaveLength(60);
    expect(pedidas("/extratos?")).toHaveLength(11);
    expect(pedidas("/extratos/")).toEqual([]);
    expect(pico).toBe(8);
  });

  it("os avisos leem as linhas só do par mais recente e devolvem só o aviso pronto", async () => {
    const execucoes = pares(10);
    const lista = arquivosDe(execucoes).map((arquivo, i) => daLista(arquivo, i === 19 ? 2 : 0));
    backend(execucoes, lista);
    const visao = await carregarVisaoGeral();
    const contexto = await carregarContextoDoAssistente();
    backend(execucoes, lista);
    const avisos = await carregarAvisos();
    expect(chamarBackend).toHaveBeenCalledTimes(4);
    expect(pedidas("/conciliacoes/")).toHaveLength(1);
    if (!visao.ok || !avisos.ok || !contexto.ok) throw new Error("não leu");
    // Além dos avisos de antes, um só para as outras nove conciliações, sem buscar as linhas delas.
    expect(avisos.dados).toEqual(expect.arrayContaining(avisosDoMes(visao.dados)));
    expect(avisos.dados).toHaveLength(3);
    expect(avisos.dados).toContainEqual(expect.objectContaining({ titulo: "9 pendências nas demais conciliações", href: "/dashboard" }));
    expect(avisos.dados.map((aviso) => aviso.titulo)).toContain("2 linhas não lidas em e9-sistema.csv");
    expect(contexto.dados).toEqual({ ...montarContexto(visao.dados), pendenciasEmOutras: 9, aguardandoAprovacao: 0 });
  });

  function ultimaSemPendencias(cenario: "inteiro" | "outra" | "linhas" | "extratos" | "fechamentos" | "execucoes" | "divergencia") {
    const execucoes = pares(cenario === "outra" ? 2 : 1);
    const recente = execucoes[0];
    if (cenario !== "divergencia") recente.contagens = { ...recente.contagens, total: 1, sem_correspondencia: 0 };
    if (execucoes[1]) {
      execucoes[1].contagens = { ...execucoes[1].contagens, total: 42, match_exato: 36, match_tolerancia: 1, sem_correspondencia: 5 };
    }
    const casada = { ...itemConciliacao, status: "match_exato", lancamento_sistema: itemConciliacao.lancamento_banco };
    chamarBackend.mockReset().mockImplementation(async (caminho: string) => {
      const url = new URL(caminho, "http://x");
      if (url.pathname === "/execucoes") {
        if (url.searchParams.has("competencia")) throw new ErroBackend(503, "fora");
        return { itens: execucoes, total: cenario === "execucoes" ? 51 : execucoes.length };
      }
      if (url.pathname === "/fechamentos" && cenario !== "fechamentos") return { itens: [] };
      if (url.pathname === "/extratos" && cenario !== "extratos") {
        return { itens: arquivosDe(execucoes).map((id) => daLista(id)), total: execucoes.length * 2 };
      }
      if (url.pathname === `/conciliacoes/${recente.extrato_banco_id}`) {
        if (cenario === "linhas") return { itens: Array(1000).fill(casada), total: 10_001 };
        return { itens: [casada], total: 1 };
      }
      throw new ErroBackend(503, "fora");
    });
  }

  it("uma única conciliação completa e sem pendências continua pronta", async () => {
    ultimaSemPendencias("inteiro");
    const contexto = await carregarContextoDoAssistente();
    if (!contexto.ok || !contexto.dados) throw new Error("não leu");
    expect(responder("O que falta para fechar?", contexto.dados)?.texto).toContain("pronto para fechar");
    expect(await carregarAvisos()).toEqual({ ok: true, dados: [] });
  });

  it("a mais recente está resolvida, mas o sino e o assistente encontram as cinco pendências da outra", async () => {
    ultimaSemPendencias("outra");
    const contexto = await carregarContextoDoAssistente();
    if (!contexto.ok || !contexto.dados) throw new Error("não leu");
    expect(saudacao(contexto.dados)).toContain("5 pendências");
    for (const pergunta of ["O que falta para fechar?", "Resumo de setembro", "Pendências"]) {
      const resposta = responder(pergunta, contexto.dados)!;
      expect(resposta.texto).toContain("5 pendências");
      expect(resposta.texto).not.toMatch(/pronto para fechar|nenhuma pendência|nada ficou em aberto/i);
    }
    expect(await carregarAvisos()).toMatchObject({ ok: true, dados: [{ titulo: "5 pendências nas demais conciliações" }] });
    expect(pedidas("/conciliacoes/")).toHaveLength(2); // uma por ação
  });

  it.each([
    ["linhas", "apenas em parte"],
    ["extratos", "linhas não lidas"],
    ["fechamentos", "meses estão fechados"],
    ["execucoes", "todas as conciliações"],
    ["divergencia", "não coincidem"],
  ] as const)("leitura incompleta de %s não vira mês pronto ou zero avisos", async (cenario, explicacao) => {
    ultimaSemPendencias(cenario);
    const contexto = await carregarContextoDoAssistente();
    if (!contexto.ok || !contexto.dados) throw new Error("não leu");
    expect(saudacao(contexto.dados)).toContain(explicacao);
    expect(sugestoes(contexto.dados)).toEqual(["O que falta para fechar?"]);
    for (const pergunta of ["O que falta para fechar?", "Resumo do mês", "Pendências", "Tarifas", "Explique a maior divergência"]) {
      expect(responder(pergunta, contexto.dados)).toMatchObject({ texto: expect.stringContaining(explicacao), link: { href: "/fechamentos" } });
    }
    expect(await carregarAvisos()).toMatchObject({
      ok: true, dados: [{ titulo: "Leitura do mês incompleta", texto: expect.stringContaining(explicacao) }],
    });
  });

  it("sem conciliação não há aviso nem outra leitura; falha ao ler o mês é falha, não zero avisos", async () => {
    backend([], []);
    expect(await carregarAvisos()).toEqual({ ok: true, dados: [] });
    expect(await carregarContextoDoAssistente()).toEqual({ ok: true, dados: null });
    expect(chamarBackend).toHaveBeenCalledTimes(4);
    chamarBackend.mockReset().mockRejectedValue(new ErroBackend(500, "fora"));
    expect((await carregarAvisos()).ok).toBe(false);
  });
});

describe("explicarDivergencia", () => {
  const LINHA = "6f55ff77-7794-4079-8186-ba17414abbe6";

  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("na conta de demonstração não pede a IA: devolve o texto fixo do motor, que não gasta o limite diário (D5)", async () => {
    vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", "ana@x.com");
    chamarBackend.mockResolvedValue({ texto: "O valor difere em R$ 2,00.", detalhes: [{ rotulo: "Diferença", valor: "R$ 2,00" }] });

    expect(await explicarDivergencia(LINHA)).toEqual({
      ok: true,
      dados: { texto: "O valor difere em R$ 2,00.", geradaPorIa: false, indisponibilidade: "desabilitado", detalhes: [{ rotulo: "Diferença", valor: "R$ 2,00" }] },
    });
    expect(chamarBackend).toHaveBeenCalledTimes(1);
    expect(chamarBackend).toHaveBeenCalledWith(`/explicacoes/${LINHA}/detalhes`);
    vi.unstubAllEnvs();
  });

  it("recusa linha com id fora do formato sem chamar o backend (a explicação custa)", async () => {
    expect(await explicarDivergencia("qualquer")).toMatchObject({ ok: false, status: 404 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  function resposta(parcial: Record<string, unknown> = {}) {
    return {
      conciliacao_id: LINHA,
      status: "divergente_valor",
      explicacao: "Há lançamentos do outro lado na mesma data, mas nenhum com este valor.",
      gerada_por_ia: true,
      em_cache: false,
      indisponibilidade: null,
      ...parcial,
    };
  }

  it("pede a explicação da linha, com prazo para a IA responder", async () => {
    chamarBackend.mockResolvedValue(resposta());

    const resultado = await explicarDivergencia(LINHA);

    const [caminho, init] = chamarBackend.mock.calls[0] as [string, RequestInit & { corpo: unknown }];
    expect(caminho).toBe("/explicacoes");
    expect(init.method).toBe("POST");
    expect(init.corpo).toEqual({ conciliacao_id: LINHA });
    // o backend espera até 20 s pelo provedor; sem prazo do nosso lado, uma
    // resposta que nunca chega prenderia a tela no "Explicando…"
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(resultado).toEqual({
      ok: true,
      dados: {
        texto: "Há lançamentos do outro lado na mesma data, mas nenhum com este valor.",
        geradaPorIa: true,
        indisponibilidade: null,
        detalhes: [],
      },
    });
  });

  it("lê os detalhes do POST e ignora a linha malformada", async () => {
    chamarBackend.mockResolvedValue(
      resposta({ detalhes: [{ rotulo: "Banco", valor: "-R$ 79,61 em 01/10/2026" }, { rotulo: "sem valor" }, null] }),
    );

    expect(await explicarDivergencia(LINHA)).toMatchObject({
      ok: true,
      dados: { detalhes: [{ rotulo: "Banco", valor: "-R$ 79,61 em 01/10/2026" }] },
    });
  });

  it("diz por que o texto é o fixo do motor quando a IA não respondeu", async () => {
    chamarBackend.mockResolvedValue(resposta({ gerada_por_ia: false, indisponibilidade: "limite_diario" }));

    expect(await explicarDivergencia(LINHA)).toMatchObject({
      ok: true,
      dados: { geradaPorIa: false, indisponibilidade: "limite_diario" },
    });
  });

  it("avisa que a linha mudou quando a conciliação foi refeita", async () => {
    // o id da linha muda quando o par é conciliado de novo
    chamarBackend.mockRejectedValue(new ErroBackend(404, "Conciliação não encontrada."));

    expect(await explicarDivergencia(LINHA)).toEqual({
      ok: false,
      status: 404,
      erro: "Esta linha mudou: a conciliação foi refeita depois que a tela abriu.",
    });
  });

  it("não deixa a tela esperando para sempre", async () => {
    chamarBackend.mockRejectedValue(new DOMException("The operation was aborted due to timeout", "TimeoutError"));

    expect(await explicarDivergencia(LINHA)).toEqual({
      ok: false,
      status: 504,
      erro: "A explicação demorou mais que o normal. Tente de novo em instantes.",
    });
  });

  it("traduz a sessão vencida para a mensagem da tela", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(401, "Token expirado"));

    expect(await explicarDivergencia(LINHA)).toMatchObject({ ok: false, status: 401 });
  });

  it("no limite por minuto (#631, backend #319) pede para esperar um minuto, sem o texto do upload", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(429, "Rate limit exceeded"));

    const resultado = await explicarDivergencia(LINHA);

    expect(resultado).toEqual({ ok: false, status: 429, erro: "Muitas explicações em pouco tempo. Espere um minuto e tente de novo." });
    expect(resultado.ok ? "" : resultado.erro).not.toMatch(/envios/);
  });

  it.each([
    [42, "Muitas explicações em pouco tempo. Tente de novo em 42 segundos."],
    [1, "Muitas explicações em pouco tempo. Tente de novo em 1 segundo."],
    [60, "Muitas explicações em pouco tempo. Tente de novo em 1 minuto."],
    [61, "Muitas explicações em pouco tempo. Tente de novo em 2 minutos."],
    [120, "Muitas explicações em pouco tempo. Tente de novo em 2 minutos."],
  ])("no limite por minuto com Retry-After de %i s diz quanto esperar", async (segundos, texto) => {
    chamarBackend.mockRejectedValue(new ErroBackend(429, "Rate limit exceeded", [], {}, segundos));

    expect(await explicarDivergencia(LINHA)).toEqual({ ok: false, status: 429, erro: texto });
  });
});

describe("registrarDecisao", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("grava na rota de decisões do extrato do banco e devolve a decisão em vigor", async () => {
    const emVigor = {
      tipo: "justificada",
      texto: "Juros de dois dias de atraso.",
      autor: "Eduardo Sichelero",
      em: "2026-09-30T10:12:00-03:00",
      rodada: 2,
    };
    chamarBackend.mockResolvedValue(emVigor);

    const resultado = await registrarDecisao(BANCO_RECENTE, "lb-1", "justificada", "Juros de dois dias de atraso.");

    expect(chamarBackend).toHaveBeenCalledWith(`/conciliacoes/${BANCO_RECENTE}/decisoes`, {
      method: "POST",
      corpo: { chave: "lb-1", tipo: "justificada", texto: "Juros de dois dias de atraso." },
    });
    expect(resultado).toEqual({ ok: true, dados: emVigor });
  });

  it("aceita o valor do banco nas duas pontas: a do banco em chave e a do sistema em outra_chave (backend #217)", async () => {
    chamarBackend.mockResolvedValue({
      tipo: "valor_do_banco_aceito",
      texto: "Juros do boleto.",
      autor: "Ana",
      em: "2026-09-30T13:12:00Z",
      rodada: 1,
      situacao: "pendente",
      valor_aceito: "12640.00",
      lote_id: "l1",
      lote_tamanho: 2,
    });

    const resultado = await registrarDecisao(BANCO_RECENTE, "lb-1", "valor_do_banco_aceito", "  Juros do boleto.  ", "ls-9");

    expect(chamarBackend).toHaveBeenCalledWith(`/conciliacoes/${BANCO_RECENTE}/decisoes`, {
      method: "POST",
      corpo: { chave: "lb-1", tipo: "valor_do_banco_aceito", texto: "Juros do boleto.", outra_chave: "ls-9" },
    });
    expect(resultado).toEqual({
      ok: true,
      dados: expect.objectContaining({ tipo: "valor_do_banco_aceito", situacao: "pendente", valorAceito: 12640, loteId: "l1", loteTamanho: 2 }),
    });
  });

  it("sem par à vista manda só a ponta, sem observação vazia", async () => {
    chamarBackend.mockResolvedValue(null);
    await registrarDecisao(BANCO_RECENTE, "lb-1", "valor_do_banco_aceito", "   ");
    expect(chamarBackend).toHaveBeenCalledWith(`/conciliacoes/${BANCO_RECENTE}/decisoes`, {
      method: "POST",
      corpo: { chave: "lb-1", tipo: "valor_do_banco_aceito", texto: undefined },
    });
  });

  it("recusa a outra ponta fora do aceite, igual à primeira ou fora do formato, sem chamar o backend", async () => {
    for (const [tipo, outra] of [
      ["justificada", "ls-9"],
      ["valor_do_banco_aceito", "lb-1"],
      ["valor_do_banco_aceito", ""],
      ["valor_do_banco_aceito", "x".repeat(65)],
      ["valor_do_banco_aceito", ["ls-9"]],
    ] as const) {
      expect(await registrarDecisao(BANCO_RECENTE, "lb-1", tipo, undefined, outra as unknown as string)).toEqual({
        ok: false,
        status: 422,
        erro: "Ação inválida.",
      });
    }
    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "valor_do_banco_aceito", "x".repeat(1001))).toMatchObject({ ok: false, status: 422 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("o texto de qualquer decisão passa de 1.000 caracteres só na recusa, sem chamar o backend", async () => {
    for (const [tipo, nome] of [["justificada", "A justificativa"], ["justificativa_rejeitada", "O motivo"]] as const) {
      expect(await registrarDecisao(BANCO_RECENTE, "lb-1", tipo, "x".repeat(1001))).toEqual({
        ok: false,
        status: 422,
        erro: `${nome} pode ter até 1.000 caracteres.`,
      });
    }
    expect(chamarBackend).not.toHaveBeenCalled();
    chamarBackend.mockResolvedValue(null);
    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "justificada", "x".repeat(1000))).toMatchObject({ ok: true });
  });

  it("dá texto nosso ao 422 de validação do aceite e mantém o texto do backend quando ele explica", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(422, SEM_EXPLICACAO, ["outra_chave"]));
    const generico = await registrarDecisao(BANCO_RECENTE, "lb-1", "valor_do_banco_aceito", undefined, "ls-9");
    expect(generico).toMatchObject({ ok: false, status: 422 });
    expect(generico.ok ? "" : generico.erro).toMatch(/^Só dá para aceitar o valor do banco/);

    chamarBackend.mockRejectedValueOnce(new ErroBackend(409, "Este mês está fechado. Reabra o mês para mudar as decisões."));
    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "valor_do_banco_aceito")).toEqual({
      ok: false,
      status: 409,
      erro: "Este mês está fechado. Reabra o mês para mudar as decisões.",
    });

    chamarBackend.mockRejectedValueOnce(new ErroBackend(403, SEM_EXPLICACAO));
    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "valor_do_banco_desfeito")).toEqual({
      ok: false,
      status: 403,
      erro: "Seu papel não permite mudar esta decisão.",
    });
  });

  it("desfazer deixa a linha sem decisão", async () => {
    chamarBackend.mockResolvedValue(null);

    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "conferencia_desfeita")).toEqual({ ok: true, dados: null });
  });

  it("avisa que a linha mudou quando outra rodada entrou no meio", async () => {
    // a chave que a tela tem não existe mais na conciliação de agora
    chamarBackend.mockRejectedValue(new ErroBackend(404, "Linha não encontrada."));

    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "conferida")).toEqual({
      ok: false,
      status: 404,
      erro: "Esta linha mudou: a conciliação foi refeita depois que a tela abriu.",
    });
  });

  it("recusa um id que não é UUID, sem chamar o backend", async () => {
    expect(await registrarDecisao("../extratos", "lb-1", "conferida")).toEqual({
      ok: false,
      status: 404,
      erro: "Conciliação não encontrada.",
    });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("as regras da empresa", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  // GET e PUT /empresa/configuracoes (backend #85): só a tolerância em dias
  const CONFIGURACOES = {
    tolerancia_dias: 2,
    tolerancia_dias_maximo: 5,
    atualizado_por: "Maria Financeiro",
    atualizado_em: "2026-10-06T12:30:00.123456Z",
  };

  it("lê a tolerância que a próxima conciliação vai usar, o máximo e quem mudou por último", async () => {
    chamarBackend.mockResolvedValue(CONFIGURACOES);

    expect(await carregarRegras()).toEqual({
      ok: true,
      dados: {
        toleranciaDias: 2,
        toleranciaDiasMaximo: 5,
        atualizadoPor: "Maria Financeiro",
        atualizadoEm: "2026-10-06T12:30:00.123456Z",
      },
    });
    expect(chamarBackend).toHaveBeenCalledWith("/empresa/configuracoes");
  });

  it("devolve o 404 do backend que ainda não tem a rota, para a tela ficar como antes", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(404, "Not Found"));
    expect(await carregarRegras()).toMatchObject({ ok: false, status: 404 });
  });

  it("salva só a tolerância em dias, e devolve as regras como ficaram", async () => {
    chamarBackend.mockResolvedValue({ ...CONFIGURACOES, tolerancia_dias: 3 });

    const resultado = await salvarToleranciaDias(3);

    // tolerância de valor e semelhança dariam 422: o backend não as guarda
    expect(chamarBackend).toHaveBeenCalledWith("/empresa/configuracoes", { method: "PUT", corpo: { tolerancia_dias: 3 } });
    expect(resultado).toMatchObject({ ok: true, dados: { toleranciaDias: 3 } });
  });

  it("recusa um número que não é de dias inteiros sem chamar o backend", async () => {
    expect(await salvarToleranciaDias(2.5)).toMatchObject({ ok: false, status: 422 });
    expect(await salvarToleranciaDias(-1)).toMatchObject({ ok: false, status: 422 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("na conta de demonstração, não muda a regra da empresa que todo visitante divide", async () => {
    vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", "Ana@X.com");

    expect(await salvarToleranciaDias(3)).toEqual({
      ok: false,
      status: 403,
      erro: "A conta de demonstração não pode ser alterada.",
    });
    expect(chamarBackend).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("sem sessão, pede para entrar de novo em vez de assumir a demonstração", async () => {
    vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", "demo@ledgr.com.br");
    emailDaSessao.mockResolvedValueOnce(null);

    expect(await salvarToleranciaDias(3)).toMatchObject({ ok: false, status: 401 });
    expect(chamarBackend).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("devolve o 422 do backend para o valor acima do máximo", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(422, "Confira os campos.", ["tolerancia_dias"]));
    expect(await salvarToleranciaDias(9)).toMatchObject({ ok: false, status: 422 });
  });
});

describe("situacaoDoExtrato", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("pergunta ao backend pelo extrato", async () => {
    chamarBackend.mockResolvedValue({
      extrato_id: SISTEMA,
      status: "concluido",
      origem: "sistema",
      quantidade_lancamentos: 12,
      erros: [],
    });

    expect(await situacaoDoExtrato(SISTEMA)).toMatchObject({ ok: true, dados: { status: "concluido" } });
    expect(chamarBackend).toHaveBeenCalledWith(`/extratos/${SISTEMA}`);
  });

  it("a linha do arquivo reescrito volta com o número e o motivo do arquivo da pessoa", async () => {
    chamarBackend.mockResolvedValue({
      extrato_id: SISTEMA,
      status: "concluido_com_erros",
      origem: "sistema",
      quantidade_lancamentos: 12,
      erros: [
        { identificador: "3", motivo: "linha de saldo ou total, não é lançamento" },
        { identificador: "14", motivo: "Valor inválido no CSV: 'Linha 9: Linha sem histórico.'" },
      ],
    });

    expect(await situacaoDoExtrato(SISTEMA)).toMatchObject({
      dados: {
        erros: [
          { identificador: "3", motivo: "linha de saldo ou total, não é lançamento" },
          { identificador: "9", motivo: "Linha sem histórico." },
        ],
      },
    });
  });

  it("recusa um id que não é UUID, sem chamar o backend", async () => {
    const resultado = await situacaoDoExtrato("upload?x=1");

    expect(resultado).toEqual({ ok: false, status: 404, erro: "Extrato não encontrado." });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  // o prazo do lib/backend estourou: o servidor está lá, só não respondeu a tempo
  it("diz que o servidor demorou quando o prazo estoura", async () => {
    chamarBackend.mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError"));

    expect(await situacaoDoExtrato(SISTEMA)).toEqual({
      ok: false,
      status: 504,
      erro: "O servidor demorou para responder. Tente de novo em instantes.",
    });
  });
});

// o upload sobe o arquivo inteiro e a conciliação roda o motor: os dois passam dos 30 s do padrão
describe("prazo do upload e da conciliação", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
    chamarBackend.mockResolvedValue({ extrato_id: SISTEMA, status: "processando" });
  });

  function formulario(campos: Record<string, string | File>): FormData {
    const dados = new FormData();
    for (const [nome, valor] of Object.entries(campos)) dados.append(nome, valor);
    return dados;
  }

  it("o upload vai com prazo próprio", async () => {
    await enviarExtrato(formulario({ arquivo: new File(["x"], "extrato.ofx"), origem: "banco" }));

    const [, opcoes] = chamarBackend.mock.calls[0] as [string, { signal?: AbortSignal }];
    expect(opcoes.signal).toBeInstanceOf(AbortSignal);
  });

  it("o upload leva ao backend só o arquivo e a origem", async () => {
    await enviarExtrato(formulario({ arquivo: new File(["x"], "extrato.ofx"), origem: "sistema", extra: "1" }));

    const [, opcoes] = chamarBackend.mock.calls[0] as [string, { corpo: FormData }];
    expect([...opcoes.corpo.keys()]).toEqual(["arquivo", "origem"]);
    expect(opcoes.corpo.get("origem")).toBe("sistema");
  });

  it.each([
    ["sem arquivo", { origem: "banco" }],
    ["com origem desconhecida", { arquivo: new File(["x"], "a.csv"), origem: "outro" }],
  ])("recusa o upload %s sem chamar o backend", async (_, campos) => {
    expect(await enviarExtrato(formulario(campos))).toMatchObject({ ok: false, status: 422 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("recusa o extrato acima de 4 MB sem chamar o backend, como a tela (S2-04)", async () => {
    const arquivo = new File(["x"], "grande.ofx");
    Object.defineProperty(arquivo, "size", { value: 4.2 * 1024 * 1024 });
    expect(await enviarExtrato(formulario({ arquivo, origem: "banco" }))).toEqual({
      ok: false,
      status: 413,
      erro: 'O arquivo "grande.ofx" passa de 4 MB. Exporte um período menor.',
    });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("recusa conciliar ids fora do formato sem chamar o backend", async () => {
    expect(await conciliar(BANCO_RECENTE, "../execucoes")).toMatchObject({ ok: false, status: 404 });
    expect(await conciliar("nao-e-id", SISTEMA)).toMatchObject({ ok: false, status: 404 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, "Muitos envios seguidos. Espere um minuto e tente de novo."],
    [42, "Muitos envios seguidos. Tente de novo em 42 segundos."],
  ])("o 429 do upload fala de envios, com o tempo do Retry-After (%s)", async (segundos, texto) => {
    chamarBackend.mockRejectedValue(new ErroBackend(429, "Rate limit exceeded", [], {}, segundos));

    expect(await enviarExtrato(formulario({ arquivo: new File(["x"], "extrato.ofx"), origem: "banco" }))).toEqual({
      ok: false,
      status: 429,
      erro: texto,
    });
  });

  it("o 429 de uma leitura ou de uma decisão não fala de envios", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(429, "Rate limit exceeded", [], {}, 120));
    const erro = "Muitas tentativas seguidas. Tente de novo em 2 minutos.";

    expect(await situacaoDoExtrato(BANCO_RECENTE)).toEqual({ ok: false, status: 429, erro });
    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "conferida")).toEqual({ ok: false, status: 429, erro });
  });

  it("a conciliação vai com prazo próprio", async () => {
    await conciliar(BANCO_RECENTE, SISTEMA);

    const [, opcoes] = chamarBackend.mock.calls[0] as [string, { signal?: AbortSignal }];
    expect(opcoes.signal).toBeInstanceOf(AbortSignal);
  });
});

describe("carregarFechamentos", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  function arquivo(id: string, parcial: Partial<ItemExtratoAPI> = {}): ItemExtratoAPI {
    return {
      extrato_id: id,
      nome_arquivo: id + ".csv",
      origem: "sistema",
      formato: "csv",
      status: "concluido",
      quantidade_lancamentos: 2,
      linhas_nao_lidas: 0,
      periodo_inicio: null,
      periodo_fim: null,
      enviado_em: "2026-09-24T17:00:00Z",
      conciliado: true,
      ...parcial,
    };
  }

  function execucoesPaginadas(
    execucoes: ExecucaoAPI[],
    fechamentos: ReturnType<typeof fechamento>[] = [],
    extratos: ItemExtratoAPI[] | Error = [],
  ) {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho === "/fechamentos") return { itens: fechamentos };
      const [rota, query] = caminho.split("?");
      const busca = new URLSearchParams(query);
      const limit = Number(busca.get("limit"));
      const offset = Number(busca.get("offset"));
      if (rota === "/execucoes") return { total: execucoes.length, limit, offset, itens: execucoes.slice(offset, offset + limit) };
      if (rota === "/extratos") {
        if (extratos instanceof Error) throw extratos;
        return { total: extratos.length, limit, offset, itens: extratos.slice(offset, offset + limit) };
      }
      throw new Error("caminho inesperado: " + caminho);
    });
  }

  it("inclui o mês fechado cuja execução é a 51ª mais recente", async () => {
    const recentes = Array.from({ length: 50 }, (_, i) => execucao(`recente-${i}`, BANCO_RECENTE));
    const anterior = {
      ...execucao("fechada", BANCO_ANTERIOR),
      periodo_inicio: "2026-08-01",
      executada_em: "2026-08-31T12:00:00Z",
    };
    execucoesPaginadas([...recentes, anterior], [fechamento("2026-08")]);

    const resultado = await carregarFechamentos();

    expect(resultado).toMatchObject({
      ok: true,
      dados: {
        pares: [
          { execucao: { extratoBancoId: BANCO_RECENTE } },
          { execucao: { id: "fechada", periodoInicio: "2026-08-01" } },
        ],
        fechamentos: [{ competencia: "2026-08", estado: "fechado" }],
      },
    });
  });

  it("mantém a v2 vigente quando a v1 foi refeita e começou em outra página", async () => {
    const v1 = {
      ...execucao("v1", BANCO_RECENTE, false),
      extrato_sistema_id: SISTEMA_V1,
      executada_em: "2026-10-01T12:00:00Z",
    };
    const v2 = {
      ...execucao("v2", BANCO_RECENTE),
      extrato_sistema_id: SISTEMA_V2,
      executada_em: "2026-10-05T12:00:00Z",
    };
    const refeita = { ...v1, id: "v1-refeita", atual: true, executada_em: "2026-10-10T12:00:00Z" };
    const outras = Array.from({ length: 98 }, (_, i) => ({
      ...execucao(`outra-${i}`, BANCO_ANTERIOR, false),
      executada_em: "2026-10-03T12:00:00Z",
    }));
    execucoesPaginadas([refeita, v2, ...outras, v1]);

    const resultado = await carregarFechamentos();

    expect(resultado).toMatchObject({ ok: true, dados: { pares: [{ execucao: { id: "v2" } }] } });
    expect(chamarBackend).toHaveBeenCalledWith("/execucoes?limit=100&offset=100");
  });

  it("não trata execuções repetidas entre páginas como um histórico completo", async () => {
    const primeira = Array.from({ length: 100 }, (_, i) => execucao("e-" + i, BANCO_RECENTE));
    execucoesPaginadas([...primeira, primeira[99]]);
    expect(await carregarFechamentos()).toMatchObject({ ok: true, dados: { corte: { lidoAte: primeira[99].executada_em } } });
    expect(chamarBackend.mock.calls.filter(([url]) => url.startsWith("/execucoes?"))).toHaveLength(4);
  });

  it("carrega 300 pares em dez chamadas de lista, sem consultar detalhes", async () => {
    const idDoExtrato = (prefixo: string, i: number) => prefixo + "0000000-0000-4000-8000-" + String(i).padStart(12, "0");
    const execucoes = Array.from({ length: 300 }, (_, i) => ({
      ...execucao("e-" + i, idDoExtrato("b", i)),
      extrato_sistema_id: idDoExtrato("a", i),
    }));
    const extratos = execucoes.flatMap((item) => [
      arquivo(item.extrato_banco_id, { origem: "banco", linhas_nao_lidas: 1 }),
      arquivo(item.extrato_sistema_id),
    ]);
    execucoesPaginadas(execucoes, [], extratos);

    const resultado = await carregarFechamentos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.pares).toHaveLength(300);
    expect(resultado.dados).not.toHaveProperty("naoLidasIndisponivel");
    expect(chamarBackend).toHaveBeenCalledTimes(10);
    expect(chamarBackend.mock.calls.map(([caminho]) => caminho).sort()).toEqual([
      "/fechamentos",
      ...[0, 100, 200].map((offset) => "/execucoes?limit=100&offset=" + offset),
      ...[0, 100, 200, 300, 400, 500].map((offset) => "/extratos?limit=100&offset=" + offset),
    ].sort());
    expect(resultado.dados.pares[299].naoLidas).toEqual([{ nome: idDoExtrato("b", 299) + ".csv", linhas: 1 }]);
  });

  it("lê as linhas não lidas dos dois arquivos e os três estados de saldo na lista", async () => {
    execucoesPaginadas([
      execucao("com-saldo", BANCO_RECENTE),
      execucao("saldo-nulo", BANCO_ANTERIOR),
      execucao("saldo-ausente", "b-antigo"),
      execucao("extrato-ausente", "b-ausente"),
    ], [], [
      arquivo(BANCO_RECENTE, {
        origem: "banco", linhas_nao_lidas: 2, saldo_inicial: null, saldo_final: "-120.50", saldo_data: "2026-09-30",
      }),
      arquivo(BANCO_ANTERIOR, { origem: "banco", saldo_inicial: null, saldo_final: null, saldo_data: null }),
      arquivo("b-antigo", { origem: "banco" }),
      arquivo(SISTEMA, { linhas_nao_lidas: 1, saldo_final: "999.00", saldo_data: "2026-09-30" }),
    ]);

    const resultado = await carregarFechamentos();

    if (!resultado.ok) throw new Error(resultado.erro);
    const [comSaldo, nulo, antigo, ausente] = resultado.dados.pares;
    expect(comSaldo.naoLidas).toEqual([
      { nome: BANCO_RECENTE + ".csv", linhas: 2 },
      { nome: SISTEMA + ".csv", linhas: 1 },
    ]);
    expect(comSaldo.saldo).toEqual({ inicial: null, final: -120.5, data: "2026-09-30" });
    expect(nulo.saldo).toBeNull();
    expect(antigo).not.toHaveProperty("saldo");
    expect(ausente).not.toHaveProperty("saldo");
    expect(ausente.naoLidas).toEqual([{ nome: SISTEMA + ".csv", linhas: 1 }]);
  });

  it("mantém os pares sem linhas não lidas nem saldo quando a lista de extratos falha", async () => {
    execucoesPaginadas([execucao("e-1", BANCO_RECENTE)], [], new ErroBackend(503, "Indisponível"));

    const resultado = await carregarFechamentos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.pares).toHaveLength(1);
    expect(resultado.dados.pares[0].naoLidas).toEqual([]);
    expect(resultado.dados.pares[0]).not.toHaveProperty("saldo");
    expect(resultado.dados.naoLidasIndisponivel).toBe(true);
    expect(chamarBackend).toHaveBeenCalledWith("/extratos?limit=100&offset=0");
  });

  it.each([true, false])("só sinaliza extratos cortados se faltar um arquivo do par vigente (ausente: %s)", async (ausente) => {
    const primeiros = [arquivo(BANCO_RECENTE, { origem: "banco" })];
    if (!ausente) primeiros.push(arquivo(SISTEMA));
    const extratos = [
      ...primeiros,
      ...Array.from({ length: 1000 - primeiros.length }, (_, i) => arquivo("outro-" + i)),
      arquivo(ausente ? SISTEMA : "mais-antigo"),
    ];
    execucoesPaginadas([execucao("e-1", BANCO_RECENTE)], [], extratos);

    const resultado = await carregarFechamentos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.naoLidasIndisponivel).toBe(ausente ? true : undefined);
    expect(chamarBackend).not.toHaveBeenCalledWith("/extratos?limit=100&offset=1000");
  });

  it("traz os fechamentos da empresa, os ativos e os reabertos, como o backend os ordena", async () => {
    backendComRodadas(duasRodadas(), [
      fechamento("2026-09", { ressalva: "Tarifa em análise com o banco." }),
      fechamento("2026-08", {
        id: "f-ago-2",
        estado: "reaberto",
        reaberto_por: "Ana",
        reaberto_em: "2026-10-07T10:00:00Z",
      }),
    ]);

    const resultado = await carregarFechamentos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(chamarBackend).toHaveBeenCalledWith("/fechamentos");
    expect(resultado.dados.fechamentos).toEqual([
      {
        competencia: "2026-09",
        estado: "fechado",
        ressalva: "Tarifa em análise com o banco.",
        fechadoPor: "Maria Financeiro",
        fechadoEm: "2026-10-06T15:20:00.123456Z",
        reabertoPor: null,
        reabertoEm: null,
      },
      {
        competencia: "2026-08",
        estado: "reaberto",
        ressalva: null,
        fechadoPor: "Maria Financeiro",
        fechadoEm: "2026-10-06T15:20:00.123456Z",
        reabertoPor: "Ana",
        reabertoEm: "2026-10-07T10:00:00Z",
      },
    ]);
  });

  it("segue sem saber dos fechamentos quando a rota deles falha", async () => {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho === "/fechamentos") throw new ErroBackend(404, "Not Found");
      if (caminho.startsWith("/execucoes")) return { total: 1, limit: 50, offset: 0, itens: [execucao("e-1", BANCO_RECENTE)] };
      return { itens: [], total: 0, limit: 100, offset: 0 };
    });

    const resultado = await carregarFechamentos();

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.pares).toHaveLength(1);
    expect(resultado.dados.fechamentos).toBeNull();
  });

  it("conta um par por extrato do banco: a versão nova do sistema substitui a antiga", async () => {
    backendComRodadas();

    const resultado = await carregarFechamentos();
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.pares.map((par) => par.execucao.extratoSistemaId)).toEqual([SISTEMA_V2]);
  });

  it("devolve a falha quando nem a lista de execuções vem", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(401, "Token inválido."));

    expect(await carregarFechamentos()).toMatchObject({ ok: false, status: 401 });
  });
});

describe("fecharMes", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("fecha a competência e devolve o fechamento", async () => {
    chamarBackend.mockResolvedValue(fechamento("2026-09"));

    const resultado = await fecharMes("2026-09");

    expect(chamarBackend).toHaveBeenCalledWith("/fechamentos", { method: "POST", corpo: { competencia: "2026-09" } });
    expect(resultado).toMatchObject({ ok: true, dados: { competencia: "2026-09", estado: "fechado", fechadoPor: "Maria Financeiro" } });
  });

  it("manda a ressalva, sem os espaços das pontas, quando há uma", async () => {
    chamarBackend.mockResolvedValue(fechamento("2026-09", { ressalva: "Tarifa em análise." }));

    await fecharMes("2026-09", "  Tarifa em análise.  ");

    expect(chamarBackend).toHaveBeenCalledWith("/fechamentos", {
      method: "POST",
      corpo: { competencia: "2026-09", ressalva: "Tarifa em análise." },
    });
  });

  it("mostra o 409 do valor do banco aceito aguardando aprovação com o texto do backend (backend #217)", async () => {
    const texto = "Há 2 valores do banco aceitos aguardando aprovação nesta competência. Aprove ou rejeite antes de fechar.";
    chamarBackend.mockRejectedValueOnce(new ErroBackend(409, texto));
    expect(await fecharMes("2026-09")).toEqual({ ok: false, status: 409, erro: texto });
  });

  it("um 409 sem texto não diz 'aguardando aprovação': a mesa ainda oferece a ressalva", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(409, SEM_EXPLICACAO));
    const resultado = await fecharMes("2026-09");
    expect(resultado).toMatchObject({ ok: false, status: 409 });
    expect(resultado.ok ? "" : resultado.erro).not.toMatch(/aguardando aprovação/);
  });

  it("devolve o que falta, no texto do backend, quando há pendência sem ressalva", async () => {
    const falta =
      "Há 2 divergências sem justificativa nesta competência. Justifique, corrija ou feche com ressalva.";
    chamarBackend.mockRejectedValue(new ErroBackend(409, falta));

    expect(await fecharMes("2026-09")).toEqual({ ok: false, status: 409, erro: falta });
  });

  it("recusa uma competência fora do formato sem chamar o backend", async () => {
    expect(await fecharMes("2026-13")).toMatchObject({ ok: false, status: 422 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("reabrirMes", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("reabre a competência pelo DELETE, e o fechamento volta como reaberto", async () => {
    chamarBackend.mockResolvedValue(fechamento("2026-09", { estado: "reaberto", reaberto_por: "Ana" }));

    const resultado = await reabrirMes("2026-09");

    expect(chamarBackend).toHaveBeenCalledWith("/fechamentos/2026-09", { method: "DELETE" });
    expect(resultado).toMatchObject({ ok: true, dados: { estado: "reaberto", reabertoPor: "Ana" } });
  });

  it("recusa uma competência que não é AAAA-MM sem chamar o backend, porque ela vai no caminho", async () => {
    expect(await reabrirMes("../extratos")).toMatchObject({ ok: false, status: 422 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("carregarConciliacaoEmRodadas", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  const caminhoDasLinhas = (sistema?: string) =>
    `/conciliacoes/${BANCO_RECENTE}?limit=1000&offset=0${sistema ? `&extrato_sistema_id=${sistema}` : ""}`;

  it("pede as rodadas só deste extrato do banco, numa chamada", async () => {
    // outro extrato do banco no meio: o filtro do backend o deixa de fora
    backendComRodadas([...duasRodadas(), execucao("e-outro", BANCO_ANTERIOR)]);

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE);
    if (!resultado.ok) throw new Error(resultado.erro);
    const pedidas = chamarBackend.mock.calls
      .map(([caminho]) => caminho as string)
      .filter((caminho) => caminho.startsWith("/execucoes"));
    expect(pedidas).toEqual([`/execucoes?extrato_banco_id=${BANCO_RECENTE}&limit=100&offset=0`]);
    expect(resultado.dados.rodadas.map((rodada) => rodada.extratoSistemaId)).toEqual([SISTEMA_V1, SISTEMA_V2]);
  });

  it("vira a página quando o extrato tem mais rodadas que cabem numa", async () => {
    const [v2, v1] = duasRodadas();
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/execucoes")) {
        const offset = Number(new URLSearchParams(caminho.split("?")[1]).get("offset"));
        return { total: 101, limit: 100, offset, itens: offset === 0 ? [v2] : [v1] };
      }
      return { extrato_id: BANCO_RECENTE, total: 1, limit: 1000, offset: 0, itens: [itemConciliacao] };
    });

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE);
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(chamarBackend).toHaveBeenCalledWith(`/execucoes?extrato_banco_id=${BANCO_RECENTE}&limit=100&offset=100`);
    expect(resultado.dados.rodadas).toHaveLength(2);
  });

  it("sem o sistema na URL, abre a rodada mais recente", async () => {
    backendComRodadas();

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE);
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(chamarBackend).toHaveBeenCalledWith(caminhoDasLinhas(SISTEMA_V2));
    expect(resultado.dados.rodada).toEqual({
      numero: 2,
      total: 2,
      extratoSistemaId: SISTEMA_V2,
      arquivoSistema: "e-v2-sistema.csv",
      executadaEm: "2026-09-24T17:02:11Z",
      // o mês da conciliação, o mesmo de Fechamentos
      periodoInicio: "2026-09-01",
    });
    expect(resultado.dados.conciliacao.extratoSistemaId).toBe(SISTEMA_V2);
    // a rodada vai junto da conciliação: é por ela que uma conferência antiga perde o valor
    expect(resultado.dados.conciliacao.rodada).toBe(2);
  });

  it("traz todas as rodadas do extrato, da primeira à mais recente, para a linha das rodadas", async () => {
    backendComRodadas();

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE, SISTEMA_V1);
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.rodadas).toEqual([
      {
        numero: 1,
        total: 2,
        extratoSistemaId: SISTEMA_V1,
        arquivoSistema: "e-v1-sistema.csv",
        executadaEm: "2026-09-23T12:00:00Z",
        periodoInicio: "2026-09-01",
      },
      {
        numero: 2,
        total: 2,
        extratoSistemaId: SISTEMA_V2,
        arquivoSistema: "e-v2-sistema.csv",
        executadaEm: "2026-09-24T17:02:11Z",
        periodoInicio: "2026-09-01",
      },
    ]);
  });

  it("com o sistema de uma rodada antiga, abre aquela, sem comparação", async () => {
    backendComRodadas();

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE, SISTEMA_V1);
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(chamarBackend).toHaveBeenCalledWith(caminhoDasLinhas(SISTEMA_V1));
    expect(resultado.dados.rodada?.numero).toBe(1);
    expect(resultado.dados.mudancas).toBeNull();
  });

  it("compara com a rodada anterior", async () => {
    const execucoes = duasRodadas();
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/execucoes")) return { total: 2, limit: 50, offset: 0, itens: execucoes };
      // na v1 a transferência não tinha par; a v2 do sistema trouxe o lançamento
      const bateu = caminho.endsWith(SISTEMA_V2);
      const itens = [bateu ? { ...itemConciliacao, status: "match_exato" } : itemConciliacao];
      return { extrato_id: BANCO_RECENTE, total: 1, limit: 1000, offset: 0, itens };
    });

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE);
    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.mudancas).toEqual({ passaramABater: 1, continuamDivergindo: 0, novas: 0 });
  });

  it("sem execução do extrato, abre como antes, sem rodada", async () => {
    // o backend não tem execução deste extrato do banco
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/execucoes")) {
        return { total: 0, limit: 100, offset: 0, itens: [] };
      }
      return { extrato_id: BANCO_RECENTE, total: 1, limit: 1000, offset: 0, itens: [itemConciliacao] };
    });

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE);
    expect(resultado).toMatchObject({ ok: true, dados: { rodada: null, rodadas: [], mudancas: null } });
    expect(chamarBackend).toHaveBeenCalledWith(caminhoDasLinhas());
  });

  it("com a lista de rodadas fora do ar, falha em vez de somar as rodadas e supor o mês aberto", async () => {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/execucoes")) throw new ErroBackend(503, "Serviço fora do ar.");
      return { extrato_id: BANCO_RECENTE, total: 1, limit: 1000, offset: 0, itens: [itemConciliacao] };
    });

    expect(await carregarConciliacaoEmRodadas(BANCO_RECENTE)).toMatchObject({ ok: false, status: 503 });
    expect(await carregarConciliacaoEmRodadas(BANCO_RECENTE, SISTEMA_V1)).toMatchObject({ ok: false, status: 503 });
  });

  it("diz se o mês da conciliação, o do extrato do banco, está fechado", async () => {
    backendComRodadas(duasRodadas(), [fechamento("2026-09")]);

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE);

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(chamarBackend).toHaveBeenCalledWith("/fechamentos?competencia=2026-09");
    expect(resultado.dados.fechamento).toMatchObject({ competencia: "2026-09", estado: "fechado" });
  });

  it("não trava o mês que foi reaberto depois de fechado", async () => {
    // do fechamento mais recente para o mais antigo, como o backend
    backendComRodadas(duasRodadas(), [
      fechamento("2026-09", { id: "f-2", estado: "reaberto", reaberto_por: "Ana", reaberto_em: "2026-10-07T10:00:00Z" }),
    ]);

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE);

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.fechamento).toBeNull();
  });

  it("abre a conciliação mesmo quando não dá para saber do fechamento", async () => {
    const execucoes = duasRodadas();
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/fechamentos")) throw new ErroBackend(500, SEM_EXPLICACAO);
      if (caminho.startsWith("/execucoes")) return { total: 2, limit: 100, offset: 0, itens: execucoes };
      return { extrato_id: BANCO_RECENTE, total: 1, limit: 1000, offset: 0, itens: [itemConciliacao] };
    });

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE);

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.fechamento).toBeNull();
    expect(resultado.dados.fechamentoIndisponivel).toBe(true);
  });

  it("marca o fechamento disponível quando /fechamentos responde uma lista vazia", async () => {
    backendComRodadas(duasRodadas(), []);

    const resultado = await carregarConciliacaoEmRodadas(BANCO_RECENTE);

    if (!resultado.ok) throw new Error(resultado.erro);
    expect(resultado.dados.fechamento).toBeNull();
    expect(resultado.dados.fechamentoIndisponivel).toBe(false);
  });

  it("recusa um id que não é de extrato sem chamar o backend", async () => {
    expect(await carregarConciliacaoEmRodadas("../etc")).toMatchObject({ ok: false, status: 404 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("carregarRelatorioDoFechamento", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  const EU = { razao_social: "Telha Certa Ltda", cnpj: "12345678000195" };
  const RESUMO = {
    pares: [
      {
        extrato_banco_id: BANCO_RECENTE,
        extrato_sistema_id: SISTEMA,
        execucao_id: "e-2",
        rodada: 2,
        nome_arquivo_banco: "extrato-092026.ofx",
        nome_arquivo_sistema: "razao-092026.csv",
      },
    ],
    contagens: { total: 2, match_exato: 1, match_tolerancia: 0, divergente_valor: 1 },
    justificadas: 1,
    pendentes: 0,
    linhas_nao_lidas: 0,
    valor_em_aberto: "36.00",
  };

  function backend(fechamentos: unknown[]) {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho === "/fechamentos?competencia=2026-09") return { itens: fechamentos };
      if (caminho === "/me") return EU;
      if (caminho.startsWith(`/conciliacoes/${BANCO_RECENTE}?`)) {
        return { extrato_id: BANCO_RECENTE, total: 0, limit: 500, offset: 0, itens: [] };
      }
      throw new Error(`caminho inesperado: ${caminho}`);
    });
  }

  it("lê o fechamento da competência, com o resumo congelado, a empresa e a conciliação de cada par", async () => {
    backend([fechamento("2026-09", { resumo: RESUMO })]);

    const resultado = await carregarRelatorioDoFechamento("2026-09");

    expect(resultado).toMatchObject({
      ok: true,
      dados: {
        fechamento: { competencia: "2026-09", estado: "fechado" },
        resumo: { valorEmAberto: 36, pares: [{ extratoBancoId: BANCO_RECENTE, arquivoBanco: "extrato-092026.ofx" }] },
        empresa: { razaoSocial: "Telha Certa Ltda", cnpj: "12345678000195" },
        conciliacoes: [{ truncada: false }],
      },
    });
    // a conciliação do par, e só dele: o mesmo extrato do banco pode ter tido outro sistema
    expect(chamarBackend.mock.calls.map(([caminho]) => caminho)).toContainEqual(
      expect.stringMatching(new RegExp(`^/conciliacoes/${BANCO_RECENTE}\\?.*extrato_sistema_id=${SISTEMA}`)),
    );
  });

  it("timbra com a empresa da URL, não com o escritório da raiz do /me", async () => {
    rotas.empresa = "c1a2b3c4-0000-4000-8000-000000000001";
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho === "/fechamentos?competencia=2026-09") return { itens: [fechamento("2026-09", { resumo: RESUMO })] };
      if (caminho === "/me") {
        return {
          ...EU,
          empresas: [
            { id: "c1a2b3c4-0000-4000-8000-000000000002", razao_social: "Outra Cliente", cnpj: "11111111000111" },
            { id: rotas.empresa, razao_social: "Padaria Pão Quente", cnpj: "22222222000122" },
          ],
        };
      }
      return { extrato_id: BANCO_RECENTE, total: 0, limit: 500, offset: 0, itens: [] };
    });

    const resultado = await carregarRelatorioDoFechamento("2026-09");

    rotas.empresa = null;
    expect(resultado).toMatchObject({ ok: true, dados: { empresa: { razaoSocial: "Padaria Pão Quente", cnpj: "22222222000122" } } });
  });

  it("mês reaberto não tem relatório: o último registro é o que vale", async () => {
    backend([fechamento("2026-09", { estado: "reaberto", resumo: RESUMO }), fechamento("2026-09", { resumo: RESUMO })]);

    expect(await carregarRelatorioDoFechamento("2026-09")).toEqual({ ok: true, dados: { fechamento: null } });
  });

  it("mês nunca fechado também não", async () => {
    backend([]);

    expect(await carregarRelatorioDoFechamento("2026-09")).toEqual({ ok: true, dados: { fechamento: null } });
  });

  it("ignora registro de outra competência, se o backend mandar", async () => {
    backend([fechamento("2026-08", { resumo: RESUMO })]);

    expect(await carregarRelatorioDoFechamento("2026-09")).toEqual({ ok: true, dados: { fechamento: null } });
  });

  it("recusa competência fora do formato sem chamar o backend", async () => {
    expect(await carregarRelatorioDoFechamento("2026-13")).toMatchObject({ ok: false, status: 404 });
    expect(await carregarRelatorioDoFechamento("../me")).toMatchObject({ ok: false, status: 404 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("par que falhou fica null; a empresa que falhou fica vazia; o relatório sai assim mesmo", async () => {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho.startsWith("/fechamentos")) return { itens: [fechamento("2026-09", { resumo: RESUMO })] };
      throw new ErroBackend(502, "Bad Gateway");
    });

    expect(await carregarRelatorioDoFechamento("2026-09")).toMatchObject({
      ok: true,
      dados: { empresa: { razaoSocial: "", cnpj: "" }, conciliacoes: [null] },
    });
  });

  it("sessão vencida vira 401, para a página mandar ao login", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(401, "Not authenticated"));

    expect(await carregarRelatorioDoFechamento("2026-09")).toMatchObject({ ok: false, status: 401 });
  });
});

describe("carregarRoteiro", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  function backendDoRoteiro({
    atualizadoEm = null as string | null,
    extratos = [] as { origem: "banco" | "sistema" }[],
    execucoes = [] as ExecucaoAPI[],
    fechamentos = [] as unknown[],
  } = {}) {
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho === "/empresa/configuracoes") {
        return { tolerancia_dias: 2, tolerancia_dias_maximo: 5, atualizado_por: atualizadoEm && "Ana", atualizado_em: atualizadoEm };
      }
      if (caminho.startsWith("/extratos?")) return { total: extratos.length, limit: 100, offset: 0, itens: extratos };
      if (caminho.startsWith("/execucoes")) return { total: execucoes.length, limit: 50, offset: 0, itens: execucoes };
      if (caminho.startsWith("/fechamentos")) return { itens: fechamentos };
      throw new Error(`caminho inesperado: ${caminho}`);
    });
  }

  it("conta nova: nada feito", async () => {
    backendDoRoteiro();
    expect(await carregarRoteiro()).toEqual({
      toleranciaRevisada: false,
      regras: { toleranciaDias: 2, toleranciaDiasMaximo: 5, atualizadoPor: null, atualizadoEm: null },
      temExtratoDoBanco: false,
      conciliou: false,
      resolveuAlguma: false,
      fechouAlgum: false,
      conciliacaoComPendencia: null,
    });
  });

  it("marca a tolerância salva, o extrato do banco, a conciliação com pendência e o mês fechado", async () => {
    backendDoRoteiro({
      atualizadoEm: "2026-10-06T12:30:00Z",
      extratos: [{ origem: "sistema" }, { origem: "banco" }],
      execucoes: [execucao("e1", BANCO_RECENTE)],
      fechamentos: [fechamento("2026-09")],
    });
    const dados = await carregarRoteiro();
    expect(dados).toMatchObject({ toleranciaRevisada: true, temExtratoDoBanco: true, conciliou: true, fechouAlgum: true });
    // a execução de teste tem uma linha sem correspondência: ainda pede decisão
    expect(dados?.resolveuAlguma).toBe(false);
    expect(dados?.conciliacaoComPendencia).toBe(`/conciliacoes/${BANCO_RECENTE}`);
  });

  it("uma conciliação sem nada pedindo decisão conta como resolvida", async () => {
    const tudoBateu = execucao("e1", BANCO_RECENTE);
    tudoBateu.contagens = { ...tudoBateu.contagens, match_exato: 2, sem_correspondencia: 0 };
    backendDoRoteiro({ execucoes: [tudoBateu] });
    const dados = await carregarRoteiro();
    expect(dados?.resolveuAlguma).toBe(true);
    expect(dados?.conciliacaoComPendencia).toBeNull();
  });

  it("um mês reaberto não conta como fechado", async () => {
    backendDoRoteiro({ fechamentos: [fechamento("2026-09", { estado: "reaberto" })] });
    expect((await carregarRoteiro())?.fechouAlgum).toBe(false);
  });

  it("se alguma leitura falha, não arrisca: devolve null", async () => {
    backendDoRoteiro();
    const normal = chamarBackend.getMockImplementation()!;
    chamarBackend.mockImplementation(async (caminho: string) => {
      if (caminho === "/empresa/configuracoes") throw new ErroBackend(500, "erro");
      return normal(caminho);
    });
    expect(await carregarRoteiro()).toBeNull();
  });
});

describe("fechar e reabrir o mês são do admin e do gestor; todos justificam (#168, #133)", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
    conta.papel = "analista";
  });
  afterEach(() => {
    conta.papel = "admin";
  });

  it("o analista não fecha nem reabre, e o backend nem é chamado", async () => {
    expect(await fecharMes("2026-09", "Em análise.")).toEqual({ ok: false, status: 403, erro: SO_O_GESTOR_FECHA });
    expect(await reabrirMes("2026-09")).toEqual({ ok: false, status: 403, erro: SO_O_GESTOR_FECHA });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("o gestor fecha e reabre o mês", async () => {
    conta.papel = "gestor";
    chamarBackend.mockRejectedValue(new ErroBackend(409, "Conflict"));

    // chegou ao backend: a recusa é dele, e não do front
    expect(await fecharMes("2026-09")).toMatchObject({ ok: false, status: 409 });
    expect(await reabrirMes("2026-09")).toMatchObject({ ok: false, status: 409 });
    expect(chamarBackend).toHaveBeenCalledTimes(2);
  });

  it("o analista confere, justifica e desfaz a justificativa", async () => {
    chamarBackend.mockResolvedValue({ tipo: "justificada", autor: "Bia", em: "2026-10-20T10:00:00Z", texto: "Juros." });

    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "justificada", "Juros.")).toMatchObject({ ok: true });
    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "justificativa_desfeita")).toMatchObject({ ok: true });
    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "conferida")).toMatchObject({ ok: true });
    expect(chamarBackend).toHaveBeenCalledTimes(3);
  });

  it("o 403 do backend ao fechar chega com o texto da tela", async () => {
    conta.papel = "admin";
    chamarBackend.mockRejectedValue(new ErroBackend(403, "Forbidden"));
    expect(await fecharMes("2026-09")).toEqual({ ok: false, status: 403, erro: SO_O_GESTOR_FECHA });
  });

  it("o da conta inativa (backend #156) chega com o texto do backend: não é falta de papel", async () => {
    conta.papel = "admin";
    chamarBackend.mockRejectedValue(new ErroBackend(403, "Esta conta está inativa.", [], {}, undefined, [], "conta_inativa"));
    expect(await fecharMes("2026-09")).toEqual({ ok: false, status: 403, erro: "Esta conta está inativa." });
  });
});

describe("aprovar e rejeitar justificativas (backend #132)", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
    conta.papel = "gestor";
  });
  afterEach(() => {
    conta.papel = "admin";
  });

  it("argumentos fora do formato (ação chamada à mão) respondem 422 antes de tudo, e um tipo em lista não pula a recusa do analista (S1-04)", async () => {
    conta.papel = "analista";
    const errados: [unknown, unknown, unknown][] = [
      ["lb-1", ["justificativa_aprovada"], undefined],
      ["lb-1", "tipo_inventado", undefined],
      [{ chave: "lb-1" }, "conferida", undefined],
      ["lb-1", "justificada", { texto: "x" }],
    ];
    for (const [chave, tipo, texto] of errados) {
      const resposta = await registrarDecisao(BANCO_RECENTE, chave as string, tipo as "conferida", texto as string);
      expect(resposta).toMatchObject({ ok: false, status: 422 });
    }
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("aprova uma justificativa e devolve a decisão com quem aprovou", async () => {
    chamarBackend.mockResolvedValue({
      tipo: "justificada",
      texto: "Juros.",
      autor: "Bia",
      em: "2026-10-20T10:00:00Z",
      rodada: 1,
      situacao: "aprovada",
      aprovada_por: "Gil",
      aprovada_em: "2026-10-21T09:00:00Z",
    });

    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "justificativa_aprovada")).toEqual({
      ok: true,
      dados: {
        tipo: "justificada",
        texto: "Juros.",
        autor: "Bia",
        em: "2026-10-20T10:00:00Z",
        rodada: 1,
        situacao: "aprovada",
        aprovadaPor: "Gil",
        aprovadaEm: "2026-10-21T09:00:00Z",
      },
    });
    expect(chamarBackend).toHaveBeenCalledWith(`/conciliacoes/${BANCO_RECENTE}/decisoes`, {
      method: "POST",
      corpo: { chave: "lb-1", tipo: "justificativa_aprovada", texto: undefined },
    });
  });

  it("rejeitar manda o motivo e devolve null: a linha volta a divergente", async () => {
    chamarBackend.mockResolvedValue(null);

    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "justificativa_rejeitada", "Falta o comprovante.")).toEqual({
      ok: true,
      dados: null,
    });
    expect(chamarBackend).toHaveBeenCalledWith(`/conciliacoes/${BANCO_RECENTE}/decisoes`, {
      method: "POST",
      corpo: { chave: "lb-1", tipo: "justificativa_rejeitada", texto: "Falta o comprovante." },
    });
  });

  it("o analista não aprova nem rejeita, e o backend nem é chamado", async () => {
    conta.papel = "analista";

    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "justificativa_aprovada")).toEqual({
      ok: false,
      status: 403,
      erro: SO_O_GESTOR_APROVA,
    });
    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "justificativa_rejeitada")).toMatchObject({ status: 403 });
    expect(await aprovarPendentes("2026-09")).toEqual({ ok: false, status: 403, erro: SO_O_GESTOR_APROVA });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("desfazer a aprovação vai sem texto e devolve a justificativa de novo aguardando (backend #164)", async () => {
    chamarBackend.mockResolvedValue({ tipo: "justificada", texto: "Juros.", autor: "Bia", em: "2026-10-20T10:00:00Z", rodada: 1, situacao: "pendente" });

    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "aprovacao_desfeita")).toMatchObject({
      ok: true,
      dados: { situacao: "pendente" },
    });
    expect(chamarBackend).toHaveBeenCalledWith(`/conciliacoes/${BANCO_RECENTE}/decisoes`, {
      method: "POST",
      corpo: { chave: "lb-1", tipo: "aprovacao_desfeita", texto: undefined },
    });
  });

  it("desfazer a aprovação: o analista para antes do backend, e o 403 de quem não aprovou tem o texto dele", async () => {
    conta.papel = "analista";
    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "aprovacao_desfeita")).toEqual({
      ok: false,
      status: 403,
      erro: SO_O_GESTOR_APROVA,
    });
    expect(chamarBackend).not.toHaveBeenCalled();

    conta.papel = "gestor";
    chamarBackend.mockRejectedValue(new ErroBackend(403, "Só quem aprovou pode desfazer a aprovação."));
    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "aprovacao_desfeita")).toEqual({
      ok: false,
      status: 403,
      erro: SO_QUEM_APROVOU,
    });
  });

  it("o 403 do backend ao aprovar chega com o texto da tela", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(403, "Forbidden"));

    expect(await registrarDecisao(BANCO_RECENTE, "lb-1", "justificativa_aprovada")).toEqual({
      ok: false,
      status: 403,
      erro: SO_O_GESTOR_APROVA,
    });
  });

  it("aprovar as pendentes do mês manda a competência ao lote e devolve as contagens", async () => {
    chamarBackend.mockResolvedValue({ processadas: 3, ignoradas: 1 });

    expect(await aprovarPendentes("2026-09")).toEqual({ ok: true, dados: { processadas: 3, ignoradas: 1 } });
    expect(chamarBackend).toHaveBeenCalledWith("/justificativas/lote", {
      method: "POST",
      corpo: { acao: "aprovar", competencia: "2026-09" },
    });
  });

  it("não manda ao backend uma competência fora do formato AAAA-MM", async () => {
    expect(await aprovarPendentes("../fechamentos")).toMatchObject({ ok: false, status: 422 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("mês fechado (409) chega com o texto do backend", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(409, "O mês 2026-09 está fechado."));

    expect(await aprovarPendentes("2026-09")).toMatchObject({ ok: false, status: 409, erro: "O mês 2026-09 está fechado." });
  });

  it("rejeitar as pendentes do mês manda o motivo aparado; sem motivo, nenhum", async () => {
    chamarBackend.mockResolvedValue({ processadas: 2, ignoradas: 0 });

    expect(await rejeitarPendentes("2026-09", "  Falta o comprovante.  ")).toEqual({ ok: true, dados: { processadas: 2, ignoradas: 0 } });
    expect(chamarBackend).toHaveBeenLastCalledWith("/justificativas/lote", {
      method: "POST",
      corpo: { acao: "rejeitar", competencia: "2026-09", motivo: "Falta o comprovante." },
    });

    await rejeitarPendentes("2026-09", "   ");
    expect(chamarBackend).toHaveBeenLastCalledWith("/justificativas/lote", {
      method: "POST",
      corpo: { acao: "rejeitar", competencia: "2026-09", motivo: undefined },
    });
  });

  it("decidir as linhas marcadas manda os itens do extrato do banco", async () => {
    chamarBackend.mockResolvedValue({ processadas: 1, ignoradas: 1 });

    expect(await decidirLinhas(BANCO_RECENTE, ["lb-1", "lb-2"], "aprovar")).toEqual({ ok: true, dados: { processadas: 1, ignoradas: 1 } });
    expect(chamarBackend).toHaveBeenLastCalledWith("/justificativas/lote", {
      method: "POST",
      corpo: {
        acao: "aprovar",
        motivo: undefined,
        itens: [
          { extrato_banco_id: BANCO_RECENTE, chave: "lb-1" },
          { extrato_banco_id: BANCO_RECENTE, chave: "lb-2" },
        ],
      },
    });

    await decidirLinhas(BANCO_RECENTE, ["lb-1"], "rejeitar", "Valor errado.");
    expect(chamarBackend).toHaveBeenLastCalledWith("/justificativas/lote", {
      method: "POST",
      corpo: { acao: "rejeitar", motivo: "Valor errado.", itens: [{ extrato_banco_id: BANCO_RECENTE, chave: "lb-1" }] },
    });
  });

  it("não manda ao backend lote vazio, grande demais, de id inválido, de ação desconhecida ou motivo longo", async () => {
    expect(await decidirLinhas(BANCO_RECENTE, [], "aprovar")).toMatchObject({ status: 422 });
    expect(await decidirLinhas(BANCO_RECENTE, Array.from({ length: 501 }, (_, i) => `c${i}`), "aprovar")).toMatchObject({ status: 422 });
    expect(await decidirLinhas("../fechamentos", ["lb-1"], "aprovar")).toMatchObject({ status: 404 });
    expect(await decidirLinhas(BANCO_RECENTE, ["lb-1"], "apagar" as "aprovar")).toMatchObject({ status: 422 });
    expect(await rejeitarPendentes("2026-09", "x".repeat(1001))).toMatchObject({ status: 422 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("o analista não decide em lote, e o backend nem é chamado", async () => {
    conta.papel = "analista";

    expect(await rejeitarPendentes("2026-09")).toEqual({ ok: false, status: 403, erro: SO_O_GESTOR_APROVA });
    expect(await decidirLinhas(BANCO_RECENTE, ["lb-1"], "aprovar")).toEqual({ ok: false, status: 403, erro: SO_O_GESTOR_APROVA });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("justificar em lote (#473)", () => {
  const LOTE = "7d2e9b1a-4c3f-4e8a-9b0d-1f2e3a4b5c6d";
  beforeEach(() => {
    chamarBackend.mockReset();
    conta.papel = "admin";
  });

  it("manda as chaves e o texto aparado e adapta a resposta", async () => {
    chamarBackend.mockResolvedValue({
      processadas: 3,
      ignoradas: 2,
      ignoradas_por_motivo: { nao_encontrada: 1, nao_diverge: 0, repetida: 0, aprovada: 1 },
      lote_id: LOTE,
    });

    expect(await justificarLinhas(BANCO_RECENTE, ["a", "b", "c", "d", "e"], "  Juros do mês.  ")).toEqual({
      ok: true,
      dados: { processadas: 3, ignoradas: 2, porMotivo: { naoEncontrada: 1, naoDiverge: 0, repetida: 0, aprovada: 1 }, loteId: LOTE },
    });
    expect(chamarBackend).toHaveBeenLastCalledWith(`/conciliacoes/${BANCO_RECENTE}/decisoes/lote`, {
      method: "POST",
      corpo: { tipo: "justificada", texto: "Juros do mês.", chaves: ["a", "b", "c", "d", "e"] },
    });
  });

  it("o analista também justifica em lote", async () => {
    conta.papel = "analista";
    chamarBackend.mockResolvedValue({ processadas: 0, ignoradas: 1, ignoradas_por_motivo: { nao_encontrada: 1, nao_diverge: 0, repetida: 0, aprovada: 0 }, lote_id: null });
    expect(await justificarLinhas(BANCO_RECENTE, ["a"], "Motivo.")).toMatchObject({ ok: true, dados: { processadas: 0, loteId: null } });
  });

  it("não manda ao backend chave fora do formato, lote grande, texto vazio ou longo", async () => {
    expect(await justificarLinhas(BANCO_RECENTE, [7 as unknown as string], "Motivo.")).toMatchObject({ status: 422 });
    expect(await justificarLinhas(BANCO_RECENTE, Array.from({ length: 501 }, (_, i) => `c${i}`), "Motivo.")).toMatchObject({ status: 422 });
    expect(await justificarLinhas(BANCO_RECENTE, ["a"], "   ")).toEqual({ ok: false, status: 422, erro: "Escreva o motivo da justificativa." });
    expect(await justificarLinhas(BANCO_RECENTE, ["a"], "x".repeat(1001))).toEqual({
      ok: false,
      status: 422,
      erro: "A justificativa pode ter até 1.000 caracteres.",
    });
    expect(await justificarLinhas("../fechamentos", ["a"], "Motivo.")).toMatchObject({ status: 404 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("o 404 genérico é a rota que ainda não existe; o outro, a conciliação que mudou", async () => {
    chamarBackend.mockRejectedValueOnce(new ErroBackend(404, "Not Found"));
    expect(await justificarLinhas(BANCO_RECENTE, ["a"], "Motivo.")).toEqual({ ok: false, status: 404, erro: "Justificar várias linhas de uma vez ainda não está disponível.", indisponivel: true });

    chamarBackend.mockRejectedValueOnce(new ErroBackend(404, "Conciliação não encontrada."));
    expect(await justificarLinhas(BANCO_RECENTE, ["a"], "Motivo.")).toEqual({
      ok: false,
      status: 404,
      erro: "Esta linha mudou: a conciliação foi refeita depois que a tela abriu.",
    });
  });

  it("o 409 do mês fechado chega com o texto do backend", async () => {
    chamarBackend.mockRejectedValue(new ErroBackend(409, "Este mês está fechado."));
    expect(await justificarLinhas(BANCO_RECENTE, ["a"], "Motivo.")).toEqual({ ok: false, status: 409, erro: "Este mês está fechado." });
  });

  it("aprovar o lote manda lote_id e extrato_banco_id, e recusa o analista antes do backend", async () => {
    chamarBackend.mockResolvedValue({ processadas: 4, ignoradas: 1 });
    expect(await aprovarLote(BANCO_RECENTE, LOTE)).toEqual({ ok: true, dados: { processadas: 4, ignoradas: 1 } });
    expect(chamarBackend).toHaveBeenLastCalledWith("/justificativas/lote", {
      method: "POST",
      corpo: { acao: "aprovar", lote_id: LOTE, extrato_banco_id: BANCO_RECENTE },
    });

    chamarBackend.mockReset();
    expect(await aprovarLote(BANCO_RECENTE, "lote-x")).toMatchObject({ status: 404 });
    conta.papel = "analista";
    expect(await aprovarLote(BANCO_RECENTE, LOTE)).toEqual({ ok: false, status: 403, erro: SO_O_GESTOR_APROVA });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("rejeitar o lote manda lote_id, extrato_banco_id e o motivo aparado; vazio não vai", async () => {
    chamarBackend.mockResolvedValue({ processadas: 3, ignoradas: 0 });
    expect(await rejeitarLote(BANCO_RECENTE, LOTE, "  Falta comprovante.  ")).toEqual({
      ok: true,
      dados: { processadas: 3, ignoradas: 0 },
    });
    expect(chamarBackend).toHaveBeenLastCalledWith("/justificativas/lote", {
      method: "POST",
      corpo: { acao: "rejeitar", lote_id: LOTE, extrato_banco_id: BANCO_RECENTE, motivo: "Falta comprovante." },
    });

    await rejeitarLote(BANCO_RECENTE, LOTE, "   ");
    expect(chamarBackend).toHaveBeenLastCalledWith("/justificativas/lote", {
      method: "POST",
      corpo: { acao: "rejeitar", lote_id: LOTE, extrato_banco_id: BANCO_RECENTE, motivo: undefined },
    });

    chamarBackend.mockReset();
    expect(await rejeitarLote("nao-uuid", LOTE)).toMatchObject({ status: 404 });
    expect(await rejeitarLote(BANCO_RECENTE, "lote-x")).toMatchObject({ status: 404 });
    expect(await rejeitarLote(BANCO_RECENTE, LOTE, "x".repeat(1001))).toMatchObject({ status: 422 });
    conta.papel = "analista";
    expect(await rejeitarLote(BANCO_RECENTE, LOTE, "Motivo")).toEqual({ ok: false, status: 403, erro: SO_O_GESTOR_APROVA });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});

describe("carregarContextoDoReenvio", () => {
  beforeEach(() => {
    chamarBackend.mockReset();
  });

  it("lê pelos ids o banco, o mês, a rodada nova e o arquivo que ela substitui", async () => {
    backendComRodadas();

    const resultado = await carregarContextoDoReenvio(BANCO_RECENTE, SISTEMA_V2);

    expect(resultado).toEqual({
      ok: true,
      dados: {
        arquivoBanco: "e-v2-banco.ofx",
        competencia: "2026-09",
        rodada: 3,
        arquivoAnterior: "e-v2-sistema.csv",
      },
    });
  });

  it("recusa o sistema anterior da rodada 1 quando já existe a rodada 2", async () => {
    backendComRodadas();

    const resultado = await carregarContextoDoReenvio(BANCO_RECENTE, SISTEMA_V1);

    expect(resultado).toEqual({
      ok: false,
      status: 409,
      erro: "A comparação já tem uma rodada mais recente. Volte à comparação para continuar.",
    });
    expect(chamarBackend.mock.calls.every(([caminho]) => String(caminho).startsWith("/execucoes"))).toBe(true);
  });

  it("deixa a conferência do mês fechado para verificarNovaVersao antes do envio", async () => {
    backendComRodadas(duasRodadas(), [fechamento("2026-09")]);

    const resultado = await carregarContextoDoReenvio(BANCO_RECENTE, SISTEMA_V2);

    expect(resultado.ok).toBe(true);
    expect(chamarBackend.mock.calls.some(([caminho]) => String(caminho).startsWith("/fechamentos"))).toBe(false);
  });

  it("um sistema anterior que não é rodada deste banco não é encontrado", async () => {
    backendComRodadas();

    const resultado = await carregarContextoDoReenvio(BANCO_RECENTE, "5c5c5c5c-1e3f-4a5b-8c6d-9e0f1a2b3c4d");

    expect(resultado).toMatchObject({ ok: false, status: 404 });
  });

  it("id que não é UUID nem chega ao backend", async () => {
    const resultado = await carregarContextoDoReenvio("../fechamentos", SISTEMA_V1);

    expect(resultado).toMatchObject({ ok: false, status: 404 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });

  it("sem todas as rodadas não arrisca um número de rodada errado", async () => {
    const [v2] = duasRodadas();
    chamarBackend.mockResolvedValue({ total: 150, limit: 100, offset: 0, itens: [v2] });
    chamarBackend.mockResolvedValueOnce({ total: 150, limit: 100, offset: 0, itens: [v2] });
    chamarBackend.mockResolvedValueOnce({ total: 150, limit: 100, offset: 100, itens: [] });

    const resultado = await carregarContextoDoReenvio(BANCO_RECENTE, SISTEMA_V2);

    expect(resultado).toMatchObject({ ok: false, status: 503 });
  });
});


describe("carregarDetalhesDaDivergencia", () => {
  const LINHA = "6f55ff77-7794-4079-8186-ba17414abbe6";

  it("lê os fatos da linha numa rota só de leitura", async () => {
    chamarBackend.mockResolvedValue({ texto: "No banco: R$ 1,00.", detalhes: [{ rotulo: "Banco", valor: "R$ 1,00" }] });

    const resultado = await carregarDetalhesDaDivergencia(LINHA);

    const [caminho, init] = chamarBackend.mock.calls.at(-1) as [string, RequestInit | undefined];
    expect(caminho).toBe(`/explicacoes/${LINHA}/detalhes`);
    expect(init?.method ?? "GET").toBe("GET");
    expect(resultado).toEqual({ ok: true, dados: { texto: "No banco: R$ 1,00.", detalhes: [{ rotulo: "Banco", valor: "R$ 1,00" }] } });
  });

  it("não chama o backend com um id que não é de linha", async () => {
    chamarBackend.mockClear();
    expect(await carregarDetalhesDaDivergencia("nao-e-uuid")).toMatchObject({ ok: false, status: 404 });
    expect(chamarBackend).not.toHaveBeenCalled();
  });
});
