import { describe, it, expect, vi, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Execucao, Fechamento } from "@/lib/adaptadores";
import type { DadosDoFechamento, ParDoFechamento, Resultado } from "../conciliacoes/acoes";
import { SO_O_GESTOR_APROVA } from "@/lib/gestor";
import { ProvedorDaConta } from "../conta";
import FechamentosPage from "./page";
import * as resumo from "../dashboard/resumo";
import { MASCOTE_NOTA } from "@/lib/eventos";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { naEmpresa, perguntaAoSair } from "@/tests/aviso-ao-sair";
import { saltosDeTitulo } from "@/tests/titulos";
import type { LinkDoRelatorio } from "./links";

// quem fala com o backend é a action; aqui ela só devolve o que ele responderia
const carregarFechamentos = vi.fn<() => Promise<Resultado<DadosDoFechamento>>>();
const carregarFechamentosAnteriores = vi.fn<(alcance: number) => Promise<Resultado<Omit<DadosDoFechamento, "fechamentos">>>>();
const fecharMes = vi.fn<(competencia: string, ressalva?: string) => Promise<Resultado<Fechamento>>>();
const reabrirMes = vi.fn<(competencia: string) => Promise<Resultado<Fechamento>>>();
const aprovarPendentes = vi.fn<(competencia: string) => Promise<Resultado<{ processadas: number; ignoradas: number }>>>();
const rejeitarPendentes = vi.fn<(competencia: string, motivo?: string) => Promise<Resultado<{ processadas: number; ignoradas: number }>>>();
vi.mock("../conciliacoes/acoes", () => ({
  aprovarPendentes: (competencia: string) => aprovarPendentes(competencia),
  rejeitarPendentes: (competencia: string, motivo?: string) => rejeitarPendentes(competencia, motivo),
  carregarFechamentos: () => carregarFechamentos(),
  carregarFechamentosAnteriores: (alcance: number) => carregarFechamentosAnteriores(alcance),
  fecharMes: (competencia: string, ressalva?: string) => fecharMes(competencia, ressalva),
  reabrirMes: (competencia: string) => reabrirMes(competencia),
}));

// o cartão do link público lê a lista ao montar e pode aprender que o mês foi reaberto
const listarLinksDoRelatorio = vi.fn<() => Promise<Resultado<LinkDoRelatorio[]>>>();
const criarLinkDoRelatorio = vi.fn();
vi.mock("./links", () => ({
  listarLinksDoRelatorio: () => listarLinksDoRelatorio(),
  criarLinkDoRelatorio: (...args: unknown[]) => criarLinkDoRelatorio(...args),
  revogarLinkDoRelatorio: vi.fn(),
}));

const redirect = vi.fn();
vi.mock("next/navigation", () => ({
  // o redirect do Next interrompe a renderização lançando; o mock imita isso
  redirect: (destino: string) => {
    redirect(destino);
    throw new Error("NEXT_REDIRECT");
  },
  // o botão de exportar CSV do painel usa o router para mandar ao login; fechar e reabrir, para
  // ler a tela de novo
  useRouter: () => ({ push: vi.fn(), refresh }),
}));
const refresh = vi.fn();
// fechar e reabrir são do admin e do gestor (#168); o padrão é o admin
const gestor = vi.hoisted(() => ({ valor: true }));
vi.mock("../conta", async (original) => ({
  ...(await original<typeof import("../conta")>()),
  usePodeFechar: () => gestor.valor,
}));

/** Um fechamento como a action devolve. */
function fechamento(competencia: string, parcial: Partial<Fechamento> = {}): Fechamento {
  return {
    competencia,
    estado: "fechado",
    ressalva: null,
    fechadoPor: "Maria Financeiro",
    fechadoEm: "2026-10-06T15:20:00Z",
    reabertoPor: null,
    reabertoEm: null,
    ...parcial,
  };
}

const BANCO = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const SISTEMA = "7a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d";

function par(
  id: string,
  parcial: Partial<Execucao> = {},
  extra: Partial<Omit<ParDoFechamento, "execucao">> = {},
): ParDoFechamento {
  return {
    execucao: {
      id,
      extratoBancoId: BANCO,
      extratoSistemaId: SISTEMA,
      arquivoBanco: `sicredi-${id}.ofx`,
      arquivoSistema: `erp-${id}.csv`,
      executadaEm: "2026-09-24T17:02:11Z",
      lancamentos: 140,
      acerto: 100,
      divergencias: {},
      toleranciaDias: 1,
      atual: true,
      justificadas: 0,
      periodoInicio: "2026-09-01",
      ...parcial,
    },
    naoLidas: [],
    ...extra,
  };
}

const SETEMBRO_EM_ABERTO = par("set", {
  acerto: 70,
  divergencias: { divergente_valor: 7, sem_correspondencia: 35 },
});
const AGOSTO_PRONTO = par("ago", { executadaEm: "2026-09-02T10:00:00Z", periodoInicio: "2026-08-01" });

async function renderizar(
  pares: ParDoFechamento[] = [SETEMBRO_EM_ABERTO, AGOSTO_PRONTO],
  busca: Record<string, string> = {},
  fechamentos: Fechamento[] | null = [],
) {
  carregarFechamentos.mockResolvedValue({ ok: true, dados: { pares, fechamentos, corte: null } });
  return render(await FechamentosPage({ searchParams: Promise.resolve(busca) }));
}

async function renderizarInativa(
  pares: ParDoFechamento[] = [SETEMBRO_EM_ABERTO, AGOSTO_PRONTO],
  busca: Record<string, string> = {},
  fechamentos: Fechamento[] | null = [],
) {
  carregarFechamentos.mockResolvedValue({ ok: true, dados: { pares, fechamentos, corte: null } });
  const pagina = await FechamentosPage({ searchParams: Promise.resolve(busca) });
  return render(<ProvedorDaConta preferencias={null} contaInativa>{pagina}</ProvedorDaConta>);
}

function painel() {
  return screen.getByRole("region", { name: "Mês selecionado" });
}

function janelaDeReabrir() {
  return screen.getByRole("dialog", { name: "Reabrir agosto de 2026?" });
}

/** Abre a janela de reabrir agosto e espera ela conferir os links. */
async function pedirParaReabrir(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(painel()).getByRole("button", { name: "Reabrir agosto" }));
  await waitFor(() => expect(within(janelaDeReabrir()).getByRole("button", { name: "Reabrir agosto" })).toBeEnabled());
  return within(janelaDeReabrir());
}

const link = (id: string, parcial: Partial<LinkDoRelatorio> = {}): LinkDoRelatorio => ({
  id,
  prefixo: `lk_${id}`,
  criadoPor: "Maria Financeiro",
  criadoEm: "2026-10-06T16:00:00Z",
  expiraEm: "2026-11-05T16:00:00Z",
  ultimoAcessoEm: null,
  acessos: 0,
  ativo: true,
  ...parcial,
});

describe("FechamentosPage", () => {
  beforeEach(() => {
    carregarFechamentos.mockReset();
    listarLinksDoRelatorio.mockReset().mockResolvedValue({ ok: false, status: 404, erro: "" });
    criarLinkDoRelatorio.mockReset();
    redirect.mockReset();
    fecharMes.mockReset();
    reabrirMes.mockReset();
    aprovarPendentes.mockReset();
    rejeitarPendentes.mockReset();
    refresh.mockReset();
  });

  it("desliga as decisões de fechamento e mantém as leituras e navegação disponíveis na conta inativa", async () => {
    const pronto = await renderizarInativa([AGOSTO_PRONTO], { mes: "2026-08" });
    expect(within(painel()).getByRole("button", { name: "Fechar agosto" })).toBeDisabled();
    expect(within(painel()).getByText(/Conta inativa: você pode consultar e exportar/)).toBeInTheDocument();
    expect(within(painel()).getByRole("button", { name: "Exportar CSV" })).toBeEnabled();
    pronto.unmount();

    const aguardando = await renderizarInativa([
      par("set", { acerto: 98.6, divergencias: { divergente_valor: 2 }, justificadas: 0, aguardandoAprovacao: 2 }),
    ]);
    expect(within(painel()).queryByRole("button", { name: "Aprovar as 2 decisões" })).not.toBeInTheDocument();
    expect(within(painel()).getByText(/Conta inativa: você pode consultar e exportar/)).toBeInTheDocument();
    expect(within(painel()).getByRole("link", { name: "Revisar pendências" })).toBeInTheDocument();
    aguardando.unmount();

    const fechado = await renderizarInativa([AGOSTO_PRONTO], { mes: "2026-08" }, [fechamento("2026-08")]);
    expect(within(painel()).getByRole("button", { name: "Reabrir agosto" })).toBeDisabled();
    expect(within(painel()).getByRole("link", { name: "Começar setembro" })).toBeInTheDocument();
    expect(within(painel()).getByRole("link", { name: "Baixar PDF" })).toBeInTheDocument();
    fechado.unmount();
  });

  describe("carregar meses anteriores (#730)", () => {
    const JULHO = par("jul", { extratoBancoId: "banco-jul", executadaEm: "2026-08-02T10:00:00Z", periodoInicio: "2026-07-01" });
    const botao = (name = "Carregar meses anteriores") => screen.getByRole("button", { name });

    async function abrirCortada(pares: ParDoFechamento[], mesInteiro: string | null, mes = "2026-08") {
      carregarFechamentos.mockResolvedValue({
        ok: true,
        dados: { pares, fechamentos: [fechamento("2026-07")], corte: { mesInteiro, lidoAte: "2026-08-20T12:00:00Z" } },
      });
      return render(await FechamentosPage({ searchParams: Promise.resolve({ mes }) }));
    }

    beforeEach(() => {
      carregarFechamentosAnteriores.mockReset().mockResolvedValue({
        ok: true,
        dados: { pares: [SETEMBRO_EM_ABERTO, AGOSTO_PRONTO, JULHO], corte: null, naoLidasIndisponivel: false },
      });
    });

    it("traz os meses que faltavam com a situação deles, sem trocar o mês aberto no painel", async () => {
      const user = userEvent.setup();
      await abrirCortada([SETEMBRO_EM_ABERTO, AGOSTO_PRONTO], "2026-08");
      expect(screen.getByText("2 competências · desde agosto de 2026")).toBeInTheDocument();
      expect(screen.getByText("Os meses anteriores a agosto de 2026 ainda não foram carregados.")).toBeInTheDocument();
      expect(screen.queryByText(/Fale com o Ledgr/)).not.toBeInTheDocument();

      await user.click(botao());

      expect(await screen.findByText("Todos os meses foram carregados.")).toHaveFocus();
      // a abertura já leu as mil primeiras execuções: o clique lê até a segunda milhar
      expect(carregarFechamentosAnteriores).toHaveBeenCalledExactlyOnceWith(2);
      expect(screen.getByText("3 competências")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Todos (3)" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Fechados (1)" })).toBeInTheDocument();
      expect(within(painel()).getByRole("heading", { name: "Agosto de 2026" })).toBeInTheDocument();
    });

    it("se a carga falha, os meses continuam na tela e dá para tentar de novo", async () => {
      const user = userEvent.setup();
      await abrirCortada([SETEMBRO_EM_ABERTO, AGOSTO_PRONTO], "2026-08");
      carregarFechamentosAnteriores.mockResolvedValueOnce({ ok: false, status: 0, erro: SEM_SERVIDOR });
      await user.click(botao());

      expect(await screen.findByText("Não foi possível carregar os meses anteriores.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Todos (2)" })).toBeInTheDocument();
      await user.click(botao("Tentar de novo"));
      expect(await screen.findByText("Todos os meses foram carregados.")).toBeInTheDocument();
      expect(carregarFechamentosAnteriores.mock.calls).toEqual([[2], [2]]);
    });

    it("o mês pedido no endereço que ainda não veio abre no painel quando chega", async () => {
      const user = userEvent.setup();
      await abrirCortada([SETEMBRO_EM_ABERTO, AGOSTO_PRONTO], "2026-08", "2026-07");
      expect(within(painel()).getByRole("heading", { name: "Setembro de 2026" })).toBeInTheDocument();

      await user.click(botao());

      expect(await within(painel()).findByRole("heading", { name: "Julho de 2026" })).toBeInTheDocument();
    });

    it("com meses por carregar, o filtro vazio fala só dos carregados", async () => {
      const user = userEvent.setup();
      await abrirCortada([SETEMBRO_EM_ABERTO], "2026-09");
      await user.click(screen.getByRole("button", { name: "Fechados (0)" }));
      // julho está fechado, e ainda não veio
      expect(screen.queryByText("Nenhum mês fechado ainda.")).not.toBeInTheDocument();
      expect(screen.getByText("Nenhum mês em “Fechados” entre os carregados.")).toBeInTheDocument();
    });

    it("sem nenhum mês certo, não diz que não há mês: diz que falta carregar", async () => {
      await abrirCortada([], null);
      expect(screen.queryByText("Nenhum mês para fechar ainda.")).not.toBeInTheDocument();
      expect(screen.queryByText("Nenhum mês.")).not.toBeInTheDocument();
      expect(screen.getByText("Esta lista está incompleta: pode faltar o que foi conciliado até 20/08/2026.")).toBeInTheDocument();
      expect(botao()).toBeInTheDocument();
    });
  });

  it.each([true as const, undefined])("avisa e impede que o mês apareça pronto se faltou conferir os extratos (%s)", async (naoLidasIndisponivel) => {
    carregarFechamentos.mockResolvedValue({
      ok: true,
      dados: { pares: [AGOSTO_PRONTO], fechamentos: [], corte: null, naoLidasIndisponivel },
    });
    render(await FechamentosPage({ searchParams: Promise.resolve({}) }));

    const aviso = screen.queryByText("Não foi possível conferir as linhas não lidas dos extratos. Tente de novo antes de fechar o mês.");
    const leituraCompleta = within(painel()).queryByText("O Ledgr leu todas as linhas dos arquivos.");
    if (naoLidasIndisponivel) {
      expect(aviso).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Prontos para fechar (0)" })).toBeInTheDocument();
      expect(within(painel()).getByText("Fechamento · em aberto")).toBeInTheDocument();
      expect(leituraCompleta).not.toBeInTheDocument();
      // sem a conferência, "Com problema" diria que não há nenhum: a lista abre inteira
      expect(within(painel()).getByRole("link", { name: "Ver extratos" })).toHaveAttribute("href", "/extratos");
    } else {
      expect(aviso).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Prontos para fechar (1)" })).toBeInTheDocument();
      expect(leituraCompleta).toBeInTheDocument();
    }
  });

  it("shows one sheet per month, the most recent first and open in the panel", async () => {
    await renderizar();

    expect(screen.getByText("2 competências")).toBeInTheDocument();
    const setembro = screen.getByRole("button", { name: /Setembro de 2026/ });
    const agosto = screen.getByRole("button", { name: /Agosto de 2026/ });
    // o mais recente primeiro, e aberto
    expect(setembro.compareDocumentPosition(agosto) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(setembro).toHaveAttribute("aria-pressed", "true");
    expect(within(painel()).getByRole("heading", { name: "Setembro de 2026" })).toBeInTheDocument();
  });

  it("leva o foco ao título da competência escolhida pelo teclado no layout empilhado", async () => {
    // o layout empilhado é o de até 1000px: dito aqui, e não pela falta de matchMedia (o jsdom 31.3 passou a
    // responder como uma tela de 1024px, e o teste caía no layout lado a lado)
    vi.stubGlobal("matchMedia", (media: string) => ({
      matches: false, media, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    }));
    const user = userEvent.setup();
    await renderizar();

    screen.getByRole("button", { name: /Agosto de 2026/ }).focus();
    await user.keyboard("{Enter}");

    await waitFor(() => expect(within(painel()).getByRole("heading", { name: "Agosto de 2026" })).toHaveFocus());
    vi.unstubAllGlobals();
  });

  it("opens on the month named in the URL, where the line of rounds of a conciliação leads", async () => {
    await renderizar(undefined, { mes: "2026-08" });

    expect(screen.getByRole("button", { name: /Agosto de 2026/ })).toHaveAttribute("aria-pressed", "true");
    expect(within(painel()).getByRole("heading", { name: "Agosto de 2026" })).toBeInTheDocument();
  });

  it("falls back to the most recent month when the URL names one that has nothing", async () => {
    await renderizar(undefined, { mes: "2025-01" });

    expect(within(painel()).getByRole("heading", { name: "Setembro de 2026" })).toBeInTheDocument();
  });

  it("lists what still holds the month open and leads to the review", async () => {
    await renderizar();

    const aberto = painel();
    expect(within(aberto).getByText("Fechamento · em aberto")).toBeInTheDocument();
    expect(within(aberto).getByText("98 de 140 lançamentos conciliados")).toBeInTheDocument();
    const passos = within(aberto).getByRole("list", { name: "Para fechar o mês" });
    expect(within(passos).getByText(/Divergências decididas/)).toHaveTextContent("(pendente)");
    expect(within(passos).getByText("Valor diverge na mesma data")).toBeInTheDocument();
    expect(within(passos).getByText("Sem correspondência")).toBeInTheDocument();
    expect(within(passos).getByText(/Arquivos lidos por inteiro/)).toHaveTextContent("(feito)");

    const revisar = within(aberto).getByRole("link", { name: "Revisar pendências" });
    expect(revisar).toHaveAttribute("href", `/conciliacoes/${BANCO}?sistema=${SISTEMA}`);
    expect(within(aberto).queryByRole("link", { name: /Começar/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Setembro de 2026/ })).toHaveTextContent("42 pendências");
  });

  it("Revisar pendências skips a bank whose divergences are all justified", async () => {
    const outroBanco = "5c6d7e8f-9a0b-4c1d-8e2f-3a4b5c6d7e8f";
    const justificado = par("set-a", { lancamentos: 100, acerto: 97, divergencias: { divergente_valor: 3 }, justificadas: 3 });
    const comPendencia = par("set-b", {
      extratoBancoId: outroBanco,
      executadaEm: "2026-09-20T10:00:00Z",
      lancamentos: 100,
      acerto: 96,
      divergencias: { divergente_valor: 4 },
    });
    await renderizar([justificado, comPendencia]);

    expect(within(painel()).getByRole("link", { name: "Revisar pendências" })).toHaveAttribute(
      "href",
      `/conciliacoes/${outroBanco}?sistema=${SISTEMA}`,
    );
  });

  it("trocar de setembro para agosto não reformata o cartão de julho", async () => {
    const julho = par("jul", { periodoInicio: "2026-07-01", lancamentos: 987 });
    const formatar = vi.spyOn(resumo, "formatarInteiro");
    try {
      await renderizar([SETEMBRO_EM_ABERTO, AGOSTO_PRONTO, julho]);
      expect(formatar).toHaveBeenCalledWith(987);
      formatar.mockClear();
      fireEvent.click(screen.getByRole("button", { name: /Agosto de 2026/ }));
      expect(painel()).toHaveTextContent("Fechar agosto");
      expect(formatar).not.toHaveBeenCalledWith(987);
    } finally {
      formatar.mockRestore();
    }
  });

  it("opens another month when its sheet is picked, and offers to close it when it is ready", async () => {
    const user = userEvent.setup();
    await renderizar();

    await user.click(screen.getByRole("button", { name: /Agosto de 2026/ }));

    const pronto = painel();
    expect(within(pronto).getByText("Fechamento · pronto para fechar")).toBeInTheDocument();
    expect(within(pronto).getByText("Nenhuma divergência espera decisão.")).toBeInTheDocument();
    expect(within(pronto).getByRole("button", { name: "Fechar agosto" })).toBeInTheDocument();
    // pronto para fechar é um joinha; o cadeado fica para depois de fechado
    expect(pronto.querySelector("img")?.getAttribute("src")).toContain("mao-joinha");
    // o próximo mês começa depois de fechar este
    expect(within(pronto).queryByRole("link", { name: /Começar/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Agosto de 2026/ })).toHaveTextContent("Pronto para fechar");
  });

  describe("closing the month", () => {
    it("closes a ready month and reads the screen again", async () => {
      const user = userEvent.setup();
      fecharMes.mockResolvedValue({ ok: true, dados: fechamento("2026-08") });
      await renderizar(undefined, { mes: "2026-08" });

      await user.click(within(painel()).getByRole("button", { name: "Fechar agosto" }));

      expect(fecharMes).toHaveBeenCalledWith("2026-08", undefined);
      expect(refresh).toHaveBeenCalled();
    });

    it("shows a closed month as closed, by whom, and offers the next month and reopening", async () => {
      await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);

      expect(screen.getByRole("button", { name: /Agosto de 2026/ })).toHaveTextContent("Fechado");
      const fechado = painel();
      expect(within(fechado).getByText("Fechamento · fechado")).toBeInTheDocument();
      expect(within(fechado).getByText("Fechado em 06/10/2026 12:20 por Maria Financeiro.")).toBeInTheDocument();
      expect(fechado.querySelector("img")?.getAttribute("src")).toContain("mascote-cadeado");
      expect(within(fechado).getByRole("link", { name: "Começar setembro" })).toHaveAttribute("href", "/conciliacoes/nova");
      expect(within(fechado).getByRole("button", { name: "Reabrir agosto" })).toBeInTheDocument();
      expect(within(fechado).queryByRole("button", { name: "Fechar agosto" })).not.toBeInTheDocument();
    });

    it("o analista não monta o link público de um mês fechado", async () => {
      gestor.valor = false;
      try {
        await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);
        expect(within(painel()).getByText("Fechamento · fechado")).toBeInTheDocument();
        expect(listarLinksDoRelatorio).not.toHaveBeenCalled();
      } finally {
        gestor.valor = true;
      }
    });

    it("o admin monta o link público de um mês fechado", async () => {
      await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);
      await waitFor(() => expect(listarLinksDoRelatorio).toHaveBeenCalled());
    });

    it("o texto do link de mês reaberto continua no painel depois da releitura", async () => {
      listarLinksDoRelatorio.mockResolvedValue({ ok: true, dados: [] });
      const erro = "Não há fechamento ativo nesta competência.";
      criarLinkDoRelatorio.mockResolvedValue({ ok: false, status: 404, erro, motivo: "mes-reaberto" });
      const user = userEvent.setup();
      const tela = await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);

      await user.click(await screen.findByRole("button", { name: "Gerar link" }));
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(within(painel()).getByRole("alert")).toHaveTextContent(erro);
      carregarFechamentos.mockResolvedValue({
        ok: true,
        dados: {
          corte: null,
          pares: [SETEMBRO_EM_ABERTO, AGOSTO_PRONTO],
          fechamentos: [fechamento("2026-08", { estado: "reaberto", reabertoPor: "Ana", reabertoEm: "2026-10-07T10:00:00Z" })],
        },
      });
      tela.rerender(await FechamentosPage({ searchParams: Promise.resolve({ mes: "2026-08" }) }));

      expect(within(painel()).getByText("Fechamento · pronto para fechar")).toBeInTheDocument();
      expect(within(painel()).getByRole("alert")).toHaveTextContent(erro);
      expect(screen.queryByRole("button", { name: "Gerar link" })).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /Setembro de 2026/ }));
      expect(within(painel()).queryByText(erro)).not.toBeInTheDocument();

      // fechado de novo, o aviso daquele intervalo sai
      carregarFechamentos.mockResolvedValue({
        ok: true,
        dados: { pares: [SETEMBRO_EM_ABERTO, AGOSTO_PRONTO], fechamentos: [fechamento("2026-08")], corte: null },
      });
      tela.rerender(await FechamentosPage({ searchParams: Promise.resolve({ mes: "2026-08" }) }));
      await user.click(screen.getByRole("button", { name: /Agosto de 2026/ }));
      expect(screen.queryByText(erro)).not.toBeInTheDocument();
    });

    it("only the manager closes and reopens: the others see who can, and keep the way to review", async () => {
      gestor.valor = false;
      try {
        await renderizar(undefined, { mes: "2026-08" });
        expect(within(painel()).queryByRole("button", { name: "Fechar agosto" })).not.toBeInTheDocument();
        expect(within(painel()).getByText("Só o admin ou o gestor do escritório fecham e reabrem o mês.")).toBeInTheDocument();

        cleanup();
        await renderizar();
        expect(within(painel()).getByRole("link", { name: "Revisar pendências" })).toBeInTheDocument();
        expect(within(painel()).queryByRole("button", { name: "Fechar mesmo assim" })).not.toBeInTheDocument();

        cleanup();
        await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);
        expect(within(painel()).queryByRole("button", { name: "Reabrir agosto" })).not.toBeInTheDocument();
        expect(within(painel()).getByRole("link", { name: "Começar setembro" })).toBeInTheDocument();
      } finally {
        gestor.valor = true;
      }
    });

    describe("a confirmação de reabrir", () => {
      it("só reabre no botão da janela, que diz o que fica e o que sai", async () => {
        const user = userEvent.setup();
        reabrirMes.mockResolvedValue({ ok: true, dados: fechamento("2026-08", { estado: "reaberto" }) });
        await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08", { ressalva: "Pendência com o banco." })]);

        const janela = await pedirParaReabrir(user);
        expect(reabrirMes).not.toHaveBeenCalled();
        expect(janela.getByText(/06\/10\/2026 12:20, por Maria Financeiro/)).toHaveTextContent(/continua no painel com a ressalva, mas o PDF do relatório só volta/);
        // um Enter distraído não reabre
        expect(janela.getByRole("button", { name: "Cancelar" })).toHaveFocus();

        await user.click(janela.getByRole("button", { name: "Reabrir agosto" }));

        expect(reabrirMes).toHaveBeenCalledExactlyOnceWith("2026-08");
        expect(refresh).toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });

      it("sem ressalva, não fala dela; cancelar deixa o mês fechado", async () => {
        const user = userEvent.setup();
        await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);

        const janela = await pedirParaReabrir(user);
        expect(janela.queryByText(/ressalva/)).not.toBeInTheDocument();
        await user.click(janela.getByRole("button", { name: "Cancelar" }));

        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
        expect(reabrirMes).not.toHaveBeenCalled();
        expect(within(painel()).getByRole("button", { name: "Reabrir agosto" })).toHaveFocus();
      });

      it.each([
        ["um link no ar", [link("a"), link("b", { ativo: false })], /^Há 1 link para o cliente no ar\. Ele deixa de funcionar agora, e fechar de novo não o traz de volta/],
        ["vários links no ar", [link("a"), link("b"), link("c")], /^Há 3 links para o cliente no ar\. Eles deixam de funcionar agora, e fechar de novo não os traz de volta/],
      ])("avisa quando há %s", async (_, links, texto) => {
        const user = userEvent.setup();
        listarLinksDoRelatorio.mockResolvedValue({ ok: true, dados: links });
        await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);

        const janela = await pedirParaReabrir(user);
        expect(janela.getByRole("status")).toHaveTextContent(texto);
      });

      it("confere os links na hora, e não pelo que a tela já tinha", async () => {
        const user = userEvent.setup();
        listarLinksDoRelatorio.mockResolvedValue({ ok: true, dados: [] });
        await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);
        await screen.findByRole("button", { name: "Gerar link" });
        // outra pessoa criou um link com esta tela aberta
        listarLinksDoRelatorio.mockResolvedValue({ ok: true, dados: [link("a")] });

        const janela = await pedirParaReabrir(user);
        expect(janela.getByRole("status")).toHaveTextContent("Há 1 link para o cliente no ar.");
      });

      it("sem link no ar, ou sem a rota no backend, não fala de link", async () => {
        const user = userEvent.setup();
        for (const resposta of [{ ok: true as const, dados: [link("a", { ativo: false })] }, { ok: false as const, status: 404, erro: "" }]) {
          listarLinksDoRelatorio.mockResolvedValue(resposta);
          await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);
          const janela = await pedirParaReabrir(user);
          expect(janela.queryByText(/link/)).not.toBeInTheDocument();
          cleanup();
        }
      });

      it("sem conseguir conferir os links, diz isso em vez de calar", async () => {
        const user = userEvent.setup();
        await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);
        listarLinksDoRelatorio.mockRejectedValue(new Error("Failed to fetch"));

        const janela = await pedirParaReabrir(user);
        expect(janela.getByRole("status")).toHaveTextContent("Não deu para conferir se há link para o cliente no ar. Se houver, ele deixa de funcionar");
      });

      it("enquanto confere os links, ainda não deixa reabrir", async () => {
        const user = userEvent.setup();
        await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);
        listarLinksDoRelatorio.mockReturnValue(new Promise(() => {}));

        await user.click(within(painel()).getByRole("button", { name: "Reabrir agosto" }));
        const janela = within(janelaDeReabrir());
        expect(janela.getByRole("status")).toHaveTextContent("Conferindo se há link para o cliente no ar…");
        expect(janela.getByRole("button", { name: "Reabrir agosto" })).toBeDisabled();
      });

      it("se não reabriu, o motivo fica na janela e dá para tentar de novo", async () => {
        const user = userEvent.setup();
        reabrirMes.mockResolvedValueOnce({ ok: false, status: 503, erro: "Fora do ar." });
        reabrirMes.mockResolvedValueOnce({ ok: true, dados: fechamento("2026-08", { estado: "reaberto" }) });
        await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);

        const janela = await pedirParaReabrir(user);
        await user.click(janela.getByRole("button", { name: "Reabrir agosto" }));
        expect(janela.getByRole("alert")).toHaveTextContent("Fora do ar.");
        expect(screen.getAllByRole("alert")).toHaveLength(1);
        await user.click(janela.getByRole("button", { name: "Reabrir agosto" }));

        expect(reabrirMes).toHaveBeenCalledTimes(2);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      });
    });

    it("o mascote comemora só quando o mês fecha: nem na recusa, nem ao reabrir", async () => {
      const nota = vi.fn();
      const anotar = (evento: Event) => nota((evento as CustomEvent).detail);
      window.addEventListener(MASCOTE_NOTA, anotar);
      try {
        const user = userEvent.setup();
        reabrirMes.mockResolvedValue({ ok: true, dados: fechamento("2026-08", { estado: "reaberto" }) });
        await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);
        await user.click((await pedirParaReabrir(user)).getByRole("button", { name: "Reabrir agosto" }));
        expect(reabrirMes).toHaveBeenCalled();
        cleanup();
        fecharMes.mockResolvedValueOnce({ ok: false, status: 503, erro: "Fora do ar." });
        fecharMes.mockResolvedValueOnce({ ok: true, dados: fechamento("2026-08") });
        await renderizar(undefined, { mes: "2026-08" });
        await user.click(within(painel()).getByRole("button", { name: "Fechar agosto" }));
        expect(nota).not.toHaveBeenCalled();
        await user.click(within(painel()).getByRole("button", { name: "Fechar agosto" }));
        expect(nota.mock.calls).toEqual([["mes-fechado"]]);
      } finally {
        window.removeEventListener(MASCOTE_NOTA, anotar);
      }
    });

    it("404 do Reabrir relê a tela", async () => {
      const user = userEvent.setup();
      reabrirMes.mockResolvedValue({ ok: false, status: 404, erro: "Não há fechamento ativo nesta competência." });
      await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);

      await user.click((await pedirParaReabrir(user)).getByRole("button", { name: "Reabrir agosto" }));

      // alguém já reabriu: a janela não tem mais o que confirmar, e o motivo fica no painel
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(within(painel()).getByRole("alert")).toHaveTextContent("Não há fechamento ativo nesta competência.");
    });

    it("asks for a ressalva when the backend says what still holds the month, and closes with it", async () => {
      const user = userEvent.setup();
      const falta = "Há 42 divergências sem justificativa nesta competência. Justifique, corrija ou feche com ressalva.";
      fecharMes.mockResolvedValueOnce({ ok: false, status: 409, erro: falta });
      fecharMes.mockResolvedValueOnce({ ok: true, dados: fechamento("2026-09", { ressalva: "Em análise com o banco." }) });
      await renderizar();

      const aberto = painel();
      // com pendência, o caminho principal continua sendo revisar
      expect(within(aberto).getByRole("link", { name: "Revisar pendências" })).toBeInTheDocument();
      await user.click(within(aberto).getByRole("button", { name: "Fechar mesmo assim" }));

      expect(fecharMes).toHaveBeenCalledWith("2026-09", undefined);
      expect(within(aberto).getByRole("alert")).toHaveTextContent(falta);
      await user.type(within(aberto).getByLabelText("Ressalva"), "Em análise com o banco.");
      await user.click(within(aberto).getByRole("button", { name: "Fechar com ressalva" }));

      expect(fecharMes).toHaveBeenLastCalledWith("2026-09", "Em análise com o banco.");
      expect(refresh).toHaveBeenCalled();
    });

    describe("a ressalva pela metade", () => {
      const irPara = (user: ReturnType<typeof userEvent.setup>, mes: string) =>
        user.click(screen.getByRole("button", { name: new RegExp(`${mes} de 2026`) }));
      const pendente = (id: string, inicio: string) =>
        par(id, { acerto: 70, divergencias: { divergente_valor: 7 }, periodoInicio: inicio });

      async function abrirRessalva(user: ReturnType<typeof userEvent.setup>) {
        await user.click(within(painel()).getByRole("button", { name: "Fechar mesmo assim" }));
        return within(painel()).getByLabelText("Ressalva");
      }

      beforeEach(async () => {
        fecharMes.mockResolvedValue({ ok: false, status: 409, erro: "Há 7 divergências sem justificativa nesta competência." });
        await renderizar([pendente("set", "2026-09-01"), pendente("ago", "2026-08-01")]);
      });

      it("continua no campo de cada mês depois de olhar outro", async () => {
        const user = userEvent.setup();
        await user.type(await abrirRessalva(user), "Setembro em análise");
        await irPara(user, "Agosto");
        expect(within(painel()).queryByLabelText("Ressalva")).not.toBeInTheDocument();
        await user.type(await abrirRessalva(user), "Agosto combinado");

        await irPara(user, "Setembro");
        expect(within(painel()).getByLabelText("Ressalva")).toHaveValue("Setembro em análise");
        await irPara(user, "Agosto");
        expect(within(painel()).getByLabelText("Ressalva")).toHaveValue("Agosto combinado");
      });

      it("Cancelar descarta o texto, que não volta com o mês", async () => {
        const user = userEvent.setup();
        await user.type(await abrirRessalva(user), "Desisti");
        await user.click(within(painel()).getByRole("button", { name: "Cancelar" }));
        await irPara(user, "Agosto");
        await irPara(user, "Setembro");
        expect(within(painel()).queryByLabelText("Ressalva")).not.toBeInTheDocument();
        expect(await abrirRessalva(user)).toHaveValue("");
      });

      it("depois de fechar com ela, o texto sai", async () => {
        const user = userEvent.setup();
        await user.type(await abrirRessalva(user), "Setembro em análise");
        fecharMes.mockResolvedValueOnce({ ok: true, dados: fechamento("2026-09") });
        await user.click(within(painel()).getByRole("button", { name: "Fechar com ressalva" }));
        await irPara(user, "Agosto");
        await irPara(user, "Setembro");
        expect(within(painel()).queryByLabelText("Ressalva")).not.toBeInTheDocument();
      });
    });

    describe("o aviso do navegador ao fechar a aba com uma ressalva pela metade", () => {
      const tela = async (fechamentos: Fechamento[] = []) => {
        carregarFechamentos.mockResolvedValue({ ok: true, dados: { pares: [SETEMBRO_EM_ABERTO, AGOSTO_PRONTO], fechamentos, corte: null } });
        return naEmpresa(await FechamentosPage({ searchParams: Promise.resolve({}) }));
      };
      async function escrever(user: ReturnType<typeof userEvent.setup>) {
        await user.click(within(painel()).getByRole("button", { name: "Fechar mesmo assim" }));
        expect(perguntaAoSair()).toBe(false);
        await user.type(within(painel()).getByLabelText("Ressalva"), "Setembro em análise");
        expect(perguntaAoSair()).toBe(true);
      }

      beforeEach(() => {
        fecharMes.mockResolvedValue({ ok: false, status: 409, erro: "Há 42 divergências sem justificativa nesta competência." });
      });

      it("pergunta também com outro mês aberto na tela, até cancelar", async () => {
        const user = userEvent.setup();
        render(await tela());
        await escrever(user);
        await user.click(screen.getByRole("button", { name: /Agosto de 2026/ }));
        expect(perguntaAoSair()).toBe(true);
        await user.click(screen.getByRole("button", { name: /Setembro de 2026/ }));
        await user.click(within(painel()).getByRole("button", { name: "Cancelar" }));
        expect(perguntaAoSair()).toBe(false);
      });

      it("com o mês fechado por outra pessoa, o texto não serve mais e não pergunta", async () => {
        const user = userEvent.setup();
        const { rerender } = render(await tela());
        await escrever(user);
        rerender(await tela([fechamento("2026-09")]));
        expect(perguntaAoSair()).toBe(false);
      });
    });

    it("does not send an empty ressalva", async () => {
      const user = userEvent.setup();
      fecharMes.mockResolvedValue({ ok: false, status: 409, erro: "Há 42 divergências sem justificativa nesta competência." });
      await renderizar();

      await user.click(within(painel()).getByRole("button", { name: "Fechar mesmo assim" }));

      expect(within(painel()).getByRole("button", { name: "Fechar com ressalva" })).toBeDisabled();
    });

    it("409 com justificativa aguardando mantém o texto após reler a contagem e não abre a ressalva", async () => {
      const user = userEvent.setup();
      // o texto do backend (_aguardando_aprovacao em api/fechamentos.py), com a tela ainda contando zero
      fecharMes.mockResolvedValue({
        ok: false,
        status: 409,
        erro: "Há 2 justificativas aguardando aprovação nesta competência. Aprove ou rejeite antes de fechar.",
      });
      carregarFechamentos.mockResolvedValue({ ok: true, dados: { pares: [SETEMBRO_EM_ABERTO], fechamentos: [], corte: null } });
      const renderizado = render(await FechamentosPage({ searchParams: Promise.resolve({}) }));

      await user.click(within(painel()).getByRole("button", { name: "Fechar mesmo assim" }));
      // a contagem da tela está vencida (outra aba justificou), mas o texto do 409 já diz: nem por um instante
      expect(within(painel()).queryByLabelText("Ressalva")).not.toBeInTheDocument();

      const aguardando = par("set", { acerto: 98.6, divergencias: { divergente_valor: 2 }, justificadas: 0, aguardandoAprovacao: 2 });
      carregarFechamentos.mockResolvedValue({ ok: true, dados: { pares: [aguardando, AGOSTO_PRONTO], fechamentos: [], corte: null } });
      renderizado.rerender(await FechamentosPage({ searchParams: Promise.resolve({}) }));

      expect(within(painel()).queryByLabelText("Ressalva")).not.toBeInTheDocument();
      expect(within(painel()).queryByRole("button", { name: "Fechar mesmo assim" })).not.toBeInTheDocument();
      expect(within(painel()).getByRole("alert")).toHaveTextContent("Há 2 justificativas aguardando aprovação nesta competência.");

      // aprovadas as duas, a contagem volta a zero e o 409 que falava delas sai
      carregarFechamentos.mockResolvedValue({ ok: true, dados: { pares: [SETEMBRO_EM_ABERTO, AGOSTO_PRONTO], fechamentos: [], corte: null } });
      renderizado.rerender(await FechamentosPage({ searchParams: Promise.resolve({}) }));
      expect(within(painel()).queryByRole("alert")).not.toBeInTheDocument();
      expect(within(painel()).getByRole("button", { name: "Fechar mesmo assim" })).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: /Agosto de 2026/ }));
      expect(within(painel()).queryByRole("alert")).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /Setembro de 2026/ }));
      expect(within(painel()).queryByRole("alert")).not.toBeInTheDocument();
    });

    it("shows the ressalva of a month closed with one", async () => {
      await renderizar(undefined, {}, [fechamento("2026-09", { ressalva: "Diferença de R$ 25,50 em análise com o banco." })]);

      expect(screen.getByRole("button", { name: /Setembro de 2026/ })).toHaveTextContent("Fechado com ressalva");
      expect(within(painel()).getByText("Diferença de R$ 25,50 em análise com o banco.")).toBeInTheDocument();
    });

    it("says when a month was reopened, and lets it be closed again", async () => {
      await renderizar(undefined, { mes: "2026-08" }, [
        fechamento("2026-08", { estado: "reaberto", reabertoPor: "Ana", reabertoEm: "2026-10-07T10:00:00Z" }),
      ]);

      const reaberto = painel();
      expect(within(reaberto).getByText("Reaberto em 07/10/2026 07:00 por Ana.")).toBeInTheDocument();
      expect(within(reaberto).getByRole("button", { name: "Fechar agosto" })).toBeInTheDocument();
    });

    it("fechado, reaberto e fechado de novo: o painel conta os três, e não só o último", async () => {
      await renderizar(undefined, { mes: "2026-08" }, [
        fechamento("2026-08", { fechadoPor: "Bruno", fechadoEm: "2026-10-08T15:20:00Z" }),
        fechamento("2026-08", { estado: "reaberto", ressalva: "Falta o extrato do dia 31.", reabertoPor: "Ana", reabertoEm: "2026-10-07T10:00:00Z" }),
      ]);

      const historia = within(painel()).getByRole("list", { name: "Fechamentos e reaberturas" });
      expect(within(historia).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
        "Fechado em 08/10/2026 12:20 por Bruno.",
        "Reaberto em 07/10/2026 07:00 por Ana.",
        "Fechado em 06/10/2026 12:20 por Maria Financeiro.RessalvaFalta o extrato do dia 31.",
      ]);
      expect(within(painel()).getByText("Fechamento · fechado")).toBeInTheDocument();
    });

    it("filters the closed months", async () => {
      const user = userEvent.setup();
      await renderizar(undefined, {}, [fechamento("2026-08")]);

      // fechado, agosto não está mais "pronto para fechar"
      expect(screen.getByRole("button", { name: "Prontos para fechar (0)" })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Fechados (1)" }));

      expect(screen.queryByRole("button", { name: /Setembro de 2026/ })).not.toBeInTheDocument();
      expect(within(painel()).getByRole("heading", { name: "Agosto de 2026" })).toBeInTheDocument();
    });

    it("offers no closing when the closures could not be read, and the ready month leads to the next", async () => {
      await renderizar(undefined, { mes: "2026-08" }, null);

      const pronto = painel();
      expect(within(pronto).queryByRole("button", { name: /Fechar/ })).not.toBeInTheDocument();
      expect(within(pronto).getByRole("link", { name: "Começar setembro" })).toBeInTheDocument();
    });

    it("drops the filter picked before when the closures stop loading", async () => {
      const user = userEvent.setup();
      const { rerender } = await renderizar(undefined, {}, [fechamento("2026-08")]);
      await user.click(screen.getByRole("button", { name: "Fechados (1)" }));

      carregarFechamentos.mockResolvedValue({ ok: true, dados: { pares: [SETEMBRO_EM_ABERTO, AGOSTO_PRONTO], fechamentos: null, corte: null } });
      rerender(await FechamentosPage({ searchParams: Promise.resolve({}) }));

      expect(screen.queryByText("Nenhum mês fechado ainda.")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Setembro de 2026/ })).toBeInTheDocument();
      expect(within(painel()).getByText(/Não deu para saber se o mês está fechado/)).toBeInTheDocument();
    });

    it("never calls a month ready or open when the closures could not be read", async () => {
      await renderizar(undefined, { mes: "2026-08" }, null);

      expect(screen.getByRole("status")).toHaveTextContent("Não deu para saber quais meses estão fechados.");
      expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
      expect(screen.queryByText("Pronto para fechar")).not.toBeInTheDocument();
      expect(screen.getAllByText("Situação do mês indisponível").length).toBeGreaterThan(0);
      expect(within(painel()).getByText("Fechamento · situação do mês indisponível")).toBeInTheDocument();
      expect(screen.queryByRole("group", { name: "Filtrar meses" })).not.toBeInTheDocument();
    });
  });

  describe("justified divergences", () => {
    it("o valor do banco aceito conta como decidido: pronto, e a lista desconta as linhas (backend #217)", async () => {
      await renderizar([
        par("set", { acerto: 98.6, divergencias: { divergente_valor: 2 }, justificadas: 0, valoresAceitos: 2, valoresAceitosPares: 1 }),
      ]);

      expect(screen.getByRole("button", { name: /Setembro de 2026/ })).toHaveTextContent("Pronto para fechar");
      const passos = within(painel()).getByRole("list", { name: "Para fechar o mês" });
      expect(within(passos).getByText(/Divergências decididas/)).toHaveTextContent("(feito)");
    });

    it("com mais uma divergência sem decisão, o selo conta só ela e a lista mostra o aceito descontado", async () => {
      await renderizar([
        par("set", { acerto: 98.6, divergencias: { divergente_valor: 3 }, justificadas: 0, valoresAceitos: 2, valoresAceitosPares: 1 }),
      ]);

      expect(screen.getByRole("button", { name: /Setembro de 2026/ })).toHaveTextContent("1 pendência");
      const passos = within(painel()).getByRole("list", { name: "Para fechar o mês" });
      const aceitas = within(passos).getByText("Valor do banco aceito").closest("li") as HTMLElement;
      expect(aceitas).toHaveTextContent("−2");
    });

    it("calls a month ready when every divergence is justified, and says how many", async () => {
      await renderizar([par("set", { acerto: 98.6, divergencias: { divergente_valor: 2 }, justificadas: 2 })]);

      expect(screen.getByRole("button", { name: /Setembro de 2026/ })).toHaveTextContent("Pronto para fechar");
      const pronto = painel();
      expect(within(pronto).getByText("Fechamento · pronto para fechar")).toBeInTheDocument();
      const passos = within(pronto).getByRole("list", { name: "Para fechar o mês" });
      expect(within(passos).getByText(/Divergências decididas/)).toHaveTextContent("(feito)");
      expect(within(passos).getByText("2 divergências justificadas")).toBeInTheDocument();
      expect(within(pronto).getByRole("button", { name: "Fechar setembro" })).toBeInTheDocument();
    });

    it("keeps the month open while one of two divergences has no justification", async () => {
      await renderizar([par("set", { acerto: 98.6, divergencias: { divergente_valor: 2 }, justificadas: 1 })]);

      expect(screen.getByRole("button", { name: /Setembro de 2026/ })).toHaveTextContent("1 pendência");
      const aberto = painel();
      expect(within(aberto).getByText("Fechamento · em aberto")).toBeInTheDocument();
      const passos = within(aberto).getByRole("list", { name: "Para fechar o mês" });
      expect(within(passos).getByText(/Divergências decididas/)).toHaveTextContent("(pendente)");
      expect(within(passos).getByText("1 divergência justificada")).toBeInTheDocument();
      expect(within(aberto).getByRole("link", { name: "Revisar pendências" })).toBeInTheDocument();
      // F-01 (#386): a lista do passo desconta as justificadas e soma o mesmo número do selo
      const ja = within(passos).getByText("Já justificadas").closest("li")!;
      expect(ja).toHaveTextContent("−1");
    });
  });

  describe("justificativas aguardando aprovação (backend #132)", () => {
    // 2 divergências, as duas justificadas, mas esperando o admin ou o gestor aprovar
    const AGUARDANDO = () =>
      par("set", { acerto: 98.6, divergencias: { divergente_valor: 2 }, justificadas: 0, aguardandoAprovacao: 2 });

    it("diz no selo do mês e num passo próprio que só falta aprovar, e o mês não está pronto", async () => {
      await renderizar([AGUARDANDO()]);

      expect(screen.getByRole("button", { name: /Setembro de 2026/ })).toHaveTextContent("Aguardando aprovação");
      const passos = within(painel()).getByRole("list", { name: "Para fechar o mês" });
      expect(within(passos).getByText("2 decisões aguardando aprovação")).toBeInTheDocument();
      expect(within(painel()).getByText("Fechamento · em aberto")).toBeInTheDocument();
    });

    it("o admin e o gestor aprovam as do mês de uma vez, e a tela é lida de novo", async () => {
      aprovarPendentes.mockResolvedValue({ ok: true, dados: { processadas: 2, ignoradas: 0 } });
      const user = userEvent.setup();
      await renderizar([AGUARDANDO()]);

      await user.click(within(painel()).getByRole("button", { name: "Aprovar as 2 decisões" }));

      expect(aprovarPendentes).toHaveBeenCalledWith("2026-09");
      expect(refresh).toHaveBeenCalled();
    });

    it("rejeita as do mês de uma vez com o motivo, e a tela é lida de novo", async () => {
      rejeitarPendentes.mockResolvedValue({ ok: true, dados: { processadas: 2, ignoradas: 0 } });
      const user = userEvent.setup();
      await renderizar([AGUARDANDO()]);

      await user.click(within(painel()).getByRole("button", { name: "Rejeitar…" }));
      await user.type(within(painel()).getByLabelText("Motivo da rejeição (opcional)"), "  Faltam os comprovantes. ");
      await user.click(within(painel()).getByRole("button", { name: "Rejeitar as 2 decisões" }));

      expect(rejeitarPendentes).toHaveBeenCalledWith("2026-09", "Faltam os comprovantes.");
      expect(aprovarPendentes).not.toHaveBeenCalled();
      expect(refresh).toHaveBeenCalled();
    });

    it("rejeitar sem motivo manda nenhum, e Voltar desiste sem chamar o backend", async () => {
      rejeitarPendentes.mockResolvedValue({ ok: true, dados: { processadas: 2, ignoradas: 0 } });
      const user = userEvent.setup();
      await renderizar([AGUARDANDO()]);

      await user.click(within(painel()).getByRole("button", { name: "Rejeitar…" }));
      await user.click(within(painel()).getByRole("button", { name: "Voltar" }));
      expect(within(painel()).getByRole("button", { name: "Aprovar as 2 decisões" })).toBeInTheDocument();
      expect(rejeitarPendentes).not.toHaveBeenCalled();

      await user.click(within(painel()).getByRole("button", { name: "Rejeitar…" }));
      await user.click(within(painel()).getByRole("button", { name: "Rejeitar as 2 decisões" }));
      expect(rejeitarPendentes).toHaveBeenCalledWith("2026-09", undefined);
    });

    it("com uma só, o botão fala no singular", async () => {
      await renderizar([par("set", { divergencias: { divergente_valor: 1 }, aguardandoAprovacao: 1 })]);

      expect(within(painel()).getByRole("button", { name: "Aprovar a decisão" })).toBeInTheDocument();
    });

    it("mostra o motivo de a aprovação não ter gravado", async () => {
      aprovarPendentes.mockResolvedValue({ ok: false, status: 409, erro: "O mês 2026-09 está fechado." });
      const user = userEvent.setup();
      await renderizar([AGUARDANDO()]);

      await user.click(within(painel()).getByRole("button", { name: "Aprovar as 2 decisões" }));

      expect(await within(painel()).findByRole("alert")).toHaveTextContent("O mês 2026-09 está fechado.");
      expect(refresh).toHaveBeenCalledTimes(1);
    });

    it("a ressalva não libera o mês: sem Fechar mesmo assim enquanto houver justificativa esperando", async () => {
      await renderizar([AGUARDANDO()]);

      expect(within(painel()).queryByRole("button", { name: "Fechar mesmo assim" })).not.toBeInTheDocument();
      expect(within(painel()).getByRole("link", { name: "Revisar pendências" })).toBeInTheDocument();
    });

    it("o analista vê quem pode aprovar, sem o botão", async () => {
      gestor.valor = false;
      try {
        await renderizar([AGUARDANDO()]);

        expect(within(painel()).queryByRole("button", { name: /Aprovar/ })).not.toBeInTheDocument();
        expect(within(painel()).getAllByText(SO_O_GESTOR_APROVA).length).toBeGreaterThan(0);
      } finally {
        gestor.valor = true;
      }
    });

    it("sem nada aguardando, o passo nem aparece", async () => {
      await renderizar([par("set", { acerto: 98.6, divergencias: { divergente_valor: 2 }, justificadas: 2 })]);

      expect(within(painel()).queryByText(/aguardando aprovação/)).not.toBeInTheDocument();
    });
  });

  it("mostra o saldo final do extrato do banco de cada conciliação do mês (#118)", async () => {
    await renderizar([
      par("set", {}, { saldo: { inicial: null, final: 48210.37, data: "2026-09-30" } }),
      par("set-2", { id: "set-2", extratoBancoId: "9a8b7c6d-1e3f-4a5b-8c6d-9e0f1a2b3c4d" }, { saldo: null }),
      par("set-3", { id: "set-3", extratoBancoId: "1a2b3c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d" }),
    ]);
    const regiao = within(painel());
    expect(regiao.getByText((texto) => texto.replace(/ /g, " ") === "Saldo final de R$ 48.210,37 em 30/09/2026")).toBeInTheDocument();
    expect(regiao.getByText("Saldo não informado no arquivo")).toBeInTheDocument();
    // sem os campos no backend, a conciliação aparece sem linha de saldo
    expect(regiao.getAllByText(/Saldo/)).toHaveLength(2);
  });

  it("diz que há mais no card com o \"Mais abaixo\", que some no fim da rolagem e não fica focado no clique", async () => {
    const user = userEvent.setup();
    await renderizar();
    const caixa = painel().querySelector<HTMLElement>(".fech-rolagem")!;
    const mais = painel().querySelector<HTMLButtonElement>(".comp-mais")!;
    Object.defineProperty(caixa, "scrollHeight", { configurable: true, value: 1200 });
    Object.defineProperty(caixa, "clientHeight", { configurable: true, value: 700 });

    fireEvent.scroll(caixa);
    expect(mais).toHaveAttribute("data-visivel");
    expect(caixa).toHaveAttribute("data-abaixo");

    await user.click(mais);
    expect(mais).not.toHaveFocus();

    caixa.scrollTop = 500;
    fireEvent.scroll(caixa);
    expect(mais).not.toHaveAttribute("data-visivel");
    expect(caixa).toHaveAttribute("data-acima");
  });

  it("filters the months that are ready", async () => {
    const user = userEvent.setup();
    await renderizar();

    await user.click(screen.getByRole("button", { name: "Prontos para fechar (1)" }));

    expect(screen.queryByRole("button", { name: /Setembro de 2026/ })).not.toBeInTheDocument();
    expect(within(painel()).getByRole("heading", { name: "Agosto de 2026" })).toBeInTheDocument();
  });

  it("does not call a month ready while a file has lines nobody read", async () => {
    await renderizar([par("x", {}, { naoLidas: [{ nome: "erp-x.csv", linhas: 2 }] })]);

    const aberto = painel();
    expect(within(aberto).getByText("2 linhas não lidas em erp-x.csv")).toBeInTheDocument();
    // os dois caminhos já abrem Extratos em "Com problema" (#714)
    expect(within(aberto).getByRole("link", { name: "Ver extratos" })).toHaveAttribute("href", "/extratos?filtro=problema");
    expect(within(aberto).getByRole("link", { name: "Ver nos extratos" })).toHaveAttribute("href", "/extratos?filtro=problema");
    expect(screen.getByRole("button", { name: /Setembro de 2026/ })).toHaveTextContent("Linhas não lidas");
  });

  it("offers the CSV of each conciliação for the accountant", async () => {
    await renderizar();
    expect(within(painel()).getByRole("button", { name: "Exportar CSV" })).toBeInTheDocument();
  });

  it("offers the month's PDF report once the month is closed, in a new tab that prints by itself (#117)", async () => {
    await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08")]);

    const pdf = within(painel()).getByRole("link", { name: "Baixar PDF" });
    expect(pdf).toHaveAttribute("href", "/fechamentos/2026-08/relatorio?imprimir=1");
    expect(pdf).toHaveAttribute("target", "_blank");
  });

  it("keeps the PDF report off while the month is open, and says why", async () => {
    await renderizar(undefined, { mes: "2026-08" }, [fechamento("2026-08", { estado: "reaberto" })]);

    expect(within(painel()).getByRole("button", { name: "Baixar PDF" })).toBeDisabled();
    expect(within(painel()).getByText(/^O PDF sai depois de fechar o mês\./)).toBeInTheDocument();
  });

  it("guides the first upload when nothing was conciliated yet", async () => {
    await renderizar([]);
    expect(screen.getByRole("heading", { name: "Nenhum mês para fechar ainda." })).toBeInTheDocument();
    expect(document.querySelector("img")?.getAttribute("src")).toContain("mascote-explicando");
  });

  it("no longer says the Ledgr does not record the closing", async () => {
    await renderizar();
    expect(screen.queryByText(/ainda não registra o encerramento/)).not.toBeInTheDocument();
  });

  it("says so when the backend fails", async () => {
    carregarFechamentos.mockResolvedValue({ ok: false, status: 0, erro: SEM_SERVIDOR });
    render(await FechamentosPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar os fechamentos.");
  });

  it("sends an expired session to the login", async () => {
    carregarFechamentos.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." });
    await expect(FechamentosPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/login");
  });

  describe("with months from more than one year", () => {
    const mes = (id: string, periodoInicio: string, divergencias: Execucao["divergencias"] = {}) =>
      par(id, { executadaEm: `${periodoInicio.slice(0, 7)}-28T12:00:00Z`, divergencias, periodoInicio });
    const VARIOS_ANOS = [
      SETEMBRO_EM_ABERTO,
      AGOSTO_PRONTO,
      mes("dez25", "2025-12-01", { sem_correspondencia: 3 }),
      mes("nov25", "2025-11-01"),
      mes("out25", "2025-10-01"),
      mes("dez24", "2024-12-01"),
      mes("nov24", "2024-11-01"),
    ];
    const ano = (nome: string) => screen.getByRole("region", { name: nome });

    it("groups the months under a heading per year, the most recent year first", async () => {
      await renderizar(VARIOS_ANOS);

      // os três anos e, depois deles, o mês aberto no painel: a lista e o painel no mesmo nível (#734)
      const titulos = screen.getAllByRole("heading", { level: 2 }).map((titulo) => titulo.textContent);
      expect(titulos).toEqual(["2026", "2025", "2024", "Setembro de 2026"]);
      expect(saltosDeTitulo()).toEqual([]);
      expect(within(ano("2025")).getByText("3 competências · 1 com pendência")).toBeInTheDocument();
    });

    it("shows every month of the current year, and only the months still open from past years", async () => {
      await renderizar(VARIOS_ANOS);

      expect(within(ano("2026")).getByRole("button", { name: /Setembro de 2026/ })).toBeInTheDocument();
      expect(within(ano("2026")).getByRole("button", { name: /Agosto de 2026/ })).toBeInTheDocument();
      expect(within(ano("2025")).getByRole("button", { name: /Dezembro de 2025/ })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Novembro de 2025/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Dezembro de 2024/ })).not.toBeInTheDocument();
    });

    it("never calls a past year ready, nor folds it, when the closures could not be read", async () => {
      await renderizar(VARIOS_ANOS, {}, null);

      expect(within(ano("2024")).getByText("2 competências")).toBeInTheDocument();
      expect(within(ano("2024")).getByRole("button", { name: /Dezembro de 2024/ })).toBeInTheDocument();
      expect(screen.queryByText(/pronta|meses prontos|mês pronto/)).not.toBeInTheDocument();
      expect(document.querySelector(".mes-folha[data-pronto]")).toBeNull();
    });

    it("folds a past year that is all ready into one line, and opens it on click", async () => {
      const user = userEvent.setup();
      await renderizar(VARIOS_ANOS);

      expect(within(ano("2024")).getByText("2 competências · todas prontas")).toBeInTheDocument();
      const mostrar = within(ano("2024")).getByRole("button", { name: "Mostrar os 2 meses prontos" });
      expect(mostrar).toHaveAttribute("aria-expanded", "false");

      await user.click(mostrar);

      expect(within(ano("2024")).getByRole("button", { name: /Dezembro de 2024/ })).toBeInTheDocument();
      expect(within(ano("2024")).getByRole("button", { name: /Novembro de 2024/ })).toBeInTheDocument();
      expect(within(ano("2024")).getByRole("button", { name: "Esconder os meses prontos" })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
    });

    it("folds a whole year from its title, so the next year comes up without scrolling", async () => {
      const user = userEvent.setup();
      await renderizar(VARIOS_ANOS);

      const titulo = within(ano("2026")).getByRole("button", { name: "2026" });
      expect(titulo).toHaveAttribute("aria-expanded", "true");

      await user.click(titulo);

      expect(titulo).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("button", { name: /Setembro de 2026/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Agosto de 2026/ })).not.toBeInTheDocument();
      // o resumo continua à vista, e o próximo ano segue como estava
      expect(within(ano("2026")).getByText("2 competências · 1 com pendência")).toBeInTheDocument();
      expect(within(ano("2025")).getByRole("button", { name: /Dezembro de 2025/ })).toBeInTheDocument();

      await user.click(titulo);
      expect(screen.getByRole("button", { name: /Setembro de 2026/ })).toBeInTheDocument();
    });

    it("folds nothing when the filter asks for the ready months", async () => {
      const user = userEvent.setup();
      await renderizar(VARIOS_ANOS);

      await user.click(screen.getByRole("button", { name: "Prontos para fechar (5)" }));

      expect(screen.getByRole("button", { name: /Novembro de 2025/ })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Dezembro de 2024/ })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Mostrar/ })).not.toBeInTheDocument();
    });

    // 22/12: o ano tem título mesmo sozinho, como em Extratos; "Agrupar por Nenhum" tira, e a escolha fica salva
    it("titles a single year too, and drops the title when grouping by nothing", async () => {
      window.localStorage.removeItem("ledgr_fechamentos_agrupamento");
      const user = userEvent.setup();
      await renderizar();
      expect(screen.getByRole("heading", { level: 2, name: "2026" })).toBeInTheDocument();

      const agrupar = within(screen.getByRole("group", { name: "Agrupar por" }));
      await user.click(agrupar.getByRole("button", { name: "Nenhum" }));
      expect(screen.queryByRole("heading", { level: 2, name: "2026" })).not.toBeInTheDocument();
      expect(saltosDeTitulo()).toEqual([]);
      expect(window.localStorage.getItem("ledgr_fechamentos_agrupamento")).toBe("nenhum");
      window.localStorage.removeItem("ledgr_fechamentos_agrupamento");
    });
  });
});
