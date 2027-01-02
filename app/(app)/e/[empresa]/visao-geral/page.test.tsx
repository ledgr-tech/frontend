import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { Execucao } from "@/lib/adaptadores";
import type { LinhaComparacao, StatusLinha } from "@/lib/mock-data";
import type { Preferencias } from "@/lib/preferencias";
import type { Resultado, VisaoGeral } from "../conciliacoes/acoes";
import VisaoGeralPage from "./page";
import { ProvedorDaConta } from "../conta";
import type { DadosDoRoteiro } from "./roteiro";
import type { ConexaoMcp } from "../conexoes-mcp/acoes";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { saltosDeTitulo } from "@/tests/titulos";

// quem fala com o backend é a action; aqui ela só devolve o que ele responderia
const carregarVisaoGeral = vi.fn<() => Promise<Resultado<VisaoGeral>>>();
const carregarRoteiro = vi.fn<() => Promise<DadosDoRoteiro | null>>();
vi.mock("../conciliacoes/acoes", () => ({
  carregarVisaoGeral: () => carregarVisaoGeral(),
  carregarRoteiro: () => carregarRoteiro(),
}));
vi.mock("../../../../(auth)/acoes", () => ({ salvarPreferencias: async () => true }));
// sem a conexão por padrão (o 404 da produção, com `MCP_HABILITADO` desligado)
const carregarConexoesMcp = vi.fn<() => Promise<Resultado<{ itens: ConexaoMcp[]; endereco: string | null }>>>();
vi.mock("../conexoes-mcp/acoes", () => ({ carregarConexoesMcp: () => carregarConexoesMcp() }));

const CONTA_NOVA: DadosDoRoteiro = {
  toleranciaRevisada: false,
  regras: { toleranciaDias: 2, toleranciaDiasMaximo: 5, atualizadoPor: null, atualizadoEm: null },
  temExtratoDoBanco: false,
  conciliou: false,
  resolveuAlguma: false,
  fechouAlgum: false,
  conciliacaoComPendencia: null,
};

const redirect = vi.fn();
vi.mock("next/navigation", () => ({
  // a tolerância do primeiro passo relê a tela depois de salvar
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  // o redirect do Next interrompe a renderização lançando; o mock imita isso
  redirect: (destino: string) => {
    redirect(destino);
    throw new Error("NEXT_REDIRECT");
  },
}));

function execucao(parcial: Partial<Execucao> & Pick<Execucao, "id">): Execucao {
  return {
    extratoBancoId: `banco-${parcial.id}`,
    extratoSistemaId: `sistema-${parcial.id}`,
    arquivoBanco: `sicredi-${parcial.id}.ofx`,
    arquivoSistema: `erp-${parcial.id}.csv`,
    executadaEm: "2026-09-24T17:02:11Z",
    lancamentos: 6,
    acerto: 50,
    divergencias: {},
    toleranciaDias: 1,
    atual: true,
    justificadas: 0,
    periodoInicio: null,
    ...parcial,
  };
}

function linha(
  id: string,
  status: StatusLinha,
  valorBanco: number | null,
  valorSistema: number | null,
): LinhaComparacao {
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

// 12 de 22: o backend manda 54.55, arredondado; a tela conta as linhas
const RECENTE = execucao({
  id: "e7",
  executadaEm: "2026-09-24T17:02:11Z",
  lancamentos: 22,
  acerto: 54.55,
  divergencias: { divergente_valor: 10 },
});

// da mais recente para a mais antiga, como o backend devolve
const EXECUCOES: Execucao[] = [
  RECENTE,
  execucao({ id: "e6", executadaEm: "2026-09-23T12:41:00Z", acerto: 48, atual: false }),
  execucao({ id: "e5", executadaEm: "2026-09-02T19:20:00Z", acerto: 91.8 }),
  execucao({ id: "e4", executadaEm: "2026-08-05T13:00:00Z", acerto: 88 }),
  execucao({ id: "e3", executadaEm: "2026-07-04T13:00:00Z", acerto: 86 }),
  execucao({ id: "e2", executadaEm: "2026-06-04T13:00:00Z", acerto: 84 }),
  execucao({ id: "e1", executadaEm: "2026-05-04T13:00:00Z", acerto: 80 }),
];

const LINHAS: LinhaComparacao[] = [
  linha("l1", "match_exato", 100, 100),
  linha("l2", "match_exato", 200, 200),
  linha("l3", "match_tolerancia", 300, 300),
  linha("l4", "sem_correspondencia", 4180, null),
  linha("l5", "divergente_valor", -12640, -12604),
  linha("l6", "tarifa_bancaria", -45, null),
];

function com(visao: Partial<VisaoGeral> = {}) {
  const dados: VisaoGeral = {
    execucoes: EXECUCOES,
    total: EXECUCOES.length,
    recente: {
      execucao: RECENTE,
      conciliacao: {
        id: "banco-e7",
        extratoSistemaId: "sistema-e7",
        mes: "Setembro/2026",
        status: "em_andamento",
        linhas: LINHAS,
      },
    },
    arquivosComLinhasNaoLidas: [],
    ...visao,
  };
  // sem o mês no teste, o mês em foco é só a conciliação recente
  if (!dados.mes && dados.recente) {
    dados.mes = { competencia: "2026-09", fechado: false, conciliacoes: [dados.recente.conciliacao] };
  }
  carregarVisaoGeral.mockResolvedValue({ ok: true, dados });
}

async function renderizar(preferencias: Preferencias | null = null) {
  render(<ProvedorDaConta preferencias={preferencias}>{await VisaoGeralPage()}</ProvedorDaConta>);
}

describe("VisaoGeralPage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    // sem roteiro nos testes antigos: ele tem os testes dele abaixo
    carregarRoteiro.mockReset();
    carregarRoteiro.mockResolvedValue(null);
    carregarVisaoGeral.mockReset();
    carregarConexoesMcp.mockReset();
    carregarConexoesMcp.mockResolvedValue({ ok: false, status: 404, erro: "Not Found" });
    redirect.mockClear();
  });

  it("highlights the ChatGPT and Claude connection, pointing to the guide, when none is active", async () => {
    com();
    carregarConexoesMcp.mockResolvedValue({ ok: true, dados: { itens: [], endereco: "https://api.ledgr.test/mcp" } });
    await renderizar();

    const bloco = screen.getByRole("region", { name: "Pergunte sobre o mês no ChatGPT ou no Claude." });
    expect(within(bloco).getByRole("button", { name: "Ver como conectar" })).toBeInTheDocument();
    expect(within(bloco).getByRole("button", { name: "Copiar endereço do conector" })).toBeInTheDocument();
    // o endereço cru fica no guia, não no cartão
    expect(bloco).not.toHaveTextContent("https://api.ledgr.test/mcp");
  });

  it("says which assistants are connected and when they last asked, ignoring revoked ones", async () => {
    com();
    const conexao = (cliente: string, ultimoUsoEm: string | null, revogadaEm: string | null = null): ConexaoMcp => ({
      id: cliente,
      cliente,
      empresas: [{ id: "e", nome: "Empresa" }],
      criadaPor: null,
      criadoEm: "2026-10-01T12:00:00Z",
      ultimoUsoEm,
      revogadaEm,
      bloqueadaPorPlano: false,
    });
    carregarConexoesMcp.mockResolvedValue({
      ok: true,
      dados: {
        itens: [
          conexao("ChatGPT", "2026-10-28T19:12:00Z"),
          conexao("Claude", null),
          conexao("Claude Code", null),
          conexao("Outro", "2026-10-29T10:00:00Z", "2026-10-29T11:00:00Z"),
        ],
        endereco: null,
      },
    });
    await renderizar();

    const bloco = screen.getByRole("region", { name: "Conectado ao ChatGPT, ao Claude e ao Claude Code." });
    // com dois clientes, a data diz de qual veio; a pílula conta só as ativas
    expect(bloco).toHaveTextContent("Última consulta em 28/10/2026 16:12, no ChatGPT.");
    expect(within(bloco).getByText("3 ativas")).toBeInTheDocument();
    // um logo por marca: o Claude e o Claude Code dividem o mesmo
    expect(bloco.querySelectorAll(".vg-conexao-logo")).toHaveLength(2);
  });

  it("shows no connection block to whoever cannot see the connections", async () => {
    com();
    carregarConexoesMcp.mockResolvedValue({ ok: false, status: 403, erro: "Só o admin ou o gestor" });
    await renderizar();
    expect(screen.queryByText("Conexões")).not.toBeInTheDocument();
  });

  it("shows the bank balance and the justifications waiting for approval, when the backend sends them", async () => {
    const conciliacao = {
      id: "banco-e7",
      extratoSistemaId: "sistema-e7",
      mes: "Setembro/2026",
      status: "em_andamento" as const,
      linhas: LINHAS,
      saldo: { inicial: 1000, final: 284310.55, data: "2026-09-28" },
      aguardandoAprovacao: 5,
    };
    com({ recente: { execucao: RECENTE, conciliacao } });
    await renderizar();

    const saldo = screen.getByRole("region", { name: "Saldo do banco" });
    expect(saldo).toHaveTextContent("R$ 284.310,55");
    expect(saldo).toHaveTextContent("Em 28/09/2026 · sicredi-e7.ofx");
    // final − inicial, os dois do backend: a soma das linhas do extrato
    expect(saldo).toHaveTextContent("+ R$ 283.310,55 de movimento no extrato");
    // as barras: o maior saldo enche a linha, o outro fica proporcional (com 2% de piso para se ver)
    const [inicial, final] = saldo.querySelectorAll<HTMLElement>(".vg-saldo-barras > div");
    expect(final.style.getPropertyValue("--parte")).toBe("100%");
    expect(inicial.style.getPropertyValue("--parte")).toBe("2%");
    expect(final).toHaveAttribute("data-tom", "alta");
    const aprovacao = screen.getByRole("link", { name: /Aguardam aprovação/ });
    expect(aprovacao).toHaveAttribute("href", "/fechamentos");
    expect(aprovacao).toHaveTextContent("5 justificativas");
  });

  it.each([
    ["banco.csv", "envie o próximo em OFX ou em CSV"],
    ["banco.ofx", "O banco não informou o saldo em banco.ofx."],
  ])("without a balance in %s, says what can be done about it", async (arquivoBanco, frase) => {
    com({
      recente: {
        execucao: { ...RECENTE, arquivoBanco },
        conciliacao: { id: "banco-e7", mes: "Setembro/2026", status: "em_andamento", linhas: LINHAS, saldo: null },
      },
    });
    await renderizar();
    expect(screen.getByRole("region", { name: "Saldo do banco" })).toHaveTextContent(frase);
  });

  it("says the file has no balance instead of showing zero, and hides both blocks without the fields", async () => {
    com({
      recente: {
        execucao: RECENTE,
        conciliacao: { id: "banco-e7", mes: "Setembro/2026", status: "em_andamento", linhas: LINHAS, saldo: null },
      },
    });
    await renderizar();
    expect(screen.getByRole("region", { name: "Saldo do banco" })).toHaveTextContent("Este extrato veio sem o saldo.");
    expect(screen.queryByText("Aguardam aprovação")).not.toBeInTheDocument();

    document.body.innerHTML = "";
    carregarVisaoGeral.mockReset();
    com();
    await renderizar();
    expect(screen.queryByText("Saldo do banco")).not.toBeInTheDocument();
  });

  it("names the screen, the empresa and the competência", async () => {
    com();
    await renderizar();
    expect(screen.getByRole("heading", { level: 1, name: "Visão geral" })).toBeInTheDocument();
    expect(screen.getByText("competência setembro/2026")).toBeInTheDocument();
    // "Nova conciliação" já está no menu: o cabeçalho não repete o botão dourado
    expect(screen.queryByRole("link", { name: "Nova conciliação" })).not.toBeInTheDocument();
  });

  it("os títulos descem um nível de cada vez (#734)", async () => {
    com();
    // sem a janela de boas-vindas, que abre por cima e deixa a tela fora do leitor de tela
    await renderizar({ tutoriaisDispensados: [], roteiroDispensado: false, boasVindasVista: true });
    expect(saltosDeTitulo()).toEqual([]);
  });

  it("works as a hub: one shortcut per screen, each with where that screen stands", async () => {
    com();
    await renderizar();

    const atalhos = screen.getByRole("navigation", { name: "Atalhos" });
    const extratos = within(atalhos).getByRole("link", { name: /Extratos/ });
    expect(extratos).toHaveAttribute("href", "/extratos");
    // sete execuções, cada uma com os seus dois arquivos
    expect(extratos).toHaveTextContent("14 arquivos");
    expect(extratos).toHaveTextContent("7 do banco · 7 do sistema");
    expect(extratos).toHaveTextContent("sicredi-e7.ofx");
    expect(extratos).toHaveTextContent("erp-e7.csv");

    // a rodada refeita depois (e6) não conta como outra conciliação
    const conciliacoes = within(atalhos).getByRole("link", { name: /Conciliações/ });
    expect(conciliacoes).toHaveAttribute("href", "/dashboard");
    expect(conciliacoes).toHaveTextContent("6 conciliações");
    expect(conciliacoes).toHaveTextContent("Última em 24/09/2026 14:02");

    const fechamentos = within(atalhos).getByRole("link", { name: /Fechamentos/ });
    expect(fechamentos).toHaveAttribute("href", "/fechamentos");
    expect(fechamentos).toHaveTextContent("Setembro de 2026");
    expect(fechamentos).toHaveTextContent("3 pendências no mês");

    const historico = within(atalhos).getByRole("link", { name: /Histórico/ });
    expect(historico).toHaveAttribute("href", "/historico");
    expect(historico).toHaveTextContent("7 execuções");
    expect(historico).toHaveTextContent("54,5% conciliado automaticamente na última");
  });

  it("counts a new version of the system extrato as the same conciliação, not another one", async () => {
    // a primeira versão do extrato do sistema continua "atual" do par dela
    const execucoes = [
      execucao({ id: "v2", extratoBancoId: "banco-x", extratoSistemaId: "sistema-v2" }),
      execucao({ id: "v1", extratoBancoId: "banco-x", extratoSistemaId: "sistema-v1", executadaEm: "2026-09-23T12:00:00Z" }),
    ];
    com({ execucoes, total: execucoes.length });
    await renderizar();

    const atalhos = screen.getByRole("navigation", { name: "Atalhos" });
    expect(within(atalhos).getByRole("link", { name: /Conciliações/ })).toHaveTextContent("1 conciliação");
  });

  it("dois arquivos de mesmo nome com linhas não lidas não repetem a chave do React", async () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => undefined);
    com({ arquivosComLinhasNaoLidas: [{ nome: "extrato.csv", linhas: 2 }, { nome: "extrato.csv", linhas: 3 }] });
    await renderizar();
    expect(screen.getByText("2 linhas em extrato.csv")).toBeInTheDocument();
    expect(screen.getByText("3 linhas em extrato.csv")).toBeInTheDocument();
    expect(erro.mock.calls.flat().join()).not.toContain("same key");
    erro.mockRestore();
  });

  it("tells the shortcuts about unread lines, and about a latest conciliação with nothing pending", async () => {
    com({ arquivosComLinhasNaoLidas: [{ nome: "erp-e7.csv", linhas: 2 }] });
    await renderizar();
    const atalhos = screen.getByRole("navigation", { name: "Atalhos" });
    expect(within(atalhos).getByRole("link", { name: /Extratos/ })).toHaveTextContent("2 linhas não lidas");

    carregarVisaoGeral.mockReset();
    com({
      recente: {
        execucao: RECENTE,
        conciliacao: {
          id: "banco-e7",
          mes: "Setembro/2026",
          status: "em_andamento",
          linhas: [linha("l1", "match_exato", 100, 100)],
        },
      },
    });
    document.body.innerHTML = "";
    await renderizar();
    expect(
      within(screen.getByRole("navigation", { name: "Atalhos" })).getByRole("link", { name: /Fechamentos/ }),
    ).toHaveTextContent("Pronto para fechar");
  });

  it("com leituraIncompleta, a Visão geral mostra 'Leitura não conferida' e não 'Pronto para fechar' nem 'Nenhuma pendência agora.'", async () => {
    com({ leituraIncompleta: true });
    await renderizar();

    const atalhos = screen.getByRole("navigation", { name: "Atalhos" });
    expect(within(atalhos).getByRole("link", { name: /Fechamentos/ })).toHaveTextContent("Leitura não conferida");
    expect(within(atalhos).getByRole("link", { name: /Fechamentos/ })).not.toHaveTextContent("Pronto para fechar");
    expect(screen.queryByText("Nenhuma pendência agora.")).not.toBeInTheDocument();
    // as pendências que carregaram continuam; a leitura que falhou vira mais um item
    // sem a conferência, o filtro diria "nenhum problema" sem saber: a lista abre inteira
    expect(screen.getByRole("link", { name: /Leitura não conferida.*Ver extratos/ })).toHaveAttribute("href", "/extratos");
  });

  it("com fechamentosIndisponiveis, a Visão geral avisa que o estado do mês não carregou", async () => {
    // um mês sem pendências: sem /fechamentos ele pode já estar fechado, então nada de "Pronto"
    com({ fechamentosIndisponiveis: true });
    await renderizar();

    const fechamentos = within(screen.getByRole("navigation", { name: "Atalhos" })).getByRole("link", {
      name: /Fechamentos/,
    });
    expect(fechamentos).toHaveTextContent("Não deu para saber se o mês está fechado");
    expect(fechamentos).not.toHaveTextContent("Pronto para fechar");
  });

  it("looks at the whole open month, not only the latest conciliação", async () => {
    // a mais recente bateu tudo; a outra do mesmo mês ainda tem três pendências
    const limpa = { id: "banco-e7", extratoSistemaId: "sistema-e7", mes: "Setembro/2026", status: "em_andamento" as const, linhas: [linha("l0", "match_exato", 100, 100)] };
    const outra = { id: "banco-x", extratoSistemaId: "sistema-x", mes: "Setembro/2026", status: "em_andamento" as const, linhas: LINHAS };
    com({
      recente: { execucao: RECENTE, conciliacao: limpa },
      mes: { competencia: "2026-09", fechado: false, conciliacoes: [limpa, outra] },
    });
    await renderizar();

    expect(screen.getByText("4 de 7 lançamentos conciliados")).toBeInTheDocument();
    expect(screen.queryByText("Nenhuma pendência agora.")).not.toBeInTheDocument();
    const lista = screen.getByRole("list", { name: "Pendências" });
    expect(within(lista).getAllByRole("link")[0]).toHaveAttribute(
      "href",
      "/conciliacoes/banco-x?sistema=sistema-x&status=divergente_valor",
    );
    expect(
      within(screen.getByRole("navigation", { name: "Atalhos" })).getByRole("link", { name: /Fechamentos/ }),
    ).toHaveTextContent("3 pendências no mês");
  });

  it("says the month is closed on the Fechamentos shortcut", async () => {
    const limpa = { id: "banco-e7", extratoSistemaId: "sistema-e7", mes: "Setembro/2026", status: "em_andamento" as const, linhas: [linha("l0", "match_exato", 100, 100)] };
    com({
      recente: { execucao: RECENTE, conciliacao: limpa },
      mes: { competencia: "2026-09", fechado: true, conciliacoes: [limpa] },
    });
    await renderizar();
    expect(
      within(screen.getByRole("navigation", { name: "Atalhos" })).getByRole("link", { name: /Fechamentos/ }),
    ).toHaveTextContent("Mês fechado");
  });

  it("says how much of the month is settled, with a progress bar", async () => {
    com();
    await renderizar();

    expect(screen.getByText("3 de 6 lançamentos conciliados")).toBeInTheDocument();
    const barra = screen.getByRole("progressbar", { name: "Lançamentos conciliados" });
    expect(barra).toHaveAttribute("aria-valuenow", "50");
    // 36 de diferença + 4.180 sem par + 45 de tarifa
    expect(screen.getByText("R$ 4.261 em aberto")).toBeInTheDocument();
  });

  it("points to the latest conciliação, with when and which files", async () => {
    com();
    await renderizar();

    expect(
      screen.getByText("Última conciliação em 24/09/2026 14:02 · sicredi-e7.ofx × erp-e7.csv"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver a conciliação" })).toHaveAttribute(
      "href",
      "/conciliacoes/banco-e7?sistema=sistema-e7",
    );
  });

  it("lists what needs attention, riskiest first, each opening its category", async () => {
    com();
    await renderizar();

    const lista = screen.getByRole("list", { name: "Pendências" });
    const itens = within(lista).getAllByRole("link");
    expect(itens.map((item) => item.getAttribute("href"))).toEqual([
      "/conciliacoes/banco-e7?sistema=sistema-e7&status=divergente_valor",
      "/conciliacoes/banco-e7?sistema=sistema-e7&status=sem_correspondencia",
      "/conciliacoes/banco-e7?sistema=sistema-e7&status=tarifa_bancaria",
    ]);
    expect(itens[0]).toHaveTextContent("Valor diverge na mesma data");
    expect(itens[0]).toHaveTextContent("1 lançamento · R$ 36");
    expect(itens[1]).toHaveTextContent("Sem correspondência no sistema");
    expect(itens[1]).toHaveTextContent("1 lançamento · R$ 4.180");
  });

  it("com mais de uma conciliação pendente, Revisar leva a Conciliações em Com pendência", async () => {
    com({
      mes: {
        competencia: "2026-09",
        fechado: false,
        conciliacoes: [
          {
            id: "banco-e7",
            extratoSistemaId: "sistema-e7",
            mes: "Setembro/2026",
            status: "em_andamento",
            linhas: LINHAS,
          },
          {
            id: "banco-e5",
            extratoSistemaId: "sistema-e5",
            mes: "Setembro/2026",
            status: "em_andamento",
            linhas: [linha("outra", "tarifa_bancaria", -20, null)],
          },
        ],
      },
    });
    await renderizar();

    const lista = screen.getByRole("list", { name: "Pendências" });
    const itens = within(lista).getAllByRole("link");
    expect(itens.length).toBeGreaterThan(1);
    expect(itens.every((item) => item.getAttribute("href") === "/dashboard?filtro=pendentes")).toBe(true);
  });

  it.each([
    [["2026-08"], "Agosto também está aberto."],
    [["2025-12"], "Dezembro de 2025 também está aberto."],
    // com meses de anos diferentes, "Agosto e dezembro de 2025" diria que o agosto é de 2025
    [["2026-08", "2025-12"], "Agosto de 2026 e dezembro de 2025 também estão abertos."],
    [["2026-08", "2026-07", "2026-06", "2025-12"], "Agosto, julho, junho e mais 1 mês também estão abertos."],
    [["2026-08", "2026-07", "2026-06"], "Agosto, julho e junho também estão abertos."],
    [["2026-08", "2026-07", "2026-06", "2026-05", "2026-04"], "Agosto, julho, junho e mais 2 meses também estão abertos."],
  ])("com %j ainda abertos, diz %s, com o link de cada mês (#714)", async (outrosMesesAbertos, frase) => {
    com({ outrosMesesAbertos });
    await renderizar();

    const aviso = screen.getByText(/também est(á|ão) abertos?\./);
    expect(aviso).toHaveTextContent(frase);
    const links = within(aviso).getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(links.slice(0, 3)).toEqual(outrosMesesAbertos.slice(0, 3).map((mes) => `/fechamentos?mes=${mes}`));
    expect(links.slice(3)).toEqual(outrosMesesAbertos.length > 3 ? ["/fechamentos"] : []);
  });

  it.each([[undefined], [[]]])("sem outro mês aberto (%j), não fala em nenhum", async (outrosMesesAbertos) => {
    com({ outrosMesesAbertos });
    await renderizar();
    expect(screen.queryByText(/também est(á|ão) abertos?/)).not.toBeInTheDocument();
  });

  it("adds the files with lines the parser could not read", async () => {
    com({ arquivosComLinhasNaoLidas: [{ nome: "erp-e7.csv", linhas: 2 }] });
    await renderizar();

    const lista = screen.getByRole("list", { name: "Pendências" });
    const arquivo = within(lista).getByRole("link", { name: /Linhas não lidas/ });
    expect(arquivo).toHaveTextContent("2 linhas em erp-e7.csv");
    expect(arquivo).toHaveAttribute("href", "/extratos?filtro=problema");
  });

  it("says so when nothing is pending", async () => {
    com({
      recente: {
        execucao: RECENTE,
        conciliacao: {
          id: "banco-e7",
          mes: "Setembro/2026",
          status: "em_andamento",
          linhas: [linha("l1", "match_exato", 100, 100)],
        },
      },
    });
    await renderizar();

    expect(screen.getByText("Nenhuma pendência agora.")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma divergência do mês espera decisão.")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Pendências" })).not.toBeInTheDocument();
    expect(screen.getByText("Nenhum valor em aberto")).toBeInTheDocument();
    // tudo certo é um joinha; a festa fica para os momentos grandes
    const imagens = [...document.querySelectorAll("img")].map((img) => img.getAttribute("src")).join(" ");
    expect(imagens).toContain("mao-joinha");
    expect(imagens).not.toContain("mascote-comemorando");
  });

  it("leaves the amount out when a group has no money open", async () => {
    // mesmo valor em outra data: está tudo lá, só no dia errado
    com({
      recente: {
        execucao: RECENTE,
        conciliacao: {
          id: "banco-e7",
          mes: "Setembro/2026",
          status: "em_andamento",
          linhas: [linha("d1", "divergente_data", 300, 300)],
        },
      },
    });
    await renderizar();

    const item = within(screen.getByRole("list", { name: "Pendências" })).getByRole("link");
    expect(item).toHaveTextContent("Mesmo valor em outra data");
    expect(item).toHaveTextContent("1 lançamento");
    expect(item.textContent).not.toContain("R$");
    // e o estado não diz "nada em aberto" com um item pedindo revisão logo abaixo
    expect(screen.getByText("Nenhum valor em aberto")).toBeInTheDocument();
  });

  it("draws the match-rate trend month by month, by the month of the extrato", async () => {
    com();
    await renderizar();

    // sem o mês do extrato, cada uma fica no mês em que rodou: de maio a setembro, e a e6 foi refeita
    expect([...document.querySelectorAll(".grafico-fio-meses > span")].map((mes) => mes.textContent)).toEqual([
      "mai",
      "jun",
      "jul",
      "ago",
      "set/26",
    ]);
    expect(screen.getByRole("link", { name: "Ver histórico" })).toHaveAttribute("href", "/historico");
  });

  it("lists the five most recent conciliações, one row each", async () => {
    com();
    await renderizar();

    const tabela = screen.getByRole("table", { name: "Atividade recente" });
    const linhas = within(tabela).getAllByRole("row").slice(1);
    expect(linhas).toHaveLength(5);
    // a coluna é a taxa do motor, a mesma do gráfico (#734)
    expect(within(tabela).getByRole("columnheader", { name: "Conciliação automática" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Tendência da taxa de conciliação automática" })).toBeInTheDocument();
    expect(within(linhas[0]).getByText("24/09/2026 14:02")).toBeInTheDocument();
    expect(linhas[0]).toHaveTextContent("sicredi-e7.ofx × erp-e7.csv");
    // pelo endereço só do banco, que abre a rodada que vale, como no histórico
    expect(within(linhas[0]).getByRole("link", { name: "Ver sicredi-e7.ofx" })).toHaveAttribute(
      "href",
      "/conciliacoes/banco-e7",
    );
    expect(screen.getByText("As 5 conciliações mais recentes. As outras estão no histórico.")).toBeInTheDocument();
  });

  it("shows a conciliação in rounds once, with the numbers of the round that counts", async () => {
    const setembro = { extratoBancoId: "banco-set", arquivoBanco: "sicredi-setembro.ofx", periodoInicio: "2026-09-01" };
    const execucoes = [
      execucao({
        id: "v2",
        ...setembro,
        extratoSistemaId: "s2",
        arquivoSistema: "erp-v2.csv",
        lancamentos: 22,
        acerto: 54.55,
        divergencias: { divergente_valor: 10 },
      }),
      execucao({
        id: "v2-antes",
        ...setembro,
        extratoSistemaId: "s2",
        arquivoSistema: "erp-v2.csv",
        executadaEm: "2026-09-24T09:10:00Z",
        acerto: 41.7,
        atual: false,
      }),
      execucao({ id: "v1", ...setembro, extratoSistemaId: "s1", arquivoSistema: "erp-v1.csv", executadaEm: "2026-09-23T12:00:00Z", acerto: 33.3 }),
      // de agosto, conciliado em setembro: o gráfico o põe em agosto, pelo período do extrato do banco
      execucao({ id: "e5", executadaEm: "2026-09-02T19:20:00Z", acerto: 91.8, periodoInicio: "2026-08-01" }),
    ];
    com({ execucoes, total: execucoes.length });
    await renderizar();

    const linhas = within(screen.getByRole("table", { name: "Atividade recente" })).getAllByRole("row").slice(1);
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toHaveTextContent("sicredi-setembro.ofx × erp-v2.csv · rodada 2");
    // o mesmo 54,5% do gráfico logo abaixo, pelas contagens
    expect(linhas[0]).toHaveTextContent("54,5%");
    expect(linhas[1]).toHaveTextContent("sicredi-e5.ofx × erp-e5.csv");
    expect(linhas[1]).not.toHaveTextContent("rodada");
    // a refeita e a rodada 1 foram substituídas: nem linha, nem barra no gráfico, nem "Ver atual"
    expect(screen.queryByRole("link", { name: "Ver atual" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Só o resultado mais recente fica guardado/)).not.toBeInTheDocument();
    // setembro só com a rodada que vale: 12 de 22
    expect([...document.querySelectorAll(".grafico-fio-valor")].map((taxa) => taxa.textContent)).toEqual([
      "100,0%",
      "54,5%",
    ]);
    expect(screen.queryByText(/mais recentes. As outras/)).not.toBeInTheDocument();
  });

  it("conta nova: os blocos vazios dizem o que fazer, e a tolerância é perguntada ao lado", async () => {
    carregarRoteiro.mockResolvedValue(CONTA_NOVA);
    com({ execucoes: [], total: 0, recente: null });
    await renderizar();

    expect(screen.getByRole("heading", { name: "Nenhuma conciliação ainda" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Nova conciliação" })).toHaveAttribute("href", "/conciliacoes/nova");
    // sem a situação da conta no /me, o plano fica de fora: 5 passos
    expect(await screen.findByText("Primeiros passos 0 de 5")).toBeInTheDocument();
    const tolerancia = screen.getByRole("heading", { name: "Até quantos dias de diferença dois lançamentos ainda são conciliados?" }).closest("section")!;
    expect(within(tolerancia).getByText("Próximo passo · 1 de 5")).toBeInTheDocument();
    // quem concorda com o padrão confirma ali mesmo (o passo 2 travava sem isso)
    expect(within(tolerancia).getByRole("button", { name: "Usar 2 dias" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Primeiros passos" })).not.toBeInTheDocument();
  });

  it("conta nova sem plano: o passo do plano não conta como feito, porque nenhum teste começou (#636)", async () => {
    carregarRoteiro.mockResolvedValue(CONTA_NOVA);
    com({ execucoes: [], total: 0, recente: null });
    render(
      <ProvedorDaConta preferencias={null} assinatura={{ situacao: "sem_plano", plano: null, testeTerminaEm: null, fimDoTeste: null, cobranca: null }}>
        {await VisaoGeralPage()}
      </ProvedorDaConta>,
    );

    expect(await screen.findByText("Primeiros passos 0 de 5")).toBeInTheDocument();
  });

  it("conta nova com o extrato do banco enviado pede o do sistema, com a etiqueta no estado do mês", async () => {
    carregarRoteiro.mockResolvedValue({ ...CONTA_NOVA, toleranciaRevisada: true, temExtratoDoBanco: true });
    com({ execucoes: [], total: 0, recente: null });
    await renderizar();

    const estado = screen.getByRole("heading", { name: "Falta o extrato do sistema" }).closest("section")!;
    expect(await within(estado).findByText("Próximo passo · 3 de 5")).toBeInTheDocument();
    expect(within(estado).getByRole("link", { name: "Nova conciliação" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Usar 2 dias" })).not.toBeInTheDocument();
  });

  it("dispensado com Já sei usar, ficam só os blocos vazios", async () => {
    carregarRoteiro.mockResolvedValue(CONTA_NOVA);
    com({ execucoes: [], total: 0, recente: null });
    await renderizar({ tutoriaisDispensados: [], roteiroDispensado: true });

    expect(screen.getByRole("heading", { name: "Nenhuma conciliação ainda" })).toBeInTheDocument();
    expect(screen.queryByText(/Primeiros passos d/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Próximo passo/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Usar 2 dias" })).not.toBeInTheDocument();
  });

  it("sem os dados do roteiro, a conta nova mostra os blocos vazios sem passo nenhum", async () => {
    com({ execucoes: [], total: 0, recente: null });
    await renderizar();

    expect(screen.getByRole("link", { name: "Nova conciliação" })).toBeInTheDocument();
    expect(screen.getByText(/aparecem aqui depois da primeira conciliação/)).toBeInTheDocument();
    expect(screen.queryByText(/Próximo passo/)).not.toBeInTheDocument();
  });

  it("conta nova: Pendências vazio tem título, frase e o mascote do checklist; o estado usa o mascote espiando", async () => {
    com({ execucoes: [], total: 0, recente: null });
    await renderizar();

    const pendencias = screen.getByRole("heading", { name: "Pendências" }).closest("section")!;
    expect(within(pendencias).getByRole("heading", { name: "Nada pendente por enquanto" })).toBeInTheDocument();
    expect(
      within(pendencias).getByText(
        "Lançamentos não conciliados e justificativas esperando aprovação aparecem aqui depois da primeira conciliação.",
      ),
    ).toBeInTheDocument();
    expect(pendencias.querySelector("img")?.getAttribute("src")).toContain("mascote-checklist");
    expect(pendencias.querySelector("img")).toHaveAttribute("alt", "");

    const estado = screen.getByRole("heading", { name: "Nenhuma conciliação ainda" }).closest("section")!;
    expect(estado.querySelector("img")?.getAttribute("src")).toContain("mascote-espiando-mesa");
    for (const img of document.querySelectorAll("img")) expect(img.getAttribute("src")).not.toContain("mascote-explicando");
  });

  it("depois da primeira conciliação, o passo de agora vai para o bloco onde ele acontece", async () => {
    carregarRoteiro.mockResolvedValue({
      ...CONTA_NOVA,
      toleranciaRevisada: true,
      temExtratoDoBanco: true,
      conciliou: true,
      conciliacaoComPendencia: "/conciliacoes/banco-e7",
    });
    com();
    await renderizar();

    const atencao = screen.getByRole("heading", { name: "Pendências" }).closest("section")!;
    expect(await within(atencao).findByText("Próximo passo · 4 de 5")).toBeInTheDocument();
    expect(within(atencao).getByRole("link", { name: "Resolver as divergências" })).toHaveAttribute("href", "/conciliacoes/banco-e7");
    expect(screen.getByText("Primeiros passos 3 de 5")).toBeInTheDocument();
  });

  it("com a tolerância nunca confirmada, ela é perguntada na coluna ao lado do mês", async () => {
    carregarRoteiro.mockResolvedValue({ ...CONTA_NOVA, temExtratoDoBanco: true, conciliou: true });
    com();
    await renderizar();

    expect(await screen.findByRole("button", { name: "Usar 2 dias" })).toBeInTheDocument();
    expect(document.querySelector(".vg-blocos-lado")).toHaveTextContent("Até quantos dias de diferença");
  });

  it("sem a pergunta (dispensada), saldo e aprovação sobem para a coluna ao lado", async () => {
    carregarRoteiro.mockResolvedValue({ ...CONTA_NOVA, temExtratoDoBanco: true, conciliou: true });
    carregarConexoesMcp.mockResolvedValue({ ok: false, status: 403, erro: "Só o admin ou o gestor" });
    const conciliacao = {
      id: "banco-e7",
      mes: "Setembro/2026",
      status: "em_andamento" as const,
      linhas: LINHAS,
      saldo: { inicial: 1000, final: 284310.55, data: "2026-09-28" },
      aguardandoAprovacao: 5,
    };
    com({ recente: { execucao: RECENTE, conciliacao } });
    await renderizar({ tutoriaisDispensados: [], roteiroDispensado: true });

    const lado = document.querySelector(".vg-blocos-lado")!;
    expect(within(lado as HTMLElement).getByRole("region", { name: "Saldo do banco" })).toBeInTheDocument();
    expect(within(lado as HTMLElement).getByRole("link", { name: /Aguardam aprovação/ })).toBeInTheDocument();
    expect(screen.getAllByRole("region", { name: "Saldo do banco" })).toHaveLength(1);
  });

  it("depois do primeiro mês fechado, nenhum bloco fala de passo", async () => {
    carregarRoteiro.mockResolvedValue({ ...CONTA_NOVA, toleranciaRevisada: true, temExtratoDoBanco: true, conciliou: true, fechouAlgum: true });
    com();
    await renderizar();

    expect(screen.queryByText(/Primeiros passos d/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Próximo passo/)).not.toBeInTheDocument();
  });

  it("asks for a reload when the backend fails", async () => {
    carregarVisaoGeral.mockResolvedValue({
      ok: false,
      status: 0,
      erro: SEM_SERVIDOR,
    });
    await renderizar();
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar a visão geral.");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("does not sum the month when its lines did not all load, and keeps the rest of the home", async () => {
    com({ mes: { competencia: "2026-09", fechado: false, conciliacoes: null } });
    await renderizar();

    expect(screen.getByRole("heading", { name: "Confira o mês nas conciliações" })).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText(/lançamentos conciliados/)).not.toBeInTheDocument();
    expect(screen.queryByText(/em aberto/)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Pendências" })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("navigation", { name: "Atalhos" })).getByRole("link", { name: /Fechamentos/ }),
    ).toHaveTextContent("Confira as conciliações do mês");
    expect(screen.getByRole("table", { name: "Atividade recente" })).toBeInTheDocument();
  });

  it("with the month incomplete, keeps it closed and leaves out the approvals it could not sum", async () => {
    const conciliacao = { id: "banco-e7", mes: "Setembro/2026", status: "em_andamento" as const, linhas: LINHAS, aguardandoAprovacao: 5 };
    com({ recente: { execucao: RECENTE, conciliacao }, mes: { competencia: "2026-09", fechado: true, conciliacoes: null } });
    await renderizar();

    expect(screen.getByRole("heading", { name: "Confira o mês nas conciliações" })).toBeInTheDocument();
    expect(
      within(screen.getByRole("navigation", { name: "Atalhos" })).getByRole("link", { name: /Fechamentos/ }),
    ).toHaveTextContent("Mês fechado");
    expect(screen.queryByRole("link", { name: /Aguardam aprovação/ })).not.toBeInTheDocument();
  });

  it("sends an expired session back to the login", async () => {
    carregarVisaoGeral.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." });
    await expect(VisaoGeralPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/login");
  });
});
