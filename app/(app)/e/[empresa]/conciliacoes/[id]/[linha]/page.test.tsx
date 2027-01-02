import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { decididas } from "../decididas";
import type { Conciliacao } from "@/lib/mock-data";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { naEmpresa, perguntaAoSair } from "@/tests/aviso-ao-sair";
import { saltosDeTitulo } from "@/tests/titulos";
import DetalheDivergenciaPage from "./page";
import { DetalheDivergencia } from "./detalhe";

// hoisted porque a fábrica do vi.mock roda antes das declarações do módulo
const rota = vi.hoisted(() => ({ id: "conc-1", busca: "" }));

const push = vi.fn();
const back = vi.fn();
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: rota.id, linha: "lc-2" }),
  useSearchParams: () => new URLSearchParams(rota.busca),
  useRouter: () => ({ push, back }),
}));

const carregarConciliacao = vi.fn();
const explicarDivergencia = vi.fn();
const registrarDecisao = vi.fn();
vi.mock("../../acoes", () => ({
  registrarDecisao: (...args: unknown[]) => registrarDecisao(...args),
  // um backend anterior ao #196: sem a rota dos fatos, a tela segue como estava
  carregarDetalhesDaDivergencia: async () => ({ ok: false, status: 404, erro: "Não encontrada." }),
  carregarConciliacao: (...args: unknown[]) => carregarConciliacao(...args),
  // a tela carrega pela rodada; aqui ela embrulha a carga de sempre, sem rodada
  carregarConciliacaoEmRodadas: async (...args: unknown[]) => {
    const resposta = await carregarConciliacao(...args);
    return resposta.ok ? { ...resposta, dados: { rodada: null, rodadas: [], mudancas: null, ...resposta.dados } } : resposta;
  },
  explicarDivergencia: (...args: unknown[]) => explicarDivergencia(...args),
}));

const BANCO = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const SISTEMA = "7a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d";

const buscarConciliacao = vi.fn();
const aceitarValorDoBanco = vi.fn();
const restaurarLinha = vi.fn();
vi.mock("@/lib/mock-data", () => ({
  buscarConciliacao: (id: string) => buscarConciliacao(id),
  aceitarValorDoBanco: (id: string, linha: string) => aceitarValorDoBanco(id, linha),
  restaurarLinha: (id: string, linha: unknown) => restaurarLinha(id, linha),
  formatarMoeda: (valor: number) =>
    valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
}));

/** A conciliação como fica depois de aceitar o valor do banco em lc-2. */
function comLc2Aceita(base: Conciliacao): Conciliacao {
  return {
    ...base,
    linhas: base.linhas.map((linha) =>
      linha.id === "lc-2" ? { ...linha, valorSistema: 12640, status: "match_exato" as const } : linha,
    ),
  };
}

const conciliacao: Conciliacao = {
  id: "conc-1",
  mes: "Setembro 2026",
  status: "em_andamento",
  linhas: [
    {
      id: "lc-1",
      descricao: "Pagamento Vale Verde",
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
      explicacao: "O boleto foi emitido em R$ 12.604,00 e pago com acréscimo de R$ 36,00.",
      causa: "Juros de dois dias de atraso não lançados no sistema.",
      historico: [
        { quando: "28/08/2026", evento: "Título emitido", origem: "Sistema" },
        { quando: "04/09/2026", evento: "Boleto liquidado", origem: "Banco" },
      ],
      camposBanco: [{ rotulo: "Documento", valor: "00071.4482-9" }],
      camposSistema: [{ rotulo: "Conta contábil", valor: "2.01.01 Fornecedores" }],
      cronico: [
        { mes: "Julho", valorBanco: 11402, valorSistema: 11380, nota: "1 dia de atraso" },
        { mes: "Agosto", valorBanco: 11905, valorSistema: 11870, nota: "2 dias de atraso" },
      ],
    },
    {
      id: "lc-3",
      descricao: "TED sem par",
      data: "08/09",
      valorBanco: 3150,
      valorSistema: null,
      status: "sem_correspondencia",
      explicacao: null,
      historico: [],
    },
  ],
};

describe("DetalheDivergenciaPage", () => {
  beforeEach(() => {
    rota.id = "conc-1";
    rota.busca = "";
    carregarConciliacao.mockReset();
    explicarDivergencia.mockReset();
    registrarDecisao.mockReset();
    buscarConciliacao.mockReset();
    aceitarValorDoBanco.mockReset();
    restaurarLinha.mockReset();
    push.mockReset();
    back.mockReset();
  });

  it("shows the two extratos side by side with the delta between them", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByText("Boleto Aço Norte Bobinas")).toBeInTheDocument();
    expect(screen.getByText("Extrato do banco")).toBeInTheDocument();
    expect(screen.getByText("Fonte da verdade")).toBeInTheDocument();
    expect(screen.getByText("R$ 12.640,00")).toBeInTheDocument();
    expect(screen.getByText("R$ 12.604,00")).toBeInTheDocument();
    expect(screen.getByText("Δ 36,00")).toBeInTheDocument();
  });

  it("shows a matched line in neutral colours, not in the divergence terracotta", async () => {
    buscarConciliacao.mockReturnValue(comLc2Aceita(conciliacao));
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByText("Δ 0,00")).toHaveAttribute("data-resolvida");
    for (const valor of document.querySelectorAll(".det-valor")) {
      expect(valor.getAttribute("style") ?? "").not.toContain("risco");
    }
  });

  it("fills the side the backend leaves empty with the other line the engine nearly matched", async () => {
    // como o backend manda um "Valor diverge": o banco numa linha, o sistema em outra
    buscarConciliacao.mockReturnValue({
      ...conciliacao,
      linhas: [
        { id: "lc-2", descricao: "Boleto Aço Norte Bobinas", data: "04/09", dataISO: "2026-09-04", valorBanco: 12640, valorSistema: null, status: "divergente_valor", explicacao: null, historico: [] },
        { id: "lc-9", descricao: "Pagamento Aço Norte", data: "04/09", dataISO: "2026-09-04", dataSistema: "04/09", valorBanco: null, valorSistema: 12604, status: "divergente_valor", explicacao: null, historico: [] },
      ],
    });
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByText("R$ 12.640,00")).toBeInTheDocument();
    expect(screen.getByText("R$ 12.604,00")).toBeInTheDocument();
    expect(screen.getByText("Δ 36,00")).toBeInTheDocument();
  });

  it("marks each extrato card with the icon of its origin", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    render(<DetalheDivergenciaPage />);

    const banco = (await screen.findByText("Extrato do banco")).closest(".det-cartao");
    expect(banco?.querySelector('[data-origem="banco"]')).not.toBeNull();
    const sistema = screen.getByText("Extrato do sistema").closest(".det-cartao");
    expect(sistema?.querySelector('[data-origem="sistema"]')).not.toBeNull();
  });

  it("numbers the item among the linhas still em aberto, not among all of them", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    render(<DetalheDivergenciaPage />);
    // lc-2 é a primeira das duas em aberto; lc-1 já está batida e não conta
    expect(await screen.findByText(/item 01 de 2/)).toBeInTheDocument();
  });

  it("shows the causa above the long explanation", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByText("O que provavelmente aconteceu")).toBeInTheDocument();
    expect(saltosDeTitulo()).toEqual([]);
    expect(
      screen.getByText("Juros de dois dias de atraso não lançados no sistema."),
    ).toBeInTheDocument();
  });

  it("shows the chronic block with the difference computed per month", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByText("Crônico, não pontual")).toBeInTheDocument();
    expect(screen.getByText("O mesmo fornecedor divergiu nos 2 últimos meses.")).toBeInTheDocument();
    expect(screen.getByText(/diferença de R\$ 22,00 · 1 dia de atraso/)).toBeInTheDocument();
    expect(screen.getByText(/diferença de R\$ 35,00 · 2 dias de atraso/)).toBeInTheDocument();
    // a tela de regras é de demonstração: o atalho saiu (spec 2026-10-15-primeiro-uso, parte 5)
    expect(screen.queryByRole("link", { name: "Criar regra para este fornecedor" })).not.toBeInTheDocument();
  });

  it("collapses the history by default and leaves the chronic pattern open", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    const { container } = render(<DetalheDivergenciaPage />);

    await screen.findByText("Crônico, não pontual");
    const blocos = [...container.querySelectorAll("details")];
    const cronico = blocos.find((b) => b.textContent?.includes("Crônico"));
    const historico = blocos.find((b) => b.textContent?.includes("Histórico do lançamento"));

    // o padrão crônico muda o que você faz a seguir; procedência é consulta
    expect(cronico?.open).toBe(true);
    expect(historico?.open).toBe(false);
  });

  it("lists the lançamento history with its origem", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByText("Histórico do lançamento")).toBeInTheDocument();
    expect(screen.getByText("Título emitido")).toBeInTheDocument();
    expect(screen.getByText("Sistema")).toBeInTheDocument();
  });

  describe("decisions in the history", () => {
    const conferida = { tipo: "conferida" as const, texto: null, autor: "Eduardo", em: "2026-09-24T18:40:00Z", rodada: 1 };
    const justificada = {
      tipo: "justificada" as const,
      texto: "Juros de dois dias de atraso, lançados como despesa financeira.",
      autor: "Eduardo",
      em: "2026-09-30T13:12:00Z",
      rodada: 1,
    };

    it("lists who checked and who justified the lançamento, after what came from the extratos", async () => {
      buscarConciliacao.mockReturnValue({
        ...conciliacao,
        linhas: conciliacao.linhas.map((linha) =>
          linha.id === "lc-2" ? { ...linha, decisao: justificada, eventos: [conferida, justificada] } : linha,
        ),
      });
      render(<DetalheDivergenciaPage />);

      const evento = await screen.findByText("Justificada por Eduardo: Juros de dois dias de atraso, lançados como despesa financeira.");
      const linhas = [...evento.closest("tbody")!.querySelectorAll("tr")].map((tr) => tr.children[1].textContent);
      expect(linhas).toEqual([
        "Título emitido",
        "Boleto liquidado",
        "Conferida por Eduardo",
        "Justificada por Eduardo: Juros de dois dias de atraso, lançados como despesa financeira.",
      ]);
      expect(evento.closest("tr")).toHaveTextContent("30/09/2026 10:12");
    });

    it("diz quando a justificativa veio num lote com outras linhas (#473)", async () => {
      buscarConciliacao.mockReturnValue({
        ...conciliacao,
        linhas: conciliacao.linhas.map((linha) =>
          linha.id === "lc-2" ? { ...linha, decisao: { ...justificada, loteId: "l1", loteTamanho: 4 } } : linha,
        ),
      });
      render(<DetalheDivergenciaPage />);

      expect(await screen.findByText("Justificada junto com outras 3 linhas")).toBeInTheDocument();
    });

    it("treats a justified lançamento as decided: neutral seal and out of the open count", async () => {
      buscarConciliacao.mockReturnValue({
        ...conciliacao,
        linhas: conciliacao.linhas.map((linha) => (linha.id === "lc-2" ? { ...linha, decisao: justificada } : linha)),
      });
      render(<DetalheDivergenciaPage />);

      // como no eixo da comparação: o status com a decisão, sem número entre as que pedem decisão
      expect(await screen.findByText("Valor diverge na mesma data · justificada")).toBeInTheDocument();
      expect(screen.queryByText(/item \d+ de/)).not.toBeInTheDocument();
      const sistema = screen.getByText("Extrato do sistema").closest(".det-cartao") as HTMLElement;
      expect(within(sistema).getByText("Justificada")).toHaveAttribute("class", "selo");
      expect(screen.queryByText("Precisa de ajuste")).not.toBeInTheDocument();
    });

    it("says when a check stopped holding: the time of the new round", async () => {
      rota.id = BANCO;
      rota.busca = `sistema=${SISTEMA}`;
      carregarConciliacao.mockResolvedValue({
        ok: true,
        dados: {
          conciliacao: {
            ...conciliacao,
            id: BANCO,
            extratoSistemaId: SISTEMA,
            rodada: 2,
            linhas: conciliacao.linhas.map((linha) =>
              linha.id === "lc-2" ? { ...linha, decisao: conferida, eventos: [conferida] } : linha,
            ),
          },
          truncada: false,
          rodada: {
            numero: 2,
            total: 2,
            extratoSistemaId: SISTEMA,
            arquivoSistema: "erp-setembro-v2.csv",
            executadaEm: "2026-09-29T17:02:00Z",
          },
        },
      });
      render(<DetalheDivergenciaPage />);

      const evento = await screen.findByText("Continua divergindo (rodada 2)");
      expect(evento.closest("tr")).toHaveTextContent("29/09/2026 14:02");
    });
  });

  it("accepts the bank value in place, without navigating away", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    aceitarValorDoBanco.mockReturnValue(comLc2Aceita(conciliacao));
    const user = userEvent.setup();
    render(<DetalheDivergenciaPage />);

    await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));

    expect(aceitarValorDoBanco).toHaveBeenCalledWith("conc-1", "lc-2");
    // a decisão acontece aqui: sair da tela tiraria o desfazer de alcance
    expect(push).not.toHaveBeenCalled();
    // e a consequência aparece
    expect(screen.getByText("Conciliado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
  });

  it("offers an undo after accepting", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    aceitarValorDoBanco.mockReturnValue(comLc2Aceita(conciliacao));
    const user = userEvent.setup();
    render(<DetalheDivergenciaPage />);

    await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));

    expect(screen.getByRole("status")).toHaveTextContent(/Valor do banco aceito/);
    expect(screen.getByRole("button", { name: "Desfazer" })).toBeInTheDocument();
  });

  it("puts the linha back when the undo is used", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    aceitarValorDoBanco.mockReturnValue(comLc2Aceita(conciliacao));
    restaurarLinha.mockReturnValue(conciliacao);
    const user = userEvent.setup();
    render(<DetalheDivergenciaPage />);

    await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));
    await user.click(screen.getByRole("button", { name: "Desfazer" }));

    // recebe o retrato da linha como ela estava, não um id solto
    expect(restaurarLinha).toHaveBeenCalledWith(
      "conc-1",
      expect.objectContaining({ id: "lc-2", status: "divergente_valor", valorSistema: 12604 }),
    );
    expect(screen.getByRole("button", { name: "Aceitar valor do banco" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Desfazer" })).not.toBeInTheDocument();
  });

  it("dismisses the undo bar without reverting", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    aceitarValorDoBanco.mockReturnValue(comLc2Aceita(conciliacao));
    const user = userEvent.setup();
    render(<DetalheDivergenciaPage />);

    await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));
    await user.click(screen.getByRole("button", { name: "Pronto" }));

    expect(restaurarLinha).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Desfazer" })).not.toBeInTheDocument();
    expect(screen.getByText("Conciliado")).toBeInTheDocument();
  });


  it("loads the pair named in the URL and goes back to the same pair", async () => {
    rota.id = BANCO;
    rota.busca = `sistema=${SISTEMA}`;
    carregarConciliacao.mockResolvedValue({
      ok: true,
      dados: { conciliacao: { ...conciliacao, id: BANCO, extratoSistemaId: SISTEMA }, truncada: false },
    });
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByRole("link", { name: "Voltar para a conciliação" })).toHaveAttribute(
      "href",
      `/conciliacoes/${BANCO}?sistema=${SISTEMA}`,
    );
    expect(carregarConciliacao).toHaveBeenCalledWith(BANCO, SISTEMA);
  });

  it("volta para a tabela no filtro e na ordem de onde a linha abriu (#714)", async () => {
    const recorte = "status=revisao&direcao=saidas&ordem=-valorBanco";
    rota.busca = recorte;
    buscarConciliacao.mockReturnValue(conciliacao);
    const { unmount } = render(<DetalheDivergenciaPage />);
    expect(await screen.findByRole("link", { name: "Voltar para a conciliação" })).toHaveAttribute("href", `/conciliacoes/conc-1?${recorte}`);
    unmount();

    // no painel, quem volta à tabela é a página inteira aberta dele
    render(<DetalheDivergencia painel />);
    expect(await screen.findByRole("link", { name: "Próxima divergência" })).toHaveAttribute("href", `/conciliacoes/conc-1/lc-3?${recorte}`);
    expect(screen.getByRole("link", { name: "Abrir em página inteira" })).toHaveAttribute("href", `/conciliacoes/conc-1/lc-2?${recorte}`);
  });

  /** A conciliação como o backend devolve: a divergência não traz explicação. */
  function doBackend(lc2: Partial<Conciliacao["linhas"][number]>) {
    rota.id = BANCO;
    rota.busca = `sistema=${SISTEMA}`;
    carregarConciliacao.mockResolvedValue({
      ok: true,
      dados: {
        conciliacao: {
          ...conciliacao,
          id: BANCO,
          extratoSistemaId: SISTEMA,
          linhas: conciliacao.linhas.map((linha) =>
            linha.id === "lc-2" ? { ...linha, causa: undefined, cronico: undefined, ...lc2 } : linha,
          ),
        },
        truncada: false,
      },
    });
  }

  it("offers to explain a divergence from the backend, only when asked", async () => {
    doBackend({ explicacao: null });
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByRole("button", { name: "Explicar esta divergência" })).toBeInTheDocument();
    // cada geração custa: nada é pedido só por abrir a tela
    expect(explicarDivergencia).not.toHaveBeenCalled();
  });

  it("has nothing to explain on a line that matched", async () => {
    doBackend({ status: "match_exato", explicacao: "Conciliado: mesmo valor e mesma data nos dois extratos." });
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByText("Conciliado: mesmo valor e mesma data nos dois extratos.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Explicar/ })).not.toBeInTheDocument();
  });

  it("shows the explanation the backend wrote during the conciliação, marked when the AI wrote it", async () => {
    doBackend({ explicacao: "O banco cobrou R$ 36 de juros pelo atraso.", explicacaoPorIa: true });
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByText("O banco cobrou R$ 36 de juros pelo atraso.")).toBeInTheDocument();
    expect(saltosDeTitulo()).toEqual([]);
    // os Termos prometem o selo em todo texto escrito pela IA
    expect(screen.getByText("Gerada por IA · confira antes de decidir")).toBeInTheDocument();
    expect(document.querySelector(".det-causa img")?.getAttribute("src")).toContain("mascote-lupa");
    // já explicada: não há o que pedir
    expect(screen.queryByRole("button", { name: /Explicar/ })).not.toBeInTheDocument();
  });

  it("keeps the mock's own explanation, which the backend does not know", async () => {
    buscarConciliacao.mockReturnValue(conciliacao);
    render(<DetalheDivergenciaPage />);

    expect(
      await screen.findByText("O boleto foi emitido em R$ 12.604,00 e pago com acréscimo de R$ 36,00."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Explicar/ })).not.toBeInTheDocument();
  });

  describe("in the side panel over the comparison", () => {
    it("swaps going back for previous and next, close and the full page", async () => {
      buscarConciliacao.mockReturnValue(conciliacao);
      const user = userEvent.setup();
      render(<DetalheDivergencia painel />);

      expect(await screen.findByText("Boleto Aço Norte Bobinas")).toBeInTheDocument();
      // no painel a comparação já está atrás: voltar é fechar
      expect(screen.queryByRole("link", { name: "Voltar para a conciliação" })).not.toBeInTheDocument();
      // anda entre as que pedem decisão, sem empilhar cada uma no histórico do navegador
      expect(screen.getByRole("button", { name: "Divergência anterior" })).toBeDisabled();
      expect(screen.getByRole("link", { name: "Próxima divergência" })).toHaveAttribute("href", "/conciliacoes/conc-1/lc-3");
      expect(screen.getByRole("link", { name: "Abrir em página inteira" })).toHaveAttribute("href", "/conciliacoes/conc-1/lc-2");

      await user.click(screen.getByRole("button", { name: "Fechar" }));
      expect(back).toHaveBeenCalledTimes(1);
    });

    it("keeps the full page as it was", async () => {
      buscarConciliacao.mockReturnValue(conciliacao);
      render(<DetalheDivergenciaPage />);

      expect(await screen.findByRole("link", { name: "Voltar para a conciliação" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Fechar" })).not.toBeInTheDocument();
    });
  });

  describe("Anterior e Próxima na página cheia", () => {
    it("anda na ordem da lista, com as pontas desligadas", async () => {
      buscarConciliacao.mockReturnValue(conciliacao);
      render(<DetalheDivergenciaPage />);

      expect(await screen.findByRole("link", { name: "Anterior" })).toHaveAttribute("href", "/conciliacoes/conc-1/lc-1");
      expect(screen.getByRole("link", { name: "Próxima" })).toHaveAttribute("href", "/conciliacoes/conc-1/lc-3");
      expect(screen.getByText("2 de 3")).toBeInTheDocument();
    });

    it("respeita o filtro e a ordem que vieram da comparação", async () => {
      rota.busca = "status=revisao";
      buscarConciliacao.mockReturnValue(conciliacao);
      render(<DetalheDivergenciaPage />);

      expect(await screen.findByRole("button", { name: "Anterior" })).toBeDisabled();
      expect(screen.getByRole("link", { name: "Próxima" })).toHaveAttribute("href", "/conciliacoes/conc-1/lc-3?status=revisao");
      expect(screen.getByText("1 de 2")).toBeInTheDocument();
    });

    it("com uma linha só, não mostra a navegação", async () => {
      buscarConciliacao.mockReturnValue({ ...conciliacao, linhas: [conciliacao.linhas[1]] });
      render(<DetalheDivergenciaPage />);

      expect(await screen.findByRole("link", { name: "Voltar para a conciliação" })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Anterior" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Próxima" })).not.toBeInTheDocument();
    });
  });

  it("shows a not found message when the linha does not belong to the conciliação", async () => {
    buscarConciliacao.mockReturnValue({ ...conciliacao, linhas: [] });
    render(<DetalheDivergenciaPage />);
    expect(await screen.findByText("Lançamento não encontrado.")).toBeInTheDocument();
    expect(document.querySelector("img")?.getAttribute("src")).toContain("mascote-lupa");
  });

  it("shows a not found message when the conciliação does not exist", async () => {
    buscarConciliacao.mockReturnValue(null);
    render(<DetalheDivergenciaPage />);
    expect(await screen.findByText("Lançamento não encontrado.")).toBeInTheDocument();
  });

  it("offers a reload instead of an endless skeleton when the backend call throws", async () => {
    rota.id = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
    carregarConciliacao.mockRejectedValue(new Error("Failed to fetch"));
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar a conciliação.",
    );
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(screen.queryByText("Lançamento não encontrado.")).not.toBeInTheDocument();
  });

  // backend #131: a linha agrupada tem uma ponta só, mas está resolvida: o centro diz o lote, não "sem par"
  it("shows the lot summary in the middle of a line conciliated by sum, with nothing to decide", async () => {
    const lote = { quantidadeBanco: 1, quantidadeSistema: 10, valorUnico: -150000, maiorDesvioDias: 0 };
    buscarConciliacao.mockReturnValue({
      ...conciliacao,
      linhas: [
        { id: "lc-2", descricao: "Pagamento lote", data: "10/09", dataISO: "2026-09-10", valorBanco: -150000, valorSistema: null, status: "match_agrupado", grupoId: "g1", grupo: lote, decisao: null, explicacao: null, historico: [] },
        { id: "lc-9", descricao: "Fornecedor A", data: "10/09", dataISO: "2026-09-10", valorBanco: null, valorSistema: -15000, status: "divergente_valor", explicacao: null, historico: [] },
      ],
    });
    render(<DetalheDivergenciaPage />);

    expect(await screen.findByText(/1 lançamento do banco de R\$\s150\.000,00 = 10 do sistema/)).toBeInTheDocument();
    expect(screen.queryByText("sem par")).not.toBeInTheDocument();
    expect(screen.getByText("Conciliado")).toBeInTheDocument();
    expect(screen.queryByText("Precisa de ajuste")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Justificar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    // a divergência do lado de lá não vira par da linha agrupada
    expect(screen.queryByText("R$ 15.000,00")).not.toBeInTheDocument();
  });

  describe("aceitar o valor do banco com dado do backend (backend #217)", () => {
    const pontaBanco = {
      id: "lc-2", chave: "lb-2", descricao: "Boleto Aço Norte Bobinas", data: "04/09", dataISO: "2026-09-04",
      valorBanco: 12640, valorSistema: null, status: "divergente_valor" as const, explicacao: "Sem par exato.", historico: [], decisao: null,
    };
    const pontaSistema = {
      id: "lc-9", chave: "ls-9", descricao: "Pagamento Aço Norte", data: "04/09", dataISO: "2026-09-04", dataSistema: "04/09",
      valorBanco: null, valorSistema: 12604, status: "divergente_valor" as const, explicacao: null, historico: [], decisao: null,
    };
    const aceito = {
      tipo: "valor_do_banco_aceito" as const, texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1,
      situacao: "pendente" as const, loteId: "l1", loteTamanho: 2,
    };

    const vigente = {
      numero: 1, total: 1, extratoSistemaId: SISTEMA, arquivoSistema: "erp-setembro.csv",
      executadaEm: "2026-09-29T17:02:00Z", periodoInicio: "2026-09-01",
    };

    function respostaDaRodada(linhas: Conciliacao["linhas"], extra: Record<string, unknown> = {}) {
      return {
        ok: true,
        dados: {
          conciliacao: { ...conciliacao, id: BANCO, extratoSistemaId: SISTEMA, linhas },
          truncada: false,
          rodada: vigente,
          ...extra,
        },
      };
    }

    function doBackend(linhas: Conciliacao["linhas"], extra: Record<string, unknown> = {}) {
      rota.id = BANCO;
      rota.busca = `sistema=${SISTEMA}`;
      carregarConciliacao.mockResolvedValue(respostaDaRodada(linhas, extra));
    }

    it("com a lista cortada e a outra ponta fora dela, não desfaz só metade do aceite", async () => {
      doBackend([{ ...pontaBanco, decisao: aceito }], { truncada: true, totalLinhas: 12000 });
      render(<DetalheDivergenciaPage />);

      expect(await screen.findByRole("button", { name: "Desfazer aceite" })).toBeDisabled();
      expect(screen.getByText(/a outra ainda não foi carregada/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Carregar mais linhas|Recarregar conciliação/ })).toBeEnabled();
    });

    it("com o par à vista, mostra as duas linhas e grava a do banco em chave e a do sistema em outra_chave", async () => {
      doBackend([pontaBanco, pontaSistema]);
      registrarDecisao.mockResolvedValue({ ok: true, dados: { ...aceito, texto: "Juros do boleto." } });
      const user = userEvent.setup();
      render(<DetalheDivergenciaPage />);

      await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));
      const formulario = screen.getByRole("form", { name: "Aceitar o valor do banco" });
      expect(within(formulario).getByText("Banco: Boleto Aço Norte Bobinas · 04/09 · R$ 12.640,00")).toBeInTheDocument();
      expect(within(formulario).getByText("Sistema: Pagamento Aço Norte · 04/09 · R$ 12.604,00")).toBeInTheDocument();
      await user.type(within(formulario).getByLabelText("Observação (opcional)"), "Juros do boleto.");
      const cargas = carregarConciliacao.mock.calls.length;
      await user.click(within(formulario).getByRole("button", { name: "Confirmar" }));

      expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "lb-2", "valor_do_banco_aceito", "Juros do boleto.", "ls-9");
      expect(await screen.findByText("Valor do banco aceito. Aguarda a aprovação do admin ou do gestor.")).toBeInTheDocument();
      // relida, a tela mostra as duas pontas como o backend gravou
      expect(carregarConciliacao.mock.calls.length).toBeGreaterThan(cargas);
    });

    it("marca as duas pontas para o lote da comparação, aberta atrás, não gravar por cima", async () => {
      decididas.clear();
      doBackend([pontaBanco, pontaSistema]);
      registrarDecisao.mockResolvedValue({ ok: true, dados: aceito });
      const user = userEvent.setup();
      render(<DetalheDivergenciaPage />);
      await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));
      expect(decididas.size).toBe(0);
      await user.click(screen.getByRole("button", { name: "Confirmar" }));
      expect([...decididas].sort()).toEqual(["lb-2", "ls-9"]);
    });

    it("com a observação escrita, o navegador pergunta antes de fechar a aba, até voltar", async () => {
      doBackend([pontaBanco, pontaSistema]);
      const user = userEvent.setup();
      render(naEmpresa(<DetalheDivergenciaPage />));

      await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));
      expect(perguntaAoSair()).toBe(false);
      const formulario = within(screen.getByRole("form", { name: "Aceitar o valor do banco" }));
      await user.type(formulario.getByLabelText("Observação (opcional)"), "Juros do boleto.");
      expect(perguntaAoSair()).toBe(true);
      await user.click(formulario.getByRole("button", { name: "Voltar" }));
      expect(perguntaAoSair()).toBe(false);
      await waitFor(() => expect(screen.getByRole("button", { name: "Aceitar valor do banco" })).toHaveFocus());
    });

    it("da ponta do sistema, manda a do banco em chave do mesmo jeito", async () => {
      doBackend([{ ...pontaSistema, id: "lc-2" }, { ...pontaBanco, id: "lc-1" }]);
      registrarDecisao.mockResolvedValue({ ok: true, dados: aceito });
      const user = userEvent.setup();
      render(<DetalheDivergenciaPage />);

      await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));
      await user.click(screen.getByRole("button", { name: "Confirmar" }));
      expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "lb-2", "valor_do_banco_aceito", undefined, "ls-9");
    });

    it("sem par à vista, avisa e manda só a ponta da linha", async () => {
      doBackend([pontaBanco]);
      registrarDecisao.mockResolvedValue({ ok: true, dados: { ...aceito, loteId: undefined, loteTamanho: undefined } });
      const user = userEvent.setup();
      render(<DetalheDivergenciaPage />);

      await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));
      expect(screen.getByText("Sem par à vista do outro lado: só esta ponta fica com o valor aceito.")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Confirmar" }));
      expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "lb-2", "valor_do_banco_aceito", undefined, undefined);
    });

    it("mostra o erro do backend e deixa o formulário aberto", async () => {
      doBackend([pontaBanco, pontaSistema]);
      registrarDecisao.mockResolvedValue({ ok: false, status: 422, erro: "Só dá para aceitar o valor do banco em “Valor diverge”." });
      const user = userEvent.setup();
      render(<DetalheDivergenciaPage />);

      await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));
      await user.click(screen.getByRole("button", { name: "Confirmar" }));
      expect(await screen.findByText("Só dá para aceitar o valor do banco em “Valor diverge”.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
    });

    it("não oferece aceitar em linha já conciliada nem em outra categoria", async () => {
      doBackend([{ ...pontaBanco, status: "match_exato", valorSistema: 12640 }]);
      const { unmount } = render(<DetalheDivergenciaPage />);
      expect(await screen.findByText("Extrato do banco")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
      unmount();

      doBackend([{ ...pontaBanco, status: "sem_correspondencia" }]);
      render(<DetalheDivergenciaPage />);
      expect(await screen.findByText("Extrato do banco")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
    });

    it("não oferece aceitar nem desfazer com o mês fechado, numa rodada passada ou sem saber do fechamento", async () => {
      const fechado = {
        competencia: "2026-09", estado: "fechado" as const, ressalva: null, fechadoPor: "Ana",
        fechadoEm: "2026-10-01T12:00:00Z", reabertoPor: null, reabertoEm: null,
      };
      for (const extra of [
        { fechamento: fechado },
        { rodada: { ...vigente, total: 2 } },
        { fechamentoIndisponivel: true },
        { rodada: null },
      ]) {
        doBackend([pontaBanco, pontaSistema], extra);
        const { unmount } = render(<DetalheDivergenciaPage />);
        expect(await screen.findByText("Extrato do banco")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
        unmount();

        doBackend([{ ...pontaBanco, decisao: aceito }, { ...pontaSistema, decisao: aceito }], extra);
        const segunda = render(<DetalheDivergenciaPage />);
        expect(await screen.findByText("Extrato do banco")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Desfazer aceite" })).not.toBeInTheDocument();
        segunda.unmount();
      }
    });

    it("o aceite aprovado por alguém não se desfaz aqui, e a justificativa aprovada não vira aceite: o backend recusaria (409)", async () => {
      const aprovadoPorGil = { ...aceito, situacao: "aprovada" as const, aprovadaPor: "Gil Gestor", aprovadaEm: "2026-10-05T09:00:00Z" };
      doBackend([{ ...pontaBanco, decisao: aprovadoPorGil }, { ...pontaSistema, decisao: aprovadoPorGil }]);
      const { unmount } = render(<DetalheDivergenciaPage />);
      expect(await screen.findByText(/Aprovado por Gil Gestor/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Desfazer aceite" })).not.toBeInTheDocument();
      unmount();

      const justificadaPorGil = {
        tipo: "justificada" as const, texto: "Juros.", autor: "Ana", em: "2026-10-01T09:00:00Z", rodada: 1,
        situacao: "aprovada" as const, aprovadaPor: "Gil Gestor", aprovadaEm: "2026-10-05T09:00:00Z",
      };
      doBackend([{ ...pontaBanco, decisao: justificadaPorGil }, pontaSistema]);
      render(<DetalheDivergenciaPage />);
      expect(await screen.findByText("Extrato do banco")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
    });

    it("não junta crédito com débito: sem par do mesmo sentido, aceita só a ponta (backend #217)", async () => {
      const sistemaOposto = { ...pontaSistema, valorSistema: -500 };
      doBackend([pontaBanco, sistemaOposto]);
      registrarDecisao.mockResolvedValue({ ok: true, dados: { ...aceito, loteId: undefined, loteTamanho: undefined } });
      const user = userEvent.setup();
      render(<DetalheDivergenciaPage />);

      await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));
      expect(screen.getByText("Sem par à vista do outro lado: só esta ponta fica com o valor aceito.")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Confirmar" }));
      expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "lb-2", "valor_do_banco_aceito", undefined, undefined);
    });

    it("não junta com uma ponta que já tem o valor aceito noutro lote", async () => {
      const outraDoBanco = { ...pontaBanco, id: "lc-3", chave: "lb-3", descricao: "Boleto Aço Norte Chapas", valorBanco: 12610, decisao: aceito };
      doBackend([pontaBanco, outraDoBanco, { ...pontaSistema, decisao: aceito }]);
      registrarDecisao.mockResolvedValue({ ok: true, dados: { ...aceito, loteId: undefined, loteTamanho: undefined } });
      const user = userEvent.setup();
      render(<DetalheDivergenciaPage />);

      await user.click(await screen.findByRole("button", { name: "Aceitar valor do banco" }));
      expect(screen.getByText("Sem par à vista do outro lado: só esta ponta fica com o valor aceito.")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Confirmar" }));
      expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "lb-2", "valor_do_banco_aceito", undefined, undefined);
    });

    it("mostra a linha aceita aguardando aprovação, sem oferecer aceitar de novo", async () => {
      doBackend([{ ...pontaBanco, decisao: aceito }, { ...pontaSistema, decisao: aceito }]);
      render(<DetalheDivergenciaPage />);

      expect(await screen.findByText(/^Valor diverge na mesma data · aguardando aprovação/)).toBeInTheDocument();
      expect(screen.getByText("Aguardando aprovação")).toBeInTheDocument();
      expect(screen.getByText("Aceito junto com a outra ponta do lançamento")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Aceitar valor do banco" })).not.toBeInTheDocument();
    });

    it("aprovado, a linha fica resolvida", async () => {
      const aprovado = { ...aceito, situacao: "aprovada" as const };
      doBackend([{ ...pontaBanco, decisao: aprovado }, { ...pontaSistema, decisao: aprovado }]);
      render(<DetalheDivergenciaPage />);

      expect(await screen.findByText("Valor diverge na mesma data · valor do banco aceito")).toBeInTheDocument();
      const sistema = screen.getByText("Extrato do sistema").closest(".det-cartao") as HTMLElement;
      expect(within(sistema).getByText("Valor do banco aceito")).toHaveAttribute("class", "selo selo-ok");
    });

    it("desfaz com uma chamada por ponta, as duas do lote", async () => {
      doBackend([{ ...pontaBanco, decisao: aceito }, { ...pontaSistema, decisao: aceito }]);
      registrarDecisao.mockResolvedValue({ ok: true, dados: null });
      const user = userEvent.setup();
      render(<DetalheDivergenciaPage />);

      await user.click(await screen.findByRole("button", { name: "Desfazer aceite" }));
      expect(registrarDecisao).toHaveBeenNthCalledWith(1, BANCO, "lb-2", "valor_do_banco_desfeito");
      expect(registrarDecisao).toHaveBeenNthCalledWith(2, BANCO, "ls-9", "valor_do_banco_desfeito");
      expect(await screen.findByText("Aceite desfeito nas duas pontas.")).toBeInTheDocument();
    });

    it("se a segunda ponta falha, relê e diz qual ficou com o valor aceito", async () => {
      doBackend([{ ...pontaBanco, decisao: aceito }, { ...pontaSistema, decisao: aceito }]);
      registrarDecisao
        .mockResolvedValueOnce({ ok: true, dados: null })
        .mockResolvedValueOnce({ ok: false, status: 500, erro: "O servidor respondeu 500." });
      const user = userEvent.setup();
      render(<DetalheDivergenciaPage />);

      await screen.findByRole("button", { name: "Desfazer aceite" });
      const cargas = carregarConciliacao.mock.calls.length;
      doBackend([pontaBanco, { ...pontaSistema, decisao: aceito }]);
      await user.click(screen.getByRole("button", { name: "Desfazer aceite" }));
      expect(
        await screen.findByText(
          "O aceite foi desfeito só em parte: Pagamento Aço Norte continua com o valor do banco aceito. O servidor respondeu 500.",
        ),
      ).toBeInTheDocument();
      expect(carregarConciliacao.mock.calls.length).toBeGreaterThan(cargas);
    });

    const semResposta = { ok: false, status: 0, erro: SEM_SERVIDOR };
    const desfeitas = [pontaBanco, pontaSistema];
    const parcial = [pontaBanco, { ...pontaSistema, decisao: aceito }];
    const mensagemParcial = `O aceite foi desfeito só em parte: Pagamento Aço Norte continua com o valor do banco aceito. ${SEM_SERVIDOR}`;

    async function abrirParAceito() {
      doBackend([{ ...pontaBanco, decisao: aceito }, { ...pontaSistema, decisao: aceito }]);
      const user = userEvent.setup();
      render(<DetalheDivergenciaPage />);
      const botao = await screen.findByRole("button", { name: "Desfazer aceite" });
      return () => user.click(botao);
    }

    function relerERecarregar(linhas: Conciliacao["linhas"]) {
      const resposta = respostaDaRodada(linhas);
      carregarConciliacao.mockResolvedValueOnce(resposta).mockResolvedValueOnce(resposta);
    }

    it("confirma as duas pontas se a resposta se perdeu depois da segunda gravação", async () => {
      const desfazer = await abrirParAceito();
      registrarDecisao.mockResolvedValueOnce({ ok: true, dados: null }).mockResolvedValueOnce(semResposta);
      relerERecarregar(desfeitas);

      await desfazer();
      expect(await screen.findByText("Aceite desfeito nas duas pontas.")).toBeVisible();
      expect(screen.queryByText(/continua com o valor do banco aceito/)).toBeNull();
      expect(registrarDecisao).toHaveBeenCalledTimes(2);
    });

    it("avisa que só a ponta do sistema ficou aceita se a segunda gravação não chegou", async () => {
      const desfazer = await abrirParAceito();
      registrarDecisao.mockResolvedValueOnce({ ok: true, dados: null }).mockResolvedValueOnce(semResposta);
      relerERecarregar(parcial);

      await desfazer();
      expect(await screen.findByText(mensagemParcial)).toBeVisible();
      expect(registrarDecisao).toHaveBeenCalledTimes(2);
    });

    it("relê as duas pontas mesmo quando a segunda chamada lança", async () => {
      const desfazer = await abrirParAceito();
      registrarDecisao.mockResolvedValueOnce({ ok: true, dados: null }).mockRejectedValueOnce(new Error("rede"));
      relerERecarregar(desfeitas);

      await desfazer();
      expect(await screen.findByText("Aceite desfeito nas duas pontas.")).toBeVisible();
      expect(registrarDecisao).toHaveBeenCalledTimes(2);
    });

    it("pede conferência se a releitura falha, mesmo que a carga da tela depois funcione", async () => {
      const desfazer = await abrirParAceito();
      registrarDecisao.mockResolvedValueOnce({ ok: true, dados: null }).mockResolvedValueOnce(semResposta);
      carregarConciliacao
        .mockResolvedValueOnce({ ok: false, status: 503, erro: "O servidor respondeu 503." })
        .mockResolvedValueOnce(respostaDaRodada(desfeitas));

      await desfazer();
      expect(await screen.findByRole("button", { name: "Aceitar valor do banco" })).toBeVisible();
      expect(screen.getByText(
        "Não foi possível confirmar se o aceite foi desfeito nas duas pontas. Recarregue a página e confira antes de tentar de novo.",
      )).toBeVisible();
      expect(screen.queryByText(/continua com o valor do banco aceito/)).toBeNull();
      expect(screen.queryByText("Aceite desfeito nas duas pontas.")).toBeNull();
      expect(registrarDecisao).toHaveBeenCalledTimes(2);
    });

    // acima da 10.000ª linha: a releitura volta ao bloco inicial, sem a linha que estava aberta
    const soOComeco = respostaDaRodada([{ ...pontaBanco, id: "outra-linha" }], { truncada: true, totalLinhas: 10_001 });

    it("confirma o aceite desfeito mesmo quando a releitura não traz mais a linha", async () => {
      const desfazer = await abrirParAceito();
      registrarDecisao.mockResolvedValue({ ok: true, dados: null });
      carregarConciliacao.mockResolvedValue(soOComeco);

      await desfazer();
      expect(await screen.findByRole("button", { name: "Carregar mais linhas" })).toBeVisible();
      expect(screen.getByText("Aceite desfeito nas duas pontas.")).toBeVisible();
    });

    it("diz também o que ficou pela metade quando a releitura não traz mais a linha", async () => {
      const desfazer = await abrirParAceito();
      registrarDecisao.mockResolvedValueOnce({ ok: true, dados: null }).mockResolvedValueOnce(semResposta);
      carregarConciliacao.mockResolvedValue(soOComeco);

      await desfazer();
      expect(await screen.findByRole("button", { name: "Carregar mais linhas" })).toBeVisible();
      expect(await screen.findByText(/Não foi possível confirmar se o aceite foi desfeito/)).toBeVisible();
    });

    it("mostra a recusa do mês fechado na primeira ponta e só recarrega a tela", async () => {
      const desfazer = await abrirParAceito();
      const cargas = carregarConciliacao.mock.calls.length;
      const erro = "Este mês está fechado. Reabra o mês para mudar as decisões.";
      registrarDecisao.mockResolvedValueOnce({ ok: false, status: 409, erro });

      await desfazer();
      expect(await screen.findByText(erro)).toBeVisible();
      expect(screen.queryByText(/só em parte/)).toBeNull();
      expect(registrarDecisao).toHaveBeenCalledTimes(1);
      expect(carregarConciliacao).toHaveBeenCalledTimes(cargas + 1);
    });

    it("sem confirmação na primeira ponta, relê sem repetir nem tentar a segunda", async () => {
      const desfazer = await abrirParAceito();
      registrarDecisao.mockResolvedValueOnce(semResposta);
      relerERecarregar(parcial);

      await desfazer();
      expect(await screen.findByText(mensagemParcial)).toBeVisible();
      expect(registrarDecisao).toHaveBeenCalledTimes(1);
      expect(registrarDecisao).toHaveBeenCalledWith(BANCO, "lb-2", "valor_do_banco_desfeito");
    });
  });
});
