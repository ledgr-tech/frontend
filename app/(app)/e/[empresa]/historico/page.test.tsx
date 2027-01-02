import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Execucao } from "@/lib/adaptadores";
import type { BuscaDoHistorico, ListaExecucoes, MesesDoHistorico, Resultado } from "../conciliacoes/acoes";
import HistoricoPage from "./page";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { saltosDeTitulo } from "@/tests/titulos";

// quem fala com o backend é a action; aqui ela só devolve o que ele responderia
const listarExecucoes = vi.fn<(pagina?: number, competencia?: string) => Promise<Resultado<ListaExecucoes>>>();
const listarMesesFechados = vi.fn<() => Promise<string[] | null>>(async () => []);
const listarMesesDoHistorico = vi.fn<() => Promise<Resultado<MesesDoHistorico>>>(async () => ({
  ok: true,
  dados: { meses: ["2026-09", "2026-08"], incompleto: false },
}));
const buscarNoHistorico = vi.fn<(termo: unknown, competencia?: unknown) => Promise<Resultado<BuscaDoHistorico>>>();
vi.mock("../conciliacoes/acoes", () => ({
  listarExecucoes: (pagina?: number, competencia?: string) => listarExecucoes(pagina, competencia),
  listarMesesFechados: () => listarMesesFechados(),
  listarMesesDoHistorico: () => listarMesesDoHistorico(),
  buscarNoHistorico: (termo: unknown, competencia?: unknown) => buscarNoHistorico(termo, competencia),
}));

const redirect = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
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
    lancamentos: 100,
    acerto: 90,
    divergencias: {},
    toleranciaDias: 1,
    atual: true,
    justificadas: 0,
    periodoInicio: null,
    ...parcial,
  };
}

// da mais recente para a mais antiga, como o backend devolve
const EXECUCOES: Execucao[] = [
  execucao({ id: "e3", executadaEm: "2026-09-24T17:02:11Z", lancamentos: 4218, acerto: 96.3 }),
  execucao({ id: "e2", executadaEm: "2026-09-23T12:41:00Z", acerto: 94, atual: false }),
  execucao({ id: "e1", executadaEm: "2026-09-02T19:20:00Z", acerto: 91.8 }),
];

/** Setembro: o extrato B na rodada 2, refeita uma vez, depois da rodada 1; e o A, de uma rodada só. */
const SETEMBRO = { extratoBancoId: "B", arquivoBanco: "sicredi-setembro.ofx" };
const RODADAS: Execucao[] = [
  execucao({
    id: "b3",
    ...SETEMBRO,
    extratoSistemaId: "S2",
    arquivoSistema: "erp-setembro-v2.csv",
    executadaEm: "2026-09-24T17:02:11Z",
    lancamentos: 22,
    // o backend manda 12 de 22 arredondado; a tela conta as linhas
    acerto: 54.55,
    divergencias: { divergente_valor: 10 },
  }),
  execucao({
    id: "b2",
    ...SETEMBRO,
    extratoSistemaId: "S2",
    arquivoSistema: "erp-setembro-v2.csv",
    executadaEm: "2026-09-24T09:10:00Z",
    lancamentos: 12,
    acerto: 41.67,
    divergencias: { divergente_valor: 7 },
    atual: false,
  }),
  execucao({
    id: "b1",
    ...SETEMBRO,
    extratoSistemaId: "S1",
    arquivoSistema: "erp-setembro.csv",
    executadaEm: "2026-09-23T12:41:00Z",
    lancamentos: 3,
    acerto: 33.33,
    divergencias: { sem_correspondencia: 2 },
  }),
  execucao({
    id: "a1",
    extratoBancoId: "A",
    arquivoBanco: "sicredi-agosto.ofx",
    arquivoSistema: "erp-agosto.csv",
    executadaEm: "2026-09-02T19:20:00Z",
    lancamentos: 3980,
    acerto: 100,
  }),
];

/**
 * A página do backend. `meses` é o mês (AAAA-MM) em que o extrato do banco de cada conciliação
 * começa, que vem em cada execução (`periodoInicio`); sem ele, a execução vem sem período.
 */
function com(execucoes: Execucao[], total = execucoes.length, meses: Record<string, string> = {}) {
  const comPeriodo = execucoes.map((item) =>
    meses[item.extratoBancoId] ? { ...item, periodoInicio: `${meses[item.extratoBancoId]}-01` } : item,
  );
  listarExecucoes.mockResolvedValue({ ok: true, dados: { execucoes: comPeriodo, total, porPagina: 50 } });
}

function props(pagina?: string, mes?: string) {
  return {
    params: Promise.resolve({}),
    searchParams: Promise.resolve({
      ...(pagina === undefined ? {} : { pagina }),
      ...(mes === undefined ? {} : { mes }),
    }),
  } as PageProps<"/e/[empresa]/historico">;
}

async function renderizar(pagina?: string, mes?: string) {
  // O template da empresa já anima a navegação e desativa a animação dos blocos internos.
  render(await HistoricoPage(props(pagina, mes)));
}

/** A folha de cada conciliação, na ordem da tela. */
function conciliacoes() {
  return [...document.querySelectorAll<HTMLElement>("button.conc-folha")];
}

/** A prévia da conciliação escolhida, ao lado das folhas. */
function previa() {
  return screen.getByRole("complementary", { name: "Conciliação escolhida" });
}

/** O título de cada mês, na ordem da tela. */
function titulosDosMeses() {
  return [...document.querySelectorAll(".conc-mes-titulo")].map((titulo) => titulo.textContent);
}

describe("HistoricoPage", () => {
  it.each(["0", "1"])("informa o alcance do gráfico e da planilha na página de índice %s", async (pagina) => {
    com(RODADAS, 54, { B: "2026-09", A: "2026-08" });
    await renderizar(pagina);
    expect(screen.getByRole("button", { name: "Exportar esta página" })).toBeEnabled();
    expect(screen.getByText(/Taxas parciais/)).toBeInTheDocument();
    expect(screen.queryByText(/pontos desde/)).not.toBeInTheDocument();
    expect(screen.queryByText("Vale")).not.toBeInTheDocument();
    expect(screen.queryByText(/Rodada \d/)).not.toBeInTheDocument();
    expect(screen.getByText("Substituída")).toBeVisible();
    expect(screen.getAllByText("Vigência não confirmada")).toHaveLength(2);
    expect(listarExecucoes).toHaveBeenCalledTimes(1);
  });

  it("uma rodada isolada na página seguinte não aparece como a única ou vigente", async () => {
    com([RODADAS[2]], 51);
    await renderizar("1");
    expect(within(previa()).getByRole("heading", { level: 2 })).toHaveTextContent("Execução nesta página");
    expect(screen.queryByText(/Rodada 1 de 1/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir a comparação" })).toHaveAttribute("href", "/conciliacoes/B");
  });

  it("selecionar uma folha não refaz os grupos, e filtrar só redistribui os meses", async ({ onTestFinished }) => {
    const funcoes = await import("./execucoes");
    const agrupar = vi.spyOn(funcoes, "porConciliacao");
    const meses = vi.spyOn(funcoes, "porMes");
    onTestFinished(() => { agrupar.mockRestore(); meses.mockRestore(); });
    const user = userEvent.setup();
    com(RODADAS);
    await renderizar();
    expect(agrupar).toHaveBeenCalled();
    expect(meses).toHaveBeenCalled();
    agrupar.mockClear();
    meses.mockClear();
    await user.click(conciliacoes()[1]);
    expect(meses).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Com pendência/ }));
    expect(meses).toHaveBeenCalled();
    expect(agrupar).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    window.history.replaceState(null, "", "/historico");
    listarExecucoes.mockReset();
    listarMesesFechados.mockReset();
    listarMesesFechados.mockResolvedValue([]);
    listarMesesDoHistorico.mockReset();
    listarMesesDoHistorico.mockResolvedValue({ ok: true, dados: { meses: ["2026-09", "2026-08"], incompleto: false } });
    buscarNoHistorico.mockReset();
    redirect.mockClear();
  });

  /** 100 lançamentos, `divergentes` deles sem par, numa execução do extrato do banco `banco`. */
  function comTaxa(id: string, banco: string, executadaEm: string, divergentes: number): Execucao {
    return execucao({
      id,
      extratoBancoId: banco,
      executadaEm,
      lancamentos: 100,
      divergencias: divergentes > 0 ? { divergente_valor: divergentes } : {},
    });
  }

  /** O mês e o número de cada ponto do gráfico, do mais antigo ao mais novo. */
  function pontosDoGrafico() {
    const meses = [...document.querySelectorAll(".grafico-fio-meses > span")].map((mes) => mes.textContent);
    const taxas = [...document.querySelectorAll(".grafico-fio-valor")].map((taxa) => taxa.textContent);
    return meses.map((mes, indice) => [mes, taxas[indice]]);
  }

  it("headlines the rate of the most recent month", async () => {
    com([comTaxa("e3", "B", "2026-09-24T17:02:11Z", 4), comTaxa("e1", "A", "2026-08-02T19:20:00Z", 8)]);
    await renderizar();
    expect(screen.getByRole("heading", { level: 1, name: "Histórico" })).toBeInTheDocument();
    expect(saltosDeTitulo()).toEqual([]);
    expect(screen.getByText("96,0% em setembro")).toBeInTheDocument();
    // de 92% em agosto para 96% em setembro
    expect(screen.getByText("Subiu 4,0 pontos desde agosto.")).toBeInTheDocument();
  });

  it("says when the rate went down", async () => {
    com([comTaxa("e2", "B", "2026-09-24T17:02:11Z", 20), comTaxa("e1", "A", "2026-08-02T19:20:00Z", 10)]);
    await renderizar();
    expect(screen.getByText("Caiu 10,0 pontos desde agosto.")).toBeInTheDocument();
  });

  // a diferença sai das taxas como aparecem no gráfico
  it.each([
    ["a mesma taxa", 100, 10, 10, "Igual a agosto."],
    ["taxas que arredondam para o mesmo número", 10_000, 396, 404, "Igual a agosto."],
    ["99,9% e depois 100%", 5_000, 0, 2, "Subiu 0,1 pontos desde agosto."],
  ])("compara o que está à vista: %s", async (_caso, lancamentos, agora, antes, texto) => {
    com([
      { ...comTaxa("e2", "B", "2026-09-24T17:02:11Z", agora), lancamentos },
      { ...comTaxa("e1", "A", "2026-08-02T19:20:00Z", antes), lancamentos },
    ]);
    await renderizar();
    expect(screen.getByText(texto)).toBeInTheDocument();
  });

  it("has nothing to compare with a single month", async () => {
    com([comTaxa("e1", "B", "2026-09-24T17:02:11Z", 10)]);
    await renderizar();
    expect(screen.queryByText(/pontos desde/)).not.toBeInTheDocument();
    expect(pontosDoGrafico()).toEqual([["set/26", "90,0%"]]);
  });

  it("draws one point per month of the extrato, summing its conciliações, oldest first", async () => {
    com(
      [
        // o extrato de setembro com a rodada nova em outubro conta em setembro
        comTaxa("s", "B-set", "2026-10-02T12:00:00Z", 10),
        // os dois bancos de agosto juntos: 180 de 200
        comTaxa("a2", "itau-ago", "2026-09-02T12:00:00Z", 0),
        comTaxa("a1", "sicredi-ago", "2026-09-02T11:00:00Z", 20),
      ],
      3,
      { "B-set": "2026-09", "itau-ago": "2026-08", "sicredi-ago": "2026-08" },
    );
    await renderizar();
    expect(pontosDoGrafico()).toEqual([
      ["ago", "90,0%"],
      ["set/26", "90,0%"],
    ]);
    // o mês de agora é o ponto cheio
    const pontos = document.querySelectorAll(".grafico-fio-ponto");
    expect(pontos[1]).toHaveAttribute("data-atual", "true");
    expect(pontos[0]).toHaveAttribute("title", "agosto de 2026 · 90,0% · 180 de 200 lançamentos");
  });

  it("leaves the older round and the redone execution out of the chart, so they don't read as a drop", async () => {
    com(
      RODADAS.map((item) =>
        // a rodada que vale bateu 12 de 22; a refeita e a rodada 1 eram piores
        item.id === "b3"
          ? { ...item, divergencias: { divergente_valor: 10 } }
          : item.id.startsWith("b")
            ? { ...item, divergencias: { sem_correspondencia: item.lancamentos } }
            : item,
      ),
      RODADAS.length,
      { B: "2026-09", A: "2026-08" },
    );
    await renderizar();
    expect(pontosDoGrafico()).toEqual([
      ["ago", "100,0%"],
      ["set/26", "54,5%"],
    ]);
  });

  it("shows one sheet per conciliation, with the numbers of the round that counts", async () => {
    com(RODADAS);
    await renderizar();

    expect(conciliacoes()).toHaveLength(2);
    const [setembro, agosto] = conciliacoes();
    expect(setembro).toHaveTextContent("sicredi-setembro.ofx");
    expect(setembro).toHaveTextContent("erp-setembro-v2.csv");
    expect(setembro).toHaveTextContent("Rodada 2 de 2");
    // 12 de 22 pelas contagens, como o gráfico e a lista de Conciliações
    expect(setembro).toHaveTextContent("54,5% conciliado automaticamente");
    expect(setembro.querySelector("time")).toHaveTextContent("24/09 14:02");
    expect(agosto).toHaveTextContent("Rodada 1 de 1");
  });

  it("opens the newest conciliation in the panel, with the way to its comparison", async () => {
    com(RODADAS);
    await renderizar();

    const [setembro] = conciliacoes();
    expect(setembro).toHaveAttribute("aria-pressed", "true");
    const painel = previa();
    expect(within(painel).getByRole("heading", { level: 2 })).toHaveTextContent("Rodada 2 de 2");
    expect(painel).toHaveTextContent("12 de 22 lançamentos conciliados");
    // pelo endereço só do banco, que abre a rodada mais recente
    expect(within(painel).getByRole("link", { name: "Abrir a comparação" })).toHaveAttribute("href", "/conciliacoes/B");
  });

  it("com um valor do banco aceito, cada número tem o seu nome: o do motor na folha, o total no painel (#734)", async () => {
    com([{ ...RODADAS[0], valoresAceitos: 2, valoresAceitosPares: 1 }]);
    await renderizar();

    expect(conciliacoes()[0]).toHaveTextContent("54,5% conciliado automaticamente");
    expect(previa()).toHaveTextContent("13 de 22 lançamentos conciliados");
  });

  it("lists every execution of the chosen conciliation in the panel", async () => {
    com(RODADAS);
    await renderizar();

    const lista = within(previa()).getByRole("list", { name: "Execuções de sicredi-setembro.ofx" });
    const [vale, refeita, anterior] = within(lista).getAllByRole("listitem");
    expect(vale).toHaveTextContent("Rodada 2 · erp-setembro-v2.csv");
    expect(within(vale).getByText("Vale")).toBeInTheDocument();
    expect(refeita).toHaveTextContent("41,7% conciliado automaticamente");
    expect(within(refeita).getByText("Substituída")).toBeInTheDocument();
    // o backend só guarda o resultado mais novo do par: não há o que abrir da refeita
    expect(within(refeita).queryByRole("link")).toBeNull();
    expect(anterior).toHaveTextContent("Rodada 1 · erp-setembro.csv");
    expect(within(anterior).getByText("Anterior")).toBeInTheDocument();
    expect(within(anterior).getByRole("link", { name: "Ver a rodada 1" })).toHaveAttribute(
      "href",
      "/conciliacoes/B?sistema=S1",
    );
  });

  it("chooses another conciliation with a click, and has no execution list for a single one", async () => {
    const user = userEvent.setup();
    com(RODADAS);
    await renderizar();

    const [, agosto] = conciliacoes();
    await user.click(agosto);
    expect(agosto).toHaveAttribute("aria-pressed", "true");
    expect(within(previa()).getByRole("heading", { level: 2 })).toHaveTextContent("Rodada 1 de 1");
    expect(within(previa()).queryByRole("list", { name: /Execuções de/ })).not.toBeInTheDocument();
  });

  it("groups each conciliation by the month of its extrato, like Fechamentos", async () => {
    com(
      [
        // a rodada nova do extrato de setembro rodou em outubro
        execucao({ id: "s1", extratoBancoId: "B", executadaEm: "2026-10-02T20:20:00Z" }),
        execucao({ id: "o1", extratoBancoId: "C", executadaEm: "2026-10-01T13:00:00Z" }),
      ],
      2,
      { B: "2026-09", C: "2026-10" },
    );
    await renderizar();

    expect(titulosDosMeses()).toEqual(["Outubro de 2026", "Setembro de 2026"]);
    // quando rodou continua sendo quando rodou
    const setembro = conciliacoes().find((folha) => folha.textContent?.includes("sicredi-s1.ofx"))!;
    expect(setembro.querySelector("time")).toHaveTextContent("02/10 17:20");
  });

  it("writes the year of the run when it is not the year of the extrato", async () => {
    com(
      [
        // o extrato de dezembro conciliado em janeiro
        execucao({ id: "d1", extratoBancoId: "D", executadaEm: "2026-01-05T13:00:00Z" }),
        execucao({ id: "j1", extratoBancoId: "J", executadaEm: "2026-01-04T13:00:00Z" }),
      ],
      2,
      { D: "2025-12", J: "2026-01" },
    );
    await renderizar();

    const folha = (id: string) => conciliacoes().find((item) => item.textContent?.includes(`sicredi-${id}.ofx`))!;
    expect(folha("d1").querySelector("time")).toHaveTextContent("05/01/2026 10:00");
    expect(folha("j1").querySelector("time")).toHaveTextContent("04/01 10:00");
  });

  it("falls back to the month the round that counts ran, when the extrato's month is unknown", async () => {
    com([...RODADAS, execucao({ id: "j1", executadaEm: "2026-08-05T13:00:00Z" })]);
    await renderizar();
    expect(titulosDosMeses()).toEqual(["Setembro de 2026", "Agosto de 2026"]);
    expect(screen.getByText("2 conciliações · 1 com pendência")).toBeInTheDocument();
  });

  it("counts what asks for review without the justified lines, and names the bar like the comparison", async () => {
    com([
      execucao({
        id: "e1",
        lancamentos: 22,
        divergencias: { divergente_valor: 4, duplicado: 2, sem_correspondencia: 4 },
        justificadas: 2,
      }),
    ]);
    await renderizar();

    const [folha] = conciliacoes();
    expect(within(folha).getByText("8 pendências")).toBeInTheDocument();
    expect(within(previa()).getByText("Pendências").nextSibling).toHaveTextContent("8 linhas · 2 justificadas");
    const barra = folha.querySelector(".hist-resultado-barra")!;
    expect([...barra.children].map((parte) => parte.getAttribute("title"))).toEqual([
      "Conciliado: 12",
      "Valor diverge, Duplicidade: 6",
      "Data diverge, Falta: 4",
    ]);
    const legenda = screen.getByRole("list", { name: "Legenda das barras" });
    expect(within(legenda).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Conciliado",
      "Valor diverge, Duplicidade",
      "Data diverge, Falta",
      "Tarifa",
    ]);
  });

  it("filters the conciliations that still ask for review", async () => {
    const user = userEvent.setup();
    com([
      execucao({ id: "e2", lancamentos: 10, divergencias: { divergente_valor: 1 } }),
      execucao({ id: "e1", lancamentos: 10, executadaEm: "2026-09-02T19:20:00Z" }),
    ]);
    await renderizar();

    await user.click(screen.getByRole("button", { name: "Com pendência (1)" }));
    expect(conciliacoes()).toHaveLength(1);
    expect(conciliacoes()[0]).toHaveTextContent("sicredi-e2.ofx");

    await user.click(screen.getByRole("button", { name: "Todas (2)" }));
    expect(conciliacoes()).toHaveLength(2);
  });

  it("counts the executions and the conciliations of the page in the header, without the old totals", async () => {
    com(RODADAS);
    await renderizar();
    expect(screen.getByText("4 execuções · 2 conciliações nesta página")).toBeInTheDocument();
    expect(screen.queryByText("Lançamentos processados")).not.toBeInTheDocument();
  });

  it("leaves the match out for an execution without lançamentos", async () => {
    com([execucao({ id: "e1", acerto: null, lancamentos: 0 })]);
    await renderizar();
    const [folha] = conciliacoes();
    expect(folha).toHaveTextContent("— conciliado automaticamente");
    expect(folha.querySelector(".hist-resultado-barra")).toBeNull();
  });

  it("does not show the savings block, which has no data behind it", async () => {
    com(EXECUCOES);
    await renderizar();
    expect(screen.queryByText("Economia acumulada")).not.toBeInTheDocument();
  });

  it("pages through the backend's executions", async () => {
    com(EXECUCOES, 120);
    await renderizar("1");

    expect(listarExecucoes).toHaveBeenCalledWith(1, undefined);
    expect(screen.getByText("51–53 de 120")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mais recentes" })).toHaveAttribute("href", "/historico");
    expect(screen.getByRole("link", { name: "Mais antigas" })).toHaveAttribute("href", "/historico?pagina=2");
  });

  it("abre no filtro do endereço, e as outras páginas o levam junto (#714)", async () => {
    window.history.replaceState(null, "", "/historico?pagina=1&filtro=pendentes");
    com([execucao({ id: "e2", lancamentos: 10, divergencias: { divergente_valor: 1 } }), execucao({ id: "e1", lancamentos: 10 })], 120);
    await renderizar("1");

    expect(screen.getByRole("button", { name: "Com pendência (1)" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("link", { name: "Mais recentes" })).toHaveAttribute("href", "/historico?filtro=pendentes");
    expect(screen.getByRole("link", { name: "Mais antigas" })).toHaveAttribute("href", "/historico?pagina=2&filtro=pendentes");

    await userEvent.setup().click(screen.getByRole("button", { name: "Todas (2)" }));
    expect(window.location.search).toBe("?pagina=1");
  });

  it("starts from the first page when the page in the URL makes no sense", async () => {
    com(EXECUCOES);
    await renderizar("-3");
    expect(listarExecucoes).toHaveBeenCalledWith(0, undefined);
    expect(screen.queryByRole("navigation", { name: "Páginas do histórico" })).not.toBeInTheDocument();
  });

  it("offers to go back to the newest when a page past the end comes empty", async () => {
    com([], 3);
    await renderizar("9");
    expect(screen.getByRole("link", { name: "Ir para as mais recentes" })).toHaveAttribute("href", "/historico");
  });

  it("invites the first upload when there is no execution yet", async () => {
    com([]);
    await renderizar();
    expect(screen.getByText("Nenhuma conciliação ainda.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Nova conciliação" })).toHaveAttribute(
      "href",
      "/conciliacoes/nova",
    );
    expect(screen.queryByRole("button", { name: /Exportar histórico/ })).not.toBeInTheDocument();
  });

  it("offers a retry when the backend fails", async () => {
    listarExecucoes.mockResolvedValue({ ok: false, status: 0, erro: SEM_SERVIDOR });
    await renderizar();
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar o histórico.");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("sends an expired session back to the login", async () => {
    listarExecucoes.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." });
    await expect(HistoricoPage(props())).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/login");
  });

  it("não conta mês fechado em Com pendência, como Conciliações", async () => {
    const user = userEvent.setup();
    com(
      [
        execucao({
          id: "fechada",
          extratoBancoId: "B-fechada",
          arquivoBanco: "sicredi-agosto.ofx",
          lancamentos: 10,
          divergencias: { divergente_valor: 3 },
          periodoInicio: "2026-08-01",
        }),
        execucao({
          id: "aberta",
          extratoBancoId: "B-aberta",
          arquivoBanco: "sicredi-setembro.ofx",
          lancamentos: 10,
          divergencias: { divergente_valor: 1 },
          periodoInicio: "2026-09-01",
        }),
      ],
    );
    listarMesesFechados.mockResolvedValue(["2026-08"]);
    await renderizar();

    expect(screen.getByRole("button", { name: "Com pendência (1)" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Com pendência (1)" }));
    expect(conciliacoes()).toHaveLength(1);
    expect(conciliacoes()[0]).toHaveTextContent("sicredi-setembro.ofx");
  });

  it("omite a situação do mês quando os fechamentos falham", async () => {
    listarMesesFechados.mockResolvedValue(null);
    com(RODADAS);
    await renderizar();
    expect(screen.getByText(/Não deu para saber quais meses/)).toBeInTheDocument();
    expect(document.querySelector(".conc-mes-meta")).toHaveTextContent(/^2 conciliações$/);
    expect(screen.queryByRole("button", { name: /Com pendência/ })).not.toBeInTheDocument();
  });

  it("descarta a busca do outro mês e separa falha de busca de resultado vazio", async () => {
    const user = userEvent.setup();
    com(EXECUCOES);
    buscarNoHistorico.mockResolvedValueOnce({ ok: true, dados: { execucoes: RODADAS, incompleto: false } })
      .mockRejectedValueOnce(new Error("offline"));
    const { rerender } = render(await HistoricoPage(props()));
    await user.type(screen.getByRole("searchbox"), "sicredi");
    await screen.findAllByText("sicredi-setembro.ofx");
    listarMesesDoHistorico.mockResolvedValue({ ok: false, status: 500, erro: SEM_SERVIDOR });
    rerender(await HistoricoPage(props(undefined, "2026-08")));
    expect(screen.getByRole("combobox", { name: "Mês" })).toHaveValue("2026-08");
    expect(screen.queryByText("sicredi-setembro.ofx")).not.toBeInTheDocument();
    expect(await screen.findByText(/Não deu para buscar no histórico/)).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma conciliação bate/)).not.toBeInTheDocument();
    expect(conciliacoes()).toHaveLength(0);
  });

  it("pede o mês ao backend e o deixa no endereço, sem a busca", async () => {
    com([execucao({ id: "e1", periodoInicio: "2026-08-01" })]);
    await renderizar(undefined, "2026-08");
    expect(listarExecucoes).toHaveBeenCalledWith(0, "2026-08");
    expect(screen.getByRole("combobox", { name: "Mês" })).toHaveValue("2026-08");
  });

  it("busca pelo arquivo além da página carregada e não põe o termo no endereço", async () => {
    const user = userEvent.setup();
    const daPagina = execucao({ id: "e2", arquivoBanco: "sicredi-setembro.ofx", arquivoSistema: "erp-setembro.csv" });
    const antiga = execucao({
      id: "e1",
      extratoBancoId: "banco-antiga",
      arquivoBanco: "itau-agosto.ofx",
      arquivoSistema: "erp-agosto.csv",
      executadaEm: "2026-08-02T19:20:00Z",
    });
    com([daPagina], 80);
    buscarNoHistorico.mockResolvedValue({ ok: true, dados: { execucoes: [antiga], incompleto: false } });
    await renderizar();

    await user.type(screen.getByRole("searchbox", { name: "Buscar por arquivo" }), "itau");
    expect(await screen.findAllByText("itau-agosto.ofx")).not.toHaveLength(0);
    expect(screen.queryByText("sicredi-setembro.ofx")).not.toBeInTheDocument();
    expect(buscarNoHistorico).toHaveBeenCalledWith("itau", undefined);
    expect(window.location.search).not.toMatch(/itau/);
  });

  it("em janela estreita, o teclado leva o foco ao título da prévia", async () => {
    vi.stubGlobal("matchMedia", (consulta: string) => ({
      matches: consulta.includes("1100") ? false : true,
      media: consulta,
      addEventListener() {},
      removeEventListener() {},
    }));
    const rolar = vi.fn();
    HTMLElement.prototype.scrollIntoView = rolar;
    com([
      execucao({ id: "e2", arquivoBanco: "sicredi-b.ofx" }),
      execucao({ id: "e1", arquivoBanco: "sicredi-a.ofx", executadaEm: "2026-09-02T19:20:00Z" }),
    ]);
    await renderizar();

    const folhas = conciliacoes();
    folhas[1].focus();
    folhas[1].dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    expect(rolar).toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(within(previa()).getByRole("heading", { level: 2 })).toHaveFocus();
    });
  });
});
