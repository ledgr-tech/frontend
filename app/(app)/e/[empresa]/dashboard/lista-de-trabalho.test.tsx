import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Execucao, Fechamento } from "@/lib/adaptadores";
import type { StatusLinha } from "@/lib/mock-data";
import type { ConciliacaoNaLista } from "./lista";
import { ListaDeTrabalho } from "./lista-de-trabalho";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

function conciliacao(
  id: string,
  dados: {
    competencia: string;
    arquivoBanco: string;
    arquivoSistema: string;
    executadaEm: string;
    divergencias?: Partial<Record<StatusLinha, number>>;
  },
): ConciliacaoNaLista {
  const execucao: Execucao = {
    id: `e-${id}`,
    extratoBancoId: id,
    extratoSistemaId: `s-${id}`,
    arquivoBanco: dados.arquivoBanco,
    arquivoSistema: dados.arquivoSistema,
    executadaEm: dados.executadaEm,
    lancamentos: 20,
    acerto: 80,
    divergencias: dados.divergencias ?? { divergente_valor: 2 },
    toleranciaDias: 1,
    atual: true,
    justificadas: 0,
    periodoInicio: null,
  };
  return {
    extratoBancoId: id,
    extratoSistemaId: execucao.extratoSistemaId,
    arquivoBanco: execucao.arquivoBanco,
    arquivoSistema: execucao.arquivoSistema,
    competencia: dados.competencia,
    rodada: 1,
    rodadas: 1,
    execucao,
  };
}

const NOV_ITAU = conciliacao("nov-itau", {
  competencia: "2026-11",
  arquivoBanco: "Extrato Itaú 11.ofx",
  arquivoSistema: "bling-11.csv",
  executadaEm: "2026-11-25T15:00:00Z",
});
const NOV_SICREDI = conciliacao("nov-sicredi", {
  competencia: "2026-11",
  arquivoBanco: "sicredi-1126.ofx",
  arquivoSistema: "omie-1126.csv",
  executadaEm: "2026-11-20T15:00:00Z",
});
const SET_SICREDI = conciliacao("set-sicredi", {
  competencia: "2026-09",
  arquivoBanco: "sicredi-0926.ofx",
  arquivoSistema: "conta-azul-0926.csv",
  executadaEm: "2026-09-24T17:00:00Z",
});
const AGO_BRADESCO = conciliacao("ago-bradesco", {
  competencia: "2026-08",
  arquivoBanco: "bradesco-0826.ofx",
  arquivoSistema: "erp-0826.csv",
  executadaEm: "2026-08-28T12:00:00Z",
});

const CONCILIACOES = [NOV_ITAU, NOV_SICREDI, SET_SICREDI, AGO_BRADESCO];

const FECHAMENTO_AGOSTO: Fechamento = {
  competencia: "2026-08",
  estado: "fechado",
  ressalva: null,
  fechadoPor: "Maria Financeiro",
  fechadoEm: "2026-09-05T16:33:00Z",
  reabertoPor: null,
  reabertoEm: null,
};

function renderizar(fechamentos: Fechamento[] | null = [FECHAMENTO_AGOSTO]) {
  return render(
    <ListaDeTrabalho
      conciliacoes={CONCILIACOES}
      fechamentos={fechamentos}
      parcial={false}
      emAndamento={{ extratoBancoId: NOV_ITAU.extratoBancoId, batem: 18, pedemDecisao: 2, justificadas: 0, conferidas: 0 }}
    />,
  );
}

function campoDeBusca() {
  return screen.getByRole("searchbox", { name: "Buscar por arquivo ou mês" });
}

function folhas() {
  return [...document.querySelectorAll<HTMLElement>("button.conc-folha")];
}

function previa() {
  return screen.getByRole("complementary", { name: "Conciliação escolhida" });
}

beforeEach(() => window.history.replaceState(null, "", "/dashboard"));

it("carregar meses anteriores não troca o filtro, e recarregar a página abre no que foi escolhido (#730)", async () => {
  const user = userEvent.setup();
  const lista = (conciliacoes: ConciliacaoNaLista[]) => (
    <ListaDeTrabalho conciliacoes={conciliacoes} naAbertura={conciliacoes.slice(0, 1)} fechamentos={[]} parcial emAndamento={null} />
  );
  const semPendencia = conciliacao("ok", { competencia: "2026-11", arquivoBanco: "b.ofx", arquivoSistema: "s.csv", executadaEm: "2026-12-01T12:00:00Z", divergencias: {} });
  // na abertura nada pede decisão: a tela abre em "Todas"
  const tela = render(lista([semPendencia]));
  tela.rerender(lista([semPendencia, SET_SICREDI]));
  const filtros = within(screen.getByRole("group", { name: "Filtrar conciliações" }));
  expect(filtros.getByRole("button", { name: "Todas (2)" })).toHaveAttribute("aria-pressed", "true");

  // "Com pendência" não é onde a página abre de novo, então precisa ir para o endereço
  await user.click(filtros.getByRole("button", { name: "Com pendência (1)" }));
  expect(window.location.search).toBe("?filtro=pendentes");
});

it("com um lançamento só, a folha diz “1 de 1 conciliado” (#734)", () => {
  const semPendencia = conciliacao("ok", { competencia: "2026-11", arquivoBanco: "b.ofx", arquivoSistema: "s.csv", executadaEm: "2026-12-01T12:00:00Z", divergencias: {} });
  const umLancamento = { ...semPendencia, execucao: { ...semPendencia.execucao, lancamentos: 1 } };
  render(<ListaDeTrabalho conciliacoes={[umLancamento]} fechamentos={[]} parcial={false} emAndamento={null} />);
  expect(screen.getByText("1 de 1 conciliado")).toBeInTheDocument();
});

it("sem pendência, diz só que nenhuma divergência espera decisão: pode haver extrato sem par no mês (#734)", async () => {
  const semPendencia = conciliacao("ok", { competencia: "2026-11", arquivoBanco: "b.ofx", arquivoSistema: "s.csv", executadaEm: "2026-12-01T12:00:00Z", divergencias: {} });
  render(<ListaDeTrabalho conciliacoes={[semPendencia]} fechamentos={[]} parcial={false} emAndamento={null} />);
  await userEvent.setup().click(screen.getByRole("button", { name: "Com pendência (0)" }));
  expect(screen.getByText("Nos meses abertos, nenhuma divergência espera decisão.")).toBeInTheDocument();
});

it("a cada tecla da busca, as folhas que continuam na tela não são redesenhadas: podem ser mil (#730)", async ({ onTestFinished }) => {
  const user = userEvent.setup();
  renderizar();
  await user.click(screen.getByRole("button", { name: /^Todas/ }));
  const contagem = vi.spyOn(await import("../historico/execucoes"), "conciliados");
  onTestFinished(() => { contagem.mockRestore(); });

  await user.type(campoDeBusca(), "ofx");

  expect(folhas()).toHaveLength(CONCILIACOES.length);
  // só a prévia, que mostra a escolhida, conta de novo
  expect(contagem.mock.calls.filter(([execucao]) => execucao !== NOV_ITAU.execucao)).toEqual([]);
});

it("com meses por carregar, não diz que tudo está fechado: a pendência pode estar no que não veio (#730)", async () => {
  window.history.replaceState(null, "", "/dashboard?filtro=pendentes");
  const lista = (parcial: boolean) => (
    <ListaDeTrabalho conciliacoes={[AGO_BRADESCO]} fechamentos={[FECHAMENTO_AGOSTO]} parcial={parcial} emAndamento={null} />
  );
  const tela = render(lista(true));
  expect(screen.getByText("Todos os meses carregados estão fechados.")).toBeInTheDocument();

  tela.rerender(lista(false));
  expect(screen.getByText("Todos os meses desta lista estão fechados.")).toBeInTheDocument();
});

it("com meses por carregar, filtro e busca vazios falam só do que foi carregado (#730)", async () => {
  const user = userEvent.setup();
  render(<ListaDeTrabalho conciliacoes={[SET_SICREDI]} fechamentos={[]} parcial emAndamento={null} />);

  await user.click(screen.getByRole("button", { name: "Mês fechado (0)" }));
  // pode haver mês fechado entre os que faltam carregar
  expect(screen.queryByText("Nenhum mês fechado ainda.")).not.toBeInTheDocument();
  expect(screen.getByText("Nenhuma conciliação em “Mês fechado” nos meses carregados.")).toBeInTheDocument();

  const busca = screen.getByRole("searchbox", { name: "Buscar por arquivo ou mês" });
  await user.type(busca, "janeiro");
  expect(screen.getByText("Nenhuma conciliação em “Mês fechado” bate com “janeiro” nos meses carregados.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Todas (1)" }));
  expect(screen.getByText("Nenhuma conciliação bate com “janeiro” nos meses carregados.")).toBeInTheDocument();
});

it("abre no filtro do endereço, e a escolha vai para lá sem a busca (#714)", async () => {
  window.history.replaceState(null, "", "/dashboard?filtro=fechadas");
  const user = userEvent.setup();
  renderizar();
  const filtros = within(screen.getByRole("group", { name: "Filtrar conciliações" }));
  expect(filtros.getByRole("button", { name: /^Mês fechado/ })).toHaveAttribute("aria-pressed", "true");
  expect(folhas()).toHaveLength(1);

  await user.click(filtros.getByRole("button", { name: /^Todas/ }));
  await user.type(campoDeBusca(), "itau");
  expect(window.location.search).toBe("?filtro=todas");

  // "Com pendência" é onde esta lista já abre
  await user.click(filtros.getByRole("button", { name: /^Com pendência/ }));
  expect(window.location.search).toBe("");
});

describe("ListaDeTrabalho — busca (#647)", () => {
  it("filtra pelo arquivo do banco mantendo as contagens das pílulas", async () => {
    const user = userEvent.setup();
    renderizar();

    const grupo = screen.getByRole("group", { name: "Filtrar conciliações" });
    const pilulasAntes = within(grupo)
      .getAllByRole("button")
      .map((botao) => botao.textContent);

    await user.type(campoDeBusca(), "itau");

    expect(folhas()).toHaveLength(1);
    expect(folhas()[0]).toHaveAccessibleName(expect.stringContaining("Extrato Itaú 11.ofx"));
    expect(
      within(grupo)
        .getAllByRole("button")
        .map((botao) => botao.textContent),
    ).toEqual(pilulasAntes);
  });

  it("filtra pelo mês atualizando a prévia e também pelo arquivo do sistema", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.type(campoDeBusca(), "setembro");

    expect(folhas()).toHaveLength(1);
    expect(folhas()[0]).toHaveAccessibleName(expect.stringContaining("sicredi-0926.ofx"));
    expect(previa()).toHaveTextContent("Setembro de 2026");

    await user.clear(campoDeBusca());
    await user.type(campoDeBusca(), "conta-azul");

    expect(folhas()).toHaveLength(1);
    expect(folhas()[0]).toHaveAccessibleName(expect.stringContaining("conta-azul-0926.csv"));
  });

  it("combina a busca com a pílula ativa e mantém o termo ao trocar de pílula", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.type(campoDeBusca(), "agosto");

    expect(folhas()).toHaveLength(0);
    expect(screen.getByText("Nenhuma conciliação em “Com pendência” bate com “agosto”.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Todas (4)" }));

    expect(folhas()).toHaveLength(1);
    expect(folhas()[0]).toHaveAccessibleName(expect.stringContaining("bradesco-0826.ofx"));
    expect(campoDeBusca()).toHaveValue("agosto");
  });

  it("mostra o vazio da busca em Todas sem prévia e limpa devolvendo o foco ao campo", async () => {
    const user = userEvent.setup();
    renderizar();

    await user.click(screen.getByRole("button", { name: "Todas (4)" }));
    await user.type(campoDeBusca(), "santander");

    expect(screen.getByText("Nenhuma conciliação bate com “santander”.")).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: "Conciliação escolhida" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpar busca" }));

    expect(campoDeBusca()).toHaveValue("");
    expect(campoDeBusca()).toHaveFocus();
    expect(folhas()).toHaveLength(4);
  });

  it("troca a escolhida só quando a busca a esconde e a mantém quando continua à vista", async () => {
    const user = userEvent.setup();
    renderizar();

    // escolhe a terceira folha (setembro), que não é a primeira da fila
    await user.click(folhas()[2]);
    expect(folhas()[2]).toHaveAttribute("aria-pressed", "true");
    expect(previa()).toHaveTextContent("Setembro de 2026");

    // esconder a escolhida passa a seleção e a prévia para a primeira à vista
    await user.type(campoDeBusca(), "itau");
    expect(folhas()).toHaveLength(1);
    expect(folhas()[0]).toHaveAttribute("aria-pressed", "true");
    expect(previa()).toHaveTextContent("Novembro de 2026");
    expect(previa()).toHaveTextContent("Extrato Itaú 11.ofx");

    // buscar algo que mantém a escolhida à vista preserva a escolha, mesmo não sendo a primeira
    await user.clear(campoDeBusca());
    await user.type(campoDeBusca(), "sicredi");
    expect(folhas()).toHaveLength(2);
    expect(folhas()[0]).toHaveAttribute("aria-pressed", "false");
    expect(folhas()[1]).toHaveAttribute("aria-pressed", "true");
    expect(previa()).toHaveTextContent("Setembro de 2026");
  });

  it("mantém o vazio padrão sem busca e ignora termos só com espaços", async () => {
    const user = userEvent.setup();
    renderizar([]);

    await user.click(screen.getByRole("button", { name: "Mês fechado (0)" }));
    expect(screen.getByText("Nenhum mês fechado ainda.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Limpar busca" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Todas (4)" }));
    await user.type(campoDeBusca(), "   ");
    expect(folhas()).toHaveLength(4);
  });

  it("orienta a ver os meses fechados quando não há mês aberto na lista", async () => {
    const user = userEvent.setup();
    renderizar(["2026-08", "2026-09", "2026-11"].map((competencia) => ({ ...FECHAMENTO_AGOSTO, competencia })));

    for (const filtro of ["Sem pendência", "Com pendência"]) {
      await user.click(screen.getByRole("button", { name: `${filtro} (0)` }));
      expect(screen.getByText("Todos os meses desta lista estão fechados.")).toBeInTheDocument();
      expect(screen.getByText("Para ver as conciliações, escolha “Mês fechado”.")).toBeInTheDocument();
    }

    await user.click(screen.getByRole("button", { name: "Mês fechado (4)" }));
    expect(folhas()).toHaveLength(4);
  });

  it("mantém a busca funcionando mesmo sem a lista de fechamentos", async () => {
    const user = userEvent.setup();
    renderizar(null);

    expect(screen.queryByRole("group", { name: "Filtrar conciliações" })).not.toBeInTheDocument();
    expect(campoDeBusca()).toBeInTheDocument();

    await user.type(campoDeBusca(), "bradesco");
    expect(folhas()).toHaveLength(1);
    expect(folhas()[0]).toHaveAccessibleName(expect.stringContaining("bradesco-0826.ofx"));
  });
});
