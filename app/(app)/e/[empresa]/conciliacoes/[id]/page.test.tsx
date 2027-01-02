import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, onTestFinished } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { flushSync } from "react-dom";
import userEvent from "@testing-library/user-event";
import type { Conciliacao, Decisao } from "@/lib/mock-data";
import ConciliacaoPage from "./page";
import * as pedacos from "./pedacos";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { naEmpresa, perguntaAoSair } from "@/tests/aviso-ao-sair";
import { saltosDeTitulo } from "@/tests/titulos";

// hoisted porque a fábrica do vi.mock roda antes das declarações do módulo
const rota = vi.hoisted(() => ({ id: "conc-1", busca: "", empresa: "empresa-a" }));
const navegar = vi.hoisted(() => ({ push: vi.fn() }));
// aprovar e rejeitar justificativas é do admin e do gestor (backend #132); o padrão é quem pode
const podeFechar = vi.hoisted(() => ({ valor: true }));
// o nome de quem está logado: só quem aprovou desfaz a aprovação (backend #164)
const nomeLogado = vi.hoisted(() => ({ valor: "" }));
vi.mock("../../conta", async (original) => ({
  ...(await original<typeof import("../../conta")>()),
  usePodeFechar: () => podeFechar.valor,
  useNome: () => nomeLogado.valor,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: rota.id, empresa: rota.empresa }),
  useSearchParams: () => new URLSearchParams(rota.busca),
  useRouter: () => ({ push: navegar.push }),
}));

const carregarConciliacao = vi.fn();
const registrarDecisao = vi.fn();
vi.mock("../acoes", () => ({
  // um backend anterior ao #196: sem a rota dos fatos, o painel segue como estava
  carregarDetalhesDaDivergencia: async () => ({ ok: false, status: 404, erro: "Não encontrada." }),
  carregarConciliacao: (...args: unknown[]) => carregarConciliacao(...args),
  // a tela carrega pela rodada; aqui ela embrulha a carga de sempre, sem rodada
  carregarConciliacaoEmRodadas: async (...args: unknown[]) => {
    const resposta = await carregarConciliacao(...args);
    return resposta.ok
      ? { ...resposta, dados: { rodada: null, rodadas: [], mudancas: null, fechamento: null, ...resposta.dados } }
      : resposta;
  },
  registrarDecisao: (...args: unknown[]) => registrarDecisao(...args),
  decidirLinhas: (...args: unknown[]) => decidirLinhas(...args),
  justificarLinhas: (...args: unknown[]) => justificarLinhas(...args),
  aprovarLote: (...args: unknown[]) => aprovarLote(...args),
  rejeitarLote: (...args: unknown[]) => rejeitarLote(...args),
  explicarDivergencia: (...args: unknown[]) => explicarDivergencia(...args),
}));
const explicarDivergencia = vi.fn();
const decidirLinhas = vi.fn();
const justificarLinhas = vi.fn();
const aprovarLote = vi.fn();
const rejeitarLote = vi.fn();

const BANCO = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const SISTEMA = "7a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d";

const buscarConciliacao = vi.fn();
const registrarDecisaoNoMock = vi.fn();
vi.mock("@/lib/mock-data", () => ({
  buscarConciliacao: (id: string) => buscarConciliacao(id),
  registrarDecisaoNoMock: (...args: unknown[]) => registrarDecisaoNoMock(...args),
  formatarMoeda: (valor: number) =>
    valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
}));

function decisao(tipo: Decisao["tipo"], rodada = 1): Decisao {
  return {
    tipo,
    texto: tipo === "justificada" ? "Juros de dois dias de atraso." : null,
    autor: "Eduardo Sichelero",
    em: "2026-09-30T13:12:00Z",
    rodada,
  };
}

const conciliacaoEmAndamento: Conciliacao = {
  id: "conc-1",
  mes: "Setembro 2026",
  status: "em_andamento",
  linhas: [
    {
      id: "lc-1",
      descricao: "Boleto Aço Norte Bobinas",
      data: "04/09",
      valorBanco: 12640,
      valorSistema: 12604,
      status: "divergente_valor",
      explicacao: "Juros de dois dias de atraso não lançados no sistema.",
      historico: [{ quando: "04/09", evento: "Pago no banco com juros de atraso" }],
    },
  ],
};

const conciliacaoFechada: Conciliacao = {
  id: "conc-1",
  mes: "Setembro 2026",
  status: "fechada",
  linhas: [
    {
      id: "lc-1",
      descricao: "Boleto Aço Norte Bobinas",
      data: "04/09",
      valorBanco: 12640,
      valorSistema: 12604,
      status: "match_exato",
      explicacao: "Juros de dois dias de atraso não lançados no sistema.",
      historico: [{ quando: "04/09", evento: "Pago no banco com juros de atraso" }],
    },
  ],
};

const conciliacaoMista: Conciliacao = {
  id: "conc-1",
  mes: "Setembro 2026",
  status: "em_andamento",
  linhas: [
    {
      id: "lc-1",
      descricao: "Pagamento batido",
      data: "02/09",
      valorBanco: 7300,
      valorSistema: 7300,
      status: "match_exato",
      explicacao: null,
      historico: [],
    },
    {
      id: "lc-2",
      descricao: "Boleto Aço Norte Bobinas",
      data: "04/09",
      valorBanco: 12640,
      valorSistema: 12604,
      status: "divergente_valor",
      explicacao: "Juros de dois dias de atraso não lançados no sistema.",
      historico: [],
    },
  ],
};

// uma conciliação do backend com três categorias em revisão, para o relatório
const conciliacaoDoRelatorio: Conciliacao = {
  ...conciliacaoMista,
  id: BANCO,
  extratoSistemaId: SISTEMA,
  linhas: [
    ...conciliacaoMista.linhas,
    {
      id: "lc-3",
      descricao: "Tarifa pacote de serviços",
      data: "05/09",
      valorBanco: -89.9,
      valorSistema: null,
      status: "tarifa_bancaria",
      explicacao: null,
      historico: [],
    },
    {
      id: "lc-4",
      descricao: "Tarifa TED",
      data: "06/09",
      valorBanco: -12.5,
      valorSistema: null,
      status: "tarifa_bancaria",
      explicacao: null,
      historico: [],
    },
  ],
};

// O React monta o bloco em quatro trechos de 50. Com a suíte em paralelo, o jsdom
// pode levar mais de um segundo (o limite padrão do waitFor) para exibir as 200 linhas.
function aguardarBlocoCompleto(raiz: ParentNode) {
  return waitFor(() => expect(raiz.querySelectorAll("tr[data-chave-linha]").length).toBe(200), { timeout: 5000 });
}

// o que a tela baixa depois da abertura chega antes dos testes, como para quem já está nela
beforeAll(() => Promise.all(Object.values(pedacos).map((pedaco) => pedaco.preparar())), 30_000);

describe("ConciliacaoPage", () => {
  beforeEach(() => {
    rota.id = "conc-1";
    rota.busca = "";
    rota.empresa = "empresa-a";
    // a categoria escolhida vai para a URL de verdade; cada teste começa sem ela
    window.history.replaceState(null, "", "/");
    buscarConciliacao.mockReset();
    carregarConciliacao.mockReset();
    registrarDecisao.mockReset();
    registrarDecisaoNoMock.mockReset();
    explicarDivergencia.mockReset();
    navegar.push.mockReset();
    window.localStorage.clear();
    delete document.documentElement.dataset.densidade;
  });

  it("lists comparison rows for a conciliação em andamento", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
    render(<ConciliacaoPage />);
    expect(await screen.findByText("Comparação direta")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
  });

  it("os títulos descem um nível de cada vez (#734)", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
    render(<ConciliacaoPage />);
    await screen.findByRole("heading", { level: 1 });
    expect(saltosDeTitulo()).toEqual([]);
  });

  it("splits the table into the bank sheet and the system sheet", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
    render(<ConciliacaoPage />);

    const banco = await screen.findByRole("columnheader", { name: "Extrato do banco" });
    // data, descrição e valor do banco ficam na mesma folha
    expect(banco).toHaveAttribute("colspan", "3");
    expect(banco.querySelector('[data-origem="banco"]')).not.toBeNull();
    const sistema = screen.getByRole("columnheader", { name: "Extrato do sistema" });
    // e a do sistema também: o mesmo lançamento pode ter outro dia e outro nome no ERP
    expect(sistema).toHaveAttribute("colspan", "3");
    expect(sistema.querySelector('[data-origem="sistema"]')).not.toBeNull();
    // o nome lido e o nome à vista são o mesmo (#734)
    expect(within(sistema).getByText("Extrato do sistema")).toBeInTheDocument();
  });

  it("shows the system's own date and description next to the bank's", async () => {
    buscarConciliacao.mockReturnValue({
      ...conciliacaoEmAndamento,
      linhas: [
        {
          ...conciliacaoEmAndamento.linhas[0],
          status: "match_tolerancia",
          dataSistema: "05/09",
          descricaoSistema: "Pagamento fornecedor Aço Norte",
        },
      ],
    });
    render(<ConciliacaoPage />);

    const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
    const celulas = within(linha).getAllByRole("cell");
    // o Intl separa "R$" do valor com espaço não separável
    const textos = celulas.map((celula) => celula.textContent?.replace(/\s/g, " "));
    expect(textos.slice(0, 4)).toEqual(["", "04/09", "Boleto Aço Norte Bobinas", "R$ 12.640,00"]);
    // depois da folha do sistema, só a coluna da conferência
    expect(textos.slice(5, 8)).toEqual(["05/09", "Pagamento fornecedor Aço Norte", "R$ 12.604,00"]);
  });

  it("puts the status between the two sheets, as the verdict on the pair", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
    render(<ConciliacaoPage />);

    await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" });
    const [, colunas, linha] = screen.getAllByRole("row");
    // a seta diz quem ordena: a data, de saída
    expect(within(colunas).getAllByRole("columnheader").map((coluna) => coluna.textContent)).toEqual([
      "",
      "Data▲",
      // "Desc." é o rótulo da tabela estreita, escondido do leitor de tela (#608)
      "DescriçãoDesc.↕",
      "Banco↕",
      "Status↕",
      "Data",
      "DescriçãoDesc.",
      "Sistema↕",
      // a conferência, no fim da linha
      "Visto",
    ]);
    expect(within(linha).getAllByRole("cell")[4]).toHaveAttribute("data-rotulo", "Status");
  });

  it("names the status in a few words, and keeps the full name for screen readers", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoMista);
    render(<ConciliacaoPage />);

    const divergente = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
    const status = within(divergente).getAllByRole("cell")[4];
    const curto = within(status).getByText("Valor diverge");
    expect(curto).toHaveClass("selo", "selo-risco");
    expect(curto).toHaveAttribute("aria-hidden", "true");
    expect(within(status).getByText("Valor diverge na mesma data")).toHaveClass("sr-only");

    // o que bateu também leva o selo, em verde: clientes acham mais fácil de ver
    const batida = screen.getByRole("button", { name: "Pagamento batido" }).closest("tr")!;
    expect(within(batida).getByText("Conciliado")).toHaveClass("selo", "selo-ok");
  });

  it("marks the field that diverges: the values when the value differs, the dates when the date does", async () => {
    buscarConciliacao.mockReturnValue({
      ...conciliacaoMista,
      linhas: [
        conciliacaoMista.linhas[1],
        {
          id: "lc-3",
          descricao: "DAS Simples Nacional",
          data: "25/09",
          dataSistema: "20/09",
          valorBanco: -1320,
          valorSistema: -1320,
          status: "divergente_data",
          explicacao: null,
          historico: [],
        },
      ],
    });
    render(<ConciliacaoPage />);

    const diverge = (celula: HTMLElement) => celula.hasAttribute("data-diverge");
    const valor = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
    // data, descrição, valor | status | data, descrição, valor | conferida
    expect(within(valor).getAllByRole("cell").map(diverge)).toEqual([
      false, false, false, true, false, false, false, true, false,
    ]);
    const data = screen.getByRole("button", { name: "DAS Simples Nacional" }).closest("tr")!;
    expect(within(data).getAllByRole("cell").map(diverge)).toEqual([
      false, true, false, false, false, true, false, false, false,
    ]);
    // o texto do campo vai numa marca, que acende de leve quando o ponteiro está na linha
    expect(within(valor).getByText(/12\.640,00/)).toHaveClass("marca-diverge");
    expect(within(data).getByText("20/09")).toHaveClass("marca-diverge");
  });

  it("marks the value on the side that has it in every other divergence, and nothing once justified", async () => {
    buscarConciliacao.mockReturnValue({
      ...conciliacaoMista,
      linhas: [
        { ...conciliacaoMista.linhas[1], decisao: decisao("justificada") },
        {
          id: "lc-3",
          descricao: "PIX sem par",
          data: "08/09",
          valorBanco: 4180,
          valorSistema: null,
          status: "sem_correspondencia",
          explicacao: null,
          historico: [],
        },
        {
          id: "lc-4",
          descricao: "Tarifa TED",
          data: "06/09",
          valorBanco: -12.5,
          valorSistema: null,
          status: "tarifa_bancaria",
          explicacao: null,
          historico: [],
        },
      ],
    });
    render(<ConciliacaoPage />);

    const diverge = (linha: HTMLElement) =>
      within(linha).getAllByRole("cell").map((celula) => celula.hasAttribute("data-diverge"));
    // data, descrição, valor | status | o lado do sistema numa célula só | conferida
    const falta = (await screen.findByRole("button", { name: "PIX sem par" })).closest("tr")!;
    expect(diverge(falta)).toEqual([false, false, false, true, false, false, false]);
    expect(within(falta).getByText(/4\.180,00/)).toHaveClass("marca-diverge");
    const tarifa = screen.getByRole("button", { name: "Tarifa TED" }).closest("tr")!;
    expect(diverge(tarifa)).toEqual([false, false, false, true, false, false, false]);
    const justificada = screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }).closest("tr")!;
    expect(diverge(justificada).some(Boolean)).toBe(false);
  });

  it("gives the full description on hover where the table cuts it to one line, unless the card already does", async () => {
    buscarConciliacao.mockReturnValue({
      ...conciliacaoMista,
      linhas: [
        {
          ...conciliacaoMista.linhas[0],
          descricao: "PIX RECEBIDO - CONSTRUTORA ALVO EMPREENDIMENTOS IMOBILIARIOS LTDA",
          descricaoSistema: "Recebimento NF 4521 - Construtora Alvo Empreendimentos Imobiliários Ltda",
        },
        conciliacaoMista.linhas[1],
      ],
    });
    render(<ConciliacaoPage />);

    const batida = (await screen.findByRole("button", { name: /^PIX RECEBIDO/ })).closest("tr")!;
    const [, , banco, , , , sistema] = within(batida).getAllByRole("cell");
    expect(banco).toHaveAttribute("title", "PIX RECEBIDO - CONSTRUTORA ALVO EMPREENDIMENTOS IMOBILIARIOS LTDA");
    expect(sistema).toHaveAttribute(
      "title",
      "Recebimento NF 4521 - Construtora Alvo Empreendimentos Imobiliários Ltda",
    );
    // a linha em revisão abre o cartão, que mostra as duas descrições inteiras: sem dica dupla
    const divergente = screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }).closest("tr")!;
    expect(within(divergente).getAllByRole("cell")[2]).not.toHaveAttribute("title");
  });

  it("widens the value column for a conciliação with values past the millions", async () => {
    buscarConciliacao.mockReturnValue({
      ...conciliacaoMista,
      linhas: [...conciliacaoMista.linhas, { ...conciliacaoMista.linhas[0], id: "lc-9", valorBanco: -12345678.9 }],
    });
    const { container } = render(<ConciliacaoPage />);

    await screen.findByText("Comparação direta");
    const tabela = container.querySelector("table")!;
    expect(tabela.style.getPropertyValue("--valor-largura")).toBe("11.28rem");
  });

  it("leaves the bank sheet empty when only the system has the lançamento, and opens it from there", async () => {
    buscarConciliacao.mockReturnValue({
      ...conciliacaoEmAndamento,
      linhas: [
        {
          ...conciliacaoEmAndamento.linhas[0],
          valorBanco: null,
          status: "sem_correspondencia",
          dataSistema: "04/09",
          descricaoSistema: "Boleto Aço Norte Bobinas",
        },
      ],
    });
    const user = userEvent.setup();
    render(<ConciliacaoPage />);

    const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
    // uma célula só no lugar de três traços: a folha diz que falta, não que está em branco
    const [, vazia, status] = within(linha).getAllByRole("cell");
    expect(vazia).toHaveTextContent("sem lançamento no banco");
    expect(vazia).toHaveAttribute("colspan", "3");
    expect(status).toHaveTextContent("Falta no banco");

    await user.click(within(linha).getByRole("button", { name: "Boleto Aço Norte Bobinas" }));
    expect(screen.getByRole("link", { name: "Abrir detalhe" })).toBeInTheDocument();
  });

  describe("the lançamento card on hover", () => {
    beforeEach(() => {
      vi.stubGlobal("matchMedia", (consulta: string) => ({ matches: consulta === "(hover: hover)" }));
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("shows both sides and the explanation of a line under review, like the landing", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
      await user.hover(linha);

      const cartao = screen.getByRole("tooltip");
      expect(cartao).toHaveTextContent("Lançamento · Valor diverge na mesma data");
      expect(within(cartao).getByText("Extrato do banco").nextSibling).toHaveTextContent("04/09 · R$ 12.640,00");
      expect(within(cartao).getByText("Extrato do sistema").nextSibling).toHaveTextContent("04/09 · R$ 12.604,00");
      expect(cartao).toHaveTextContent("Juros de dois dias de atraso não lançados no sistema.");
      expect(within(linha).getByRole("button", { name: "Boleto Aço Norte Bobinas" })).toHaveAccessibleDescription(
        /Valor diverge na mesma data/,
      );

      await user.unhover(linha);
      await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
    });

    it("não abre com o mouse quando a linha vira cartão: cobriria a caixa de seleção, a descrição e o Visto", async () => {
      // o modo cartão é do CSS (@container tela, até 680px): a linha deixa de ser table-row
      const cartoes = document.createElement("style");
      cartoes.textContent = "tbody tr { display: flex; }";
      document.head.append(cartoes);
      try {
        buscarConciliacao.mockReturnValue(conciliacaoMista);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
        await user.hover(linha);
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

        await user.click(within(linha).getByRole("checkbox", { name: /^Selecionar: .*Boleto Aço Norte Bobinas/ }));
        expect(within(linha).getByRole("checkbox", { name: /^Selecionar: .*Boleto Aço Norte Bobinas/ })).toBeChecked();
      } finally {
        cartoes.remove();
      }
    });

    it("stays open while the pointer travels from the line to the card, and closes when it leaves the card", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      render(<ConciliacaoPage />);

      const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
      fireEvent.mouseEnter(linha);
      const cartao = screen.getByRole("tooltip");
      fireEvent.mouseLeave(linha);
      fireEvent.mouseEnter(cartao);
      // bem mais que o tempo de atravessar o vão: com o ponteiro nele, o cartão não fecha
      await act(() => new Promise((pronto) => setTimeout(pronto, 300)));
      expect(screen.getByRole("tooltip")).toBeInTheDocument();

      fireEvent.mouseLeave(cartao);
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });

    it("fills the missing side from the other line the engine nearly matched, with the difference", async () => {
      // como o backend manda um "Valor diverge": cada lado numa linha, o outro em branco
      buscarConciliacao.mockReturnValue({
        ...conciliacaoMista,
        linhas: [
          { id: "b", descricao: "BOLETO FORNECEDOR GAMA", data: "06/07", dataISO: "2026-07-06", valorBanco: -3200, valorSistema: null, status: "divergente_valor", explicacao: null, historico: [] },
          { id: "s", descricao: "Pagamento Fornecedor Gama NF 77", data: "06/07", dataISO: "2026-07-06", dataSistema: "06/07", valorBanco: null, valorSistema: -3020, status: "divergente_valor", explicacao: null, historico: [] },
        ],
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.hover((await screen.findByRole("button", { name: "BOLETO FORNECEDOR GAMA" })).closest("tr")!);

      const cartao = screen.getByRole("tooltip");
      expect(within(cartao).getByText("Extrato do banco").nextSibling).toHaveTextContent("06/07 · -R$ 3.200,00");
      expect(within(cartao).getByText("Extrato do sistema").nextSibling).toHaveTextContent("06/07 · -R$ 3.020,00");
      expect(within(cartao).getByText("Diferença").nextSibling).toHaveTextContent("R$ 180,00");
    });

    it("stays quiet on lines that already matched", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.hover((await screen.findByRole("button", { name: "Pagamento batido" })).closest("tr")!);
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });

    it("fecha quando a linha dele sai da tabela, sem o mouse sair dela", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);
      await user.hover((await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!);
      expect(screen.getByRole("tooltip")).toBeInTheDocument();

      // a linha some da tabela: o navegador não manda mouseleave para um elemento removido
      fireEvent.click(screen.getByRole("button", { name: /^Justificadas/ }));
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /^Todos/ }));
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });

    it("opens for the keyboard too, and Escape closes it", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);
      const botao = await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" });

      act(() => botao.focus());
      expect(screen.getByRole("tooltip")).toBeInTheDocument();

      await user.keyboard("{Escape}");
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });

    // #369: no celular o cartão abria no foco do toque, por cima da descrição, e engolia o clique
    it("stays closed when the focus comes from a tap, so the first tap reaches the button", async () => {
      vi.stubGlobal("matchMedia", () => ({ matches: false }));
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      render(<ConciliacaoPage />);
      const botao = await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" });

      // o toque, na ordem do navegador: o ponteiro desce, o botão ganha o foco, e só depois vem o clique
      fireEvent.pointerDown(botao);
      act(() => botao.focus());
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

      fireEvent.click(botao);
      expect(screen.getByRole("link", { name: "Abrir detalhe" })).toBeInTheDocument();

      // fechar pelo botão devolve o foco à descrição: o cartão não volta por cima dela para o próximo toque
      const fechar = screen.getByRole("button", { name: "Fechar" });
      fireEvent.pointerDown(fechar);
      fireEvent.click(fechar);
      expect(botao).toHaveFocus();
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });

    it("gives way to the dialog when the line is clicked", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Abrir detalhe" })).toBeInTheDocument();
    });

    it("closes the dialog when the detail opens, since the detail opens in the panel over this page", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      await user.click(screen.getByRole("link", { name: "Abrir detalhe" }));
      expect(screen.queryByRole("link", { name: "Abrir detalhe" })).not.toBeInTheDocument();
    });
  });

  it("tags each row with the tone of its status, which colors the hover", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
    render(<ConciliacaoPage />);

    const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr");
    // valor diverge na mesma data: terracota, a cor de quem custa dinheiro
    expect(linha).toHaveAttribute("data-tom", "risco");
  });

  it("opens the transaction dialog with its explanation when a row is clicked", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
    const user = userEvent.setup();
    render(<ConciliacaoPage />);

    await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
    expect(
      screen.getByText("Juros de dois dias de atraso não lançados no sistema.")
    ).toBeInTheDocument();
  });

  describe("duplo clique na linha", () => {
    const linha = () => conciliacaoEmAndamento.linhas[0];

    it("abre o detalhe da linha direto, sem passar pelo espia", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
      navegar.push.mockReset();
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const tr = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
      // na data, fora do botão da descrição
      await user.dblClick(within(tr).getAllByRole("cell")[0]);
      expect(navegar.push).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`/${linha().id}(\\?|$)`)));
      expect(screen.queryByRole("link", { name: "Abrir detalhe" })).not.toBeInTheDocument();
    });

    it("na descrição, o segundo clique cai no espia que o primeiro abriu e vai ao detalhe", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
      navegar.push.mockReset();
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      const espia = screen.getByRole("link", { name: "Abrir detalhe" }).closest("dialog")!;
      // no navegador, a janela cobre a linha: o segundo clique (detail 2) chega nela
      fireEvent.click(espia, { detail: 2 });
      expect(navegar.push).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`/${linha().id}(\\?|$)`)));
      expect(screen.queryByRole("link", { name: "Abrir detalhe" })).not.toBeInTheDocument();
    });

    it("um clique simples no fundo do espia só fecha", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
      navegar.push.mockReset();
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      fireEvent.click(screen.getByRole("link", { name: "Abrir detalhe" }).closest("dialog")!, { detail: 1 });
      expect(navegar.push).not.toHaveBeenCalled();
      expect(screen.queryByRole("link", { name: "Abrir detalhe" })).not.toBeInTheDocument();
    });
  });

  it("peeks at a line in a native dialog, without an empty history, and gives the focus back", async () => {
    buscarConciliacao.mockReturnValue({
      ...conciliacaoEmAndamento,
      linhas: [{ ...conciliacaoEmAndamento.linhas[0], historico: [] }],
    });
    const user = userEvent.setup();
    render(<ConciliacaoPage />);

    const linha = await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" });
    await user.click(linha);

    const espia = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
    expect(espia.tagName).toBe("DIALOG");
    expect(within(espia).getByRole("heading", { level: 2, name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
    // o backend não registra eventos: sem evento, sem tabela "Quando / Evento" vazia
    expect(within(espia).queryByRole("columnheader", { name: "Quando" })).not.toBeInTheDocument();

    await user.click(within(espia).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(linha).toHaveFocus();

    // o Esc fecha na hora, e a mesma linha abre de novo
    await user.click(linha);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(linha);
    expect(screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" })).toHaveAttribute("open");
  });

  it("shows the fechamento success view when the conciliação is fechada", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoFechada);
    render(<ConciliacaoPage />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Setembro 2026 fechou sem divergência pendente." })
    ).toBeInTheDocument();
    expect(screen.getByText("Conciliados automaticamente")).toBeInTheDocument();
  });

  it("não fecha o mês pela comparação: fechar é do mês inteiro, em Fechamentos (#505)", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
    render(<ConciliacaoPage />);

    expect(await screen.findByText("Comparação direta")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Fechar mês" })).not.toBeInTheDocument();
  });

  it("shows not found message when conciliação does not exist", async () => {
    buscarConciliacao.mockReturnValue(null);
    render(<ConciliacaoPage />);
    expect(
      await screen.findByText("Esta conciliação não foi encontrada.")
    ).toBeInTheDocument();
    expect(document.querySelector("img")?.getAttribute("src")).toContain("mascote-lupa");
    expect(screen.getByRole("link", { name: "Ver as conciliações" })).toBeInTheDocument();
  });

  it("loads only the lines of the pair named in the URL, and keeps it in the link to a line", async () => {
    rota.id = BANCO;
    rota.busca = `sistema=${SISTEMA}`;
    carregarConciliacao.mockResolvedValue({
      ok: true,
      dados: {
        conciliacao: { ...conciliacaoEmAndamento, id: BANCO, extratoSistemaId: SISTEMA },
        truncada: false,
      },
    });
    const user = userEvent.setup();
    render(<ConciliacaoPage />);

    await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));

    expect(carregarConciliacao).toHaveBeenCalledWith(BANCO, SISTEMA);
    expect(screen.getByRole("link", { name: "Abrir detalhe" })).toHaveAttribute(
      "href",
      `/conciliacoes/${BANCO}/lc-1?sistema=${SISTEMA}`,
    );
  });

  it("has no CSV export in the header, not even for a conciliação from the backend", async () => {
    rota.id = BANCO;
    rota.busca = `sistema=${SISTEMA}`;
    carregarConciliacao.mockResolvedValue({
      ok: true,
      dados: {
        conciliacao: { ...conciliacaoMista, id: BANCO, extratoSistemaId: SISTEMA },
        truncada: false,
      },
    });
    render(<ConciliacaoPage />);

    // espera a conciliação do backend chegar: antes dela o cabeçalho não tem o que exportar
    expect(await screen.findByRole("button", { name: "Só revisão (1)" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Exportar CSV/ })).not.toBeInTheDocument();
  });

  it("has no CSV for the mock conciliação, which the backend does not know", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
    render(<ConciliacaoPage />);

    expect(await screen.findByText("Comparação direta")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Exportar CSV/ })).not.toBeInTheDocument();
  });

  describe("the rounds of a conciliação", () => {
    const RODADA_2 = {
      numero: 2,
      total: 2,
      extratoSistemaId: SISTEMA,
      arquivoSistema: "erp-setembro-v2.csv",
      executadaEm: "2026-09-24T17:02:00Z",
    };

    function doBackend(extra: Record<string, unknown>) {
      rota.id = BANCO;
      carregarConciliacao.mockResolvedValue({
        ok: true,
        dados: {
          conciliacao: { ...conciliacaoMista, id: BANCO, extratoSistemaId: SISTEMA },
          truncada: false,
          ...extra,
        },
      });
    }

    it("says the round in the context line when there is more than one", async () => {
      doBackend({ rodada: RODADA_2 });
      const { unmount } = render(<ConciliacaoPage />);
      expect(await screen.findByText(/rodada 2 · erp-setembro-v2\.csv, 24\/09\/2026 14:02/)).toBeInTheDocument();
      unmount();

      doBackend({ rodada: { ...RODADA_2, numero: 1, total: 1 } });
      render(<ConciliacaoPage />);
      await screen.findByText("Comparação direta");
      expect(screen.queryByText(/rodada/)).not.toBeInTheDocument();
    });

    it("warns about an old round and leads to the latest", async () => {
      doBackend({ rodada: { ...RODADA_2, numero: 1 } });
      render(<ConciliacaoPage />);

      const aviso = await screen.findByText(/Rodada 1 de 2/);
      expect(aviso.closest("[role=status]")).not.toBeNull();
      expect(screen.getByRole("link", { name: "ver a mais recente" })).toHaveAttribute("href", `/conciliacoes/${BANCO}`);
    });

    it("offers a new version of the system extrato only on the latest round of a real conciliação", async () => {
      const nome = "Enviar nova versão do extrato do sistema";
      doBackend({ rodada: RODADA_2 });
      const primeira = render(<ConciliacaoPage />);
      expect(await screen.findByRole("button", { name: nome })).toBeInTheDocument();
      primeira.unmount();

      // rodada passada é só para ler
      doBackend({ rodada: { ...RODADA_2, numero: 1 } });
      const antiga = render(<ConciliacaoPage />);
      await screen.findByText(/Rodada 1 de 2/);
      expect(screen.queryByRole("button", { name: nome })).not.toBeInTheDocument();
      antiga.unmount();

      // o mock não tem extrato para versionar
      rota.id = "conc-1";
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      render(<ConciliacaoPage />);
      await screen.findByText("Comparação direta");
      expect(screen.queryByRole("button", { name: nome })).not.toBeInTheDocument();
    });

    it("counts what changed since the previous round", async () => {
      doBackend({ rodada: RODADA_2, mudancas: { passaramABater: 4, continuamDivergindo: 2, novas: 1 } });
      const { unmount } = render(<ConciliacaoPage />);
      expect(
        await screen.findByText("Desde a rodada 1: 4 deixaram de divergir · 2 continuam divergindo · 1 nova divergência"),
      ).toBeInTheDocument();
      unmount();

      doBackend({ rodada: RODADA_2, mudancas: { passaramABater: 1, continuamDivergindo: 1, novas: 3 } });
      render(<ConciliacaoPage />);
      expect(
        await screen.findByText("Desde a rodada 1: 1 deixou de divergir · 1 continua divergindo · 3 novas divergências"),
      ).toBeInTheDocument();
    });

    describe("the line of rounds", () => {
      const RODADAS = [
        { numero: 1, total: 3, extratoSistemaId: "sis-1", arquivoSistema: "erp-setembro.csv", executadaEm: "2026-09-23T17:02:00Z" },
        { numero: 2, total: 3, extratoSistemaId: "sis-2", arquivoSistema: "erp-setembro-v2.csv", executadaEm: "2026-09-24T17:02:00Z" },
        { numero: 3, total: 3, extratoSistemaId: SISTEMA, arquivoSistema: "erp-setembro-v3.csv", executadaEm: "2026-09-25T17:02:00Z" },
      ];
      const nomeDaLinha = "Rodadas desta conciliação";

      it("draws each round as a step: the others lead to their round, the open one is marked", async () => {
        doBackend({ rodada: RODADAS[2], rodadas: RODADAS, mudancas: { passaramABater: 1, continuamDivergindo: 9, novas: 0 } });
        render(<ConciliacaoPage />);

        const linha = await screen.findByRole("navigation", { name: nomeDaLinha });
        expect(within(linha).getByRole("link", { name: "Rodada 1 · erp-setembro.csv, 23/09/2026 14:02" })).toHaveAttribute(
          "href",
          `/conciliacoes/${BANCO}?sistema=sis-1`,
        );
        expect(
          within(linha).getByRole("link", { name: "Rodada 2 · erp-setembro-v2.csv, 24/09/2026 14:02" }),
        ).toHaveAttribute("href", `/conciliacoes/${BANCO}?sistema=sis-2`);
        // a aberta não leva a lugar nenhum: é onde a pessoa está
        const aberta = within(linha).getByText("Rodada 3 · erp-setembro-v3.csv, 25/09/2026 14:02");
        expect(aberta.closest("[aria-current]")).toHaveAttribute("aria-current", "step");
        expect(within(linha).queryByRole("link", { name: /^Rodada 3/ })).not.toBeInTheDocument();
      });

      it("a outra rodada abre no mesmo filtro e na mesma ordem, e em Todas na direção (#559, #714)", async () => {
        doBackend({ rodada: RODADAS[2], rodadas: RODADAS });
        rota.busca = `sistema=${SISTEMA}&status=revisao&direcao=saidas&ordem=-valorBanco`;
        const { unmount } = render(<ConciliacaoPage />);
        const linha = await screen.findByRole("navigation", { name: nomeDaLinha });
        expect(within(linha).getByRole("link", { name: /^Rodada 1/ })).toHaveAttribute(
          "href",
          `/conciliacoes/${BANCO}?sistema=sis-1&status=revisao&ordem=-valorBanco`,
        );
        unmount();

        doBackend({ rodada: RODADAS[0], rodadas: RODADAS });
        rota.busca = "sistema=sis-1&status=revisao&direcao=saidas&ordem=-valorBanco";
        render(<ConciliacaoPage />);
        const mesmoRecorte = `/conciliacoes/${BANCO}?status=revisao&ordem=-valorBanco`;
        expect(await screen.findByRole("link", { name: "ver a mais recente" })).toHaveAttribute("href", mesmoRecorte);
        expect(screen.getByRole("link", { name: /^Rodada 3/ })).toHaveAttribute("href", mesmoRecorte);
      });

      it("ends at the month's closing, saying how much is left", async () => {
        // conciliacaoMista: uma linha batida e uma que pede revisão
        doBackend({ rodada: RODADAS[2], rodadas: RODADAS });
        const { unmount } = render(<ConciliacaoPage />);
        const linha = await screen.findByRole("navigation", { name: nomeDaLinha });
        expect(within(linha).getByRole("link", { name: "Fechamento: falta 1" })).toHaveAttribute(
          "href",
          "/fechamentos?mes=2026-09",
        );
        unmount();

        carregarConciliacao.mockResolvedValue({
          ok: true,
          dados: {
            conciliacao: { ...conciliacaoMista, id: BANCO, extratoSistemaId: SISTEMA, linhas: [conciliacaoMista.linhas[0]] },
            truncada: false,
            rodada: RODADAS[2],
            rodadas: RODADAS,
          },
        });
        render(<ConciliacaoPage />);
        expect(
          within(await screen.findByRole("navigation", { name: nomeDaLinha })).getByRole("link", {
            name: "Fechamento: pronto para fechar",
          }),
        ).toBeInTheDocument();
      });

      it("shows the line on an old round too, with that round marked and the latest a link", async () => {
        doBackend({ rodada: RODADAS[0], rodadas: RODADAS });
        render(<ConciliacaoPage />);

        const linha = await screen.findByRole("navigation", { name: nomeDaLinha });
        expect(within(linha).getByText("Rodada 1 · erp-setembro.csv, 23/09/2026 14:02").closest("[aria-current]")).toHaveAttribute(
          "aria-current",
          "step",
        );
        // a mais recente pelo endereço só do banco, como o "ver a mais recente"
        expect(within(linha).getByRole("link", { name: /^Rodada 3/ })).toHaveAttribute("href", `/conciliacoes/${BANCO}`);
        // a conta do que falta é da rodada que vale, não da que se está lendo
        expect(within(linha).getByRole("link", { name: "Fechamento" })).toHaveAttribute("href", "/fechamentos?mes=2026-09");
      });

      it("has no line without rounds, as in the mock", async () => {
        buscarConciliacao.mockReturnValue(conciliacaoMista);
        render(<ConciliacaoPage />);

        await screen.findByText("Comparação direta");
        expect(screen.queryByRole("navigation", { name: nomeDaLinha })).not.toBeInTheDocument();
      });
    });
  });

  it("treats an empty pair in the URL as no pair at all", async () => {
    rota.id = BANCO;
    rota.busca = "sistema=";
    carregarConciliacao.mockResolvedValue({
      ok: true,
      dados: { conciliacao: { ...conciliacaoEmAndamento, id: BANCO }, truncada: false },
    });
    render(<ConciliacaoPage />);

    expect(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
    expect(carregarConciliacao).toHaveBeenCalledWith(BANCO, undefined);
  });

  it("shows a skeleton while the backend has not answered yet", () => {
    // id em formato UUID: é o que faz a tela buscar no backend em vez do mock,
    // e é o único caminho em que existe uma espera de verdade para mostrar
    rota.id = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
    carregarConciliacao.mockReturnValue(new Promise(() => {}));
    const { container } = render(<ConciliacaoPage />);
    expect(container.querySelector("[aria-busy=\"true\"]")).not.toBeNull();
  });

  it("does not call it not found when the backend is down", async () => {
    rota.id = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
    carregarConciliacao.mockResolvedValue({ ok: false, status: 503, erro: "x" });
    render(<ConciliacaoPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar a conciliação.");
    expect(screen.queryByText("Esta conciliação não foi encontrada.")).not.toBeInTheDocument();
  });

  it("offers a reload instead of an endless skeleton when the backend call throws", async () => {
    // a Server Action lançou (rede, deploy novo no meio) em vez de devolver um Resultado
    rota.id = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
    carregarConciliacao.mockRejectedValue(new Error("Failed to fetch"));
    const { container } = render(<ConciliacaoPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar a conciliação.",
    );
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(container.querySelector("[aria-busy=\"true\"]")).toBeNull();
  });

  it("filters down to the linhas that need review", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoMista);
    const user = userEvent.setup();
    render(<ConciliacaoPage />);

    expect(await screen.findByRole("button", { name: "Pagamento batido" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Só revisão (1)" }));

    expect(screen.queryByRole("button", { name: "Pagamento batido" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
  });

  it("explains an empty filter result", async () => {
    buscarConciliacao.mockReturnValue({
      ...conciliacaoMista,
      linhas: conciliacaoMista.linhas.filter((linha) => linha.status === "match_exato"),
    });
    const user = userEvent.setup();
    render(<ConciliacaoPage />);

    const filtro = await screen.findByRole("button", { name: "Só revisão (0)" });
    expect(screen.getByRole("combobox", { name: "Ordenar lançamentos por" })).toBeInTheDocument();

    await user.click(filtro);
    expect(screen.getByText(/todos os lançamentos foram conciliados/)).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Ordenar lançamentos por" })).not.toBeInTheDocument();
  });

  describe("maior valor em aberto (#558)", () => {
    const pesos: Conciliacao = {
      ...conciliacaoMista,
      linhas: [
        ...conciliacaoMista.linhas,
        { id: "lc-3", descricao: "Tarifa TED", data: "05/09", valorBanco: -2.5, valorSistema: null, status: "tarifa_bancaria", explicacao: null, historico: [] },
        { id: "lc-4", descricao: "Pagamento fornecedor", data: "10/09", valorBanco: -45000, valorSistema: null, status: "sem_correspondencia", explicacao: null, historico: [] },
        { id: "lc-5", descricao: "Recebimento cliente", data: "12/09", valorBanco: null, valorSistema: 30000, status: "sem_correspondencia", explicacao: null, historico: [] },
      ],
    };
    const descricoes = ["Pagamento batido", "Boleto Aço Norte Bobinas", "Tarifa TED", "Pagamento fornecedor", "Recebimento cliente"];
    const ordemNaTela = () =>
      screen
        .getAllByRole("button", { name: new RegExp(`^(${descricoes.join("|")})$`) })
        .map((botao) => botao.textContent);

    it("põe as maiores divergências no topo pelo botão da tabela, e o cabeçalho volta à ordem dele", async () => {
      buscarConciliacao.mockReturnValue(pesos);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const botao = await screen.findByRole("button", { name: "Maior valor em aberto primeiro" });
      expect(botao).toHaveAttribute("aria-pressed", "false");
      await user.click(botao);

      expect(botao).toHaveAttribute("aria-pressed", "true");
      expect(ordemNaTela()).toEqual([
        "Pagamento fornecedor",
        "Recebimento cliente",
        "Boleto Aço Norte Bobinas",
        "Tarifa TED",
        "Pagamento batido",
      ]);

      await user.click(screen.getAllByRole("button", { name: /^Descrição/ })[0]);
      expect(botao).toHaveAttribute("aria-pressed", "false");
      expect(ordemNaTela()[0]).toBe("Boleto Aço Norte Bobinas");
    });

    it("tem a opção nos controles dos cartões, que começa do maior", async () => {
      buscarConciliacao.mockReturnValue(pesos);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.selectOptions(await screen.findByRole("combobox", { name: "Ordenar lançamentos por" }), "valorEmAberto");

      expect(screen.getByRole("option", { name: "Maior valor em aberto" })).toHaveProperty("selected", true);
      expect(screen.getByRole("button", { name: "Ordem decrescente" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Maior valor em aberto primeiro" })).toHaveAttribute("aria-pressed", "true");
      expect(ordemNaTela().slice(0, 2)).toEqual(["Pagamento fornecedor", "Recebimento cliente"]);

      // invertida, começa do menor: o botão da tabela deixa de dizer "maior primeiro"
      await user.click(screen.getByRole("button", { name: "Ordem decrescente" }));
      expect(screen.getByRole("button", { name: "Maior valor em aberto primeiro" })).toHaveAttribute("aria-pressed", "false");
      expect(ordemNaTela()[0]).toBe("Tarifa TED");
    });
  });

  it("shows the bank's initial balance in the bank column header", async () => {
    buscarConciliacao.mockReturnValue({
      ...conciliacaoMista,
      saldo: { inicial: 100, final: 7467.15, data: "2026-10-01" },
    });
    render(<ConciliacaoPage />);

    const banco = await screen.findByRole("columnheader", { name: "Extrato do banco" });
    expect(within(banco).getByText("Saldo inicial")).toBeInTheDocument();
    expect(banco).toHaveTextContent(/R\$\s*100,00/);
    // o nome é só "Extrato do banco"; o leitor de tela ouve o saldo inicial como descrição
    expect(banco).toHaveAccessibleDescription(/Saldo inicial\s*R\$\s*100,00/);
  });

  it("mostra o saldo final no pé da coluna do banco, mesmo com filtro vazio", async () => {
    buscarConciliacao.mockReturnValue({
      ...conciliacaoMista,
      saldo: { inicial: 100, final: 7467.15, data: "2026-10-01" },
    });
    const user = userEvent.setup();
    render(<ConciliacaoPage />);

    const tabela = await screen.findByRole("table");
    const pe = tabela.querySelector<HTMLElement>("tfoot[role='rowgroup']")!;
    expect(pe).toBeInTheDocument();
    expect(within(pe).getByRole("cell", { name: /Saldo final em 01\/10\/2026/ })).toHaveClass("folha-banco");

    await user.click(screen.getByRole("button", { name: "Justificadas (0)" }));
    // um filtro sem nenhuma linha não tira o saldo: ele é do extrato, não das linhas à vista
    // (o tbody fica vazio de verdade: o CSS tira o filete duplo do pé por tbody:empty)
    expect(tabela.querySelector("tbody")).toBeEmptyDOMElement();
    expect(within(tabela.querySelector("tfoot[role='rowgroup']")!).getByText(/Saldo final em/)).toBeInTheDocument();
    expect(within(screen.getByRole("columnheader", { name: /Extrato do banco/ })).getByText("Saldo inicial")).toBeInTheDocument();
  });

  it("mostra saldo não informado uma vez, no pé da folha do banco", async () => {
    buscarConciliacao.mockReturnValue({ ...conciliacaoMista, saldo: null });
    render(<ConciliacaoPage />);

    const tabela = await screen.findByRole("table");
    expect(within(screen.getByRole("columnheader", { name: "Extrato do banco" })).queryByText("Saldo não informado no arquivo")).not.toBeInTheDocument();
    expect(within(tabela).getAllByText("Saldo não informado no arquivo")).toHaveLength(1);
    expect(within(tabela.querySelector("tfoot[role='rowgroup']")!).getByText("Saldo não informado no arquivo")).toBeInTheDocument();
  });

  it("não menciona saldo quando o backend ainda não envia o campo", async () => {
    buscarConciliacao.mockReturnValue({ ...conciliacaoMista, saldo: undefined });
    render(<ConciliacaoPage />);

    await screen.findByRole("table");
    expect(screen.queryByText(/Saldo inicial|Saldo final|Saldo não informado no arquivo/)).not.toBeInTheDocument();
  });

  describe("o saldo do sistema e a diferença entre as folhas", () => {
    beforeEach(() => buscarConciliacao.mockReturnValue({
      ...conciliacaoMista,
      saldo: { inicial: 100, final: 7467.15, data: "2026-10-01" },
      saldoSistema: { inicial: 1250.75, final: 7454.81, data: "2026-10-01" },
      diferencaSaldo: { valor: 12.34, motivo: null },
    }));

    it("passa os dois saldos e a diferença para a faixa do celular", async () => {
      render(<ConciliacaoPage />);
      const faixa = await screen.findByRole("region", { name: "Saldos dos extratos" });
      expect(faixa).toHaveClass("saldo-faixa-celular");
      expect(faixa).toHaveTextContent(/BancoSaldo final em 01\/10\/2026\s*R\$\s*7\.467,15/);
      expect(faixa).toHaveTextContent(/SistemaSaldo final em 01\/10\/2026\s*R\$\s*7\.454,81/);
      expect(faixa).toHaveTextContent(/Diferença\s*R\$\s*12,34/);
    });

    it("mostra o saldo inicial no cabeçalho do sistema como descrição acessível", async () => {
      render(<ConciliacaoPage />);
      const sistema = await screen.findByRole("columnheader", { name: "Extrato do sistema" });
      expect(within(sistema).getByText("Saldo inicial")).toBeInTheDocument();
      expect(sistema).toHaveTextContent(/R\$\s*1\.250,75/);
      expect(sistema).toHaveAttribute("aria-describedby", "saldo-inicial-do-sistema");
      expect(sistema).toHaveAccessibleDescription(/Saldo inicial\s*R\$\s*1\.250,75/);
    });

    it("mostra o saldo final do sistema e a diferença no eixo, mesmo sem linhas no filtro", async () => {
      const user = userEvent.setup();
      render(<ConciliacaoPage />);
      const tabela = await screen.findByRole("table");
      const pe = tabela.querySelector("tfoot")!;
      const sistema = pe.querySelector(".folha-sistema")!;
      expect(sistema).toHaveTextContent(/Saldo final em 01\/10\/2026\s*R\$\s*7\.454,81/);
      const eixo = within(pe).getByRole("cell", { name: /Diferença/ });
      expect(eixo).toHaveClass("folha-fora");
      expect(eixo).not.toHaveAttribute("aria-hidden");
      expect(eixo.querySelector("strong")).toHaveTextContent(/R\$\s*12,34/);

      await user.click(screen.getByRole("button", { name: "Justificadas (0)" }));
      expect(tabela.querySelector("tbody")).toBeEmptyDOMElement();
      expect(sistema).toBeInTheDocument();
      expect(eixo).toBeInTheDocument();
    });

    it("sem saldoSistema, deixa a coluna como no backend antigo", async () => {
      buscarConciliacao.mockReturnValue({ ...conciliacaoMista, saldo: { inicial: 100, final: 7467.15, data: "2026-10-01" } });
      render(<ConciliacaoPage />);
      const sistema = await screen.findByRole("columnheader", { name: "Extrato do sistema" });
      expect(sistema).not.toHaveTextContent(/Saldo/);
      // sem o saldo, o cabeçalho não aponta para um id que não existe
      expect(sistema).not.toHaveAttribute("aria-describedby");
      const pe = screen.getByRole("table").querySelector("tfoot")!;
      expect(pe.querySelector(".folha-sistema")).toBeEmptyDOMElement();
      expect(pe.children[0].children[2]).toHaveAttribute("aria-hidden", "true");
    });

    it("com saldoSistema null, avisa só no pé do sistema e deixa o eixo vazio", async () => {
      buscarConciliacao.mockReturnValue({ ...conciliacaoMista, saldoSistema: null, diferencaSaldo: { valor: null, motivo: "sem_saldo_sistema" } });
      render(<ConciliacaoPage />);
      const sistema = await screen.findByRole("columnheader", { name: "Extrato do sistema" });
      expect(sistema).not.toHaveTextContent(/Saldo/);
      const pe = screen.getByRole("table").querySelector("tfoot")!;
      expect(pe.querySelector(".folha-sistema")).toHaveTextContent("Saldo não informado no arquivo");
      expect(pe.children[0].children[2]).toBeEmptyDOMElement();
      expect(pe.children[0].children[2]).toHaveAttribute("aria-hidden", "true");
    });

    it("mantém o rodapé quando só o sistema tem o campo de saldo", async () => {
      buscarConciliacao.mockReturnValue({ ...conciliacaoMista, saldoSistema: { inicial: null, final: 0, data: "2026-10-01" } });
      render(<ConciliacaoPage />);
      const pe = (await screen.findByRole("table")).querySelector("tfoot")!;
      expect(pe).toBeInTheDocument();
      expect(pe.querySelector(".folha-banco")).toBeEmptyDOMElement();
      expect(pe.querySelector(".folha-sistema")).toHaveTextContent(/Saldo final em 01\/10\/2026\s*R\$\s*0,00/);
    });

    it.each([
      { diferenca: { valor: 0, motivo: null }, texto: "Saldos finais batem" },
      { diferenca: { valor: null, motivo: "datas_diferentes" as const }, texto: "Saldos em datas diferentes" },
    ])("torna o eixo acessível quando mostra $texto", async ({ diferenca, texto }) => {
      buscarConciliacao.mockReturnValue({ ...conciliacaoMista, saldoSistema: { inicial: 0, final: 100, data: "2026-10-01" }, diferencaSaldo: diferenca });
      render(<ConciliacaoPage />);
      const pe = (await screen.findByRole("table")).querySelector("tfoot")!;
      expect(within(pe).getByRole("cell", { name: texto })).not.toHaveAttribute("aria-hidden");
    });
  });

  describe("the report grouped by category", () => {
    it("counts the five categories, with the money each leaves open", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      render(<ConciliacaoPage />);

      const relatorio = await screen.findByRole("region", { name: "Divergências por categoria" });
      const categorias = within(relatorio).getAllByRole("button");
      expect(categorias).toHaveLength(5);
      expect(categorias[0]).toHaveTextContent(/^Valor diverge na mesma data\s*1\s*R\$\s36 em aberto$/);
      expect(relatorio).toHaveTextContent(/1 pendência · R\$\s36 em aberto/);
      // sem linha, não há o que abrir; o zero fica, apagado
      expect(within(relatorio).getByRole("button", { name: /Possível duplicidade/ })).toBeDisabled();
    });

    it("drills into a category: the table, the URL and the CSV follow it", async () => {
      rota.id = BANCO;
      rota.busca = `sistema=${SISTEMA}`;
      window.history.replaceState(null, "", `/conciliacoes/${BANCO}?sistema=${SISTEMA}`);
      carregarConciliacao.mockResolvedValue({
        ok: true,
        dados: { conciliacao: conciliacaoDoRelatorio, truncada: false },
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const tarifas = await screen.findByRole("button", { name: /Tarifa bancária/ });
      await user.click(tarifas);

      expect(tarifas).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Tarifa TED" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Boleto Aço Norte Bobinas" })).not.toBeInTheDocument();
      expect(window.location.search).toBe(`?sistema=${SISTEMA}&status=tarifa_bancaria`);

      // desligar volta ao que as cinco juntam
      await user.click(tarifas);
      expect(screen.getByRole("button", { name: "Só revisão (3)" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
      expect(window.location.search).toBe(`?sistema=${SISTEMA}&status=revisao`);
    });

    it("opens on the category named in the URL, and ignores one that is not a divergence", async () => {
      rota.id = BANCO;
      rota.busca = `sistema=${SISTEMA}&status=divergente_valor`;
      carregarConciliacao.mockResolvedValue({
        ok: true,
        dados: { conciliacao: conciliacaoDoRelatorio, truncada: false },
      });
      const { unmount } = render(<ConciliacaoPage />);

      expect(await screen.findByRole("button", { name: /Valor diverge na mesma data/ })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.queryByRole("button", { name: "Tarifa TED" })).not.toBeInTheDocument();
      unmount();

      rota.busca = `sistema=${SISTEMA}&status=duplicado`;
      const segunda = render(<ConciliacaoPage />);
      expect(await screen.findByText("Nenhuma linha em “Possível duplicidade” nesta conciliação.")).toBeInTheDocument();
      segunda.unmount();

      rota.busca = `sistema=${SISTEMA}&status=match_exato`;
      render(<ConciliacaoPage />);
      expect(await screen.findByRole("button", { name: "Todos (4)" })).toHaveAttribute("aria-pressed", "true");
    });
  });

  describe("checked and justified lines", () => {
    // do mock, onde as decisões ficam em memória: uma batida, uma justificada,
    // uma conferida e uma que ninguém olhou
    const comDecisoes: Conciliacao = {
      ...conciliacaoMista,
      linhas: [
        conciliacaoMista.linhas[0],
        { ...conciliacaoMista.linhas[1], decisao: decisao("justificada") },
        { ...conciliacaoDoRelatorio.linhas[2], decisao: decisao("conferida") },
        { ...conciliacaoDoRelatorio.linhas[3], decisao: null },
      ],
    };

    // do backend que guarda decisões: o campo vem em todos os itens, mesmo vazio
    const comCampo: Conciliacao = {
      ...conciliacaoDoRelatorio,
      linhas: conciliacaoDoRelatorio.linhas.map((linha) => ({ ...linha, chave: `b:${linha.id}`, decisao: null })),
    };

    const RODADA_2 = {
      numero: 2,
      total: 2,
      extratoSistemaId: SISTEMA,
      arquivoSistema: "erp-setembro-v2.csv",
      executadaEm: "2026-09-24T17:02:00Z",
    };

    function doBackend(conciliacao: Conciliacao, extra: Record<string, unknown> = {}) {
      rota.id = BANCO;
      carregarConciliacao.mockResolvedValue({
        ok: true,
        dados: {
          conciliacao: { ...conciliacao, id: BANCO, extratoSistemaId: SISTEMA },
          truncada: false,
          ...extra,
          rodada: extra.rodada === undefined ? RODADA_2 : extra.rodada,
          rodadas: extra.rodadas === undefined ? [RODADA_2] : extra.rodadas,
        },
      });
    }

    it("keeps the justified lines out of what needs review, and counts them apart", async () => {
      buscarConciliacao.mockReturnValue(comDecisoes);
      render(<ConciliacaoPage />);

      const relatorio = await screen.findByRole("region", { name: "Divergências por categoria" });
      expect(relatorio).toHaveTextContent(/2 pendências · R\$\s102 em aberto · 1 justificada/);
      // a justificada sai da categoria dela: o contador anda junto com o filtro
      expect(within(relatorio).getByRole("button", { name: /Valor diverge na mesma data/ })).toHaveTextContent(
        /^Valor diverge na mesma data\s*0\s*Sem valor em aberto$/,
      );
      expect(screen.getByRole("button", { name: "Todos (4)" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Só revisão (2)" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Justificadas (1)" })).toBeInTheDocument();
      expect(screen.getByText("1 de 2 conferidas")).toBeInTheDocument();
    });

    it("filters down to the justified lines, and out of them in review", async () => {
      buscarConciliacao.mockReturnValue(comDecisoes);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Justificadas (1)" }));
      expect(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Tarifa TED" })).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Só revisão (2)" }));
      expect(screen.queryByRole("button", { name: "Boleto Aço Norte Bobinas" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Tarifa pacote de serviços" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Tarifa TED" })).toBeInTheDocument();
    });

    it("filters as before when the backend does not keep decisions, and turns on when it sends the field", async () => {
      doBackend(conciliacaoMista);
      const { unmount } = render(<ConciliacaoPage />);
      expect(await screen.findByRole("button", { name: "Só revisão (1)" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Justificadas/ })).not.toBeInTheDocument();
      expect(screen.queryByText(/de \d+ conferidas?$/)).not.toBeInTheDocument();
      // sem onde gravar, a tela não oferece marcar
      expect(screen.queryByRole("button", { name: /como conferida$/ })).not.toBeInTheDocument();
      unmount();

      // o campo vem mesmo vazio quando o backend guarda decisões
      doBackend({ ...conciliacaoMista, linhas: conciliacaoMista.linhas.map((linha) => ({ ...linha, decisao: null })) });
      render(<ConciliacaoPage />);
      expect(await screen.findByRole("button", { name: "Justificadas (0)" })).toBeInTheDocument();
      expect(screen.getByText("0 de 1 conferida")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Marcar Boleto Aço Norte Bobinas como conferida" })).toBeInTheDocument();
    });

    it("sem rodadas carregadas, a comparação não oferece decidir", async () => {
      doBackend({ ...comCampo, linhas: comCampo.linhas.map((linha) => ({ ...linha, decisao: null })) }, {
        rodada: null,
        rodadas: [],
        mudancas: null,
        fechamento: null,
      });
      render(<ConciliacaoPage />);

      expect(await screen.findByText("Comparação direta")).toBeInTheDocument();
      // a caixa de seleção (#475) só soma e fica; o que decide (o Visto e o lote) não
      expect(screen.queryByRole("columnheader", { name: "Visto" })).not.toBeInTheDocument();
      expect(screen.queryAllByRole("button", { name: /como conferida$/ })).toHaveLength(0);
    });

    describe("a revisão quando tudo foi decidido", () => {
      const revisao = () => screen.queryByRole("region", { name: /^Tudo decidido|^Nenhuma divergência para decidir/ });
      const todasJustificadas: Conciliacao = {
        ...comCampo,
        linhas: comCampo.linhas.map((linha) => ({ ...linha, decisao: decisao("justificada", 2) })),
      };

      it("sem divergência, leva ao fechamento do mês (#505)", async () => {
        doBackend({ ...comCampo, linhas: comCampo.linhas.map((linha) => ({ ...linha, status: "match_exato" as const })) });
        render(<ConciliacaoPage />);

        const bloco = await screen.findByRole("region", { name: "Nenhuma divergência para decidir." });
        expect(within(bloco).getByRole("link", { name: "Ir para o fechamento" })).toHaveAttribute("href", "/fechamentos?mes=2026-09");
        expect(screen.queryByRole("button", { name: /^Fechar/ })).not.toBeInTheDocument();
      });

      it("decidir a última divergência mostra a revisão", async () => {
        const [primeira] = comCampo.linhas.filter((linha) => !linha.status.startsWith("match_"));
        doBackend({
          ...todasJustificadas,
          linhas: todasJustificadas.linhas.map((linha) => (linha.id === primeira.id ? { ...linha, decisao: null } : linha)),
        });
        registrarDecisao.mockResolvedValue({ ok: true, dados: decisao("justificada", 2) });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: primeira.descricao }));
        expect(revisao()).not.toBeInTheDocument();
        const janela = screen.getByRole("dialog", { name: primeira.descricao });
        expect(within(janela).getByLabelText("Justificativa")).toHaveAttribute("maxlength", "1000");
        expect(within(janela).getByText("0 de 1.000 caracteres")).toBeInTheDocument();
        await user.type(within(janela).getByLabelText("Justificativa"), "Juros de dois dias de atraso.");
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        await waitFor(() => expect(revisao()).toBeInTheDocument());
        expect(revisao()).toHaveTextContent("3 justificadas");

        // com a janela aberta (showModal) a página é inerte: o anúncio só entra quando ela fecha
        const anuncio = "Tudo decidido. A revisão está no topo da comparação.";
        expect(screen.queryByText(anuncio)).not.toBeInTheDocument();
        await user.click(within(janela).getByRole("button", { name: "Fechar" }));
        expect(await screen.findByText(anuncio)).toBeInTheDocument();
      });

      it("rever as justificadas mostra todas, mesmo com busca e direção escolhidas antes", async () => {
        doBackend(todasJustificadas);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        const busca = await screen.findByRole("searchbox", { name: "Buscar nesta conciliação" });
        await user.type(busca, "não existe");
        await user.click(screen.getByRole("button", { name: "Entradas" }));
        await user.click(within(revisao()!).getByRole("button", { name: "Rever as justificadas" }));
        expect(busca).toHaveValue("");
        expect(screen.getByRole("button", { name: "Todas" })).toHaveAttribute("aria-pressed", "true");
      });

      it("com mais de uma rodada, aparece junto da bandeira das rodadas", async () => {
        const RODADA_1 = { ...RODADA_2, numero: 1, extratoSistemaId: "00000000-0000-4000-8000-000000000001" };
        doBackend(todasJustificadas, { rodadas: [RODADA_1, RODADA_2] });
        render(<ConciliacaoPage />);

        expect(await screen.findByRole("link", { name: /Fechamento: pronto para fechar/ })).toBeInTheDocument();
        expect(revisao()).toBeInTheDocument();
      });

      it.each<[string, Record<string, unknown>]>([
        ["mês fechado", {
          fechamento: {
            competencia: "2026-09", estado: "fechado", ressalva: null, fechadoPor: "Maria", fechadoEm: "2026-10-06T15:20:00Z",
            reabertoPor: null, reabertoEm: null,
          },
        }],
        ["/fechamentos falhou", { fechamentoIndisponivel: true }],
        ["lista parcial", { truncada: true }],
        ["rodada passada", { rodada: { ...RODADA_2, numero: 1 } }],
      ])("sem revisão: %s", async (_caso, extra) => {
        doBackend(todasJustificadas, extra);
        render(<ConciliacaoPage />);
        expect(await screen.findByText("Comparação direta")).toBeInTheDocument();
        expect(revisao()).not.toBeInTheDocument();
      });

      it.each<[string, Record<string, unknown>]>([
        ["mês fechado", {
          fechamento: {
            competencia: "2026-09", estado: "fechado", ressalva: null, fechadoPor: "Maria", fechadoEm: "2026-10-06T15:20:00Z",
            reabertoPor: null, reabertoEm: null,
          },
        }],
        ["/fechamentos falhou", { fechamentoIndisponivel: true }],
      ])("a bandeira não diz pronto para fechar: %s", async (_caso, extra) => {
        const RODADA_1 = { ...RODADA_2, numero: 1, extratoSistemaId: "00000000-0000-4000-8000-000000000001" };
        doBackend(todasJustificadas, { rodadas: [RODADA_1, RODADA_2], ...extra });
        render(<ConciliacaoPage />);
        expect(await screen.findByRole("link", { name: "Fechamento" })).toBeInTheDocument();
        expect(screen.queryByText(/pronto para fechar/)).not.toBeInTheDocument();
      });

      it("sem revisão na demonstração do navegador", async () => {
        buscarConciliacao.mockReturnValue(todasJustificadas);
        render(<ConciliacaoPage />);
        expect(await screen.findByText("Comparação direta")).toBeInTheDocument();
        expect(revisao()).not.toBeInTheDocument();
      });

      it("com pendência, ou só conferida, o trabalho ainda é na conciliação", async () => {
        doBackend({
          ...todasJustificadas,
          linhas: todasJustificadas.linhas.map((linha) => (linha.id === "lc-4" ? { ...linha, decisao: decisao("conferida", 2) } : linha)),
        });
        render(<ConciliacaoPage />);
        expect(await screen.findByText("Comparação direta")).toBeInTheDocument();
        expect(revisao()).not.toBeInTheDocument();
      });

      it("o lote que decide as últimas mostra a faixa do pé uma vez, depois que a da seleção fecha", async ({ onTestFinished }) => {
        // o bloco está sempre fora da vista
        vi.stubGlobal(
          "IntersectionObserver",
          class {
            constructor(private cb: (entradas: { isIntersecting: boolean }[]) => void) {}
            observe() {
              this.cb([{ isIntersecting: false }]);
            }
            unobserve() {}
            disconnect() {}
          },
        );
        onTestFinished(() => { vi.unstubAllGlobals(); });
        const faixaDaRevisao = () => screen.queryAllByRole("region", { name: "Revisão da conciliação" });
        doBackend(comCampo);
        justificarLinhas.mockReset().mockResolvedValue({
          ok: true,
          dados: { processadas: 3, ignoradas: 0, porMotivo: { naoEncontrada: 0, naoDiverge: 0, repetida: 0, aprovada: 0 }, loteId: "l1" },
        });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        for (const caixa of await screen.findAllByRole("checkbox", { name: /^Selecionar: / })) await user.click(caixa);
        const selecao = screen.getByRole("region", { name: "Linhas selecionadas" });
        await user.click(within(selecao).getByRole("button", { name: "Justificar as 3 linhas selecionadas" }));
        await user.type(within(selecao).getByRole("textbox", { name: "Motivo da justificativa" }), "Juros do mês.");
        doBackend(todasJustificadas);
        await user.click(within(selecao).getByRole("button", { name: "Justificar" }));

        await waitFor(() => expect(faixaDaRevisao()).toHaveLength(1));
        expect(screen.queryByRole("region", { name: "Linhas selecionadas" })).not.toBeInTheDocument();
        // marcar outra linha troca uma faixa pela outra: nunca as duas
        await user.click(screen.getAllByRole("checkbox", { name: /^Selecionar: / })[0]);
        expect(faixaDaRevisao()).toHaveLength(0);
        await user.click(screen.getByRole("button", { name: "Limpar seleção" }));
        await user.click(screen.getByRole("button", { name: "Ver a revisão" }));
        expect(revisao()).toHaveFocus();
        expect(faixaDaRevisao()).toHaveLength(0);
      });

      it("Rever as justificadas aplica o filtro e leva o foco à pílula dele", async () => {
        doBackend(todasJustificadas);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        await user.click(await screen.findByRole("button", { name: "Rever as justificadas" }));
        const pilula = screen.getByRole("button", { name: "Justificadas (3)" });
        expect(pilula).toHaveAttribute("aria-pressed", "true");
        expect(pilula).toHaveFocus();
      });
    });

    it("locks checking, justifying and a new round in a closed month, and says how to open it again", async () => {
      doBackend(comCampo, {
        fechamento: {
          competencia: "2026-09",
          estado: "fechado",
          ressalva: null,
          fechadoPor: "Maria Financeiro",
          fechadoEm: "2026-10-06T15:20:00Z",
          reabertoPor: null,
          reabertoEm: null,
        },
      });
      render(<ConciliacaoPage />);

      const aviso = await screen.findByRole("status", { name: "Mês fechado" });
      expect(aviso).toHaveTextContent(
        "Setembro de 2026 está fechado. Para conferir, justificar ou conciliar de novo, reabra o fechamento.",
      );
      expect(within(aviso).getByRole("link", { name: "Ver o fechamento" })).toHaveAttribute(
        "href",
        "/fechamentos?mes=2026-09",
      );
      // fechado, o caminho para o mês seguinte fica ao lado do aviso (#505)
      expect(within(aviso).getByRole("link", { name: "Começar outubro" })).toHaveAttribute("href", "/conciliacoes/nova");
      // o que já foi decidido continua à vista; o que gravaria, não
      expect(screen.getByRole("button", { name: "Justificadas (0)" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /como conferida$/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Enviar nova versão do extrato do sistema" })).not.toBeInTheDocument();
    });

    it("com a conta inativa, esconde conferir, justificar e nova versão desde a entrada e diz por quê (#594)", async () => {
      doBackend(comCampo);
      // o provedor de verdade, com o conta_inativa do GET /me: o texto é o da conta, não o do papel
      const { ProvedorDaConta, CONTA_INATIVA_SO_LEITURA } = await vi.importActual<typeof import("../../conta")>("../../conta");
      render(
        <ProvedorDaConta preferencias={null} contaInativa>
          <ConciliacaoPage />
        </ProvedorDaConta>,
      );

      expect(await screen.findByText(CONTA_INATIVA_SO_LEITURA)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Justificadas (0)" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /como conferida$/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Justificar" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Enviar nova versão do extrato do sistema" })).not.toBeInTheDocument();
      expect(registrarDecisao).not.toHaveBeenCalled();
    });

    // o pé do saldo (#474) segue a coluna Visto, que some no mês fechado: uma célula a mais ou a menos
    // empurraria a folha do sistema para fora do lugar
    it.each([
      ["aberto", {}],
      ["fechado", { fechamento: { competencia: "2026-09", estado: "fechado", ressalva: null, fechadoPor: "Maria Financeiro", fechadoEm: "2026-10-06T15:20:00Z", reabertoPor: null, reabertoEm: null } }],
    ])("com o mês %s, o pé do saldo ocupa as mesmas colunas da tabela", async (_mes, extra) => {
      doBackend({ ...comCampo, saldo: { inicial: 100, final: 7467.15, data: "2026-10-01" } }, extra);
      render(<ConciliacaoPage />);

      await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" });
      const tabela = screen.getByRole("table");
      const colunas = (tr: Element) =>
        [...tr.children].reduce((total, celula) => total + ((celula as HTMLTableCellElement).colSpan || 1), 0);
      const doCabecalho = colunas(tabela.querySelector("thead tr:last-child")!);
      expect(colunas(tabela.querySelector("tfoot tr")!)).toBe(doCabecalho);
      for (const tr of tabela.querySelectorAll("tbody tr")) expect(colunas(tr)).toBe(doCabecalho);
    });

    it("sem o fechamento, a comparação esconde conferir, justificar e nova versão e mostra o aviso", async () => {
      doBackend(comCampo, {
        fechamento: null,
        fechamentoIndisponivel: true,
      });
      render(<ConciliacaoPage />);

      const aviso = (await screen.findByText(/^Não deu para saber se este mês está fechado/)).closest<HTMLElement>("[role=status]");
      expect(aviso).not.toBeNull();
      if (!aviso) return;
      expect(aviso).toHaveTextContent(
        "Não deu para saber se este mês está fechado. Conferir, justificar e enviar nova versão voltam quando carregar.",
      );
      expect(within(aviso).getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /como conferida$/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Justificar" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Enviar nova versão do extrato do sistema" })).not.toBeInTheDocument();
    });

    it("keeps the check in its own column at the end of the row, so the axis holds only the verdict", async () => {
      doBackend(comCampo);
      render(<ConciliacaoPage />);

      const caixa = await screen.findByRole("button", { name: "Marcar Boleto Aço Norte Bobinas como conferida" });
      const celula = caixa.closest("td")!;
      // a última célula da linha, com o nome da coluna para o cartão do celular
      expect(celula).toHaveAttribute("data-rotulo", "Visto");
      expect(celula).toBe(celula.parentElement!.lastElementChild);
      expect(caixa).toHaveAttribute("title", "Marcar como conferida");
      // o status fica sozinho no eixo
      const status = celula.parentElement!.querySelector(".celula-status") as HTMLElement;
      expect(within(status).queryByRole("button")).not.toBeInTheDocument();
      // a coluna tem nome: não é "selecionar a linha"
      // e o nome está escrito, curto ("Visto"), com a dica do que marcar (antes era só um ícone)
      const cabecalho = screen.getByRole("columnheader", { name: "Visto" });
      expect(cabecalho).toHaveTextContent("Visto");
      expect(cabecalho).toHaveAttribute("title", "Marque as divergências que você já olhou. As conciliadas não precisam.");
    });

    it("has no check column where nothing can be decided", async () => {
      doBackend(conciliacaoMista);
      render(<ConciliacaoPage />);
      expect(await screen.findByRole("button", { name: "Só revisão (1)" })).toBeInTheDocument();
      expect(screen.queryByRole("columnheader", { name: "Visto" })).not.toBeInTheDocument();
    });

    it("does not count a check from an earlier round when the line still diverges", async () => {
      doBackend({
        ...conciliacaoDoRelatorio,
        rodada: 2,
        linhas: [
          { ...conciliacaoDoRelatorio.linhas[2], decisao: decisao("conferida", 1) },
          { ...conciliacaoDoRelatorio.linhas[3], decisao: null },
        ],
      });
      render(<ConciliacaoPage />);

      expect(await screen.findByText("0 de 2 conferidas")).toBeInTheDocument();
    });

    it("explains an empty justified filter, and a review list emptied by justifications", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      const { unmount } = render(<ConciliacaoPage />);
      await user.click(await screen.findByRole("button", { name: "Justificadas (0)" }));
      expect(screen.getByText("Nenhuma linha justificada nesta conciliação.")).toBeInTheDocument();
      unmount();

      buscarConciliacao.mockReturnValue({
        ...conciliacaoMista,
        linhas: [conciliacaoMista.linhas[0], { ...conciliacaoMista.linhas[1], decisao: decisao("justificada") }],
      });
      render(<ConciliacaoPage />);
      await user.click(await screen.findByRole("button", { name: "Só revisão (0)" }));
      // não bateu tudo: o que sobrou está justificado
      expect(screen.getByText("Nada em revisão nesta competência: o que não foi conciliado está justificado.")).toBeInTheDocument();
      // sem nada a conferir, "0 de 0 conferidas" não diz nada
      expect(screen.queryByText(/de \d+ conferidas?$/)).not.toBeInTheDocument();
    });

    it("checks a line on the axis and unchecks it, kept by the mock", async () => {
      // o mock de verdade, guardado no navegador como o "Fechar mês"
      const real = await vi.importActual<typeof import("@/lib/mock-data")>("@/lib/mock-data");
      buscarConciliacao.mockImplementation(real.buscarConciliacao);
      registrarDecisaoNoMock.mockImplementation(real.registrarDecisaoNoMock);
      const criada = real.criarConciliacao();
      rota.id = criada.id;
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const caixa = await screen.findByRole("button", { name: "Marcar Boleto Aço Norte Bobinas como conferida" });
      expect(caixa).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByText("0 de 3 conferidas")).toBeInTheDocument();

      await user.click(caixa);
      expect(caixa).toHaveAttribute("aria-pressed", "true");
      expect(caixa.closest("tr")).toHaveAttribute("data-situacao", "conferida");
      expect(screen.getByText("1 de 3 conferidas")).toBeInTheDocument();
      expect(real.buscarConciliacao(criada.id)?.linhas.find((linha) => linha.id === "lc-2")?.decisao?.tipo).toBe(
        "conferida",
      );

      await user.click(caixa);
      expect(caixa).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByText("0 de 3 conferidas")).toBeInTheDocument();
    });

    it("checks right away, and puts the box back with the reason when saving fails", async () => {
      doBackend(comCampo);
      let responder: (resposta: unknown) => void = () => {};
      registrarDecisao.mockReturnValue(new Promise((resolve) => (responder = resolve)));
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const caixa = await screen.findByRole("button", { name: "Marcar Boleto Aço Norte Bobinas como conferida" });
      await user.click(caixa);
      // a decisão vai pela chave da linha, que é a mesma em todas as rodadas
      expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-2", "conferida", undefined);
      expect(caixa).toHaveAttribute("aria-pressed", "true");

      await act(async () => responder({ ok: false, status: 500, erro: "O servidor respondeu 500." }));
      expect(caixa).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByRole("alert")).toHaveTextContent("O servidor respondeu 500.");
    });

    it("puts the box back when the call itself fails", async () => {
      doBackend(comCampo);
      // a Server Action lançou (rede caída, deploy novo no meio) em vez de devolver um Resultado
      registrarDecisao.mockRejectedValue(new Error("Failed to fetch"));
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const caixa = await screen.findByRole("button", { name: "Marcar Tarifa TED como conferida" });
      await user.click(caixa);
      expect(caixa).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByRole("alert")).toHaveTextContent(SEM_SERVIDOR);

      // e a linha não fica presa como se ainda estivesse gravando
      registrarDecisao.mockResolvedValue({ ok: true, dados: decisao("conferida") });
      await user.click(caixa);
      expect(caixa).toHaveAttribute("aria-pressed", "true");
    });

    it("sends an expired session to the login", async () => {
      doBackend(comCampo);
      registrarDecisao.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou. Entre de novo para continuar." });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Marcar Tarifa TED como conferida" }));
      expect(navegar.push).toHaveBeenCalledWith("/login");
    });

    it("reloads with a notice when another round came in meanwhile", async () => {
      doBackend(comCampo);
      registrarDecisao.mockResolvedValue({
        ok: false,
        status: 404,
        erro: "Esta linha mudou: a conciliação foi refeita depois que a tela abriu.",
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Marcar Tarifa TED como conferida" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Esta linha mudou: a conciliação foi refeita depois que a tela abriu.",
      );
      expect(carregarConciliacao).toHaveBeenCalledTimes(2);
    });

    // alguém fechou o mês com a tela aberta: o 409 diz por quê, e a tela trava sem esperar recarregar à mão
    it("reloads into the locked view when the month was closed meanwhile", async () => {
      doBackend(comCampo);
      carregarConciliacao.mockResolvedValueOnce({
        ok: true,
        dados: { conciliacao: { ...comCampo, id: BANCO, extratoSistemaId: SISTEMA }, truncada: false, rodada: RODADA_2, rodadas: [RODADA_2] },
      });
      carregarConciliacao.mockResolvedValue({
        ok: true,
        dados: {
          conciliacao: { ...comCampo, id: BANCO, extratoSistemaId: SISTEMA },
          truncada: false,
          rodada: RODADA_2,
          rodadas: [RODADA_2],
          fechamento: {
            competencia: "2026-09",
            estado: "fechado",
            ressalva: null,
            fechadoPor: "Maria Financeiro",
            fechadoEm: "2026-10-06T15:20:00Z",
            reabertoPor: null,
            reabertoEm: null,
          },
        },
      });
      registrarDecisao.mockResolvedValue({
        ok: false,
        status: 409,
        erro: "A competência 2026-09 está fechada. Reabra o fechamento para alterar.",
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Marcar Tarifa TED como conferida" }));
      expect(await screen.findByRole("status", { name: "Mês fechado" })).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent("A competência 2026-09 está fechada.");
      expect(carregarConciliacao).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole("button", { name: /como conferida$/ })).not.toBeInTheDocument();
    });

    it("resposta de decisão que chega depois de trocar de rodada não altera a rodada aberta", async () => {
      const sistema1 = "1a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d";
      const rodada1 = {
        numero: 1,
        total: 2,
        extratoSistemaId: sistema1,
        arquivoSistema: "erp-setembro-v1.csv",
        executadaEm: "2026-09-10T17:02:00Z",
      };
      doBackend(comCampo, { rodada: RODADA_2, rodadas: [rodada1, RODADA_2] });
      let responder: (resposta: unknown) => void = () => {};
      registrarDecisao.mockReturnValue(new Promise((resolve) => (responder = resolve)));
      const view = render(<ConciliacaoPage />);

      const caixaRodada2 = await screen.findByRole("button", { name: "Marcar Boleto Aço Norte Bobinas como conferida" });
      await userEvent.setup().click(caixaRodada2);
      expect(caixaRodada2).toHaveAttribute("aria-pressed", "true");

      rota.busca = `sistema=${sistema1}`;
      doBackend(
        { ...comCampo, linhas: comCampo.linhas.map((linha) => ({ ...linha, decisao: null })) },
        {
          conciliacao: {
            ...comCampo,
            id: BANCO,
            extratoSistemaId: sistema1,
            linhas: comCampo.linhas.map((linha) => ({ ...linha, decisao: null })),
          },
          rodada: rodada1,
          rodadas: [rodada1, RODADA_2],
        },
      );
      view.rerender(<ConciliacaoPage />);

      expect(await screen.findByRole("button", { name: "Justificadas (0)" })).toBeInTheDocument();
      // a resposta traz a linha justificada: se caísse na rodada 1, o filtro contaria uma
      await act(async () => responder({ ok: true, dados: decisao("justificada", 2) }));
      expect(screen.getByRole("button", { name: "Justificadas (0)" })).toBeInTheDocument();
    });

    it("keeps a line checked meanwhile when an earlier answer arrives, and does not send twice", async () => {
      doBackend(comCampo);
      const respostas: ((resposta: unknown) => void)[] = [];
      registrarDecisao.mockImplementation(() => new Promise((resolve) => respostas.push(resolve)));
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const boleto = await screen.findByRole("button", { name: "Marcar Boleto Aço Norte Bobinas como conferida" });
      const tarifa = screen.getByRole("button", { name: "Marcar Tarifa TED como conferida" });
      await user.click(boleto);
      // o segundo clique, ainda gravando o primeiro, não manda o contrário por cima
      await user.click(boleto);
      await user.click(tarifa);
      expect(registrarDecisao).toHaveBeenCalledTimes(2);

      await act(async () => respostas[0]({ ok: true, dados: decisao("conferida", 1) }));
      expect(boleto).toHaveAttribute("aria-pressed", "true");
      expect(tarifa).toHaveAttribute("aria-pressed", "true");

      await act(async () => respostas[1]({ ok: true, dados: decisao("conferida", 1) }));
      expect(screen.getByText("2 de 3 conferidas")).toBeInTheDocument();
    });

    it("offers no box on an old round, which is only for reading", async () => {
      doBackend(comCampo, { rodada: { ...RODADA_2, numero: 1 } });
      render(<ConciliacaoPage />);

      await screen.findByText(/Rodada 1 de 2/);
      expect(screen.queryByRole("button", { name: /como conferida$/ })).not.toBeInTheDocument();
    });

    it("shows a justified line as Justificada on the axis, without a box", async () => {
      buscarConciliacao.mockReturnValue(comDecisoes);
      render(<ConciliacaoPage />);

      const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
      const status = within(linha).getAllByRole("cell")[4];
      expect(within(status).getByText("Justificada")).not.toHaveClass("selo-risco");
      expect(within(status).getByText("Valor diverge na mesma data · justificada")).toHaveClass("sr-only");
      expect(within(status).queryByRole("button")).not.toBeInTheDocument();
    });

    it("marks a line checked in an earlier round that still diverges, with the box empty again", async () => {
      doBackend(
        {
          ...comCampo,
          rodada: 2,
          linhas: comCampo.linhas.map((linha) =>
            linha.id === "lc-2" ? { ...linha, decisao: decisao("conferida", 1) } : linha,
          ),
        },
        { rodada: RODADA_2 },
      );
      render(<ConciliacaoPage />);

      const caixa = await screen.findByRole("button", { name: "Marcar Boleto Aço Norte Bobinas como conferida" });
      expect(caixa).toHaveAttribute("aria-pressed", "false");
      // o ↻ vai no próprio círculo, na coluna da conferência, e não empurra o status
      expect(caixa).toHaveAttribute("data-voltou", "true");
      expect(caixa).toHaveAttribute("title", "Conferida na rodada 1, continua divergindo");
      expect(
        within(caixa.closest("td")!).getByText("Conferida na rodada 1, continua divergindo depois da nova versão"),
      ).toHaveClass("sr-only");
      const status = caixa.closest("tr")!.querySelector(".celula-status") as HTMLElement;
      expect(within(status).queryByText(/continua divergindo/)).not.toBeInTheDocument();
    });

    describe("approving justifications (backend #132)", () => {
      const pendente: Decisao = { ...decisao("justificada"), situacao: "pendente" };
      const aprovada: Decisao = {
        ...decisao("justificada"),
        situacao: "aprovada",
        aprovadaPor: "Gil Gestor",
        aprovadaEm: "2026-10-21T09:00:00Z",
      };
      const comPendente: Conciliacao = {
        ...comCampo,
        linhas: comCampo.linhas.map((linha) => (linha.id === "lc-2" ? { ...linha, decisao: pendente } : linha)),
      };

      afterEach(() => {
        podeFechar.valor = true;
        nomeLogado.valor = "";
      });

      describe("undoing an approval (#227)", () => {
        const comAprovada: Conciliacao = {
          ...comCampo,
          linhas: comCampo.linhas.map((linha) => (linha.id === "lc-2" ? { ...linha, decisao: aprovada } : linha)),
        };

        it("quem aprovou desfaz, depois de confirmar, e a justificativa volta a aguardar aprovação", async () => {
          nomeLogado.valor = "Gil Gestor";
          doBackend(comAprovada);
          registrarDecisao.mockResolvedValue({ ok: true, dados: pendente });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
          // a aprovada não se retira: o backend responderia 409
          expect(within(janela).queryByRole("button", { name: "Desfazer justificativa" })).not.toBeInTheDocument();
          await user.click(within(janela).getByRole("button", { name: "Desfazer aprovação…" }));
          expect(registrarDecisao).not.toHaveBeenCalled();
          expect(janela).toHaveTextContent("A justificativa volta a aguardar aprovação");
          await user.click(within(janela).getByRole("button", { name: "Desfazer aprovação" }));

          expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-2", "aprovacao_desfeita", undefined);
          expect(janela).toHaveTextContent("aguardando aprovação");
          expect(within(janela).getByRole("button", { name: "Aprovar" })).toBeInTheDocument();
          expect(screen.getByRole("button", { name: "Justificadas (0)" })).toBeInTheDocument();
        });

        it("Voltar desiste sem gravar", async () => {
          nomeLogado.valor = "Gil Gestor";
          doBackend(comAprovada);
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
          await user.click(within(janela).getByRole("button", { name: "Desfazer aprovação…" }));
          await user.click(within(janela).getByRole("button", { name: "Voltar" }));

          expect(registrarDecisao).not.toHaveBeenCalled();
          expect(within(janela).getByRole("button", { name: "Desfazer aprovação…" })).toBeInTheDocument();
        });

        it("outro admin ou gestor não vê o botão, e a janela diz quem pode desfazer", async () => {
          nomeLogado.valor = "Ana Admin";
          doBackend(comAprovada);
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
          expect(within(janela).queryByRole("button", { name: /Desfazer/ })).not.toBeInTheDocument();
          expect(janela).toHaveTextContent("Para alterar ou retirar, Gil Gestor precisa desfazer a aprovação.");
        });

        it("com a aprovação desligada a justificativa nasce aprovada por quem justificou, e segue com Desfazer justificativa", async () => {
          nomeLogado.valor = "Eduardo Sichelero";
          const nascidaAprovada: Decisao = {
            ...decisao("justificada"),
            situacao: "aprovada",
            aprovadaPor: "Eduardo Sichelero",
            aprovadaEm: "2026-09-30T13:12:00.000001Z",
          };
          doBackend({
            ...comCampo,
            linhas: comCampo.linhas.map((linha) => (linha.id === "lc-2" ? { ...linha, decisao: nascidaAprovada } : linha)),
          });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
          expect(within(janela).getByRole("button", { name: "Desfazer justificativa" })).toBeInTheDocument();
          expect(within(janela).queryByRole("button", { name: /Desfazer aprovação/ })).not.toBeInTheDocument();
          expect(janela).not.toHaveTextContent("precisa desfazer a aprovação");
          // ninguém aprovou: com a aprovação desligada, a janela não diz "Aprovada por" (o painel lateral também não)
          expect(janela).not.toHaveTextContent("Aprovada por");
        });
      });

      it("o valor do banco aceito que espera aprovação é anunciado como aceite, não como justificativa (backend #217)", async () => {
        doBackend({
          ...comPendente,
          linhas: comPendente.linhas.map((linha) =>
            linha.decisao?.situacao === "pendente" ? { ...linha, decisao: { ...linha.decisao, tipo: "valor_do_banco_aceito" as const } } : linha,
          ),
        });
        render(<ConciliacaoPage />);

        const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
        const status = within(linha).getAllByRole("cell")[4];
        expect(within(status).getByText("Valor diverge na mesma data · valor do banco aceito, aguardando aprovação")).toHaveClass("sr-only");
      });

      it("a justificada que espera aprovação continua em revisão, com o rótulo Aguardando", async () => {
        doBackend(comPendente);
        render(<ConciliacaoPage />);

        const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
        const status = within(linha).getAllByRole("cell")[4];
        expect(within(status).getByText("Aguardando")).toHaveClass("selo-atencao");
        expect(within(status).getByText("Valor diverge na mesma data · justificada, aguardando aprovação")).toHaveClass("sr-only");
        // fica em revisão e fora das justificadas: o mês não fecha com ela
        expect(screen.getByRole("button", { name: "Só revisão (3)" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Justificadas (0)" })).toBeInTheDocument();
        expect(screen.getByText(/0 de 3 conferidas · 1 aguardando aprovação/)).toBeInTheDocument();
      });

      it("o admin e o gestor aprovam na janela, e a linha passa a Justificada com quem aprovou", async () => {
        doBackend(comPendente);
        registrarDecisao.mockResolvedValue({ ok: true, dados: aprovada });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
        expect(janela).toHaveTextContent("aguardando aprovação");
        expect(within(janela).queryByLabelText("Justificativa")).not.toBeInTheDocument();
        await user.click(within(janela).getByRole("button", { name: "Aprovar" }));

        expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-2", "justificativa_aprovada", undefined);
        expect(janela).toHaveTextContent("Aprovada por Gil Gestor em");
        expect(within(janela).queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
        const linha = screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }).closest("tr")!;
        expect(within(linha).getAllByRole("cell")[4]).toHaveTextContent("Justificada");
        expect(screen.getByRole("button", { name: "Justificadas (1)" })).toBeInTheDocument();
      });

      describe("o lote na janela da linha (#473)", () => {
        const LOTE = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
        const doLote = (tamanho: number): Conciliacao => ({
          ...comCampo,
          linhas: comCampo.linhas.map((linha) =>
            linha.id === "lc-2" ? { ...linha, decisao: { ...pendente, loteId: LOTE, loteTamanho: tamanho } } : linha,
          ),
        });

        beforeEach(() => {
          aprovarLote.mockReset();
          rejeitarLote.mockReset();
        });

        it("diz com quantas outras veio e o admin aprova o lote todo, com o aviso", async () => {
          doBackend(doLote(5));
          aprovarLote.mockResolvedValue({ ok: true, dados: { processadas: 5, ignoradas: 0 } });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
          expect(janela).toHaveTextContent("Justificada junto com outras 4 linhas");
          carregarConciliacao.mockClear();
          await user.click(within(janela).getByRole("button", { name: "Aprovar as 5 do lote" }));

          expect(aprovarLote).toHaveBeenCalledWith(BANCO, LOTE);
          await waitFor(() => expect(carregarConciliacao).toHaveBeenCalled());
          expect(await screen.findByText("5 justificativas aprovadas.")).toBeInTheDocument();
          // a janela fecha: aberta, o resto da página é inerte e o aviso não seria lido
          expect(screen.queryByRole("dialog", { name: "Boleto Aço Norte Bobinas" })).not.toBeInTheDocument();
        });

        it("com duas, diz 'outra linha'; o analista vê o texto, mas não o botão", async () => {
          podeFechar.valor = false;
          doBackend(doLote(2));
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
          expect(janela).toHaveTextContent("Justificada junto com outra linha");
          expect(within(janela).queryByRole("button", { name: /do lote/ })).not.toBeInTheDocument();
        });

        it("sozinha no lote, nem texto nem botão", async () => {
          doBackend(doLote(1));
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
          expect(janela).not.toHaveTextContent("junto com");
          expect(within(janela).queryByRole("button", { name: /do lote/ })).not.toBeInTheDocument();
          await user.click(within(janela).getByRole("button", { name: "Rejeitar" }));
          expect(within(janela).getByRole("button", { name: "Rejeitar justificativa" })).toBeInTheDocument();
          expect(within(janela).queryByRole("button", { name: /do lote/ })).not.toBeInTheDocument();
        });

        it("rejeita o lote todo pela janela com o motivo, relê e anuncia no status", async () => {
          doBackend(doLote(5));
          rejeitarLote.mockResolvedValue({ ok: true, dados: { processadas: 5, ignoradas: 0 } });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
          await user.click(within(janela).getByRole("button", { name: "Rejeitar" }));
          await user.type(within(janela).getByLabelText("Motivo da rejeição (opcional)"), "Falta o comprovante.");
          carregarConciliacao.mockClear();
          await user.click(within(janela).getByRole("button", { name: "Rejeitar as 5 do lote" }));

          expect(rejeitarLote).toHaveBeenCalledWith(BANCO, LOTE, "Falta o comprovante.");
          await waitFor(() => expect(carregarConciliacao).toHaveBeenCalled());
          expect(await screen.findByText("5 justificativas rejeitadas.")).toBeInTheDocument();
          expect(screen.queryByRole("dialog", { name: "Boleto Aço Norte Bobinas" })).not.toBeInTheDocument();
        });

        it("erro do backend ao rejeitar o lote fica na janela, no mesmo lugar do aprovar", async () => {
          doBackend(doLote(5));
          rejeitarLote.mockResolvedValue({ ok: false, status: 409, erro: "Este mês está fechado." });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
          await user.click(within(janela).getByRole("button", { name: "Rejeitar" }));
          await user.click(within(janela).getByRole("button", { name: "Rejeitar as 5 do lote" }));

          expect(rejeitarLote).toHaveBeenCalledWith(BANCO, LOTE, undefined);
          expect(await within(janela).findByRole("alert")).toHaveTextContent("Este mês está fechado.");
        });
      });

      it("rejeita com o motivo, e a linha volta a divergente, pronta para justificar de novo", async () => {
        doBackend(comPendente);
        registrarDecisao.mockResolvedValue({ ok: true, dados: null });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
        await user.click(within(janela).getByRole("button", { name: "Rejeitar" }));
        await user.type(within(janela).getByLabelText("Motivo da rejeição (opcional)"), "Falta o comprovante.");
        await user.click(within(janela).getByRole("button", { name: "Rejeitar justificativa" }));

        expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-2", "justificativa_rejeitada", "Falta o comprovante.");
        expect(within(janela).getByLabelText("Justificativa")).toBeInTheDocument();
        const linha = screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }).closest("tr")!;
        expect(within(linha).getAllByRole("cell")[4]).not.toHaveTextContent(/Aguardando|Justificada/);
      });

      it("rejeitar sem motivo vai sem texto", async () => {
        doBackend(comPendente);
        registrarDecisao.mockResolvedValue({ ok: true, dados: null });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
        await user.click(within(janela).getByRole("button", { name: "Rejeitar" }));
        await user.click(within(janela).getByRole("button", { name: "Rejeitar justificativa" }));

        expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-2", "justificativa_rejeitada", undefined);
      });

      it("mostra o motivo de a aprovação não ter gravado, e a janela segue como estava", async () => {
        doBackend(comPendente);
        registrarDecisao.mockResolvedValue({ ok: false, status: 403, erro: "Só o admin ou o gestor do escritório aprovam ou rejeitam justificativas." });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
        await user.click(within(janela).getByRole("button", { name: "Aprovar" }));

        expect(await within(janela).findByRole("alert")).toHaveTextContent("Só o admin ou o gestor do escritório aprovam");
        expect(within(janela).getByRole("button", { name: "Aprovar" })).toBeInTheDocument();
      });

      it("o analista vê que aguarda aprovação, sem aprovar nem rejeitar, e ainda pode desfazer", async () => {
        podeFechar.valor = false;
        doBackend(comPendente);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
        expect(janela).toHaveTextContent("Aguarda a aprovação do admin ou do gestor do escritório.");
        expect(within(janela).queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
        expect(within(janela).queryByRole("button", { name: "Rejeitar" })).not.toBeInTheDocument();
        expect(within(janela).getByRole("button", { name: "Desfazer justificativa" })).toBeInTheDocument();
      });

      describe("aprovar e rejeitar as selecionadas (#208, #473)", () => {
        // duas esperando aprovação: o boleto e a tarifa
        const comDuas: Conciliacao = {
          ...comCampo,
          linhas: comCampo.linhas.map((linha) =>
            linha.id === "lc-2" || linha.id === "lc-3" ? { ...linha, decisao: pendente } : linha,
          ),
        };

        beforeEach(() => {
          decidirLinhas.mockReset();
        });

        const faixa = () => screen.getByRole("region", { name: "Linhas selecionadas" });
        const todas = () => screen.getByRole("checkbox", { name: "Selecionar todas as divergências à vista" });

        it("com 501 aguardando selecionadas, bloqueia o lote e informa o limite de 500", async ({ onTestFinished }) => {
          // A seleção precisa alcançar também as 301 que ainda não chegaram ao DOM: o observador nunca avisa. Tirá-lo
          // de todo quebraria o link da revisão: o Next decide se o usa ao carregar o módulo, antes deste teste.
          vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} });
          onTestFinished(() => { vi.unstubAllGlobals(); });
          doBackend({
            ...comCampo,
            linhas: Array.from({ length: 501 }, (_, indice) => ({
              ...comCampo.linhas[1],
              id: `pendente-${indice}`,
              chave: `b:pendente-${indice}`,
              descricao: `Pendente ${indice}`,
              decisao: pendente,
            })),
          });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          const todas = await screen.findByLabelText("Selecionar todas as divergências do filtro", {
            selector: "thead input",
          });
          await aguardarBlocoCompleto(document);
          await user.click(todas);
          const aprovar = within(faixa()).getByRole("button", { name: "Aprovar as 501 justificativas selecionadas" });
          const rejeitar = within(faixa()).getByRole("button", { name: "Rejeitar…" });
          expect(aprovar).toBeDisabled();
          expect(rejeitar).toBeDisabled();
          expect(faixa()).toHaveTextContent("Selecione no máximo 500 justificativas para aprovar ou rejeitar de uma vez.");
          // Os cliques e a volta a 500 ficam em decisao-em-lote.test.tsx.
        }, 30000);

        it("no filtro Aguardando aprovação, selecionar todas e aprovar manda as chaves do backend e lê a tela de novo", async () => {
          doBackend(comDuas);
          decidirLinhas.mockResolvedValue({ ok: true, dados: { processadas: 2, ignoradas: 0 } });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Aguardando aprovação (2)" }));
          expect(screen.queryByRole("button", { name: "Pagamento batido" })).not.toBeInTheDocument();
          await user.click(todas());
          carregarConciliacao.mockClear();
          await user.click(within(faixa()).getByRole("button", { name: "Aprovar as 2 justificativas selecionadas" }));

          expect(decidirLinhas).toHaveBeenCalledWith(BANCO, ["b:lc-2", "b:lc-3"], "aprovar", undefined);
          await waitFor(() => expect(carregarConciliacao).toHaveBeenCalled());
          // gravou: a seleção some; pelo mouse, o foco não salta para a caixa do topo (o teclado vem abaixo)
          expect(screen.queryByRole("region", { name: "Linhas selecionadas" })).not.toBeInTheDocument();
          expect(todas()).not.toHaveFocus();
        });

        // o lote grava devagar, pelo teclado: o que a pessoa fez com o foco nesse meio tempo decide para onde ele vai
        async function aprovarDevagar(enquantoGrava: () => void) {
          doBackend(comDuas);
          let responder: (resposta: unknown) => void = () => {};
          decidirLinhas.mockReturnValue(new Promise((pronto) => (responder = pronto)));
          const user = userEvent.setup();
          render(<ConciliacaoPage />);
          await user.click(await screen.findByRole("button", { name: "Aguardando aprovação (2)" }));
          await user.click(todas());
          within(faixa()).getByRole("button", { name: "Aprovar as 2 justificativas selecionadas" }).focus();
          await user.keyboard("{Enter}");
          enquantoGrava();
          await act(async () => responder({ ok: true, dados: { processadas: 2, ignoradas: 0 } }));
          await waitFor(() => expect(screen.queryByRole("region", { name: "Linhas selecionadas" })).not.toBeInTheDocument());
        }

        it("pelo teclado, o foco que caiu no body enquanto o lote gravava vai para o filtro aberto", async () => {
          // o botão desliga enquanto grava, e o Chrome tira o foco dele. O destino é o filtro, não a caixa de
          // selecionar todas: a releitura pode esvaziar a lista e desligar a caixa, e o foco cairia no body de novo
          await aprovarDevagar(() => (document.activeElement as HTMLElement).blur());
          expect(screen.getByRole("button", { name: "Aguardando aprovação (2)" })).toHaveFocus();
        });

        it("não tira o foco de quem foi para outro lugar enquanto o lote gravava", async () => {
          await aprovarDevagar(() => screen.getByRole("button", { name: /^Todos/ }).focus());
          expect(screen.getByRole("button", { name: /^Todos/ })).toHaveFocus();
        });

        it("com três selecionadas e uma aguardando, diz quantas vão e aprova só aquela", async () => {
          doBackend(comPendente);
          decidirLinhas.mockResolvedValue({ ok: true, dados: { processadas: 1, ignoradas: 0 } });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
          await user.click(screen.getByRole("checkbox", { name: "Selecionar: 05/09 Tarifa pacote de serviços" }));
          await user.click(screen.getByRole("checkbox", { name: "Selecionar: 06/09 Tarifa TED" }));
          expect(faixa()).toHaveTextContent("1 das 3 selecionadas aguarda aprovação");
          await user.click(within(faixa()).getByRole("button", { name: "Aprovar a justificativa selecionada" }));

          expect(decidirLinhas).toHaveBeenCalledWith(BANCO, ["b:lc-2"], "aprovar", undefined);
        });

        it("ordena e seleciona todas pelos controles dos cartões", async () => {
          doBackend(comDuas);
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Aguardando aprovação (2)" }));
          await user.selectOptions(screen.getByRole("combobox", { name: "Ordenar lançamentos por" }), "descricao");
          await user.click(screen.getByRole("button", { name: "Ordem crescente" }));
          expect(screen.getAllByRole("columnheader", { name: "Descrição" })[0]).toHaveAttribute("aria-sort", "descending");

          await user.click(screen.getByRole("checkbox", { name: "Selecionar todas" }));
          expect(within(faixa()).getByRole("button", { name: "Aprovar as 2 justificativas selecionadas" })).toBeInTheDocument();
          await user.click(screen.getByRole("checkbox", { name: "Selecionar todas" }));
          expect(screen.getByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" })).not.toBeChecked();
        });

        it("rejeitar as selecionadas manda o motivo", async () => {
          doBackend(comDuas);
          decidirLinhas.mockResolvedValue({ ok: true, dados: { processadas: 2, ignoradas: 0 } });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Aguardando aprovação (2)" }));
          await user.click(todas());
          await user.click(within(faixa()).getByRole("button", { name: "Rejeitar…" }));
          await user.type(screen.getByLabelText("Motivo da rejeição (opcional)"), "Sem comprovante.");
          await user.click(screen.getByRole("button", { name: "Rejeitar as 2 justificativas selecionadas" }));

          expect(decidirLinhas).toHaveBeenCalledWith(BANCO, ["b:lc-2", "b:lc-3"], "rejeitar", "Sem comprovante.");
        });

        it("um 409 mostra o motivo de o lote não ter gravado e lê a tela de novo", async () => {
          doBackend(comDuas);
          decidirLinhas.mockResolvedValue({ ok: false, status: 409, erro: "O mês de setembro de 2026 está fechado." });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
          carregarConciliacao.mockClear();
          await user.click(within(faixa()).getByRole("button", { name: "Aprovar a justificativa selecionada" }));

          expect(await screen.findByRole("alert")).toHaveTextContent("O mês de setembro de 2026 está fechado.");
          await waitFor(() => expect(carregarConciliacao).toHaveBeenCalled());
        });

        it("o analista seleciona e soma as que aguardam, mas não aprova nem rejeita", async () => {
          podeFechar.valor = false;
          doBackend(comDuas);
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Aguardando aprovação (2)" }));
          await user.click(todas());
          expect(faixa()).toHaveTextContent("2 linhas selecionadas");
          expect(within(faixa()).queryByRole("button", { name: /^Aprovar/ })).not.toBeInTheDocument();
          expect(within(faixa()).queryByRole("button", { name: "Rejeitar…" })).not.toBeInTheDocument();
        });

        it("na demo, sem backend, soma a que aguarda mas não aprova: o lote não tem mock", async () => {
          buscarConciliacao.mockReturnValue({
            ...conciliacaoMista,
            linhas: [conciliacaoMista.linhas[0], { ...conciliacaoMista.linhas[1], decisao: pendente }],
          });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
          expect(faixa()).toHaveTextContent("1 linha selecionada");
          expect(within(faixa()).queryByRole("button", { name: /^Aprovar/ })).not.toBeInTheDocument();
        });
      });
    });

    describe("justificar as selecionadas (#473)", () => {
      const faixa = () => screen.getByRole("region", { name: "Linhas selecionadas" });
      const caixas = async () => screen.findAllByRole("checkbox", { name: /^Selecionar: / });

      beforeEach(() => {
        justificarLinhas.mockReset();
      });
      afterEach(() => {
        podeFechar.valor = true;
      });

      it("o analista seleciona três e justifica: manda as chaves e o texto, a seleção some e o aviso aparece", async () => {
        podeFechar.valor = false;
        doBackend(comCampo);
        justificarLinhas.mockResolvedValue({
          ok: true,
          dados: { processadas: 3, ignoradas: 0, porMotivo: { naoEncontrada: 0, naoDiverge: 0, repetida: 0, aprovada: 0 }, loteId: "l1" },
        });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        const [a, b, c] = await caixas();
        await user.click(a);
        await user.click(b);
        await user.click(c);
        await user.click(within(faixa()).getByRole("button", { name: "Justificar as 3 linhas selecionadas" }));
        await user.type(within(faixa()).getByRole("textbox", { name: "Motivo da justificativa" }), "Juros do mês.");
        carregarConciliacao.mockClear();
        await user.click(within(faixa()).getByRole("button", { name: "Justificar" }));

        expect(justificarLinhas).toHaveBeenCalledWith(BANCO, expect.arrayContaining([expect.stringMatching(/^b:/)]), "Juros do mês.");
        expect(justificarLinhas.mock.calls[0][1]).toHaveLength(3);
        await waitFor(() => expect(carregarConciliacao).toHaveBeenCalled());
        expect(screen.queryByRole("region", { name: "Linhas selecionadas" })).not.toBeInTheDocument();
        expect(screen.getByText("3 linhas justificadas.")).toHaveAttribute("role", "status");
      });

      it("releitura que falha depois de gravar mostra o que foi gravado, e não que nada mudou", async () => {
        doBackend(comCampo);
        justificarLinhas.mockResolvedValue({
          ok: true,
          dados: { processadas: 1, ignoradas: 0, porMotivo: { naoEncontrada: 0, naoDiverge: 0, repetida: 0, aprovada: 0 }, loteId: "l1" },
        });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        const [a] = await caixas();
        await user.click(a);
        await user.click(within(faixa()).getByRole("button", { name: /^Justificar/ }));
        await user.type(within(faixa()).getByRole("textbox", { name: "Motivo da justificativa" }), "Juros do mês.");
        carregarConciliacao.mockResolvedValue({ ok: false, status: 503, erro: "Fora do ar." });
        await user.click(within(faixa()).getByRole("button", { name: "Justificar" }));

        const alerta = await screen.findByRole("alert");
        expect(alerta).toHaveTextContent("1 linha justificada.");
        expect(alerta).toHaveTextContent("O Ledgr não conseguiu falar com o servidor agora.");
        expect(alerta).not.toHaveTextContent("Nenhum dado foi alterado.");
      });

      it("não manda a linha com o valor do banco aceito à espera de aprovação: a justificativa gravaria por cima (backend #217)", async () => {
        const aceitePendente = {
          tipo: "valor_do_banco_aceito" as const, texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 2, situacao: "pendente" as const,
        };
        const linhas = comCampo.linhas.filter((linha) => !linha.status.startsWith("match_"));
        doBackend({
          ...comCampo,
          linhas: comCampo.linhas.map((linha) => (linha === linhas[0] ? { ...linha, decisao: aceitePendente } : linha)),
        });
        justificarLinhas.mockResolvedValue({
          ok: true,
          dados: { processadas: 2, ignoradas: 0, porMotivo: { naoEncontrada: 0, naoDiverge: 0, repetida: 0, aprovada: 0 }, loteId: "l1" },
        });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        const [a, b, c] = await caixas();
        await user.click(a);
        await user.click(b);
        await user.click(c);
        expect(faixa()).toHaveTextContent("3 linhas selecionadas");
        await user.click(within(faixa()).getByRole("button", { name: "Justificar as 2 linhas selecionadas" }));
        await user.type(within(faixa()).getByRole("textbox", { name: "Motivo da justificativa" }), "Juros do mês.");
        await user.click(within(faixa()).getByRole("button", { name: "Justificar" }));

        expect(justificarLinhas.mock.calls[0][1]).toHaveLength(2);
        expect(justificarLinhas.mock.calls[0][1]).not.toContain(linhas[0].chave);
      });

      it("diz quais ficaram de fora e por quê", async () => {
        doBackend(comCampo);
        justificarLinhas.mockResolvedValue({
          ok: true,
          dados: { processadas: 1, ignoradas: 2, porMotivo: { naoEncontrada: 0, naoDiverge: 1, repetida: 0, aprovada: 1 }, loteId: "l1" },
        });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click((await caixas())[0]);
        await user.click(within(faixa()).getByRole("button", { name: "Justificar a linha selecionada" }));
        await user.type(within(faixa()).getByRole("textbox", { name: "Motivo da justificativa" }), "Motivo.");
        await user.click(within(faixa()).getByRole("button", { name: "Justificar" }));

        expect(await screen.findByText("1 linha justificada. 2 ficaram de fora: 1 já aprovada, 1 não diverge mais.")).toBeInTheDocument();
      });

      it("o 404 da rota que ainda não existe esconde o botão e diz por quê", async () => {
        doBackend(comCampo);
        justificarLinhas.mockResolvedValue({ ok: false, status: 404, erro: "Justificar várias linhas de uma vez ainda não está disponível.", indisponivel: true });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click((await caixas())[0]);
        await user.click(within(faixa()).getByRole("button", { name: "Justificar a linha selecionada" }));
        await user.type(within(faixa()).getByRole("textbox", { name: "Motivo da justificativa" }), "Motivo.");
        await user.click(within(faixa()).getByRole("button", { name: "Justificar" }));

        expect(await screen.findByText("Justificar várias linhas de uma vez ainda não está disponível.")).toBeInTheDocument();
        expect(within(faixa()).queryByRole("button", { name: /^Justificar/ })).not.toBeInTheDocument();
      });

      it("a demonstração (mock) não tem o botão", async () => {
        buscarConciliacao.mockReturnValue({ ...comCampo, linhas: comCampo.linhas.map((linha) => ({ ...linha, chave: undefined })) });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click((await caixas())[0]);
        expect(within(faixa()).queryByRole("button", { name: /^Justificar/ })).not.toBeInTheDocument();
      });

      it("na rodada antiga, não tem o botão", async () => {
        doBackend(comCampo, { rodada: { ...RODADA_2, numero: 1 } });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click((await caixas())[0]);
        expect(within(faixa()).queryByRole("button", { name: /^Justificar/ })).not.toBeInTheDocument();
      });

      it("com o mês fechado, não tem o botão", async () => {
        doBackend(comCampo, {
          fechamento: { competencia: "2026-09", estado: "fechado", ressalva: null, fechadoPor: "Maria Financeiro", fechadoEm: "2026-10-06T15:20:00Z", reabertoPor: null, reabertoEm: null },
        });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click((await caixas())[0]);
        expect(within(faixa()).queryByRole("button", { name: /^Justificar/ })).not.toBeInTheDocument();
      });

      it("o admin com aguardando selecionadas vê justificar e aprovar", async () => {
        const pendente: Decisao = { ...decisao("justificada"), situacao: "pendente" };
        doBackend({ ...comCampo, linhas: comCampo.linhas.map((linha) => (linha.id === "lc-2" ? { ...linha, decisao: pendente } : linha)) });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
        expect(within(faixa()).getByRole("button", { name: "Justificar a linha selecionada" })).toBeInTheDocument();
        expect(within(faixa()).getByRole("button", { name: "Aprovar a justificativa selecionada" })).toBeInTheDocument();
        await user.click(within(faixa()).getByRole("button", { name: "Justificar a linha selecionada" }));
        expect(within(faixa()).getByText(/1 das selecionadas já tem justificativa; a nova substitui a de antes, menos onde/)).toBeInTheDocument();
      });
    });

    describe("justifying in the line's window", () => {
      it("justifies with a text, and the axis says Justificada", async () => {
        // o mock de verdade, guardado no navegador
        const real = await vi.importActual<typeof import("@/lib/mock-data")>("@/lib/mock-data");
        buscarConciliacao.mockImplementation(real.buscarConciliacao);
        registrarDecisaoNoMock.mockImplementation(real.registrarDecisaoNoMock);
        rota.id = real.criarConciliacao().id;
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
        expect(janela).toHaveTextContent(
          "Fica no registro com o seu nome e o horário. Desfazer depois gera um novo registro.",
        );
        await user.type(
          within(janela).getByLabelText("Justificativa"),
          "Juros de dois dias de atraso, lançados como despesa financeira.",
        );
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));

        const linha = screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }).closest("tr")!;
        expect(within(linha).getAllByRole("cell")[4]).toHaveTextContent("Justificada");
        // a janela passa a mostrar a justificativa feita, e o caminho de volta
        expect(janela).toHaveTextContent("Justificada por Você em");
        expect(janela).toHaveTextContent("Juros de dois dias de atraso, lançados como despesa financeira.");
        expect(within(janela).getByRole("button", { name: "Desfazer justificativa" })).toBeInTheDocument();
      });

      it("com a dica do motivo vago à vista, Justificar grava do mesmo jeito", async () => {
        doBackend(comCampo);
        registrarDecisao.mockResolvedValue({ ok: true, dados: decisao("justificada") });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Tarifa TED" }));
        const janela = screen.getByRole("dialog", { name: "Tarifa TED" });
        const campo = within(janela).getByLabelText("Justificativa");
        await user.type(campo, "ok");
        const dica = "Diga o que aconteceu, por exemplo: tarifa cobrada pelo banco e não lançada.";
        await within(janela).findByText(dica);
        expect(campo).toHaveAccessibleDescription(expect.stringContaining(dica));
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        expect(registrarDecisao).toHaveBeenCalled();
        expect(registrarDecisao.mock.calls[0]).toContain("ok");
      });

      it("um motivo pronto preenche o campo da janela e é gravado", async () => {
        doBackend(comCampo);
        registrarDecisao.mockResolvedValue({ ok: true, dados: decisao("justificada") });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Tarifa TED" }));
        const janela = screen.getByRole("dialog", { name: "Tarifa TED" });
        await user.click(within(janela).getByRole("button", { name: "Tarifa" }));
        expect(within(janela).getByLabelText("Justificativa")).toHaveFocus();
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-4", "justificada", "Tarifa bancária do período");
      });

      it("does not justify with a blank text", async () => {
        doBackend(comCampo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Tarifa TED" }));
        const janela = screen.getByRole("dialog", { name: "Tarifa TED" });
        const campo = within(janela).getByLabelText("Justificativa");
        await user.type(campo, "   ");
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));

        expect(registrarDecisao).not.toHaveBeenCalled();
        expect(campo).toHaveAttribute("aria-invalid", "true");
      });

      it("keeps the text when saving fails, and does not send twice while saving", async () => {
        doBackend(comCampo);
        let falhar: (erro: Error) => void = () => {};
        registrarDecisao.mockReturnValue(new Promise((_, rejeitar) => (falhar = rejeitar)));
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Tarifa TED" }));
        const janela = screen.getByRole("dialog", { name: "Tarifa TED" });
        const campo = within(janela).getByLabelText("Justificativa");
        await user.type(campo, "Tarifa do pacote, contratada; não entra no sistema.");
        const botao = within(janela).getByRole("button", { name: "Justificar" });
        await user.click(botao);

        expect(botao).toBeDisabled();
        expect(botao).toHaveAttribute("aria-busy", "true");
        await user.click(botao);
        expect(registrarDecisao).toHaveBeenCalledTimes(1);
        expect(registrarDecisao).toHaveBeenCalledWith(
          BANCO,
          "b:lc-4",
          "justificada",
          "Tarifa do pacote, contratada; não entra no sistema.",
        );

        await act(async () => falhar(new Error("Failed to fetch")));
        expect(campo).toHaveValue("Tarifa do pacote, contratada; não entra no sistema.");
        expect(within(janela).getByRole("alert")).toHaveTextContent(SEM_SERVIDOR);
        expect(botao).toBeEnabled();
      });

      it("shows who justified, when and why, and undoes it back to be checked", async () => {
        doBackend({
          ...comCampo,
          linhas: comCampo.linhas.map((linha) =>
            linha.id === "lc-2" ? { ...linha, decisao: decisao("justificada") } : linha,
          ),
        });
        registrarDecisao.mockResolvedValue({ ok: true, dados: null });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        const janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
        expect(janela).toHaveTextContent("Justificada por Eduardo Sichelero em 30/09/2026 10:12");
        expect(janela).toHaveTextContent("Juros de dois dias de atraso.");

        // a janela abre com o foco no Fechar: um Enter logo de cara não desfaz nada
        expect(within(janela).getByRole("button", { name: "Fechar" })).toHaveFocus();

        await user.click(within(janela).getByRole("button", { name: "Desfazer justificativa" }));
        expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-2", "justificativa_desfeita", undefined);
        // volta para A conferir: a caixa vazia de novo, e o campo para justificar
        expect(
          screen.getByRole("button", { name: "Marcar Boleto Aço Norte Bobinas como conferida" }),
        ).toHaveAttribute("aria-pressed", "false");
        expect(within(janela).getByLabelText("Justificativa")).toBeInTheDocument();
      });

      it("only reads on an old round, and offers nothing without decisions from the backend", async () => {
        doBackend(
          {
            ...comCampo,
            linhas: comCampo.linhas.map((linha) =>
              linha.id === "lc-2" ? { ...linha, decisao: decisao("justificada") } : linha,
            ),
          },
          { rodada: { ...RODADA_2, numero: 1 } },
        );
        const user = userEvent.setup();
        const antiga = render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        let janela = screen.getByRole("dialog", { name: "Boleto Aço Norte Bobinas" });
        // a justificativa se lê, mas não se desfaz numa rodada passada
        expect(janela).toHaveTextContent("Justificada por Eduardo Sichelero em 30/09/2026 10:12");
        expect(within(janela).queryByRole("button", { name: "Desfazer justificativa" })).not.toBeInTheDocument();
        await user.click(within(janela).getByRole("button", { name: "Fechar" }));
        await user.click(screen.getByRole("button", { name: "Tarifa TED" }));
        janela = screen.getByRole("dialog", { name: "Tarifa TED" });
        expect(within(janela).queryByLabelText("Justificativa")).not.toBeInTheDocument();
        antiga.unmount();

        doBackend(conciliacaoDoRelatorio);
        render(<ConciliacaoPage />);
        await user.click(await screen.findByRole("button", { name: "Tarifa TED" }));
        janela = screen.getByRole("dialog", { name: "Tarifa TED" });
        expect(within(janela).queryByLabelText("Justificativa")).not.toBeInTheDocument();
      });
    });
    const FECHADO = {
      competencia: "2026-09",
      estado: "fechado",
      ressalva: null,
      fechadoPor: "Maria Financeiro",
      fechadoEm: "2026-10-06T15:20:00Z",
      reabertoPor: null,
      reabertoEm: null,
    };
    describe("o texto por gravar quando a janela da linha fecha", () => {
      type Usuario = ReturnType<typeof userEvent.setup>;
      const abrir = async (user: Usuario, nome: string) => {
        await user.click(await screen.findByRole("button", { name: nome }));
        return screen.getByRole("dialog", { name: nome });
      };
      const campoDe = (janela: HTMLElement) => within(janela).getByLabelText("Justificativa");
      const pendente: Conciliacao = {
        ...comCampo,
        linhas: comCampo.linhas.map((linha) =>
          linha.id === "lc-2" ? { ...linha, decisao: { ...decisao("justificada"), situacao: "pendente" } } : linha,
        ),
      };

      const comTed = (nova: Decisao | null): Conciliacao => ({
        ...comCampo,
        linhas: comCampo.linhas.map((linha) => (linha.id === "lc-4" ? { ...linha, decisao: nova } : linha)),
      });
      /** O detalhe da linha, aberto por cima, gravou: a comparação atrás relê (CONCILIACAO_RELIDA, em usar-conciliacao.ts). */
      const reler = () =>
        act(async () => {
          window.dispatchEvent(new CustomEvent("ledgr:conciliacao-relida", { detail: BANCO }));
        });

      it.each<[string, (user: Usuario, janela: HTMLElement) => unknown]>([
        ["Esc", (user) => user.keyboard("{Escape}")],
        ["toque no fundo", (_, janela) => fireEvent.click(janela)],
        ["Fechar", (user, janela) => user.click(within(janela).getByRole("button", { name: "Fechar" }))],
        ["Abrir detalhe", (user, janela) => user.click(within(janela).getByRole("link", { name: "Abrir detalhe" }))],
      ])("a justificativa pela metade volta ao reabrir a linha: %s", async (_, fechar) => {
        doBackend(comCampo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        const janela = await abrir(user, "Tarifa TED");
        await user.type(campoDe(janela), "Tarifa do pacote, contra");
        await fechar(user, janela);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

        expect(campoDe(await abrir(user, "Tarifa TED"))).toHaveValue("Tarifa do pacote, contra");
        expect(registrarDecisao).not.toHaveBeenCalled();
      });

      it("cada linha guarda o seu texto, e abrir outra sem escrever não apaga nenhum", async () => {
        doBackend(comCampo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.type(campoDe(await abrir(user, "Tarifa TED")), "Texto da TED.");
        await user.keyboard("{Escape}");
        expect(campoDe(await abrir(user, "Tarifa pacote de serviços"))).toHaveValue("");
        await user.keyboard("{Escape}");
        await user.type(campoDe(await abrir(user, "Tarifa pacote de serviços")), "Texto do pacote.");
        await user.keyboard("{Escape}");

        expect(campoDe(await abrir(user, "Tarifa TED"))).toHaveValue("Texto da TED.");
        await user.keyboard("{Escape}");
        expect(campoDe(await abrir(user, "Tarifa pacote de serviços"))).toHaveValue("Texto do pacote.");
      });

      it("apagar o texto do campo apaga o guardado", async () => {
        doBackend(comCampo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.type(campoDe(await abrir(user, "Tarifa TED")), "Texto da TED.");
        await user.keyboard("{Escape}");
        await user.clear(campoDe(await abrir(user, "Tarifa TED")));
        await user.keyboard("{Escape}");
        expect(campoDe(await abrir(user, "Tarifa TED"))).toHaveValue("");
      });

      it("depois de gravada, a justificativa não volta como texto por gravar", async () => {
        doBackend(comCampo);
        registrarDecisao
          .mockResolvedValueOnce({ ok: true, dados: decisao("justificada", 2) })
          .mockResolvedValueOnce({ ok: true, dados: null });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.type(campoDe(await abrir(user, "Tarifa TED")), "Tarifa do pacote.");
        await user.keyboard("{Escape}");
        let janela = await abrir(user, "Tarifa TED");
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        await within(janela).findByRole("button", { name: "Desfazer justificativa" });
        await user.keyboard("{Escape}");

        janela = await abrir(user, "Tarifa TED");
        await user.click(within(janela).getByRole("button", { name: "Desfazer justificativa" }));
        expect(await within(janela).findByLabelText("Justificativa")).toHaveValue("");
      });

      it("marcar o Visto da linha não apaga o texto dela", async () => {
        doBackend(comCampo);
        registrarDecisao.mockResolvedValue({ ok: true, dados: decisao("conferida", 2) });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.type(campoDe(await abrir(user, "Tarifa TED")), "Tarifa do pacote.");
        await user.keyboard("{Escape}");
        await user.click(screen.getByRole("button", { name: "Marcar Tarifa TED como conferida" }));
        await waitFor(() => expect(registrarDecisao).toHaveBeenCalledTimes(1));

        expect(campoDe(await abrir(user, "Tarifa TED"))).toHaveValue("Tarifa do pacote.");
      });

      it("com a justificativa a caminho, marcar o Visto da linha não grava por cima dela", async () => {
        doBackend(comCampo);
        let responder!: (resposta: { ok: true; dados: Decisao }) => void;
        registrarDecisao.mockReturnValueOnce(new Promise((ok) => (responder = ok)));
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        const janela = await abrir(user, "Tarifa TED");
        await user.type(campoDe(janela), "Tarifa do pacote.");
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        await user.click(within(janela).getByRole("button", { name: "Fechar" }));

        await user.click(screen.getByRole("button", { name: "Marcar Tarifa TED como conferida" }));
        await act(async () => responder({ ok: true, dados: decisao("justificada", 2) }));
        expect(registrarDecisao).toHaveBeenCalledTimes(1);
      });

      it("desfazer a justificativa de outra pessoa não apaga o texto que eu tinha começado", async () => {
        doBackend(comCampo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        await user.type(campoDe(await abrir(user, "Tarifa TED")), "Tarifa do pac");
        await user.keyboard("{Escape}");

        doBackend(comTed({ ...decisao("justificada", 2), situacao: "pendente" }));
        await reler();
        registrarDecisao.mockResolvedValue({ ok: true, dados: null });
        const janela = await abrir(user, "Tarifa TED");
        await user.click(within(janela).getByRole("button", { name: "Desfazer justificativa" }));
        expect(await within(janela).findByLabelText("Justificativa")).toHaveValue("Tarifa do pac");
      });

      it("o motivo da rejeição volta com o campo aberto, e Voltar desiste dele", async () => {
        doBackend(pendente);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        let janela = await abrir(user, "Boleto Aço Norte Bobinas");
        await user.click(within(janela).getByRole("button", { name: "Rejeitar" }));
        await user.type(within(janela).getByLabelText("Motivo da rejeição (opcional)"), "Falta o compro");
        await user.keyboard("{Escape}");

        janela = await abrir(user, "Boleto Aço Norte Bobinas");
        expect(within(janela).getByLabelText("Motivo da rejeição (opcional)")).toHaveValue("Falta o compro");
        await user.click(within(janela).getByRole("button", { name: "Voltar" }));
        await user.keyboard("{Escape}");

        janela = await abrir(user, "Boleto Aço Norte Bobinas");
        expect(within(janela).queryByLabelText("Motivo da rejeição (opcional)")).not.toBeInTheDocument();
      });

      it("o motivo de uma rejeição que não cabe mais não esconde o aceite do valor do banco", async () => {
        doBackend(pendente);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        let janela = await abrir(user, "Boleto Aço Norte Bobinas");
        await user.click(within(janela).getByRole("button", { name: "Rejeitar" }));
        await user.type(within(janela).getByLabelText("Motivo da rejeição (opcional)"), "Falta o compro");
        await user.keyboard("{Escape}");

        // quem justificou desfez: a linha voltou a pedir decisão
        doBackend(comCampo);
        await reler();
        janela = await abrir(user, "Boleto Aço Norte Bobinas");
        expect(within(janela).getByRole("button", { name: "Aceitar valor do banco" })).toBeInTheDocument();
        expect(campoDe(janela)).toHaveValue("");
      });

      it("rejeitada, a justificativa nova começa vazia e é ela que fica guardada", async () => {
        doBackend(pendente);
        registrarDecisao.mockResolvedValue({ ok: true, dados: null });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        const janela = await abrir(user, "Boleto Aço Norte Bobinas");
        await user.click(within(janela).getByRole("button", { name: "Rejeitar" }));
        await user.type(within(janela).getByLabelText("Motivo da rejeição (opcional)"), "Falta o comprovante.");
        await user.click(within(janela).getByRole("button", { name: "Rejeitar justificativa" }));
        const campo = await within(janela).findByLabelText("Justificativa");
        expect(campo).toHaveValue("");
        await user.type(campo, "Comprovante no anexo.");
        await user.keyboard("{Escape}");

        expect(campoDe(await abrir(user, "Boleto Aço Norte Bobinas"))).toHaveValue("Comprovante no anexo.");
      });

      it("reaberta no meio do envio, mostra o texto travado; se a gravação falha, ele volta a valer", async () => {
        doBackend(comCampo);
        let responder!: (resposta: { ok: false; status: number; erro: string }) => void;
        registrarDecisao.mockReturnValueOnce(new Promise((ok) => (responder = ok)));
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        let janela = await abrir(user, "Tarifa TED");
        await user.type(campoDe(janela), "Tarifa do pacote.");
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        await user.click(within(janela).getByRole("button", { name: "Fechar" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

        janela = await abrir(user, "Tarifa TED");
        expect(campoDe(janela)).toHaveValue("Tarifa do pacote.");
        expect(campoDe(janela)).toBeDisabled();
        expect(within(janela).getByRole("button", { name: "Justificar" })).toBeDisabled();

        await act(async () => responder({ ok: false, status: 500, erro: "O servidor respondeu 500." }));
        expect(campoDe(janela)).toBeEnabled();
        expect(campoDe(janela)).toHaveValue("Tarifa do pacote.");
        expect(within(janela).getByRole("alert")).toHaveTextContent("O servidor respondeu 500.");
        expect(registrarDecisao).toHaveBeenCalledTimes(1);
      });

      it("o mês fechado por outra pessoa no meio não tira da janela o texto nem o motivo da recusa", async () => {
        doBackend(comCampo);
        registrarDecisao.mockResolvedValue({ ok: false, status: 409, erro: "A competência 2026-09 está fechada." });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        const janela = await abrir(user, "Tarifa TED");
        await user.type(campoDe(janela), "Tarifa do pacote.");

        doBackend(comCampo, { fechamento: FECHADO });
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        expect(await screen.findByRole("status", { name: "Mês fechado" })).toBeInTheDocument();
        expect(campoDe(janela)).toHaveValue("Tarifa do pacote.");
        expect(within(janela).getByRole("alert")).toHaveTextContent("A competência 2026-09 está fechada.");
      });

      it("se o mês fechou no meio do envio, a janela reaberta fica com o texto e o motivo da recusa", async () => {
        doBackend(comCampo);
        let responder!: (resposta: { ok: false; status: number; erro: string }) => void;
        registrarDecisao.mockReturnValueOnce(new Promise((ok) => (responder = ok)));
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        let janela = await abrir(user, "Tarifa TED");
        await user.type(campoDe(janela), "Tarifa do pacote.");
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        await user.click(within(janela).getByRole("button", { name: "Fechar" }));
        janela = await abrir(user, "Tarifa TED");

        doBackend(comCampo, { fechamento: FECHADO });
        await act(async () => responder({ ok: false, status: 409, erro: "A competência 2026-09 está fechada." }));
        expect(await screen.findByRole("status", { name: "Mês fechado" })).toBeInTheDocument();
        expect(campoDe(janela)).toHaveValue("Tarifa do pacote.");
        expect(within(janela).getByRole("alert")).toHaveTextContent("A competência 2026-09 está fechada.");
      });

      it("se chegou uma rodada mais nova, o texto continua na linha e não grava na rodada que não está na tela", async () => {
        doBackend(comCampo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        await user.type(campoDe(await abrir(user, "Tarifa TED")), "Tarifa do pacote.");
        await user.keyboard("{Escape}");

        doBackend(comCampo, { rodada: { ...RODADA_2, total: 3 } });
        await reler();
        await screen.findByRole("link", { name: "ver a mais recente" });
        const janela = await abrir(user, "Tarifa TED");
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        expect(await within(janela).findByRole("alert")).toHaveTextContent("Só a rodada mais recente pode ser alterada.");
        expect(campoDe(janela)).toHaveValue("Tarifa do pacote.");
        expect(registrarDecisao).not.toHaveBeenCalled();
      });

      it("o aceite que falhou não reabre o formulário na linha que já foi aceita em outro lugar", async () => {
        doBackend(comCampo);
        let responder!: (resposta: { ok: false; status: number; erro: string }) => void;
        registrarDecisao.mockReturnValueOnce(new Promise((ok) => (responder = ok)));
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        let janela = await abrir(user, "Boleto Aço Norte Bobinas");
        await user.click(within(janela).getByRole("button", { name: "Aceitar valor do banco" }));
        await user.click(within(janela).getByRole("button", { name: "Confirmar" }));
        await user.click(within(janela).getByRole("button", { name: "Fechar" }));
        await act(async () => responder({ ok: false, status: 500, erro: "O servidor respondeu 500." }));

        doBackend({
          ...comCampo,
          linhas: comCampo.linhas.map((linha) =>
            linha.id === "lc-2" ? { ...linha, decisao: { ...decisao("valor_do_banco_aceito", 2), situacao: "aprovada" } } : linha,
          ),
        });
        await reler();
        janela = await abrir(user, "Boleto Aço Norte Bobinas");
        expect(within(janela).queryByRole("button", { name: "Confirmar" })).not.toBeInTheDocument();
        expect(within(janela).getAllByRole("alert")).toHaveLength(1);
      });

      it("a gravação que falha com a janela já fechada é dita na tela, e some na tentativa seguinte", async () => {
        doBackend(comCampo);
        let responder!: (resposta: { ok: false; status: number; erro: string }) => void;
        registrarDecisao.mockReturnValueOnce(new Promise((ok) => (responder = ok)));
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        let janela = await abrir(user, "Tarifa TED");
        await user.type(campoDe(janela), "Tarifa do pacote.");
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        await user.click(within(janela).getByRole("button", { name: "Fechar" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        await act(async () => responder({ ok: false, status: 500, erro: "O servidor respondeu 500." }));
        expect(screen.getByRole("alert")).toHaveTextContent("O servidor respondeu 500.");

        registrarDecisao.mockResolvedValueOnce({ ok: true, dados: decisao("justificada", 2) });
        janela = await abrir(user, "Tarifa TED");
        await user.click(within(janela).getByRole("button", { name: "Justificar" }));
        await within(janela).findByRole("button", { name: "Desfazer justificativa" });
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      });

      describe("o aviso do navegador ao fechar a aba", () => {
        const LOTE = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
        const faixa = () => within(screen.getByRole("region", { name: "Linhas selecionadas" }));

        it("pergunta enquanto há texto por gravar, com a janela aberta ou fechada", async () => {
          doBackend(comCampo);
          registrarDecisao.mockResolvedValue({ ok: true, dados: decisao("justificada", 2) });
          const user = userEvent.setup();
          render(naEmpresa(<ConciliacaoPage />));

          let janela = await abrir(user, "Tarifa TED");
          expect(perguntaAoSair()).toBe(false);
          await user.type(campoDe(janela), "Tarifa do pacote.");
          expect(perguntaAoSair()).toBe(true);
          await user.keyboard("{Escape}");
          expect(perguntaAoSair()).toBe(true);

          // apagado na janela reaberta, não há mais o que perder, mesmo antes de ela fechar
          janela = await abrir(user, "Tarifa TED");
          await user.clear(campoDe(janela));
          expect(perguntaAoSair()).toBe(false);

          await user.type(campoDe(janela), "Tarifa do pacote.");
          await user.keyboard("{Escape}");
          janela = await abrir(user, "Tarifa TED");
          await user.click(within(janela).getByRole("button", { name: "Justificar" }));
          await within(janela).findByRole("button", { name: "Desfazer justificativa" });
          expect(perguntaAoSair()).toBe(false);
        });

        it("não pergunta pelo texto da linha já justificada no detalhe, e ele volta com ela", async () => {
          doBackend(comCampo);
          const user = userEvent.setup();
          render(naEmpresa(<ConciliacaoPage />));
          await user.type(campoDe(await abrir(user, "Tarifa TED")), "Tarifa do pac");
          await user.keyboard("{Escape}");
          expect(perguntaAoSair()).toBe(true);

          doBackend(comTed(decisao("justificada", 2)));
          await reler();
          await waitFor(() => expect(perguntaAoSair()).toBe(false));
          // abrir e fechar a linha enquanto isso não apaga o texto que ela não mostrou
          expect(within(await abrir(user, "Tarifa TED")).queryByLabelText("Justificativa")).not.toBeInTheDocument();
          await user.keyboard("{Escape}");

          doBackend(comCampo);
          await reler();
          await waitFor(() => expect(perguntaAoSair()).toBe(true));
          expect(campoDe(await abrir(user, "Tarifa TED"))).toHaveValue("Tarifa do pac");
        });

        it("se a releitura falha, o texto que a tela não mostra ainda segura a saída, e volta com ela", async () => {
          doBackend(comCampo);
          const user = userEvent.setup();
          render(naEmpresa(<ConciliacaoPage />));
          await user.type(campoDe(await abrir(user, "Tarifa TED")), "Tarifa do pac");
          await user.keyboard("{Escape}");

          carregarConciliacao.mockResolvedValue({ ok: false, status: 503, erro: "Fora do ar." });
          await reler();
          expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
          expect(perguntaAoSair()).toBe(true);

          doBackend(comCampo);
          await reler();
          expect(campoDe(await abrir(user, "Tarifa TED"))).toHaveValue("Tarifa do pac");
        });

        it("com o mês fechado por outra pessoa, o texto continua na linha e segura a saída, até a pessoa apagar", async () => {
          doBackend(comCampo);
          const user = userEvent.setup();
          render(naEmpresa(<ConciliacaoPage />));
          await user.type(campoDe(await abrir(user, "Tarifa TED")), "Tarifa do pac");
          await user.keyboard("{Escape}");

          doBackend(comCampo, { fechamento: FECHADO });
          await reler();
          await screen.findByRole("status", { name: "Mês fechado" });
          expect(perguntaAoSair()).toBe(true);
          const janela = await abrir(user, "Tarifa TED");
          expect(campoDe(janela)).toHaveValue("Tarifa do pac");
          await user.clear(campoDe(janela));
          expect(campoDe(janela)).toHaveValue("");
          expect(perguntaAoSair()).toBe(false);
          // as outras linhas não ganham campo: no mês fechado não há o que começar
          await user.keyboard("{Escape}");
          expect(within(await abrir(user, "Tarifa TED")).queryByLabelText("Justificativa")).not.toBeInTheDocument();
        });

        it("na conciliação grande, a linha que a releitura tirou da lista ainda segura a saída", async () => {
          doBackend(comCampo);
          const user = userEvent.setup();
          render(naEmpresa(<ConciliacaoPage />));
          await user.type(campoDe(await abrir(user, "Tarifa TED")), "Tarifa do pac");
          await user.keyboard("{Escape}");

          doBackend({ ...comCampo, linhas: comCampo.linhas.filter((linha) => linha.id !== "lc-4") }, { truncada: true, totalLinhas: 4 });
          await reler();
          await waitFor(() => expect(screen.queryByRole("button", { name: "Tarifa TED" })).not.toBeInTheDocument());
          expect(perguntaAoSair()).toBe(true);
        });

        it("o texto de uma rodada substituída não segura a saída; o da que vale segura, mesmo com uma passada aberta", async () => {
          doBackend(comCampo);
          const user = userEvent.setup();
          const { rerender } = render(naEmpresa(<ConciliacaoPage />));
          await user.type(campoDe(await abrir(user, "Tarifa TED")), "Tarifa do pac");
          await user.keyboard("{Escape}");

          const abrirRodada = async (extratoSistemaId: string, numero: number, total: number) => {
            const rodada = { ...RODADA_2, numero, total, extratoSistemaId, arquivoSistema: `erp-da-rodada-${numero}.csv` };
            rota.busca = `sistema=${extratoSistemaId}`;
            carregarConciliacao.mockResolvedValue({
              ok: true,
              dados: {
                conciliacao: { ...comCampo, id: BANCO, extratoSistemaId, rodada: numero },
                truncada: false,
                rodada,
                rodadas: [rodada],
              },
            });
            rerender(naEmpresa(<ConciliacaoPage />));
            await screen.findAllByText(new RegExp(rodada.arquivoSistema));
          };
          await abrirRodada("8b3c0d5e-2f4a-4b6c-9d7e-0f1a2b3c4d5e", 1, 2);
          expect(perguntaAoSair()).toBe(true);
          await abrirRodada("9c4d1e6f-3a5b-4c7d-8e8f-1a2b3c4d5e6f", 3, 3);
          await waitFor(() => expect(perguntaAoSair()).toBe(false));
        });

        it("justificada com as selecionadas, a linha não tem mais texto por gravar", async () => {
          doBackend(comCampo);
          justificarLinhas.mockResolvedValue({
            ok: true,
            dados: { processadas: 1, ignoradas: 0, porMotivo: { naoEncontrada: 0, naoDiverge: 0, repetida: 0, aprovada: 0 }, loteId: "l1" },
          });
          const user = userEvent.setup();
          render(naEmpresa(<ConciliacaoPage />));
          await user.type(campoDe(await abrir(user, "Tarifa TED")), "Tarifa do pac");
          await user.keyboard("{Escape}");

          await user.click(screen.getByRole("checkbox", { name: "Selecionar: 06/09 Tarifa TED" }));
          await user.click(faixa().getByRole("button", { name: "Justificar a linha selecionada" }));
          await user.type(faixa().getByRole("textbox", { name: "Motivo da justificativa" }), "Tarifas do mês.");
          expect(perguntaAoSair()).toBe(true);
          doBackend(comTed(decisao("justificada", 2)));
          await user.click(faixa().getByRole("button", { name: "Justificar" }));
          await screen.findByText("1 linha justificada.");
          await waitFor(() => expect(perguntaAoSair()).toBe(false));
        });

        it.each<[string, (user: Usuario) => Promise<unknown>]>([
          [
            "com as selecionadas",
            async (user) => {
              await user.click(screen.getByRole("checkbox", { name: /^Selecionar: .*Boleto Aço Norte Bobinas/ }));
              await user.click(faixa().getByRole("button", { name: "Aprovar a justificativa selecionada" }));
              await waitFor(() => expect(decidirLinhas).toHaveBeenCalled());
            },
          ],
          [
            "com o lote, por outra linha dele",
            async (user) => {
              const janela = await abrir(user, "Tarifa pacote de serviços");
              await user.click(within(janela).getByRole("button", { name: "Aprovar as 2 do lote" }));
              await screen.findByText("2 justificativas aprovadas.");
            },
          ],
        ])("aprovada %s, a linha não tem mais motivo de rejeição por gravar", async (_, aprovar) => {
          const comLote = (situacao: "pendente" | "aprovada"): Conciliacao => {
            const doLote: Decisao = { ...decisao("justificada"), situacao, loteId: LOTE, loteTamanho: 2 };
            return {
              ...comCampo,
              linhas: comCampo.linhas.map((linha) => (linha.id === "lc-2" || linha.id === "lc-3" ? { ...linha, decisao: doLote } : linha)),
            };
          };
          doBackend(comLote("pendente"));
          decidirLinhas.mockResolvedValue({ ok: true, dados: { processadas: 1, ignoradas: 0 } });
          aprovarLote.mockResolvedValue({ ok: true, dados: { processadas: 2, ignoradas: 0 } });
          const user = userEvent.setup();
          render(naEmpresa(<ConciliacaoPage />));
          const janela = await abrir(user, "Boleto Aço Norte Bobinas");
          await user.click(within(janela).getByRole("button", { name: "Rejeitar" }));
          await user.type(within(janela).getByLabelText("Motivo da rejeição (opcional)"), "Falta o compro");
          await user.keyboard("{Escape}");
          expect(perguntaAoSair()).toBe(true);

          doBackend(comLote("aprovada"));
          await aprovar(user);
          await waitFor(() => expect(perguntaAoSair()).toBe(false));
        });
      });

      it("não vai para a linha de mesma chave de outra rodada", async () => {
        doBackend(comCampo);
        const user = userEvent.setup();
        const { rerender } = render(<ConciliacaoPage />);
        await user.type(campoDe(await abrir(user, "Tarifa TED")), "Só desta rodada.");
        await user.keyboard("{Escape}");

        const outroSistema = "8b3c0d5e-2f4a-4b6c-9d7e-0f1a2b3c4d5e";
        const rodadaNova = { ...RODADA_2, extratoSistemaId: outroSistema, arquivoSistema: "erp-v2-nova.csv" };
        rota.busca = `sistema=${outroSistema}`;
        carregarConciliacao.mockResolvedValue({
          ok: true,
          dados: {
            conciliacao: { ...comCampo, id: BANCO, extratoSistemaId: outroSistema, rodada: 2 },
            truncada: false,
            rodada: rodadaNova,
            rodadas: [rodadaNova],
          },
        });
        rerender(<ConciliacaoPage />);
        await screen.findByText(/erp-v2-nova\.csv/);
        expect(campoDe(await abrir(user, "Tarifa TED"))).toHaveValue("");
      });
    });
    describe("o painel da direita (#338)", () => {
      const SALDO = { inicial: 441555.86, final: 46147.12, data: "2026-10-29" };
      const pendente: Decisao = { ...decisao("justificada"), situacao: "pendente" };
      const comPendente: Conciliacao = {
        ...comCampo,
        saldo: SALDO,
        linhas: comCampo.linhas.map((linha) => (linha.id === "lc-2" ? { ...linha, decisao: pendente } : linha)),
      };
      const comSaldo: Conciliacao = { ...comCampo, saldo: SALDO };
      const painel = () => screen.getByRole("complementary", { name: "Detalhe da linha" });

      beforeEach(() => {
        // tela larga, com mouse: onde o painel existe
        vi.stubGlobal("matchMedia", () => ({ matches: true }));
      });
      afterEach(() => {
        vi.unstubAllGlobals();
        podeFechar.valor = true;
      });

      it.each([1439, 1440])("a %ipx, mostra o saldo nas colunas e não no painel", async (largura) => {
        vi.stubGlobal("matchMedia", (consulta: string) => ({
          matches: consulta === "(hover: hover)" || largura >= Number(consulta.match(/min-width: (\d+)/)?.[1]),
        }));
        doBackend(comSaldo);
        render(<ConciliacaoPage />);
        await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" });
        const faixa = screen.queryByRole("region", { name: "Saldo do extrato do banco" });
        expect(within(screen.getByRole("columnheader", { name: /Extrato do banco/ })).getByText("Saldo inicial")).toBeInTheDocument();
        expect(within(screen.getByRole("table").querySelector("tfoot")!).getByText(/Saldo final em/)).toBeInTheDocument();
        if (largura === 1440) {
          expect(painel()).not.toHaveTextContent("Saldo final");
          expect(painel()).toHaveAttribute("data-tutorial", "painel");
          expect(faixa).toBeInTheDocument();
        } else {
          expect(screen.queryByRole("complementary", { name: "Detalhe da linha" })).not.toBeInTheDocument();
          expect(faixa).toHaveTextContent("Saldo final");
        }
      });

      it("trocar o foco e selecionar preservam os cálculos da lista até a busca mudar", async () => {
        const ordenar = vi.spyOn(await import("./ordenar"), "ordenarLinhas");
        const buscar = vi.spyOn(await import("./ordenar"), "buscarLinhas");
        const agrupar = vi.spyOn(await import("./grupos"), "juntarGrupos");
        const largura = vi.spyOn(await import("./largura"), "larguraDoValor");
        const somar = vi.spyOn(await import("./selecao"), "somarLinhas");
        const calculos = [ordenar, buscar, agrupar, largura, somar];
        onTestFinished(() => { for (const espiao of calculos) espiao.mockRestore(); });
        doBackend(comSaldo);
        render(<ConciliacaoPage />);
        const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
        for (const espiao of calculos) {
          expect(espiao).toHaveBeenCalled();
          espiao.mockClear();
        }
        fireEvent.mouseEnter(linha);
        expect(linha).toHaveAttribute("data-foco");
        for (const espiao of calculos) expect(espiao).not.toHaveBeenCalled();
        fireEvent.click(within(linha).getByRole("checkbox", { name: /^Selecionar:/ }));
        expect(somar).toHaveBeenCalled();
        for (const espiao of [ordenar, buscar, agrupar, largura]) expect(espiao).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText("Buscar nesta conciliação"), { target: { value: "bobinas" } });
        expect(buscar).toHaveBeenCalled();
        expect(ordenar).toHaveBeenCalled();
        expect(largura).not.toHaveBeenCalled();
      });

      it("busca também no próximo bloco e mantém o foco ao mostrar mais", async () => {
        // O observador de tests/setup.ts sinaliza todas as linhas como visíveis imediatamente.
        vi.stubGlobal("IntersectionObserver", undefined);
        const base = comSaldo.linhas.find((linha) => linha.descricao === "Boleto Aço Norte Bobinas")!;
        const linhas = Array.from({ length: 201 }, (_, i) => ({
          ...base, id: String(i), chave: "b:" + i,
          descricao: "Bobinas " + String(i).padStart(4, "0"),
        }));
        doBackend({ ...comSaldo, linhas });
        const { container } = render(<ConciliacaoPage />);
        const mais = await screen.findByText("Mostrar mais lançamentos");
        const exibidas = () => container.querySelectorAll("tr[data-chave-linha]");
        // a contagem já fala do bloco inteiro, que entra em trechos de 50
        expect(screen.getByText(/^Exibindo 200 de 201 lançamentos/)).toBeInTheDocument();
        await aguardarBlocoCompleto(container);
        const iniciais = new Set(Array.from(exibidas(), (tr) => tr.getAttribute("data-chave-linha")));
        const ultima = linhas.find((l) => !iniciais.has(l.chave))!;
        fireEvent.click(mais);
        expect(exibidas()).toHaveLength(201);
        expect(exibidas()[200]).toContainElement(document.activeElement as HTMLElement);
        const busca = screen.getByLabelText("Buscar nesta conciliação");
        fireEvent.change(busca, { target: { value: ultima.descricao } });
        expect(exibidas().length).toBe(1);
        expect(exibidas()[0]).toHaveAttribute("data-chave-linha", ultima.chave);
        fireEvent.change(screen.getByLabelText("Buscar nesta conciliação"), { target: { value: "" } });
        await aguardarBlocoCompleto(container);
        fireEvent.change(busca, { target: { value: ultima.descricao } });
        expect(exibidas()).toHaveLength(1);
        expect(exibidas()[0]).toHaveAttribute("data-chave-linha", ultima.chave);
      }, 15000);

      it("mostrar mais com o bloco ainda enchendo continua da linha 201, e não da 51", async () => {
        vi.stubGlobal("IntersectionObserver", undefined);
        const base = comSaldo.linhas.find((linha) => linha.descricao === "Boleto Aço Norte Bobinas")!;
        const linhas = Array.from({ length: 201 }, (_, i) => ({ ...base, id: String(i), chave: "b:" + i, descricao: "Bobinas " + i }));
        doBackend({ ...comSaldo, linhas });
        const { container } = render(<ConciliacaoPage />);
        await screen.findByText("Mostrar mais lançamentos");
        const exibidas = () => container.querySelectorAll("tr[data-chave-linha]");
        // trocar a ordem recomeça do primeiro trecho; os dois cliques no mesmo act não deixam o resto entrar entre eles
        act(() => {
          flushSync(() => screen.getByRole("button", { name: /^Banco/ }).click());
          expect(exibidas()).toHaveLength(50);
          screen.getByText("Mostrar mais lançamentos").click();
        });
        expect(exibidas()).toHaveLength(201);
        expect(exibidas()[200]).toContainElement(document.activeElement as HTMLElement);
      }, 15000);

      it("o hover preenche o painel, no lugar do balão, e o último fica quando o ponteiro sai", async () => {
        doBackend(comSaldo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        const linha = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
        expect(painel()).toHaveTextContent("Passe o mouse sobre uma linha");
        await user.hover(linha);
        expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
        expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
        expect(within(painel()).getByText("Em foco")).toBeInTheDocument();
        expect(linha).toHaveAttribute("data-foco");

        await user.unhover(linha);
        expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
      });

      it("um clique na linha a fixa, o ponteiro por outra não a troca, e outro clique solta", async () => {
        doBackend(comSaldo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        const primeira = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
        const outra = screen.getByRole("button", { name: "Tarifa TED" }).closest("tr")!;

        await user.click(within(primeira).getAllByRole("cell")[0]);
        expect(within(painel()).getByText("Fixado")).toBeInTheDocument();
        expect(primeira).toHaveAttribute("data-fixo");

        await user.hover(outra);
        expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();

        await user.click(within(primeira).getAllByRole("cell")[0]);
        expect(within(painel()).queryByText("Fixado")).not.toBeInTheDocument();
        await user.hover(outra);
        expect(within(painel()).getByRole("heading", { name: "Tarifa TED" })).toBeInTheDocument();
      });

      it("um clique na descrição só escolhe a linha: a janela da linha não abre", async () => {
        doBackend(comSaldo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Abrir detalhe" })).not.toBeInTheDocument();
        expect(within(painel()).getByText("Fixado")).toBeInTheDocument();
      });

      it("mostra a dica completa da descrição no painel, mas não quando o cartão está em uso", async () => {
        const descricaoBanco = "Lançamento só no sistema número 1";
        const descricaoSistema = "Recebimento referente ao lançamento número 1";
        const comDescricaoLonga: Conciliacao = {
          ...comSaldo,
          linhas: comSaldo.linhas.map((linha) =>
            linha.id === "lc-2" ? { ...linha, descricao: descricaoBanco, descricaoSistema } : linha,
          ),
        };
        // qualquer largura mínima: o limite do painel depende do menu (#560)
        vi.stubGlobal("matchMedia", (consulta: string) => ({
          matches: consulta === "(hover: hover)" || consulta.startsWith("(min-width"),
        }));
        doBackend(comDescricaoLonga);
        const desktop = render(<ConciliacaoPage />);
        const banco = await screen.findByRole("button", { name: descricaoBanco });
        expect(banco).toHaveAttribute("title", descricaoBanco);
        expect(banco.closest("td")).toHaveAttribute("title", descricaoBanco);
        const sistema = screen.getByText(descricaoSistema).closest("td")!;
        expect(sistema).toHaveAttribute("title", descricaoSistema);
        desktop.unmount();

        vi.stubGlobal("matchMedia", (consulta: string) => ({
          matches: consulta === "(hover: hover)",
        }));
        doBackend(comDescricaoLonga);
        render(<ConciliacaoPage />);
        const cartao = await screen.findByRole("button", { name: descricaoBanco });
        expect(cartao).not.toHaveAttribute("title");
        expect(cartao.closest("td")).not.toHaveAttribute("title");
      });

      it("navega na ordem filtrada, fixa a nova linha e rola a tabela até ela", async () => {
        doBackend(comCampo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Só revisão (3)" }));
        const primeira = screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }).closest("tr")!;
        await user.click(within(primeira).getAllByRole("cell")[0]);
        expect(within(painel()).getByText("1 de 3")).toBeInTheDocument();

        const proximaLinha = screen.getByRole("button", { name: "Tarifa pacote de serviços" }).closest("tr")!;
        proximaLinha.scrollIntoView = vi.fn();
        await user.click(within(painel()).getByRole("button", { name: "Próxima" }));

        expect(within(painel()).getByRole("heading", { name: "Tarifa pacote de serviços" })).toBeInTheDocument();
        expect(within(painel()).getByText("2 de 3")).toBeInTheDocument();
        expect(proximaLinha.scrollIntoView).toHaveBeenCalledWith(
          expect.objectContaining({ block: "nearest" }),
        );
        expect(proximaLinha).toHaveAttribute("data-fixo");
      });

      it("esconde a navegação sem pular para outra linha quando a fixada sai do filtro", async () => {
        doBackend(comSaldo);
        registrarDecisao.mockResolvedValue({
          ok: true,
          dados: { ...decisao("justificada"), situacao: "aprovada" },
        });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.click(await screen.findByRole("button", { name: "Só revisão (3)" }));
        const linha = screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }).closest("tr")!;
        await user.click(within(linha).getAllByRole("cell")[0]);
        await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
        await user.type(within(painel()).getByLabelText("Justificativa"), "Motivo registrado.");
        await user.click(within(painel()).getByRole("button", { name: "Justificar" }));

        await waitFor(() =>
          expect(within(painel()).queryByRole("group", { name: "Navegação entre lançamentos" })).not.toBeInTheDocument(),
        );
        expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
      });

      it("o teclado também preenche o painel: o foco na descrição leva a linha a ele", async () => {
        doBackend(comSaldo);
        render(<ConciliacaoPage />);
        const botao = await screen.findByRole("button", { name: "Tarifa TED" });
        act(() => botao.focus());
        expect(within(painel()).getByRole("heading", { name: "Tarifa TED" })).toBeInTheDocument();
      });

      it("o duplo clique, na linha ou na descrição, abre o detalhe; o botão do painel também", async () => {
        doBackend(comSaldo);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        const tr = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
        const rota2 = expect.stringMatching(/\/lc-2(\?|$)/);

        await user.dblClick(within(tr).getAllByRole("cell")[0]);
        expect(navegar.push).toHaveBeenCalledWith(rota2);
        navegar.push.mockReset();
        await user.dblClick(within(tr).getByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        expect(navegar.push).toHaveBeenCalledWith(rota2);
        navegar.push.mockReset();

        await user.click(within(tr).getAllByRole("cell")[0]);
        await user.click(within(painel()).getByRole("button", { name: "Abrir detalhe" }));
        expect(navegar.push).toHaveBeenCalledWith(rota2);
      });

      it("justifica pelo painel: grava a decisão, a linha vira Aguardando e o painel mostra a nota", async () => {
        doBackend(comSaldo);
        registrarDecisao.mockResolvedValue({ ok: true, dados: pendente });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        const tr = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;

        await user.hover(tr);
        await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
        // com o campo aberto a linha fica fixada: o ponteiro por outra não a troca
        await user.hover(screen.getByRole("button", { name: "Tarifa TED" }).closest("tr")!);
        expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();

        await user.type(within(painel()).getByLabelText("Justificativa"), "Juros de dois dias de atraso.");
        await user.click(within(painel()).getByRole("button", { name: "Justificar" }));

        expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-2", "justificada", "Juros de dois dias de atraso.");
        expect(within(tr).getAllByRole("cell")[4]).toHaveTextContent("Aguardando");
        expect(painel()).toHaveTextContent("aguardando aprovação");
        // solto o campo, o ponteiro volta a trocar a linha
        await user.hover(screen.getByRole("button", { name: "Tarifa TED" }).closest("tr")!);
        expect(within(painel()).getByRole("heading", { name: "Tarifa TED" })).toBeInTheDocument();
      });

      it("o admin e o gestor aprovam e rejeitam pelo painel", async () => {
        doBackend(comPendente);
        registrarDecisao.mockResolvedValue({ ok: true, dados: { ...pendente, situacao: "aprovada", aprovadaPor: "Gil Gestor", aprovadaEm: "2026-10-21T09:00:00Z" } });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);
        const tr = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;

        await user.hover(tr);
        await user.click(within(painel()).getByRole("button", { name: "Aprovar" }));
        expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-2", "justificativa_aprovada", undefined);
        expect(within(tr).getAllByRole("cell")[4]).toHaveTextContent("Justificada");
        expect(painel()).toHaveTextContent("Aprovada por Gil Gestor em");
      });

      it("o analista vê que aguarda e não ganha botão de aprovar", async () => {
        podeFechar.valor = false;
        doBackend(comPendente);
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.hover((await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!);
        expect(painel()).toHaveTextContent("Aguarda a aprovação do admin ou do gestor do escritório.");
        expect(within(painel()).queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
      });

      it("o mês fechado não oferece decidir pelo painel", async () => {
        doBackend(comSaldo, { fechamento: { competencia: "2026-09", fechadoPor: "Gil Gestor", fechadoEm: "2026-10-01T10:00:00Z" } });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.hover((await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!);
        expect(within(painel()).queryByRole("button", { name: "Justificar" })).not.toBeInTheDocument();
      });

      it("pede a explicação no clique e a deixa na linha", async () => {
        doBackend({ ...comSaldo, linhas: comSaldo.linhas.map((linha) => (linha.id === "lc-2" ? { ...linha, explicacao: null } : linha)) });
        explicarDivergencia.mockResolvedValue({ ok: true, dados: { texto: "A folha está incompleta.", geradaPorIa: true, indisponibilidade: null } });
        const user = userEvent.setup();
        render(<ConciliacaoPage />);

        await user.hover((await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!);
        await user.click(within(painel()).getByRole("button", { name: "Explicar esta divergência" }));
        expect(explicarDivergencia).toHaveBeenCalledWith("lc-2");
        // o texto é digitado: a busca e a conferência no mesmo instante, até ele estar inteiro
        await waitFor(() => expect(within(painel()).getByText("A folha está incompleta.")).toBeInTheDocument());
        expect(within(painel()).getByText("Gerada por IA · confira antes de decidir")).toBeInTheDocument();
      });

      describe("o rascunho na troca de largura (#602)", () => {
        const OUTRO_BANCO = "4a2d1e6f-9b53-4c88-8d42-1e0f5b7a2c31";
        const OUTRO_SISTEMA = "8b3c0d5e-2f4a-4b6c-9d7e-0f1a2b3c4d5e";

        /** Um matchMedia que muda de largura e avisa quem escuta (como telaDe em painel-ativo.test.tsx). */
        function telaDe(largura: number) {
          let atual = largura;
          const ouvintes = new Set<() => void>();
          vi.stubGlobal("matchMedia", (consulta: string) => ({
            get matches() {
              if (consulta === "(hover: hover)") return true;
              const minimo = consulta.match(/min-width:\s*(\d+)/)?.[1];
              return minimo !== undefined && atual >= Number(minimo);
            },
            media: consulta,
            addEventListener: (_: string, ouvinte: () => void) => ouvintes.add(ouvinte),
            removeEventListener: (_: string, ouvinte: () => void) => ouvintes.delete(ouvinte),
          }));
          return {
            mudar(nova: number) {
              act(() => {
                atual = nova;
                ouvintes.forEach((ouvinte) => ouvinte());
              });
            },
          };
        }

        afterEach(() => {
          delete document.documentElement.dataset.menu;
        });

        it("com o menu aberto, guarda e restaura o rascunho e o foco ao cruzar 1440px, sem perder a seleção", async () => {
          const tela = telaDe(1440);
          doBackend(comSaldo);
          registrarDecisao.mockResolvedValue({ ok: true, dados: pendente });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          const boleto = await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" });
          const caixaOutra = screen.getByRole("checkbox", { name: "Selecionar: 06/09 Tarifa TED" });
          await user.click(caixaOutra);
          await user.click(boleto);
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          await user.type(within(painel()).getByLabelText("Justificativa"), "Juros combinados com o fornecedor.");

          tela.mudar(1439);
          expect(screen.queryByRole("complementary", { name: "Detalhe da linha" })).not.toBeInTheDocument();
          expect(caixaOutra).toBeChecked();

          tela.mudar(1440);
          expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
          const campo = within(painel()).getByLabelText("Justificativa");
          expect(campo).toHaveValue("Juros combinados com o fornecedor.");
          expect(document.activeElement).toBe(campo);
          expect(registrarDecisao).not.toHaveBeenCalled();

          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(registrarDecisao).toHaveBeenCalledTimes(1);
          expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-2", "justificada", "Juros combinados com o fornecedor.");
        });

        it("com o menu recolhido, guarda e restaura o rascunho e o foco ao cruzar 1200px, sem perder a seleção", async () => {
          document.documentElement.dataset.menu = "recolhido";
          const tela = telaDe(1200);
          doBackend(comSaldo);
          registrarDecisao.mockResolvedValue({ ok: true, dados: pendente });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          const boleto = await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" });
          const caixaOutra = screen.getByRole("checkbox", { name: "Selecionar: 06/09 Tarifa TED" });
          await user.click(caixaOutra);
          await user.click(boleto);
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          await user.type(within(painel()).getByLabelText("Justificativa"), "Rascunho com menu recolhido.");

          tela.mudar(1199);
          expect(screen.queryByRole("complementary", { name: "Detalhe da linha" })).not.toBeInTheDocument();
          expect(caixaOutra).toBeChecked();

          tela.mudar(1200);
          expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
          const campo = within(painel()).getByLabelText("Justificativa");
          expect(campo).toHaveValue("Rascunho com menu recolhido.");
          expect(document.activeElement).toBe(campo);
          expect(registrarDecisao).not.toHaveBeenCalled();

          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(registrarDecisao).toHaveBeenCalledTimes(1);
          expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "b:lc-2", "justificada", "Rascunho com menu recolhido.");
        });

        it.each(["conciliação", "rodada", "empresa"] as const)(
          "não migra o rascunho ao trocar de %s mesmo com linha de mesma chave",
          async (troca) => {
            const tela = telaDe(1440);
            doBackend({ ...comSaldo, rodada: 1 });
            const user = userEvent.setup();
            const { rerender } = render(<ConciliacaoPage />);

            await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
            await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
            await user.type(within(painel()).getByLabelText("Justificativa"), "Rascunho que não pode vazar.");

            tela.mudar(1439);
            expect(screen.queryByRole("complementary", { name: "Detalhe da linha" })).not.toBeInTheDocument();

            if (troca === "conciliação") {
              rota.id = OUTRO_BANCO;
              carregarConciliacao.mockResolvedValue({
                ok: true,
                dados: {
                  conciliacao: { ...comSaldo, id: OUTRO_BANCO, extratoSistemaId: SISTEMA, mes: "Outubro 2026", rodada: 1 },
                  truncada: false,
                  rodada: RODADA_2,
                  rodadas: [RODADA_2],
                },
              });
              rerender(<ConciliacaoPage />);
              await screen.findByText(/competência outubro 2026/);
            } else if (troca === "rodada") {
              rota.busca = `sistema=${OUTRO_SISTEMA}`;
              const rodadaNova = {
                ...RODADA_2,
                numero: 2,
                total: 2,
                extratoSistemaId: OUTRO_SISTEMA,
                arquivoSistema: "erp-v2-nova.csv",
              };
              carregarConciliacao.mockResolvedValue({
                ok: true,
                dados: {
                  conciliacao: { ...comSaldo, id: BANCO, extratoSistemaId: OUTRO_SISTEMA, rodada: 2 },
                  truncada: false,
                  rodada: rodadaNova,
                  rodadas: [rodadaNova],
                },
              });
              rerender(<ConciliacaoPage />);
              await screen.findByText(/erp-v2-nova\.csv/);
            } else {
              rota.empresa = "empresa-b";
              rerender(<ConciliacaoPage />);
            }

            tela.mudar(1440);
            if (!within(painel()).queryByRole("heading", { name: "Boleto Aço Norte Bobinas" })) {
              await user.click(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }));
            }
            expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
            expect(within(painel()).queryByLabelText("Justificativa")).not.toBeInTheDocument();

            await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
            expect(within(painel()).getByLabelText("Justificativa")).toHaveValue("");
          },
        );

        /** O texto começado na janela da linha, numa tela estreita que depois alarga: o painel aparece com ele guardado. */
        async function comTextoDaJanela() {
          const tela = telaDe(1000);
          doBackend(comSaldo);
          const user = userEvent.setup();
          render(<ConciliacaoPage />);
          const boleto = await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" });
          await user.click(boleto);
          await user.type(within(screen.getByRole("dialog")).getByLabelText("Justificativa"), "Começada na janela");
          await user.keyboard("{Escape}");
          tela.mudar(1440);
          return { tela, user, boleto };
        }

        it("o texto começado na janela da linha segue no painel ao alargar, e o do painel na janela ao estreitar", async () => {
          const { tela, user, boleto } = await comTextoDaJanela();
          // só passar o ponteiro não abre o campo: ele prenderia o painel nesta linha
          await user.hover(boleto);
          expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
          expect(within(painel()).queryByLabelText("Justificativa")).not.toBeInTheDocument();
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          const campo = within(painel()).getByLabelText("Justificativa");
          expect(campo).toHaveValue("Começada na janela");
          await user.type(campo, " e terminada no painel.");

          tela.mudar(1000);
          await user.click(boleto);
          expect(within(screen.getByRole("dialog")).getByLabelText("Justificativa")).toHaveValue(
            "Começada na janela e terminada no painel.",
          );
        });

        it("a linha com texto guardado não abre o campo sozinha, nem com um clique nem com Anterior, e não prende o painel", async () => {
          const { user, boleto } = await comTextoDaJanela();
          for (const linha of screen.getAllByRole("row")) linha.scrollIntoView = vi.fn();
          await user.click(boleto);
          expect(within(painel()).getByText("Fixado")).toBeInTheDocument();
          expect(within(painel()).queryByLabelText("Justificativa")).not.toBeInTheDocument();
          await user.click(within(painel()).getByRole("button", { name: "Próxima" }));
          await user.click(within(painel()).getByRole("button", { name: "Anterior" }));
          expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
          expect(within(painel()).queryByLabelText("Justificativa")).not.toBeInTheDocument();
          expect(within(painel()).getByRole("button", { name: "Próxima" })).toBeEnabled();

          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(within(painel()).getByLabelText("Justificativa")).toHaveValue("Começada na janela");
        });

        it("Voltar de um campo não apaga o texto começado em outro", async () => {
          const { user, boleto } = await comTextoDaJanela();
          await user.click(boleto);
          await user.click(within(painel()).getByRole("button", { name: "Aceitar valor do banco" }));
          await user.type(within(painel()).getByLabelText("Observação (opcional)"), "Banco certo.");
          await user.click(within(painel()).getByRole("button", { name: "Voltar" }));

          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(within(painel()).getByLabelText("Justificativa")).toHaveValue("Começada na janela");
        });

        it("o motivo de uma falha sai do painel quando ele passa a outra linha, e o texto da linha fica", async () => {
          const { user, boleto } = await comTextoDaJanela();
          registrarDecisao.mockResolvedValue({ ok: false, status: 500, erro: "O servidor respondeu 500." });
          await user.hover(boleto);
          await user.click(within(painel()).getByRole("button", { name: "Aceitar valor do banco" }));
          await user.click(within(painel()).getByRole("button", { name: "Confirmar" }));
          expect(await within(painel()).findByRole("alert")).toHaveTextContent("O servidor respondeu 500.");

          // a linha decidida no detalhe tira o campo da frente; desfeita, ele não volta aberto
          const relidaCom = async (nova: Decisao | null) => {
            doBackend({
              ...comSaldo,
              linhas: comSaldo.linhas.map((linha) => (linha.id === "lc-2" ? { ...linha, decisao: nova } : linha)),
            });
            await act(async () => {
              window.dispatchEvent(new CustomEvent("ledgr:conciliacao-relida", { detail: BANCO }));
            });
          };
          await relidaCom({ ...decisao("valor_do_banco_aceito", 2), situacao: "aprovada" });
          await waitFor(() => expect(within(painel()).queryByLabelText("Observação (opcional)")).not.toBeInTheDocument());
          await user.hover(screen.getByRole("button", { name: "Tarifa TED" }));
          expect(within(painel()).getByRole("heading", { name: "Tarifa TED" })).toBeInTheDocument();
          await relidaCom(null);
          await user.hover(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
          expect(within(painel()).queryByLabelText("Observação (opcional)")).not.toBeInTheDocument();
          expect(within(painel()).queryByRole("alert")).not.toBeInTheDocument();
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(within(painel()).getByLabelText("Justificativa")).toHaveValue("Começada na janela");
        });

        it("o mês fechado por outra pessoa no meio não tira do painel o motivo da rejeição, nem o da recusa", async () => {
          telaDe(1440);
          doBackend(comPendente);
          registrarDecisao.mockResolvedValue({ ok: false, status: 409, erro: "A competência 2026-09 está fechada." });
          const user = userEvent.setup();
          render(<ConciliacaoPage />);
          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          await user.click(within(painel()).getByRole("button", { name: "Rejeitar" }));
          await user.type(within(painel()).getByLabelText("Motivo da rejeição (opcional)"), "Falta o comprovante.");

          doBackend(comPendente, { fechamento: FECHADO });
          await user.click(within(painel()).getByRole("button", { name: "Rejeitar justificativa" }));
          expect(await screen.findByRole("status", { name: "Mês fechado" })).toBeInTheDocument();
          expect(within(painel()).getByLabelText("Motivo da rejeição (opcional)")).toHaveValue("Falta o comprovante.");
          expect(within(painel()).getByRole("alert")).toHaveTextContent("A competência 2026-09 está fechada.");
        });

        it.each<[string, Conciliacao, string, string]>([
          ["a justificativa", comSaldo, "Justificar", "Justificativa"],
          ["o motivo da rejeição", comPendente, "Rejeitar", "Motivo da rejeição (opcional)"],
          ["a observação do aceite", comSaldo, "Aceitar valor do banco", "Observação (opcional)"],
        ])("com o mês fechado no meio, o painel ainda abre %s que ficou por gravar, e nada mais", async (_, conciliacao, botao, rotulo) => {
          const tela = telaDe(1000);
          doBackend(conciliacao);
          const user = userEvent.setup();
          render(<ConciliacaoPage />);
          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          const janela = within(screen.getByRole("dialog"));
          if (!janela.queryByLabelText(rotulo)) await user.click(janela.getByRole("button", { name: botao }));
          await user.type(janela.getByLabelText(rotulo), "Começado na janela");
          await user.keyboard("{Escape}");

          tela.mudar(1440);
          doBackend(conciliacao, { fechamento: FECHADO });
          await act(async () => {
            window.dispatchEvent(new CustomEvent("ledgr:conciliacao-relida", { detail: BANCO }));
          });
          await screen.findByRole("status", { name: "Mês fechado" });
          const deDecidir = () =>
            within(painel())
              .getAllByRole("button")
              .map((item) => item.textContent)
              .filter((nome) => /Justificar|Aprovar|Rejeitar|Aceitar|Desfazer/.test(nome ?? ""));
          await user.hover(screen.getByRole("button", { name: "Tarifa TED" }));
          expect(deDecidir()).toEqual([]);
          await user.hover(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          expect(deDecidir()).toEqual([botao]);

          await user.click(within(painel()).getByRole("button", { name: botao }));
          expect(within(painel()).getByLabelText(rotulo)).toHaveValue("Começado na janela");
          await user.click(within(painel()).getByRole("button", { name: "Voltar" }));
          expect(deDecidir()).toEqual([]);
        });

        it("com a gravação da janela a caminho, o painel não manda outra da mesma linha", async () => {
          const tela = telaDe(1000);
          doBackend(comSaldo);
          let responder!: (resposta: { ok: true; dados: Decisao }) => void;
          registrarDecisao.mockReturnValueOnce(new Promise((ok) => (responder = ok)));
          const user = userEvent.setup();
          render(<ConciliacaoPage />);
          const boleto = await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" });
          await user.click(boleto);
          const janela = screen.getByRole("dialog");
          await user.type(within(janela).getByLabelText("Justificativa"), "Juros do boleto.");
          await user.click(within(janela).getByRole("button", { name: "Justificar" }));
          await user.click(within(janela).getByRole("button", { name: "Fechar" }));

          tela.mudar(1440);
          await user.hover(boleto);
          expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
          expect(within(painel()).getByRole("button", { name: "Justificar" })).toBeDisabled();
          expect(within(painel()).getByRole("button", { name: "Aceitar valor do banco" })).toBeDisabled();
          await act(async () => responder({ ok: true, dados: pendente }));
          expect(painel()).toHaveTextContent("aguardando aprovação");
          expect(registrarDecisao).toHaveBeenCalledTimes(1);
        });

        it("passar o ponteiro pela linha com texto guardado, e sair dela, não o apaga", async () => {
          const { user, boleto } = await comTextoDaJanela();
          await user.hover(boleto);
          expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
          await user.hover(screen.getByRole("button", { name: "Tarifa TED" }));
          expect(within(painel()).getByRole("heading", { name: "Tarifa TED" })).toBeInTheDocument();

          await user.click(boleto);
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(within(painel()).getByLabelText("Justificativa")).toHaveValue("Começada na janela");
        });

        it("Voltar descarta o texto guardado: Justificar de novo abre o campo vazio", async () => {
          const { user, boleto } = await comTextoDaJanela();
          await user.click(boleto);
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          await user.click(within(painel()).getByRole("button", { name: "Voltar" }));
          expect(within(painel()).queryByLabelText("Justificativa")).not.toBeInTheDocument();
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(within(painel()).getByLabelText("Justificativa")).toHaveValue("");
        });

        it("Voltar descarta o rascunho restaurado e ele não reabre numa nova troca de largura", async () => {
          const tela = telaDe(1440);
          doBackend(comSaldo);
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          await user.type(within(painel()).getByLabelText("Justificativa"), "Desistindo do rascunho.");

          tela.mudar(1439);
          tela.mudar(1440);
          expect(within(painel()).getByLabelText("Justificativa")).toHaveValue("Desistindo do rascunho.");

          await user.click(within(painel()).getByRole("button", { name: "Voltar" }));
          expect(within(painel()).queryByLabelText("Justificativa")).not.toBeInTheDocument();

          tela.mudar(1439);
          tela.mudar(1440);
          expect(within(painel()).queryByLabelText("Justificativa")).not.toBeInTheDocument();
        });

        it("o navegador pergunta antes de fechar a aba com o texto no painel ou guardado, até Voltar", async () => {
          const tela = telaDe(1440);
          doBackend(comSaldo);
          const user = userEvent.setup();
          render(naEmpresa(<ConciliacaoPage />));

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(perguntaAoSair()).toBe(false);
          await user.type(within(painel()).getByLabelText("Justificativa"), "Juros combinados.");
          expect(perguntaAoSair()).toBe(true);
          tela.mudar(1000);
          expect(perguntaAoSair()).toBe(true);
          tela.mudar(1440);
          expect(within(painel()).getByLabelText("Justificativa")).toHaveValue("Juros combinados.");
          expect(perguntaAoSair()).toBe(true);

          await user.click(within(painel()).getByRole("button", { name: "Voltar" }));
          expect(perguntaAoSair()).toBe(false);
        });

        it("não reabre o campo quando o envio termina com o painel fora da tela", async () => {
          const tela = telaDe(1440);
          doBackend(comSaldo);
          let resolver!: (valor: { ok: true; dados: Decisao }) => void;
          registrarDecisao.mockReturnValue(
            new Promise((ok) => {
              resolver = ok;
            }),
          );
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          await user.type(within(painel()).getByLabelText("Justificativa"), "Juros enviados antes de estreitar.");
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(registrarDecisao).toHaveBeenCalledTimes(1);

          tela.mudar(1439);
          expect(screen.queryByRole("complementary", { name: "Detalhe da linha" })).not.toBeInTheDocument();

          await act(async () => {
            resolver({ ok: true, dados: pendente });
          });

          tela.mudar(1440);
          expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
          expect(within(painel()).queryByLabelText("Justificativa")).not.toBeInTheDocument();
          expect(painel()).toHaveTextContent("aguardando aprovação");
          expect(registrarDecisao).toHaveBeenCalledTimes(1);
        });

        it("trava o campo se o painel voltar enquanto o envio ainda está pendente, e o fecha após gravar", async () => {
          const tela = telaDe(1440);
          doBackend(comSaldo);
          let resolver!: (valor: { ok: true; dados: Decisao }) => void;
          registrarDecisao.mockReturnValue(
            new Promise((ok) => {
              resolver = ok;
            }),
          );
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          await user.type(within(painel()).getByLabelText("Justificativa"), "Juros enviados antes da volta.");
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(registrarDecisao).toHaveBeenCalledTimes(1);

          tela.mudar(1439);
          expect(screen.queryByRole("complementary", { name: "Detalhe da linha" })).not.toBeInTheDocument();

          // volta a 1440 antes da resposta: o campo não volta editável nem permite segunda gravação
          tela.mudar(1440);
          expect(within(painel()).getByRole("heading", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
          expect(within(painel()).getByLabelText("Justificativa")).toHaveValue("Juros enviados antes da volta.");
          expect(within(painel()).getByLabelText("Justificativa")).toBeDisabled();
          expect(within(painel()).getByRole("button", { name: "Justificar" })).toBeDisabled();
          expect(registrarDecisao).toHaveBeenCalledTimes(1);

          await act(async () => {
            resolver({ ok: true, dados: pendente });
          });
          expect(within(painel()).queryByLabelText("Justificativa")).toBeNull();
          expect(painel()).toHaveTextContent("aguardando aprovação");

          tela.mudar(1439);
          tela.mudar(1440);
          expect(within(painel()).queryByLabelText("Justificativa")).toBeNull();
          expect(registrarDecisao).toHaveBeenCalledTimes(1);
        });

        it("destrava o campo com o texto digitado se o envio pendente falhar depois que o painel voltou", async () => {
          const texto = "Juros para reenviar após falha.";
          const tela = telaDe(1440);
          doBackend(comSaldo);
          let resolver!: (valor: { ok: false; status: number; erro: string }) => void;
          registrarDecisao.mockReturnValueOnce(
            new Promise((ok) => {
              resolver = ok;
            }),
          );
          const user = userEvent.setup();
          render(<ConciliacaoPage />);

          await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          await user.type(within(painel()).getByLabelText("Justificativa"), texto);
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(registrarDecisao).toHaveBeenCalledTimes(1);

          tela.mudar(1439);
          tela.mudar(1440);
          expect(within(painel()).getByLabelText("Justificativa")).toBeDisabled();

          // falha do backend destrava o texto para tentar novamente
          await act(async () => {
            resolver({ ok: false, status: 500, erro: "O servidor respondeu 500." });
          });
          expect(within(painel()).getByLabelText("Justificativa")).toBeEnabled();
          expect(within(painel()).getByLabelText("Justificativa")).toHaveValue(texto);
          expect(within(painel()).getByRole("alert")).toHaveTextContent("O servidor respondeu 500.");

          registrarDecisao.mockResolvedValueOnce({ ok: true, dados: pendente });
          await user.click(within(painel()).getByRole("button", { name: "Justificar" }));
          expect(registrarDecisao).toHaveBeenCalledTimes(2);
          expect(registrarDecisao).toHaveBeenNthCalledWith(1, BANCO, "b:lc-2", "justificada", texto);
          expect(registrarDecisao).toHaveBeenNthCalledWith(2, BANCO, "b:lc-2", "justificada", texto);
        });
      });
    });

  });

  it("sorts by a column and flips the direction on a second click", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoMista);
    const user = userEvent.setup();
    render(<ConciliacaoPage />);

    const cabecalho = await screen.findByRole("button", { name: /Banco/ });
    await user.click(cabecalho);
    expect(cabecalho.closest("th")).toHaveAttribute("aria-sort", "ascending");

    await user.click(cabecalho);
    expect(cabecalho.closest("th")).toHaveAttribute("aria-sort", "descending");
  });

  describe("o recorte no endereço (#714)", () => {
    it("o filtro, a direção e a ordem vão ao endereço, o padrão sai dele, e a busca nunca vai", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Só revisão (1)" }));
      await user.click(screen.getByRole("button", { name: "Entradas" }));
      const cabecalho = screen.getByRole("button", { name: /Banco/ });
      await user.click(cabecalho);
      await user.click(cabecalho);
      await user.type(screen.getByRole("searchbox", { name: "Buscar nesta conciliação" }), "boleto");
      expect(window.location.search).toBe("?status=revisao&direcao=entradas&ordem=-valorBanco");

      await user.click(screen.getByRole("button", { name: "Todos (2)" }));
      await user.click(screen.getByRole("button", { name: "Todas" }));
      await user.click(screen.getByRole("button", { name: /^Data/ }));
      expect(window.location.search).toBe("");
    });

    it("abre no recorte do endereço, e no padrão quando ele pede o que não existe", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      rota.busca = "status=revisao&direcao=entradas&ordem=-valorBanco";
      const { unmount } = render(<ConciliacaoPage />);
      expect(await screen.findByRole("button", { name: "Só revisão (1)" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Entradas" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: /Banco/ }).closest("th")).toHaveAttribute("aria-sort", "descending");
      unmount();

      rota.busca = "status=x&direcao=x&ordem=-x";
      render(<ConciliacaoPage />);
      expect(await screen.findByRole("button", { name: "Todos (2)" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Todas" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: /^Data/ }).closest("th")).toHaveAttribute("aria-sort", "ascending");
    });

    it("a linha aberta leva o recorte, para voltar a ele", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      rota.busca = "status=revisao&direcao=entradas&ordem=-valorBanco";
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const tr = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
      await user.dblClick(within(tr).getAllByRole("cell")[0]);
      expect(navegar.push).toHaveBeenCalledWith("/conciliacoes/conc-1/lc-2?status=revisao&direcao=entradas&ordem=-valorBanco");
    });
  });

  it("switches the table density and remembers it", async () => {
    buscarConciliacao.mockReturnValue(conciliacaoMista);
    const user = userEvent.setup();
    render(<ConciliacaoPage />);

    const padrao = await screen.findByRole("button", { name: "Padrão" });
    // a compacta é o padrão: facilita a leitura de uma tabela longa
    expect(screen.getByRole("button", { name: "Compacta" })).toHaveAttribute("aria-pressed", "true");

    await user.click(padrao);

    expect(padrao).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.densidade).toBe("padrao");
    expect(window.localStorage.getItem("ledgr_densidade")).toBe("padrao");
  });

  it("shows every line in one continuous list, without pages", async () => {
    const muitas = Array.from({ length: 30 }, (_, i) => ({
      id: `l-${i}`,
      descricao: `Lançamento ${i}`,
      data: "04/09",
      valorBanco: 100 + i,
      valorSistema: 100 + i,
      status: "match_exato" as const,
      explicacao: null,
      historico: [],
    }));
    buscarConciliacao.mockReturnValue({ ...conciliacaoMista, linhas: muitas });
    render(<ConciliacaoPage />);

    expect((await screen.findAllByText("Lançamento 0")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Lançamento 29").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Próxima" })).not.toBeInTheDocument();
  });

  // backend #131: o lote pago de uma vez é uma linha só, com o resumo dos membros, já aberto e que recolhe ao clicar
  it("shows a lot conciliated by sum as one row, open by default and collapsible", async () => {
    const user = userEvent.setup();
    const lote = { quantidadeBanco: 1, quantidadeSistema: 2, valorUnico: -9000, maiorDesvioDias: 0 };
    buscarConciliacao.mockReturnValue({
      ...conciliacaoEmAndamento,
      linhas: [
        { id: "m-1", descricao: "Fornecedor A", data: "10/09", valorBanco: null, valorSistema: -4000, status: "match_agrupado", grupoId: "g1", grupo: lote, decisao: null, explicacao: null, historico: [] },
        { ...conciliacaoEmAndamento.linhas[0], decisao: null },
        { id: "m-0", descricao: "Pagamento lote", data: "10/09", valorBanco: -9000, valorSistema: null, status: "match_agrupado", grupoId: "g1", grupo: lote, decisao: null, explicacao: null, historico: [] },
        { id: "m-2", descricao: "Fornecedor B", data: "10/09", valorBanco: null, valorSistema: -5000, status: "match_agrupado", grupoId: "g1", grupo: lote, decisao: null, explicacao: null, historico: [] },
      ],
    });
    render(<ConciliacaoPage />);

    const resumo = await screen.findByRole("button", { name: /2 lançamentos somados/ });
    // sem faixa de resumo: o lote é a linha da ponta única, com o outro lado resumido e já aberto
    expect(screen.queryByText("Conciliado por soma")).not.toBeInTheDocument();
    expect(resumo).toHaveAttribute("aria-expanded", "true");
    const linhaDoLote = resumo.closest("tr")!;
    expect(within(linhaDoLote).getByRole("button", { name: "Pagamento lote" })).toBeInTheDocument();
    expect(within(linhaDoLote).getByText("Conciliado")).toHaveClass("selo-ok");
    expect(within(linhaDoLote).queryByRole("checkbox")).not.toBeInTheDocument();
    // aberto desde o início: os membros já aparecem, sem clicar
    expect(screen.getByText("Fornecedor A")).toBeInTheDocument();
    expect(screen.getByText("Fornecedor B")).toBeInTheDocument();

    await user.click(resumo);

    expect(resumo).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Fornecedor A")).not.toBeInTheDocument();
    expect(screen.queryByText("Fornecedor B")).not.toBeInTheDocument();
    await user.click(resumo);
    expect(screen.getByText("Fornecedor A")).toBeInTheDocument();
  });

  describe("a seleção e a soma (#475, #473)", () => {
    // do backend, com o campo das decisões: as mesmas quatro linhas, com a chave que o backend manda
    const comChave: Conciliacao = {
      ...conciliacaoDoRelatorio,
      linhas: conciliacaoDoRelatorio.linhas.map((linha) => ({ ...linha, chave: `b:${linha.id}`, decisao: null })),
    };

    function doBackend(conciliacao: Conciliacao, extra: Record<string, unknown> = {}) {
      rota.id = BANCO;
      // com o backend, decidir pede a rodada que vale (#460): uma rodada só, que é a que vale
      const rodada = { numero: 1, total: 1, extratoSistemaId: conciliacao.extratoSistemaId, arquivoSistema: "erp-setembro.csv", executadaEm: "2026-09-24T17:02:00Z" };
      carregarConciliacao.mockResolvedValue({ ok: true, dados: { conciliacao, truncada: false, rodada, rodadas: [rodada], ...extra } });
    }

    const caixa = (nome: string) => screen.getByRole("checkbox", { name: `Selecionar: ${nome}` });
    const faixa = () => screen.getByRole("region", { name: "Linhas selecionadas" });

    afterEach(() => {
      vi.unstubAllGlobals();
      podeFechar.valor = true;
    });

    it("põe a caixa na primeira coluna, só nas linhas que pedem revisão", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoDoRelatorio);
      render(<ConciliacaoPage />);

      const divergente = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
      expect(within(divergente).getAllByRole("cell")[0]).toContainElement(caixa("04/09 Boleto Aço Norte Bobinas"));
      expect(caixa("04/09 Boleto Aço Norte Bobinas")).not.toBeChecked();
      const batida = screen.getByRole("button", { name: "Pagamento batido" }).closest("tr")!;
      expect(within(batida).queryByRole("checkbox")).not.toBeInTheDocument();
    });

    it("soma as marcadas na faixa, anuncia cada marcação e limpa", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoDoRelatorio);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await screen.findByRole("button", { name: "Tarifa TED" });
      // o anúncio já está montado, vazio: a primeira marcação também é lida (o primeiro status; o segundo é o do lote, #473)
      const [anuncio, avisoDoLote] = screen.getAllByRole("status");
      expect(avisoDoLote).toBeEmptyDOMElement();
      expect(anuncio).toBeEmptyDOMElement();
      await user.click(caixa("05/09 Tarifa pacote de serviços"));
      expect(anuncio).toHaveTextContent(/^1 linha selecionada\. Falta R\$\s89,90 para zerar\. Sobra no sistema\.$/);
      await user.click(caixa("06/09 Tarifa TED"));

      const soma = within(faixa()).getByRole("region", { name: "Soma das selecionadas" });
      expect(soma).toHaveTextContent("2 linhas selecionadas");
      expect(within(soma).getByText("Banco").nextElementSibling).toHaveTextContent(/^-R\$\s102,40$/);
      expect(within(soma).getByText("Sistema").nextElementSibling).toHaveTextContent(/^R\$\s0,00$/);
      expect(anuncio).toHaveTextContent(/^2 linhas selecionadas\. Falta R\$\s102,40 para zerar\. Sobra no sistema\.$/);

      await user.click(within(faixa()).getByRole("button", { name: "Limpar seleção" }));
      expect(screen.queryByRole("region", { name: "Linhas selecionadas" })).not.toBeInTheDocument();
      expect(caixa("06/09 Tarifa TED")).not.toBeChecked();
      expect(anuncio).toBeEmptyDOMElement();
      // pelo mouse, o foco não vai para a caixa do topo: ela pode estar a telas dali, e a página pularia até ela
      expect(screen.getByRole("checkbox", { name: "Selecionar todas as divergências à vista" })).not.toHaveFocus();
    });

    it("pelo teclado, Limpar seleção leva o foco para a caixa de selecionar todas, já desmarcada", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoDoRelatorio);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await screen.findByRole("button", { name: "Tarifa TED" });
      const todas = screen.getByRole<HTMLInputElement>("checkbox", { name: "Selecionar todas as divergências à vista" });
      await user.click(todas);
      // o leitor de tela lê a caixa no instante em que ela ganha o foco: tem de chegar já "não marcada"
      let marcadaNoFoco: boolean | undefined;
      todas.addEventListener("focus", () => (marcadaNoFoco = todas.checked));
      within(faixa()).getByRole("button", { name: "Limpar seleção" }).focus();
      await user.keyboard("{Enter}");

      expect(screen.queryByRole("region", { name: "Linhas selecionadas" })).not.toBeInTheDocument();
      expect(todas).toHaveFocus();
      expect(marcadaNoFoco).toBe(false);
    });

    it("pelo teclado, num filtro sem linhas, Limpar seleção leva o foco para o filtro aberto", async () => {
      doBackend(comChave);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await screen.findByRole("button", { name: "Justificadas (0)" });
      await user.click(caixa("06/09 Tarifa TED"));
      await user.click(screen.getByRole("button", { name: "Justificadas (0)" }));
      // sem linhas à vista, a caixa de selecionar todas desliga: o foco vai para o filtro, que fica
      within(faixa()).getByRole("button", { name: "Limpar seleção" }).focus();
      await user.keyboard("{Enter}");

      expect(screen.queryByRole("region", { name: "Linhas selecionadas" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Justificadas (0)" })).toHaveFocus();
    });

    it("marca Visto e aceita o valor do banco nas selecionadas, uma de cada vez", async () => {
      doBackend(comChave);
      registrarDecisao.mockResolvedValue({
        ok: true,
        dados: { tipo: "conferida", texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1 },
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
      await user.click(caixa("05/09 Tarifa pacote de serviços"));
      const selecao = faixa();
      expect(within(selecao).getByRole("button", { name: "Marcar Visto nas 2 selecionadas" })).toBeInTheDocument();
      expect(within(selecao).getByRole("button", { name: "Aceitar valor do banco na selecionada" })).toBeInTheDocument();

      await user.click(within(selecao).getByRole("button", { name: "Marcar Visto nas 2 selecionadas" }));
      await waitFor(() => expect(registrarDecisao).toHaveBeenCalledTimes(2));
      expect(registrarDecisao.mock.calls.map((chamada) => chamada.slice(0, 3))).toEqual([
        [BANCO, "b:lc-2", "conferida"],
        [BANCO, "b:lc-3", "conferida"],
      ]);
    });

    it("aceita o valor do banco na selecionada pela faixa, com a mesma ação da linha", async () => {
      doBackend(comChave);
      registrarDecisao.mockResolvedValue({
        ok: true,
        dados: { tipo: "valor_do_banco_aceito", texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1 },
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
      const pedir = () => within(faixa()).getByRole("button", { name: "Aceitar valor do banco na selecionada" });
      await user.click(pedir());
      // nada grava antes de confirmar: a faixa diz quantas e quanto, e o foco começa no que não grava
      const confirmar = screen.getByRole("group", { name: "Aceitar o valor do banco nas selecionadas" });
      expect(confirmar).toHaveTextContent(/em 1 divergência\. As diferenças somam R\$\s36,00\./);
      expect(within(confirmar).getByRole("button", { name: "Voltar" })).toHaveFocus();
      await user.keyboard("{Enter}");
      await waitFor(() => expect(pedir()).toHaveFocus());
      expect(registrarDecisao).not.toHaveBeenCalled();

      await user.click(pedir());
      await user.click(screen.getByRole("button", { name: "Confirmar" }));
      await waitFor(() => expect(registrarDecisao).toHaveBeenCalledTimes(1));
      expect(registrarDecisao.mock.calls[0].slice(0, 3)).toEqual([BANCO, "b:lc-2", "valor_do_banco_aceito"]);
    });

    it("a linha decidida no meio do Visto em lote fica com a decisão da pessoa, e fechar a aba pergunta", async () => {
      doBackend(comChave);
      const gravada = (tipo: Decisao["tipo"]) => ({
        ok: true,
        dados: { tipo, texto: tipo === "justificada" ? "Tarifa do mês." : null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1 },
      });
      let soltar: (resposta: unknown) => void = () => undefined;
      registrarDecisao
        .mockImplementationOnce(() => new Promise((resolve) => (soltar = resolve)))
        .mockImplementation(async (_id: string, _chave: string, tipo: Decisao["tipo"]) => gravada(tipo));
      const user = userEvent.setup();
      render(naEmpresa(<ConciliacaoPage />));

      await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
      await user.click(caixa("05/09 Tarifa pacote de serviços"));
      expect(perguntaAoSair()).toBe(false);
      await user.click(within(faixa()).getByRole("button", { name: "Marcar Visto nas 2 selecionadas" }));
      expect(perguntaAoSair()).toBe(true);

      // a primeira ainda grava: a pessoa justifica a segunda pela janela da linha
      await user.click(screen.getByRole("button", { name: "Tarifa pacote de serviços" }));
      const janela = within(await screen.findByRole("dialog"));
      await user.type(janela.getByLabelText("Justificativa"), "Tarifa do mês.");
      await user.click(janela.getByRole("button", { name: "Justificar" }));
      await act(async () => soltar(gravada("conferida")));

      expect(await screen.findByText("1 linha marcada como vista. 1 recebeu outra decisão no meio do lote e ficou com ela.")).toBeInTheDocument();
      expect(registrarDecisao.mock.calls.map((chamada) => chamada.slice(1, 3))).toEqual([
        ["b:lc-2", "conferida"],
        ["b:lc-3", "justificada"],
      ]);
      expect(perguntaAoSair()).toBe(false);
    });

    it("com o servidor fora, o Visto em lote para na primeira e as outras continuam selecionadas", async () => {
      doBackend(comChave);
      registrarDecisao.mockResolvedValue({ ok: false, status: 503, erro: "O servidor não respondeu." });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
      await user.click(caixa("05/09 Tarifa pacote de serviços"));
      within(faixa()).getByRole("button", { name: "Marcar Visto nas 2 selecionadas" }).focus();
      await user.keyboard("{Enter}");

      expect(await screen.findByText(/O lote parou: faltou 1\.$/)).toBeInTheDocument();
      expect(registrarDecisao).toHaveBeenCalledTimes(1);
      expect(within(faixa()).getByRole("button", { name: "Marcar Visto nas 2 selecionadas" })).toBeEnabled();
    });

    const visto = { ok: true, dados: { tipo: "conferida", texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1 } };
    const selecionarAsDuas = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
      await user.click(caixa("05/09 Tarifa pacote de serviços"));
    };

    it("quem sai no meio do Visto em lote e volta justifica sem perder nada, e lê quantas faltaram", async () => {
      doBackend(comChave);
      const primeira = Promise.withResolvers<unknown>();
      registrarDecisao.mockReturnValueOnce(primeira.promise).mockImplementation(async (_id: string, _chave: string, tipo: Decisao["tipo"]) => ({
        ok: true, dados: { ...visto.dados, tipo, texto: "Tarifa do mês." },
      }));
      const user = userEvent.setup();
      const antes = render(<ConciliacaoPage />);
      await selecionarAsDuas(user);
      await user.click(within(faixa()).getByRole("button", { name: "Marcar Visto nas 2 selecionadas" }));
      antes.unmount();

      // a volta abre antes de a primeira linha responder
      render(<ConciliacaoPage />);
      await screen.findByRole("button", { name: "Tarifa pacote de serviços" });
      await act(async () => primeira.resolve(visto));
      expect(await screen.findByText("1 linha marcada como vista. O lote parou quando você saiu da tela: faltou 1.")).toHaveAttribute("role", "status");

      await user.click(screen.getByRole("button", { name: "Tarifa pacote de serviços" }));
      const janela = within(await screen.findByRole("dialog"));
      await user.type(janela.getByLabelText("Justificativa"), "Tarifa do mês.");
      await user.click(janela.getByRole("button", { name: "Justificar" }));
      await waitFor(() => expect(registrarDecisao).toHaveBeenCalledTimes(2));
      expect(registrarDecisao.mock.calls.map((chamada) => chamada.slice(1, 3))).toEqual([["b:lc-2", "conferida"], ["b:lc-3", "justificada"]]);
    });

    it("quando só a última não grava, ela continua selecionada, com o foco na faixa", async () => {
      doBackend(comChave);
      registrarDecisao.mockResolvedValueOnce(visto).mockImplementation(async () => {
        // o Chrome tira o foco do botão que desliga enquanto o lote grava
        (document.activeElement as HTMLElement).blur();
        return { ok: false, status: 503, erro: "O servidor não respondeu." };
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);
      await selecionarAsDuas(user);
      within(faixa()).getByRole("button", { name: "Marcar Visto nas 2 selecionadas" }).focus();
      await user.keyboard("{Enter}");

      expect(await screen.findByText("1 linha marcada como vista. 1 não gravou: O servidor não respondeu.")).toBeInTheDocument();
      expect(caixa("04/09 Boleto Aço Norte Bobinas")).not.toBeChecked();
      expect(caixa("05/09 Tarifa pacote de serviços")).toBeChecked();
      expect(within(faixa()).getByRole("button", { name: "Limpar seleção" })).toHaveFocus();
    });

    it("com o servidor fora também na releitura, Tentar de novo relê aqui mesmo e a seleção continua", async () => {
      doBackend(comChave);
      registrarDecisao.mockImplementationOnce(async () => {
        carregarConciliacao.mockResolvedValue({ ok: false, status: 503, erro: "Fora do ar." });
        return visto;
      }).mockResolvedValue({ ok: false, status: 503, erro: "Fora do ar." });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);
      await selecionarAsDuas(user);
      await user.click(within(faixa()).getByRole("button", { name: "Marcar Visto nas 2 selecionadas" }));

      const tentar = await screen.findByRole("button", { name: "Tentar de novo" });
      expect(screen.getByRole("alert")).toHaveTextContent("1 linha marcada como vista. 1 não gravou: Fora do ar.");
      doBackend(comChave);
      await user.click(tentar);
      expect(await screen.findByRole("checkbox", { name: "Selecionar: 05/09 Tarifa pacote de serviços" })).toBeChecked();
    });

    it("a altura medida da faixa vira a margem de rolagem da comparação, só enquanto ela existe", async () => {
      // o jsdom não tem ResizeObserver nem layout: a medição avisa na hora, e a faixa mede 132px
      vi.stubGlobal(
        "ResizeObserver",
        class {
          avisar: () => void;
          constructor(avisar: () => void) {
            this.avisar = avisar;
          }
          observe() {
            this.avisar();
          }
          disconnect() {}
        },
      );
      const altura = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
        return this.classList.contains("lote-faixa") ? 132 : 0;
      });
      onTestFinished(() => altura.mockRestore());
      buscarConciliacao.mockReturnValue(conciliacaoDoRelatorio);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await screen.findByRole("button", { name: "Tarifa TED" });
      // na comparação, que o CSS passa aos focáveis dela como scroll-margin-bottom (a página não muda)
      const corpo = document.querySelector<HTMLElement>(".comparacao-corpo")!;
      const reserva = () => corpo.style.getPropertyValue("--reserva-da-faixa");
      expect(reserva()).toBe("");
      await user.click(caixa("06/09 Tarifa TED"));
      expect(faixa().parentElement).toBe(corpo);
      // a altura e mais 12px de ar (a folga do sticky até o pé vem do CSS, que o jsdom não carrega)
      await waitFor(() => expect(reserva()).toBe("144px"));
      expect(document.documentElement.style.getPropertyValue("scroll-padding-bottom")).toBe("");
      await user.click(within(faixa()).getByRole("button", { name: "Limpar seleção" }));
      expect(reserva()).toBe("");
    });

    it("a seleção sobrevive à troca de filtro, até para um filtro sem linhas", async () => {
      doBackend(comChave);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Só revisão (3)" }));
      await user.click(caixa("04/09 Boleto Aço Norte Bobinas"));
      await user.click(caixa("06/09 Tarifa TED"));
      expect(faixa()).toHaveTextContent("2 linhas selecionadas");

      await user.click(screen.getByRole("button", { name: "Todos (4)" }));
      expect(faixa()).toHaveTextContent("2 linhas selecionadas");
      expect(caixa("06/09 Tarifa TED")).toBeChecked();
      await user.click(screen.getByRole("button", { name: "Justificadas (0)" }));
      expect(faixa()).toHaveTextContent("2 linhas selecionadas");
    });

    it("o analista também seleciona e soma, com o mês fechado, sem gravar nada", async () => {
      podeFechar.valor = false;
      doBackend(comChave, {
        fechamento: {
          competencia: "2026-09",
          estado: "fechado",
          ressalva: null,
          fechadoPor: "Maria Financeiro",
          fechadoEm: "2026-10-06T15:20:00Z",
          reabertoPor: null,
          reabertoEm: null,
        },
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await screen.findByRole("status", { name: "Mês fechado" });
      expect(screen.getByRole("checkbox", { name: "Selecionar todas as divergências à vista" })).toBeInTheDocument();
      await user.click(caixa("04/09 Boleto Aço Norte Bobinas"));
      expect(within(faixa()).getByRole("region", { name: "Soma das selecionadas" })).toHaveTextContent("1 linha selecionada");
      expect(registrarDecisao).not.toHaveBeenCalled();
    });

    it("no filtro Aguardando aprovação, o Visto continua no fim e a linha que aguarda se seleciona", async () => {
      const pendente: Decisao = { ...decisao("justificada"), situacao: "pendente" };
      doBackend({ ...comChave, linhas: comChave.linhas.map((linha) => (linha.id === "lc-2" ? { ...linha, decisao: pendente } : linha)) });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Aguardando aprovação (1)" }));
      expect(screen.getByRole("columnheader", { name: "Visto" })).toBeInTheDocument();
      expect(caixa("04/09 Boleto Aço Norte Bobinas")).not.toBeChecked();
    });

    it("selecionar todas pega as do filtro e, de novo, tira só elas", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoDoRelatorio);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
      await user.click(screen.getByRole("button", { name: /Tarifa bancária/ }));
      const todas = screen.getByRole("checkbox", { name: "Selecionar todas as divergências à vista" });
      await user.click(todas);
      expect(faixa()).toHaveTextContent("3 linhas selecionadas");
      // a mesma caixa nos controles dos cartões, onde o cabeçalho some
      expect(screen.getByRole("checkbox", { name: "Selecionar todas" })).toBeChecked();
      await user.click(screen.getByRole("checkbox", { name: "Selecionar todas" }));
      expect(todas).not.toBeChecked();
      expect(faixa()).toHaveTextContent("1 linha selecionada");
    });

    it("com o painel, a soma vai para ele e a faixa só conta; marcar não fixa a linha", async () => {
      vi.stubGlobal("matchMedia", () => ({ matches: true }));
      doBackend(comChave);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 05/09 Tarifa pacote de serviços" }));
      const painel = screen.getByRole("complementary", { name: "Detalhe da linha" });
      expect(within(painel).getByRole("region", { name: "Soma das selecionadas" })).toHaveTextContent("1 linha selecionada");
      expect(within(faixa()).queryByRole("region", { name: "Soma das selecionadas" })).not.toBeInTheDocument();
      expect(within(faixa()).getByText("1 selecionada")).toBeInTheDocument();
      expect(caixa("05/09 Tarifa pacote de serviços").closest("tr")).not.toHaveAttribute("data-fixo");
    });

    it("trocar de rodada começa sem nenhuma selecionada", async () => {
      doBackend({ ...comChave, rodada: 2 });
      const user = userEvent.setup();
      const { rerender } = render(<ConciliacaoPage />);
      await user.click(await screen.findByRole("checkbox", { name: "Selecionar: 04/09 Boleto Aço Norte Bobinas" }));
      expect(faixa()).toBeInTheDocument();

      // a rodada anterior: as linhas do banco têm a mesma chave, mas a seleção era da outra rodada
      doBackend({ ...comChave, rodada: 1 });
      rota.busca = `sistema=${SISTEMA}`;
      rerender(<ConciliacaoPage />);

      await waitFor(() => expect(screen.queryByRole("region", { name: "Linhas selecionadas" })).not.toBeInTheDocument());
      expect(caixa("04/09 Boleto Aço Norte Bobinas")).not.toBeChecked();

      // de volta à rodada 2 sem mexer em nada: a seleção de antes foi apagada, não só escondida
      doBackend({ ...comChave, rodada: 2 });
      rota.busca = "";
      rerender(<ConciliacaoPage />);

      await waitFor(() => expect(screen.getByRole("button", { name: /^Todos/ })).toBeInTheDocument());
      await waitFor(() => expect(caixa("04/09 Boleto Aço Norte Bobinas")).toBeInTheDocument());
      // a rodada 2 já voltou à tela (a mesma linha, sem a marca), e a faixa da seleção não aparece
      await act(() => new Promise((pronto) => setTimeout(pronto, 50)));
      expect(caixa("04/09 Boleto Aço Norte Bobinas")).not.toBeChecked();
      expect(screen.queryByRole("region", { name: "Linhas selecionadas" })).not.toBeInTheDocument();
    });
  });

  describe("busca nesta conciliação e ocultar conferidas", () => {
    const comBusca: Conciliacao = {
      ...conciliacaoDoRelatorio,
      linhas: [
        {
          id: "lc-1",
          chave: "b:lc-1",
          descricao: "PIX RECEBIDO MADEIREIRA PINHEIRAL",
          data: "01/10",
          valorBanco: 1183.9,
          valorSistema: 1183.9,
          status: "match_exato",
          explicacao: null,
          historico: [],
          decisao: null,
        },
        {
          id: "lc-2",
          chave: "b:lc-2",
          descricao: "Boleto Aço Norte Bobinas",
          data: "13/10",
          valorBanco: 12640,
          valorSistema: 12604,
          status: "divergente_valor",
          explicacao: "Juros de dois dias de atraso.",
          historico: [],
          decisao: null,
        },
        {
          id: "lc-3",
          chave: "b:lc-3",
          descricao: "Tarifa pacote de serviços",
          data: "05/10",
          valorBanco: -89.9,
          valorSistema: null,
          status: "tarifa_bancaria",
          explicacao: null,
          historico: [],
          decisao: null,
        },
        {
          id: "lc-4",
          chave: "b:lc-4",
          descricao: "Tarifa TED",
          data: "06/10",
          valorBanco: -12.5,
          valorSistema: null,
          status: "tarifa_bancaria",
          explicacao: null,
          historico: [],
          decisao: null,
        },
      ],
    };

    function carregar(conciliacao: Conciliacao, extra: Record<string, unknown> = {}) {
      rota.id = BANCO;
      const rodada = {
        numero: conciliacao.rodada ?? 1,
        total: conciliacao.rodada ?? 1,
        extratoSistemaId: conciliacao.extratoSistemaId,
        arquivoSistema: "erp-outubro.csv",
        executadaEm: "2026-10-24T17:02:00Z",
      };
      carregarConciliacao.mockResolvedValue({
        ok: true,
        dados: { conciliacao, truncada: false, rodada, rodadas: [rodada], ...extra },
      });
    }

    it("combina direção, filtro e busca; seleção e soma seguem só os lançamentos à vista", async () => {
      carregar(comBusca);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      expect(await screen.findByRole("button", { name: "Todas", pressed: true })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Saídas" }));
      await user.click(screen.getByRole("button", { name: "Só revisão (3)" }));
      const campo = screen.getByRole("searchbox", { name: "Buscar nesta conciliação" });
      await user.type(campo, "tarifa");

      expect(screen.getByRole("button", { name: "Tarifa pacote de serviços" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Tarifa TED" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Boleto Aço Norte Bobinas" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Todos (4)" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Só revisão (3)" })).toBeInTheDocument();

      await user.click(screen.getByRole("checkbox", { name: "Selecionar todas as divergências à vista" }));
      const faixa = screen.getByRole("region", { name: "Linhas selecionadas" });
      expect(faixa).toHaveTextContent("2 linhas selecionadas");
      expect(within(faixa).getByRole("region", { name: "Soma das selecionadas" })).toHaveTextContent(/102,40/);

      await user.click(screen.getByRole("button", { name: "Entradas" }));
      expect(screen.getByText("Nenhuma entrada nesta visão.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Mostrar todas" })).toBeInTheDocument();
      expect(screen.getByRole("region", { name: "Linhas selecionadas" })).toHaveTextContent("2 linhas selecionadas");

      await user.click(screen.getByRole("button", { name: "Mostrar todas" }));
      // o botão sumiu com o vazio: o foco foi à pílula que ele ligou
      expect(within(screen.getByRole("group", { name: "Filtrar por direção" })).getByRole("button", { name: "Todas" })).toHaveFocus();
      expect(screen.getByRole("button", { name: "Tarifa pacote de serviços" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Tarifa TED" })).toBeInTheDocument();
      expect(screen.getByRole("region", { name: "Linhas selecionadas" })).toHaveTextContent("2 linhas selecionadas");
    });

    it("volta para Todas ao trocar de rodada", async () => {
      carregar({ ...comBusca, rodada: 2 });
      const user = userEvent.setup();
      const { rerender } = render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Saídas" }));
      expect(screen.getByRole("button", { name: "Saídas" })).toHaveAttribute("aria-pressed", "true");
      // o Next traz ao useSearchParams o endereço que o clique mudou; o link da outra rodada não leva a direção
      rota.busca = window.location.search;
      rerender(<ConciliacaoPage />);

      carregar({ ...comBusca, rodada: 1 });
      rota.busca = `sistema=${SISTEMA}`;
      rerender(<ConciliacaoPage />);

      await waitFor(() => expect(screen.getByRole("button", { name: "Todas", pressed: true })).toBeInTheDocument());
    });

    it("busca por descrição, seleciona só as visíveis e mantém seleção e contagens", async () => {
      carregar(comBusca);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const campo = await screen.findByRole("searchbox", { name: "Buscar nesta conciliação" });
      await user.type(campo, "tarifa");

      expect(screen.getByRole("button", { name: "Tarifa pacote de serviços" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Tarifa TED" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Boleto Aço Norte Bobinas" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "PIX RECEBIDO MADEIREIRA PINHEIRAL" })).not.toBeInTheDocument();
      // contagens das pílulas continuam sendo as da conciliação inteira, e o termo não vai para a URL
      expect(screen.getByRole("button", { name: "Todos (4)" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Só revisão (3)" })).toBeInTheDocument();
      expect(window.location.search).toBe("");

      // selecionar todas à vista marca só as duas tarifas, e a soma é só delas (-89,90 + -12,50 = -102,40)
      await user.click(screen.getByRole("checkbox", { name: "Selecionar todas as divergências à vista" }));
      const faixa = screen.getByRole("region", { name: "Linhas selecionadas" });
      expect(faixa).toHaveTextContent("2 linhas selecionadas");
      expect(faixa).toHaveTextContent(/102,40/);

      // trocar o termo da busca mantém a seleção (mesmo fora da vista) e acha por valor e data
      await user.clear(campo);
      await user.type(campo, "1.183,90");
      expect(screen.getByRole("button", { name: "PIX RECEBIDO MADEIREIRA PINHEIRAL" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Tarifa TED" })).not.toBeInTheDocument();
      expect(screen.getByRole("region", { name: "Linhas selecionadas" })).toHaveTextContent("2 linhas selecionadas");

      await user.clear(campo);
      await user.type(campo, "13/10");
      expect(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "PIX RECEBIDO MADEIREIRA PINHEIRAL" })).not.toBeInTheDocument();
    });

    it("mantém o termo ao trocar de filtro e limpa ao trocar de rodada", async () => {
      carregar({ ...comBusca, rodada: 2 });
      const user = userEvent.setup();
      const { rerender } = render(<ConciliacaoPage />);

      const campo = await screen.findByRole("searchbox", { name: "Buscar nesta conciliação" });
      await user.type(campo, "tarifa");
      await user.click(screen.getByRole("button", { name: "Só revisão (3)" }));
      expect(campo).toHaveValue("tarifa");
      expect(screen.getByRole("button", { name: "Tarifa TED" })).toBeInTheDocument();

      carregar({ ...comBusca, rodada: 1 });
      rota.busca = `sistema=${SISTEMA}`;
      rerender(<ConciliacaoPage />);

      await waitFor(() => expect(screen.getByRole("searchbox", { name: "Buscar nesta conciliação" })).toHaveValue(""));
      expect(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" })).toBeInTheDocument();
    });

    it("com busca sem resultado, mostra texto próprio e botão Limpar busca", async () => {
      carregar(comBusca);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const campo = await screen.findByRole("searchbox", { name: "Buscar nesta conciliação" });
      await user.type(campo, "inexistente");

      expect(screen.getByText("Nenhuma linha bate com “inexistente” nesta conciliação.")).toBeInTheDocument();
      expect(screen.queryByText(/Nada em revisão/)).not.toBeInTheDocument();
      const limpar = screen.getByRole("button", { name: "Limpar busca" });
      await user.click(limpar);

      expect(campo).toHaveValue("");
      expect(campo).toHaveFocus();
      expect(screen.getByRole("button", { name: "Tarifa TED" })).toBeInTheDocument();
    });

    it("com Ocultar conferidas, marcar Visto pelo teclado leva o foco ao círculo da linha seguinte, e na última ao filtro", async () => {
      const umaConferida: Conciliacao = {
        ...comBusca,
        linhas: comBusca.linhas.map((l) => (l.id === "lc-2" ? { ...l, decisao: decisao("conferida") } : l)),
      };
      carregar(umaConferida);
      registrarDecisao.mockResolvedValue({ ok: true, dados: decisao("conferida") });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("checkbox", { name: "Ocultar conferidas" }));
      const tarifaPacote = screen.getByRole("button", { name: "Marcar Tarifa pacote de serviços como conferida" });
      tarifaPacote.focus();
      await user.keyboard(" ");
      await waitFor(() =>
        expect(screen.queryByRole("button", { name: "Marcar Tarifa pacote de serviços como conferida" })).not.toBeInTheDocument(),
      );
      expect(screen.getByRole("button", { name: "Marcar Tarifa TED como conferida" })).toHaveFocus();

      await user.keyboard(" ");
      await waitFor(() => expect(screen.queryByRole("button", { name: "Marcar Tarifa TED como conferida" })).not.toBeInTheDocument());
      expect(screen.getByRole("button", { name: "Todos (4)" })).toHaveFocus();
    });

    it("Ocultar conferidas só aparece com conferidas, tira da vista sem mudar contagens e tem estado vazio próprio", async () => {
      const semConferidas = comBusca;
      carregar(semConferidas);
      const user = userEvent.setup();
      const { unmount } = render(<ConciliacaoPage />);

      await screen.findByText("0 de 3 conferidas");
      expect(screen.queryByRole("checkbox", { name: "Ocultar conferidas" })).not.toBeInTheDocument();
      unmount();

      // todas as divergências conferidas (3 de 3): em "Todos" sobra a batida; em "Só revisão" zera com texto próprio
      const todasConferidas: Conciliacao = {
        ...comBusca,
        linhas: comBusca.linhas.map((l) =>
          l.status === "match_exato" ? l : { ...l, decisao: decisao("conferida") },
        ),
      };
      carregar(todasConferidas);
      render(<ConciliacaoPage />);

      const caixaOcultar = await screen.findByRole("checkbox", { name: "Ocultar conferidas" });
      expect(caixaOcultar).not.toBeChecked();
      expect(screen.getByText("3 de 3 conferidas")).toBeInTheDocument();

      await user.click(caixaOcultar);
      expect(caixaOcultar).toBeChecked();
      // em "Todos", as 3 conferidas saem da vista, mas as contagens e "3 de 3 conferidas" não mudam
      expect(screen.getByRole("button", { name: "PIX RECEBIDO MADEIREIRA PINHEIRAL" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Tarifa TED" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Todos (4)" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Só revisão (3)" })).toBeInTheDocument();
      expect(screen.getByText("3 de 3 conferidas")).toBeInTheDocument();

      // em "Só revisão", ocultar todas mostra texto próprio, nunca "Nada em revisão"
      await user.click(screen.getByRole("button", { name: "Só revisão (3)" }));
      expect(screen.getByText("Todas as linhas à vista já foram conferidas.")).toBeInTheDocument();
      expect(screen.queryByText(/Nada em revisão/)).not.toBeInTheDocument();
    });
  });

  describe("aceitar o valor do banco na comparação (#607)", () => {
    const comPar: Conciliacao = {
      id: BANCO,
      extratoSistemaId: SISTEMA,
      mes: "Setembro 2026",
      status: "em_andamento",
      linhas: [
        {
          id: "lc-1",
          chave: "lb-1",
          descricao: "Pagamento batido",
          data: "02/09",
          dataISO: "2026-09-02",
          valorBanco: 7300,
          valorSistema: 7300,
          status: "match_exato",
          explicacao: null,
          historico: [],
          decisao: null,
        },
        {
          id: "lc-2",
          chave: "lb-2",
          descricao: "Boleto Aço Norte Bobinas",
          data: "04/09",
          dataISO: "2026-09-04",
          valorBanco: 12640,
          valorSistema: null,
          status: "divergente_valor",
          explicacao: "Sem par exato.",
          historico: [],
          decisao: null,
        },
        {
          id: "lc-9",
          chave: "ls-9",
          descricao: "Pagamento Aço Norte",
          data: "04/09",
          dataISO: "2026-09-04",
          dataSistema: "04/09",
          valorBanco: null,
          valorSistema: 12604,
          status: "divergente_valor",
          explicacao: null,
          historico: [],
          decisao: null,
        },
        {
          id: "lc-3",
          chave: "lb-3",
          descricao: "Fornecedor já aceito",
          data: "05/09",
          dataISO: "2026-09-05",
          valorBanco: 500,
          valorSistema: null,
          status: "divergente_valor",
          explicacao: null,
          historico: [],
          decisao: {
            tipo: "valor_do_banco_aceito",
            texto: null,
            autor: "Ana",
            em: "2026-09-30T13:12:00Z",
            rodada: 1,
            situacao: "aprovada",
          },
        },
      ],
    };

    function carregar(conciliacao: Conciliacao, extra: Record<string, unknown> = {}) {
      rota.id = BANCO;
      const rodada = {
        numero: 1,
        total: 1,
        extratoSistemaId: SISTEMA,
        arquivoSistema: "erp-setembro.csv",
        executadaEm: "2026-09-29T17:02:00Z",
      };
      carregarConciliacao.mockResolvedValue({
        ok: true,
        dados: { conciliacao, truncada: false, rodada, rodadas: [rodada], ...extra },
      });
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    // na janela da linha, aceitar envia as duas pontas do par, fecha a janela e anuncia no status da página
    it("aceita pela janela da linha enviando as duas chaves, fecha a janela e anuncia no status", async () => {
      carregar(comPar);
      registrarDecisao.mockResolvedValue({
        ok: true,
        dados: {
          tipo: "valor_do_banco_aceito",
          texto: null,
          autor: "Ana",
          em: "2026-09-30T13:12:00Z",
          rodada: 1,
          situacao: "aprovada",
          loteId: "l1",
          loteTamanho: 2,
        },
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      const dialogo = screen.getByRole("dialog");
      await user.click(within(dialogo).getByRole("button", { name: "Aceitar valor do banco" }));
      await user.click(within(dialogo).getByRole("button", { name: "Confirmar" }));

      expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "lb-2", "valor_do_banco_aceito", undefined, "ls-9");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByText("Valor do banco aceito.")).toHaveAttribute("role", "status");
    });

    // o aceite grava as duas pontas: nem o lote que já anda nem o que começa antes da releitura passa por cima delas
    it.each(["com o Visto em lote andando", "com o Visto em lote logo depois"])("%s, a outra ponta do aceite fica com ele", async (quando) => {
      const tarifa = { ...comPar.linhas[1], id: "lc-4", chave: "lb-4", descricao: "Tarifa", valorBanco: -12, status: "tarifa_bancaria" as const };
      carregar({ ...comPar, linhas: [tarifa, ...comPar.linhas] });
      let soltar: (resposta: unknown) => void = () => undefined;
      registrarDecisao.mockImplementation((_id: string, _chave: string, tipo: Decisao["tipo"]) =>
        tipo === "conferida" && quando.endsWith("andando")
          ? new Promise((resolve) => (soltar = resolve))
          : Promise.resolve({ ok: true, dados: decisao(tipo) }),
      );
      const user = userEvent.setup();
      render(<ConciliacaoPage />);
      await user.click(await screen.findByRole("checkbox", { name: /^Selecionar: .*Tarifa/ }));
      await user.click(screen.getByRole("checkbox", { name: /^Selecionar: .*Pagamento Aço Norte/ }));
      const marcar = () => user.click(screen.getByRole("button", { name: "Marcar Visto nas 2 selecionadas" }));
      const aceitar = async () => {
        await user.click(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        const janela = within(screen.getByRole("dialog"));
        await user.click(janela.getByRole("button", { name: "Aceitar valor do banco" }));
        await user.click(janela.getByRole("button", { name: "Confirmar" }));
      };

      if (quando.endsWith("andando")) {
        await marcar();
        await aceitar();
        await act(async () => soltar({ ok: true, dados: decisao("conferida") }));
      } else {
        // a releitura que o aceite pede ainda não chegou
        carregarConciliacao.mockReturnValue(new Promise(() => undefined));
        await aceitar();
        await marcar();
      }
      expect(await screen.findByText(/^1 linha marcada como vista\. 1 recebeu outra decisão/)).toBeInTheDocument();
      expect(registrarDecisao.mock.calls.map((chamada) => chamada.slice(1, 3)).sort()).toEqual([
        ["lb-2", "valor_do_banco_aceito"],
        ["lb-4", "conferida"],
      ]);
    });

    it("a observação pela metade volta ao reabrir a linha, e a gravada não", async () => {
      carregar(comPar);
      registrarDecisao.mockResolvedValue({
        ok: true,
        dados: { tipo: "valor_do_banco_aceito", texto: "Banco certo.", autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1 },
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Aceitar valor do banco" }));
      await user.type(within(screen.getByRole("dialog")).getByLabelText("Observação (opcional)"), "Banco certo.");
      await user.keyboard("{Escape}");

      await user.click(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      expect(within(screen.getByRole("dialog")).getByLabelText("Observação (opcional)")).toHaveValue("Banco certo.");
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Confirmar" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await user.click(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      expect(within(screen.getByRole("dialog")).queryByLabelText("Observação (opcional)")).not.toBeInTheDocument();
    });

    it("fechada no meio do aceite, a janela reaberta não o manda de novo, e a falha aparece no aceite", async () => {
      carregar(comPar);
      let responder!: (resposta: { ok: false; status: number; erro: string }) => void;
      registrarDecisao.mockReturnValueOnce(new Promise((ok) => (responder = ok)));
      const user = userEvent.setup();
      render(<ConciliacaoPage />);
      const abrir = async () => {
        await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
        return within(screen.getByRole("dialog"));
      };

      let janela = await abrir();
      await user.type(janela.getByLabelText("Justificativa"), "Juros do boleto.");
      await user.click(janela.getByRole("button", { name: "Aceitar valor do banco" }));
      await user.click(janela.getByRole("button", { name: "Confirmar" }));
      await user.click(janela.getByRole("button", { name: "Fechar" }));

      janela = await abrir();
      expect(janela.getByRole("button", { name: "Aceitar valor do banco" })).toBeDisabled();
      expect(janela.getByRole("button", { name: "Justificar" })).toBeDisabled();

      await act(async () => responder({ ok: false, status: 500, erro: "O servidor respondeu 500." }));
      const aceite = within(janela.getByRole("form", { name: "Aceitar o valor do banco" }));
      expect(aceite.getByRole("alert")).toHaveTextContent("O servidor respondeu 500.");
      await user.click(aceite.getByRole("button", { name: "Voltar" }));
      expect(janela.getByLabelText("Justificativa")).toHaveValue("Juros do boleto.");
      expect(janela.queryByRole("alert")).not.toBeInTheDocument();
      expect(registrarDecisao).toHaveBeenCalledTimes(1);
    });

    it("o aceite que termina com a janela já fechada não fecha a de outra linha", async () => {
      carregar(comPar);
      let responder!: (resposta: { ok: true; dados: Decisao }) => void;
      registrarDecisao.mockReturnValueOnce(new Promise((ok) => (responder = ok)));
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Aceitar valor do banco" }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Confirmar" }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Fechar" }));
      await user.click(screen.getByRole("button", { name: "Pagamento Aço Norte" }));
      await user.type(within(screen.getByRole("dialog")).getByLabelText("Justificativa"), "Ainda escrevendo.");
      await act(async () =>
        responder({ ok: true, dados: { ...decisao("valor_do_banco_aceito"), situacao: "aprovada" } }),
      );

      expect(within(screen.getByRole("dialog", { name: "Pagamento Aço Norte" })).getByLabelText("Justificativa")).toHaveValue(
        "Ainda escrevendo.",
      );
    });

    // quando o backend responde 409 (ex.: mês fechado), a página relê a conciliação e mostra o erro na janela
    it("relê a conciliação e mostra o erro quando o aceite recebe 409", async () => {
      carregar(comPar);
      registrarDecisao.mockResolvedValue({
        ok: false,
        status: 409,
        erro: "Este mês está fechado. Reabra o mês para mudar as decisões.",
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      const dialogo = screen.getByRole("dialog");
      await user.click(within(dialogo).getByRole("button", { name: "Aceitar valor do banco" }));
      carregarConciliacao.mockClear();
      await user.click(within(dialogo).getByRole("button", { name: "Confirmar" }));

      expect(await within(dialogo).findByRole("alert")).toHaveTextContent(
        "Este mês está fechado. Reabra o mês para mudar as decisões.",
      );
      await waitFor(() => expect(carregarConciliacao).toHaveBeenCalled());
    });

    // fora de uma "Valor diverge" aberta na rodada vigente com dado real, a janela da linha não oferece o botão
    it("não oferece aceitar em linha batida, já aceita, rodada anterior ou no mock", async () => {
      const user = userEvent.setup();

      carregar(comPar);
      const primeira = render(<ConciliacaoPage />);
      await user.click(await screen.findByRole("button", { name: "Pagamento batido" }));
      expect(within(screen.getByRole("dialog")).queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Fechar" }));

      await user.click(screen.getByRole("button", { name: "Fornecedor já aceito" }));
      expect(within(screen.getByRole("dialog")).queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
      primeira.unmount();

      // rodada anterior: não permite decidir nem aceitar
      const rodadaPassada = {
        numero: 1,
        total: 2,
        extratoSistemaId: SISTEMA,
        arquivoSistema: "erp-setembro.csv",
        executadaEm: "2026-09-29T17:02:00Z",
      };
      carregar(comPar, { rodada: rodadaPassada, rodadas: [rodadaPassada] });
      const segunda = render(<ConciliacaoPage />);
      await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      expect(within(screen.getByRole("dialog")).queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
      segunda.unmount();

      // dado do mock (não real): o aceite continua só no detalhe
      rota.id = "conc-1";
      buscarConciliacao.mockReturnValue(conciliacaoEmAndamento);
      render(<ConciliacaoPage />);
      await user.click(await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      expect(within(screen.getByRole("dialog")).queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
    });

    // com o painel lateral ligado, aceitar pelo painel também manda a ponta do banco e a do sistema
    it("aceita pelo painel da direita enviando as duas chaves do par", async () => {
      vi.stubGlobal("matchMedia", () => ({ matches: true }));
      carregar(comPar);
      registrarDecisao.mockResolvedValue({
        ok: true,
        dados: {
          tipo: "valor_do_banco_aceito",
          texto: null,
          autor: "Ana",
          em: "2026-09-30T13:12:00Z",
          rodada: 1,
          situacao: "pendente",
          loteId: "l1",
          loteTamanho: 2,
        },
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const tr = (await screen.findByRole("button", { name: "Boleto Aço Norte Bobinas" })).closest("tr")!;
      await user.hover(tr);
      const painel = screen.getByRole("complementary", { name: "Detalhe da linha" });
      await user.click(within(painel).getByRole("button", { name: "Aceitar valor do banco" }));
      await user.click(within(painel).getByRole("button", { name: "Confirmar" }));

      expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "lb-2", "valor_do_banco_aceito", undefined, "ls-9");
      expect(
        await screen.findByText("Valor do banco aceito. Aguarda a aprovação do admin ou do gestor."),
      ).toHaveAttribute("role", "status");
    });

    // numa "Valor diverge" já justificada, erro no aceite aparece só no form do aceite (sem duplicar role="alert")
    it("mostra o erro uma única vez na janela quando o aceite falha em linha já justificada", async () => {
      const justificada: Conciliacao = {
        id: BANCO,
        extratoSistemaId: SISTEMA,
        mes: "Setembro 2026",
        status: "em_andamento",
        linhas: [
          {
            id: "lc-10",
            chave: "lb-10",
            descricao: "Boleto já justificado",
            data: "06/09",
            dataISO: "2026-09-06",
            valorBanco: 840,
            valorSistema: null,
            status: "divergente_valor",
            explicacao: null,
            historico: [],
            decisao: {
              tipo: "justificada",
              texto: "Juros de atraso.",
              autor: "Ana",
              em: "2026-09-30T13:12:00Z",
              rodada: 1,
              situacao: "aprovada",
            },
          },
        ],
      };
      carregar(justificada);
      registrarDecisao.mockResolvedValue({
        ok: false,
        status: 409,
        erro: "Este mês está fechado. Reabra o mês para mudar as decisões.",
      });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Boleto já justificado" }));
      const dialogo = screen.getByRole("dialog");
      await user.click(within(dialogo).getByRole("button", { name: "Aceitar valor do banco" }));
      carregarConciliacao.mockClear();
      await user.click(within(dialogo).getByRole("button", { name: "Confirmar" }));

      await waitFor(() => expect(within(dialogo).getAllByRole("alert")).toHaveLength(1));
      expect(within(dialogo).getAllByRole("alert")[0]).toHaveTextContent(
        "Este mês está fechado. Reabra o mês para mudar as decisões.",
      );
      await waitFor(() => expect(carregarConciliacao).toHaveBeenCalled());
    });

    it("filtra só as linhas com valor do banco aceito em Valor aceito (1), sem contar em Só revisão nem Justificadas (#646)", async () => {
      carregar(comPar);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const botao = await screen.findByRole("button", { name: "Valor aceito (1)" });
      expect(botao).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByRole("button", { name: "Só revisão (2)" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Justificadas (0)" })).toBeInTheDocument();

      await user.click(botao);
      expect(botao).toHaveAttribute("aria-pressed", "true");
      const corpo = screen.getAllByRole("rowgroup")[1];
      expect(within(corpo).getAllByRole("row")).toHaveLength(1);
      expect(within(corpo).getByRole("button", { name: "Fornecedor já aceito" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Boleto Aço Norte Bobinas" })).not.toBeInTheDocument();
    });

    it("não mostra Valor aceito sem linha aceita valendo, nem quando o aceite ainda aguarda aprovação (#646)", async () => {
      carregar({ ...comPar, linhas: comPar.linhas.map((linha) => ({ ...linha, decisao: null })) });
      const primeira = render(<ConciliacaoPage />);
      expect(await screen.findByRole("button", { name: "Todos (4)" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Valor aceito/ })).not.toBeInTheDocument();
      primeira.unmount();

      carregar({
        ...comPar,
        linhas: comPar.linhas.map((linha) =>
          linha.id === "lc-3" && linha.decisao ? { ...linha, decisao: { ...linha.decisao, situacao: "pendente" as const } } : linha,
        ),
      });
      render(<ConciliacaoPage />);
      expect(await screen.findByRole("button", { name: "Aguardando aprovação (1)" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Valor aceito/ })).not.toBeInTheDocument();
    });

    it("mantém o filtro Valor aceito aberto ao zerar numa releitura e some com ele ao trocar para Todos (#646)", async () => {
      // CONCILIACAO_RELIDA não é exportada em ../usar-conciliacao.ts; Tentar de novo chama recarregar() pela tela
      carregar(comPar, { fechamentoIndisponivel: true });
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await user.click(await screen.findByRole("button", { name: "Valor aceito (1)" }));
      expect(screen.getByRole("button", { name: "Valor aceito (1)" })).toHaveAttribute("aria-pressed", "true");

      carregar({
        ...comPar,
        linhas: comPar.linhas.map((linha) => (linha.id === "lc-3" ? { ...linha, decisao: null } : linha)),
      });
      await user.click(screen.getByRole("button", { name: "Tentar de novo" }));

      const zerado = await screen.findByRole("button", { name: "Valor aceito (0)" });
      expect(zerado).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByText("Nenhuma linha com valor do banco aceito nesta conciliação.")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Todos (4)" }));
      expect(screen.queryByRole("button", { name: /Valor aceito/ })).not.toBeInTheDocument();
    });
  });

  describe("atalhos de teclado na tabela", () => {
    it("setas e J/K andam entre as linhas, e Enter abre", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const primeira = await screen.findByRole("button", { name: "Pagamento batido" });
      primeira.focus();
      expect(screen.getByText("Com o foco na tabela, setas ou J e K andam entre as linhas. Enter abre a linha.")).toBeInTheDocument();

      await user.keyboard("{ArrowDown}");
      expect(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" })).toHaveFocus();
      await user.keyboard("k");
      expect(primeira).toHaveFocus();
      await user.keyboard("j");
      expect(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" })).toHaveFocus();

      await user.keyboard("{Enter}");
      expect(await screen.findByRole("dialog")).toBeInTheDocument();
    });

    it("sem foco na tabela, J, setas e Enter são da página", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      await screen.findByRole("button", { name: "Pagamento batido" });
      await user.keyboard("j{ArrowDown}{Enter}");
      expect(document.body).toHaveFocus();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("não anda com o foco na busca, nem com a janela da linha aberta", async () => {
      buscarConciliacao.mockReturnValue(conciliacaoMista);
      const user = userEvent.setup();
      render(<ConciliacaoPage />);

      const busca = await screen.findByRole("searchbox", { name: "Buscar nesta conciliação" });
      await user.click(busca);
      await user.keyboard("{ArrowDown}");
      expect(busca).toHaveFocus();
      expect(screen.getByRole("button", { name: "Pagamento batido" })).not.toHaveFocus();

      await user.click(screen.getByRole("button", { name: "Boleto Aço Norte Bobinas" }));
      expect(await screen.findByRole("dialog")).toBeInTheDocument();
      await user.keyboard("{ArrowDown}");
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });
  });
});
