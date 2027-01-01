import { describe, it, expect, vi, beforeEach, onTestFinished } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Execucao } from "@/lib/adaptadores";
import type { StatusLinha } from "@/lib/mock-data";
import type { ListaDeConciliacoes, Resultado } from "../conciliacoes/acoes";
import type { ConciliacaoNaLista } from "./lista";
import DashboardPage from "./page";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

// quem fala com o backend é a action; aqui ela só devolve o que ele responderia
const carregarConciliacoes = vi.fn<() => Promise<Resultado<ListaDeConciliacoes>>>();
const carregarConciliacoesAnteriores = vi.fn<(alcance: number) => Promise<Resultado<Pick<ListaDeConciliacoes, "conciliacoes" | "corte">>>>();
vi.mock("../conciliacoes/acoes", () => ({
  carregarConciliacoes: () => carregarConciliacoes(),
  carregarConciliacoesAnteriores: (alcance: number) => carregarConciliacoesAnteriores(alcance),
}));

const redirect = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  // o redirect do Next interrompe a renderização lançando; o mock imita isso
  redirect: (destino: string) => {
    redirect(destino);
    throw new Error("NEXT_REDIRECT");
  },
}));

function conciliacao(
  id: string,
  parcial: {
    competencia?: string;
    rodada?: number;
    rodadas?: number;
    lancamentos?: number;
    divergencias?: Partial<Record<StatusLinha, number>>;
    justificadas?: number;
  } = {},
): ConciliacaoNaLista {
  const execucao: Execucao = {
    id: `e-${id}`,
    extratoBancoId: id,
    extratoSistemaId: `s-${id}`,
    arquivoBanco: `sicredi-${id}.ofx`,
    arquivoSistema: `erp-${id}.csv`,
    executadaEm: "2026-09-24T17:02:11Z",
    lancamentos: parcial.lancamentos ?? 22,
    acerto: 50,
    divergencias: parcial.divergencias ?? {},
    toleranciaDias: 2,
    atual: true,
    justificadas: parcial.justificadas ?? 0,
    periodoInicio: null,
  };
  return {
    extratoBancoId: id,
    extratoSistemaId: execucao.extratoSistemaId,
    arquivoBanco: execucao.arquivoBanco,
    arquivoSistema: execucao.arquivoSistema,
    competencia: parcial.competencia ?? "2026-09",
    rodada: parcial.rodada ?? 1,
    rodadas: parcial.rodadas ?? 1,
    execucao,
  };
}

// setembro em duas rodadas, com 10 divergências (1 justificada); agosto sem pendência
const SETEMBRO = conciliacao("set", {
  rodada: 2,
  rodadas: 2,
  divergencias: { divergente_valor: 6, sem_correspondencia: 4 },
  justificadas: 1,
});
const AGOSTO = conciliacao("ago", { competencia: "2026-08", lancamentos: 100 });

function com(dados: Partial<ListaDeConciliacoes> = {}) {
  carregarConciliacoes.mockResolvedValue({
    ok: true,
    dados: {
      conciliacoes: [SETEMBRO, AGOSTO],
      fechamentos: [],
      emAndamento: { extratoBancoId: "set", batem: 12, pedemDecisao: 9, justificadas: 1, conferidas: 3 },
      corte: null,
      ...dados,
    },
  });
}

async function renderizar() {
  render(await DashboardPage());
}

/** As folhas da lista, na ordem da tela. */
function folhas() {
  return [...document.querySelectorAll<HTMLElement>("button.conc-folha")];
}

/** A prévia da conciliação escolhida, ao lado das folhas. */
function previa() {
  return screen.getByRole("complementary", { name: "Conciliação escolhida" });
}

describe("DashboardPage", () => {
  beforeEach(() => {
    carregarConciliacoes.mockReset();
    redirect.mockClear();
    push.mockClear();
  });

  it("conta as conciliações com pendência no cabeçalho e as linhas pendentes na prévia", async () => {
    com();
    await renderizar();
    expect(screen.getByRole("heading", { level: 1, name: "Conciliações" })).toBeInTheDocument();
    expect(screen.getByText("2 conciliações · 1 com pendência")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "9 pendências" })).toBeInTheDocument();
  });

  it("leaves a closed month out of what asks for a decision, like the filter below", async () => {
    com({
      fechamentos: [
        {
          competencia: "2026-09",
          estado: "fechado",
          ressalva: "Pendências conhecidas.",
          fechadoPor: "Maria Financeiro",
          fechadoEm: "2026-10-09T16:33:00Z",
          reabertoPor: null,
          reabertoEm: null,
        },
      ],
    });
    await renderizar();
    expect(screen.getByText("2 conciliações")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Com pendência (0)" })).toBeInTheDocument();
  });

  it("leva o foco ao título da prévia ao escolher pelo teclado no layout empilhado", async () => {
    const user = userEvent.setup();
    com();
    await renderizar();

    await user.click(screen.getByRole("button", { name: "Todas (2)" }));
    folhas()[1].focus();
    await user.keyboard("{Enter}");

    await waitFor(() => expect(within(previa()).getByRole("heading", { name: "Sem pendência" })).toHaveFocus());
  });

  it("sem /fechamentos, Conciliações não oferece nova versão e avisa", async () => {
    com({ fechamentos: null });
    await renderizar();

    expect(screen.getByText(/^Não deu para saber quais meses estão fechados\./).closest("[role=status]")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enviar nova versão do extrato do sistema" })).not.toBeInTheDocument();
    // sem saber do mês, nem o cabeçalho nem a prévia dizem que ele está aberto
    expect(screen.queryByText(/Aberto/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/Situação do mês indisponível/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("group", { name: "Filtrar conciliações" })).not.toBeInTheDocument();
    expect(folhas()).toHaveLength(2);
  });

  it("sem os fechamentos após uma releitura, mostra todas mesmo com Mês fechado escolhido antes", async () => {
    com({
      fechamentos: [{
        competencia: "2026-08", estado: "fechado", ressalva: null,
        fechadoPor: "Maria Financeiro", fechadoEm: "2026-10-09T16:33:00Z", reabertoPor: null, reabertoEm: null,
      }],
    });
    const user = userEvent.setup();
    const tela = render(await DashboardPage());
    await user.click(screen.getByRole("button", { name: "Mês fechado (1)" }));
    expect(folhas()).toHaveLength(1);

    com({ fechamentos: null });
    tela.rerender(await DashboardPage());

    expect(screen.queryByRole("group", { name: "Filtrar conciliações" })).not.toBeInTheDocument();
    expect(folhas()).toHaveLength(2);
    expect(screen.queryByText("Nenhum mês fechado ainda.")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver o histórico" })).toBeInTheDocument();
  });

  it("opens the first in the queue in the preview, in place of the old continue strip", async () => {
    com();
    await renderizar();

    expect(screen.queryByRole("region", { name: "Continue de onde parou" })).not.toBeInTheDocument();
    const lado = previa();
    expect(lado).toHaveTextContent("Setembro de 2026");
    expect(within(lado).getByRole("heading", { level: 2, name: "9 pendências" })).toBeInTheDocument();
    expect(lado).toHaveTextContent("sicredi-set.ofx");
    expect(lado).toHaveTextContent("× erp-set.csv");
    expect(lado.querySelector(".conc-previa-numero")).toHaveTextContent("12 de 22 lançamentos conciliados");
    // a legenda explica a barra com os mesmos tons do Histórico
    expect(within(lado).getByRole("list", { name: "O que a barra mostra" })).toHaveTextContent(
      "12 · Conciliado6 · Valor diverge, Duplicidade4 · Data diverge, Falta",
    );
    expect(lado.querySelector(".selo")).toHaveTextContent("9 pendências");
    expect(lado.querySelector(".selo")).toHaveClass("selo-risco");
    // as conferidas só a primeira da fila traz
    expect(lado).toHaveTextContent("Conferidas3 de 9");
    expect(lado).toHaveTextContent("Justificadas1");
    expect(lado).toHaveTextContent("Rodada 2 de 2 · 24/09/2026");
    expect(within(lado).getByRole("link", { name: "Fechamento de setembro" })).toHaveAttribute("href", "/fechamentos?mes=2026-09");
    // pelo endereço só do banco, que abre a rodada que vale
    expect(within(lado).getByRole("link", { name: "Abrir a comparação" })).toHaveAttribute("href", "/conciliacoes/set");
    expect(within(lado).getByRole("button", { name: "Enviar nova versão do extrato do sistema" })).toBeInTheDocument();
  });

  it("leaves the checks out of the preview when the backend does not keep them", async () => {
    com({ emAndamento: { extratoBancoId: "set", batem: 12, pedemDecisao: 9, justificadas: 1, conferidas: null } });
    await renderizar();
    expect(previa()).not.toHaveTextContent("Conferidas");
  });

  it("groups the sheets by month, each with its progress, one situation and its round", async () => {
    const user = userEvent.setup();
    com();
    await renderizar();

    // abre no que pede trabalho
    expect(screen.getByRole("button", { name: "Com pendência (1)" })).toHaveAttribute("aria-pressed", "true");
    expect(folhas()).toHaveLength(1);
    const [setembro] = folhas();
    expect(setembro).toHaveAccessibleName(expect.stringContaining("sicredi-set.ofx × erp-set.csv"));
    expect(setembro).toHaveAttribute("aria-pressed", "true");
    expect(setembro).toHaveTextContent("12 de 22 conciliados");
    expect(within(setembro).getByText("9 pendências")).toHaveClass("selo", "selo-risco");
    expect(setembro).toHaveTextContent("Rodada 2 de 2");

    await user.click(screen.getByRole("button", { name: "Todas (2)" }));
    const meses = screen.getAllByRole("heading", { level: 2 }).filter((titulo) => titulo.classList.contains("conc-mes-titulo"));
    expect(meses.map((titulo) => titulo.textContent)).toEqual(["Setembro de 2026", "Agosto de 2026"]);
    expect(meses[0].parentElement).toHaveTextContent("Aberto · 1 conciliação · 9 pendências");
    expect(within(folhas()[1]).getByText("Sem pendência")).toHaveClass("selo", "selo-ok");
  });

  // 22/12: como em Extratos, a lista também agrupa por ano ou por nada, e a escolha fica salva
  it("groups the sheets by year or by nothing when asked, and remembers the choice", async () => {
    window.localStorage.removeItem("ledgr_conciliacoes_agrupamento");
    const user = userEvent.setup();
    com();
    await renderizar();
    await user.click(screen.getByRole("button", { name: "Todas (2)" }));
    const titulos = () => screen.queryAllByRole("heading", { level: 2 }).filter((titulo) => titulo.classList.contains("conc-mes-titulo"));
    const agrupar = within(screen.getByRole("group", { name: "Agrupar por" }));

    await user.click(agrupar.getByRole("button", { name: "Ano" }));
    expect(titulos().map((titulo) => titulo.textContent)).toEqual(["2026"]);
    expect(titulos()[0].parentElement).toHaveTextContent("2 conciliações · 9 pendências");
    expect(folhas()).toHaveLength(2);

    await user.click(agrupar.getByRole("button", { name: "Nenhum" }));
    expect(titulos()).toHaveLength(0);
    expect(folhas()).toHaveLength(2);
    expect(window.localStorage.getItem("ledgr_conciliacoes_agrupamento")).toBe("nenhum");
    window.localStorage.removeItem("ledgr_conciliacoes_agrupamento");
  });

  // em janeiro é o comum: dezembro dos dois anos aberto, e os meses fechados depois deles
  it("com um mês aberto de ano anterior, cada ano continua num bloco só", async () => {
    window.localStorage.setItem("ledgr_conciliacoes_agrupamento", "ano");
    onTestFinished(() => window.localStorage.removeItem("ledgr_conciliacoes_agrupamento"));
    const user = userEvent.setup();
    com({
      conciliacoes: [
        conciliacao("dez26", { competencia: "2026-12" }),
        conciliacao("dez25", { competencia: "2025-12" }),
        conciliacao("nov26", { competencia: "2026-11" }),
      ],
      fechamentos: [
        {
          competencia: "2026-11",
          estado: "fechado",
          ressalva: null,
          fechadoPor: "Maria Financeiro",
          fechadoEm: "2026-12-04T16:33:00Z",
          reabertoPor: null,
          reabertoEm: null,
        },
      ],
      emAndamento: null,
    });
    await renderizar();
    await user.click(screen.getByRole("button", { name: "Todas (3)" }));
    const titulos = [...document.querySelectorAll(".conc-mes-titulo")];
    expect(titulos.map((titulo) => titulo.textContent)).toEqual(["2026", "2025"]);
    expect(new Set(titulos.map((titulo) => titulo.id)).size).toBe(2);
    expect(titulos[0].parentElement).toHaveTextContent("2 conciliações");
  });

  it("na troca, a prévia anuncia qual é a conciliação, e não os números", async () => {
    const user = userEvent.setup();
    com();
    await renderizar();
    await user.click(screen.getByRole("button", { name: "Todas (2)" }));
    const anunciado = () => [...previa().querySelectorAll("[aria-live]")].map((regiao) => regiao.textContent).join(" · ");
    const antes = anunciado();

    await user.click(folhas()[1]);
    expect(previa()).not.toHaveAttribute("aria-live");
    expect(anunciado()).toContain("Agosto de 2026 · Sem pendência");
    expect(anunciado()).not.toBe(antes);
    expect(anunciado()).not.toContain("conciliados");
  });

  it("swaps the preview when another sheet is chosen, and opens the comparison on a double click", async () => {
    const user = userEvent.setup();
    com();
    await renderizar();
    await user.click(screen.getByRole("button", { name: "Todas (2)" }));

    const agosto = folhas()[1];
    await user.click(agosto);
    expect(agosto).toHaveAttribute("aria-pressed", "true");
    expect(folhas()[0]).toHaveAttribute("aria-pressed", "false");
    const lado = previa();
    expect(lado).toHaveTextContent("Agosto de 2026");
    expect(within(lado).getByRole("heading", { level: 2, name: "Sem pendência" })).toBeInTheDocument();
    // as conferidas são da primeira da fila, não desta
    expect(lado).not.toHaveTextContent("Conferidas");
    expect(within(lado).getByRole("link", { name: "Abrir a comparação" })).toHaveAttribute("href", "/conciliacoes/ago");

    await user.dblClick(agosto);
    expect(push).toHaveBeenCalledWith("/conciliacoes/ago");
  });

  it("falls back to the first sheet in view when the filter hides the chosen one", async () => {
    const user = userEvent.setup();
    com();
    await renderizar();
    await user.click(screen.getByRole("button", { name: "Sem pendência (1)" }));
    expect(folhas()).toHaveLength(1);
    expect(folhas()[0]).toHaveAttribute("aria-pressed", "true");
    expect(previa()).toHaveTextContent("Agosto de 2026");
  });

  it("puts a closed month after the open ones, says who closed it, and offers no new round in it", async () => {
    const user = userEvent.setup();
    com({
      fechamentos: [
        {
          competencia: "2026-08",
          estado: "fechado",
          ressalva: null,
          fechadoPor: "Maria Financeiro",
          fechadoEm: "2026-10-09T16:33:00Z",
          reabertoPor: null,
          reabertoEm: null,
        },
      ],
    });
    await renderizar();

    await user.click(screen.getByRole("button", { name: "Mês fechado (1)" }));
    const [agosto] = folhas();
    expect(within(agosto).getByText("Mês fechado")).toHaveClass("selo");
    expect(screen.getByRole("heading", { level: 2, name: "Agosto de 2026" }).parentElement).toHaveTextContent(
      "Fechado em 09/10/2026 por Maria Financeiro",
    );
    const lado = previa();
    expect(within(lado).getByRole("heading", { level: 2, name: "Mês fechado" })).toBeInTheDocument();
    expect(within(lado).getByRole("link", { name: "Ver o fechamento" })).toHaveAttribute("href", "/fechamentos?mes=2026-08");
    expect(within(lado).queryByRole("button", { name: /nova versão/ })).not.toBeInTheDocument();
  });

  it("opens on all of them when nothing is pending", async () => {
    com({ conciliacoes: [AGOSTO], emAndamento: null });
    await renderizar();
    expect(screen.getByRole("button", { name: "Todas (1)" })).toHaveAttribute("aria-pressed", "true");
    expect(folhas()).toHaveLength(1);
    expect(previa()).toHaveTextContent("Agosto de 2026");
  });

  it("points to the history for the earlier rounds", async () => {
    com();
    await renderizar();
    expect(screen.getByRole("link", { name: "Ver o histórico" })).toHaveAttribute("href", "/historico");
    // com tudo na tela, não há o que carregar
    expect(screen.queryByRole("button", { name: "Carregar meses anteriores" })).not.toBeInTheDocument();
  });

  describe("carregar meses anteriores (#730)", () => {
    const CORTE = { mesInteiro: "2026-08", lidoAte: "2026-08-05T12:00:00Z" };
    const JULHO = conciliacao("jul", { competencia: "2026-07", divergencias: { divergente_valor: 2 } });
    const botao = (name = "Carregar meses anteriores") => screen.getByRole("button", { name });

    beforeEach(() => {
      carregarConciliacoesAnteriores.mockReset().mockResolvedValue({
        ok: true,
        dados: { conciliacoes: [SETEMBRO, AGOSTO, JULHO], corte: null },
      });
    });

    it("traz o que faltava, e contagens, filtro e busca passam a valer para a lista inteira", async () => {
      const user = userEvent.setup();
      com({ corte: CORTE });
      await renderizar();
      expect(screen.getByText("Os meses anteriores a agosto de 2026 ainda não foram carregados.")).toBeInTheDocument();
      // as contagens do topo dizem desde quando valem: pode haver pendência no que ainda não veio
      expect(screen.getByText("2 conciliações · 1 com pendência · desde agosto de 2026")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Todas (2)" }));
      await user.type(screen.getByRole("searchbox", { name: "Buscar por arquivo ou mês" }), "sicredi-jul");
      expect(folhas()).toHaveLength(0);

      await user.click(botao());

      // o botão que tinha o foco saiu: ele fica no aviso, e não volta ao topo da página
      expect(await screen.findByText("Todos os meses foram carregados.")).toHaveFocus();
      expect(carregarConciliacoesAnteriores).toHaveBeenCalledExactlyOnceWith(1);
      expect(folhas()).toHaveLength(1);
      expect(folhas()[0]).toHaveTextContent("sicredi-jul.ofx");
      expect(screen.getByRole("button", { name: "Todas (3)" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Com pendência (2)" })).toBeInTheDocument();
      expect(screen.getByText("3 conciliações · 2 com pendência")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Carregar meses anteriores" })).not.toBeInTheDocument();
    });

    it("se a carga falha, mantém a lista e tenta de novo o mesmo trecho", async () => {
      const user = userEvent.setup();
      com({ corte: CORTE });
      carregarConciliacoesAnteriores.mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce({ ok: false, status: 503, erro: "Indisponível" });
      await renderizar();

      await user.click(botao());
      expect(await screen.findByText("Não foi possível carregar os meses anteriores.")).toBeInTheDocument();
      expect(folhas()).toHaveLength(1);
      expect(screen.getByText("2 conciliações · 1 com pendência · desde agosto de 2026")).toBeInTheDocument();

      await user.click(botao("Tentar de novo"));
      expect(await screen.findByText("Não foi possível carregar os meses anteriores.")).toBeInTheDocument();
      await user.click(botao("Tentar de novo"));

      expect(await screen.findByText("Todos os meses foram carregados.")).toBeInTheDocument();
      expect(carregarConciliacoesAnteriores.mock.calls).toEqual([[1], [1], [1]]);
    });

    it("se ainda há mais para trás, o próximo clique lê mais longe, e o segundo clique durante a leitura não conta", async () => {
      const user = userEvent.setup();
      com({ corte: CORTE });
      let chegar!: () => void;
      carregarConciliacoesAnteriores.mockImplementationOnce(() => new Promise((resolve) => {
        chegar = () => resolve({ ok: true, dados: { conciliacoes: [SETEMBRO, AGOSTO, JULHO], corte: { ...CORTE, mesInteiro: "2026-07" } } });
      }));
      await renderizar();

      await user.click(botao());
      await user.click(botao("Carregando…"));
      chegar();

      expect(await screen.findByText("Os meses anteriores a julho de 2026 ainda não foram carregados.")).toBeInTheDocument();
      await user.click(botao());
      expect(await screen.findByText("Todos os meses foram carregados.")).toBeInTheDocument();
      expect(carregarConciliacoesAnteriores.mock.calls).toEqual([[1], [2]]);
    });

    it("quando a tela se relê, os meses carregados depois também são relidos", async () => {
      const user = userEvent.setup();
      com({ corte: CORTE });
      const tela = render(await DashboardPage());
      await user.click(botao());
      expect(await screen.findByText("3 conciliações · 2 com pendência")).toBeInTheDocument();

      // alguém decidiu as divergências de julho, e a tela foi atualizada
      carregarConciliacoesAnteriores.mockResolvedValue({
        ok: true,
        dados: { conciliacoes: [SETEMBRO, AGOSTO, conciliacao("jul", { competencia: "2026-07" })], corte: null },
      });
      com({ corte: CORTE });
      tela.rerender(await DashboardPage());

      expect(await screen.findByText("3 conciliações · 1 com pendência")).toBeInTheDocument();
      expect(carregarConciliacoesAnteriores.mock.calls).toEqual([[1], [1]]);
    });

    it("se a releitura falha, os meses carregados ficam, e o aviso não diz que falta carregar", async () => {
      const user = userEvent.setup();
      com({ corte: CORTE });
      const tela = render(await DashboardPage());
      await user.click(botao());
      await screen.findByText("Todos os meses foram carregados.");

      let falhar!: () => void;
      carregarConciliacoesAnteriores.mockImplementationOnce(() => new Promise((_, reject) => {
        falhar = () => reject(new Error("rede"));
      }));
      com({ corte: CORTE });
      tela.rerender(await DashboardPage());
      expect(screen.getByText("Atualizando os meses carregados…")).toBeInTheDocument();
      await user.click(botao("Carregando…"));
      expect(carregarConciliacoesAnteriores).toHaveBeenCalledTimes(2);
      falhar();

      expect(await screen.findByText("Não foi possível atualizar os meses carregados.")).toBeInTheDocument();
      expect(screen.getByText("3 conciliações · 2 com pendência")).toBeInTheDocument();

      let chegar!: () => void;
      carregarConciliacoesAnteriores.mockImplementationOnce(() => new Promise((resolve) => {
        chegar = () => resolve({ ok: true, dados: { conciliacoes: [SETEMBRO, AGOSTO, JULHO], corte: null } });
      }));
      await user.click(botao("Tentar de novo"));
      expect(screen.getByText("Atualizando os meses carregados…")).toBeInTheDocument();
      expect(screen.queryByText("Todos os meses foram carregados.")).not.toBeInTheDocument();
      chegar();
      expect(await screen.findByText("Todos os meses foram carregados.")).toBeInTheDocument();
      // o mesmo trecho nas três vezes: nada mais longe foi pedido
      expect(carregarConciliacoesAnteriores.mock.calls).toEqual([[1], [1], [1]]);
    });

    it("sem nenhum mês certo, diz no topo e no fim que a lista está incompleta", async () => {
      com({ corte: { mesInteiro: null, lidoAte: "2026-09-10T12:00:00Z" } });
      await renderizar();
      expect(screen.getByText("2 conciliações · 1 com pendência · lista incompleta")).toBeInTheDocument();
      expect(screen.getByText("Esta lista está incompleta: pode faltar o que foi conciliado até 10/09/2026.")).toBeInTheDocument();
      expect(botao()).toBeInTheDocument();
    });

    it("com a sessão vencida, vai ao login", async () => {
      const user = userEvent.setup();
      com({ corte: CORTE });
      carregarConciliacoesAnteriores.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." });
      await renderizar();
      await user.click(botao());
      await waitFor(() => expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/login/)));
    });
  });

  it("shows the empty state when there are no conciliações", async () => {
    com({ conciliacoes: [], emAndamento: null });
    await renderizar();
    expect(screen.getByRole("heading", { name: "Nenhuma conciliação ainda." })).toBeInTheDocument();
    expect(screen.getByText(/^Envie o extrato do banco e o do sistema\. .*o que foi conciliado e o que falta decidir\.$/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Nova conciliação" })).toHaveAttribute("href", "/conciliacoes/nova");
    // vazio é um convite: o mascote aponta para quem vai agir
    expect(document.querySelector("img")?.getAttribute("src")).toContain("mascote-explicando");
  });

  it("offers a retry when the backend fails", async () => {
    carregarConciliacoes.mockResolvedValue({ ok: false, status: 0, erro: SEM_SERVIDOR });
    await renderizar();
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar suas conciliações.");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
  });

  it("sends an expired session back to the login", async () => {
    carregarConciliacoes.mockResolvedValue({ ok: false, status: 401, erro: "Sua sessão expirou." });
    await expect(DashboardPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/login");
  });
});
