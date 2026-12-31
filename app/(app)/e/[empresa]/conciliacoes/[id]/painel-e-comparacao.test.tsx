import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Fechamento } from "@/lib/adaptadores";
import type { Conciliacao, Decisao } from "@/lib/mock-data";
import ConciliacaoPage from "./page";
import * as pedacos from "./pedacos";
import PainelDaLinha from "./@painel/(.)[linha]/page";

// hoisted porque a fábrica do vi.mock roda antes das declarações do módulo
const rota = vi.hoisted(() => ({ id: "conc-1", busca: "" }));
const navegar = vi.hoisted(() => ({ push: vi.fn(), back: vi.fn() }));
const podeFechar = vi.hoisted(() => ({ valor: true }));
const nomeLogado = vi.hoisted(() => ({ valor: "" }));

vi.mock("../../conta", async (original) => ({
  ...(await original<typeof import("../../conta")>()),
  usePodeFechar: () => podeFechar.valor,
  useNome: () => nomeLogado.valor,
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: rota.id, linha: "lc-2" }),
  useSearchParams: () => new URLSearchParams(rota.busca),
  useRouter: () => ({ push: navegar.push, back: navegar.back }),
}));

const carregarConciliacao = vi.fn();
const registrarDecisao = vi.fn();
const explicarDivergencia = vi.fn();
const decidirLinhas = vi.fn();
const justificarLinhas = vi.fn();
const aprovarLote = vi.fn();
const rejeitarLote = vi.fn();

vi.mock("../acoes", () => ({
  // um backend anterior ao #196: sem a rota dos fatos, o painel segue como estava
  carregarDetalhesDaDivergencia: async () => ({ ok: false, status: 404, erro: "Não encontrada." }),
  carregarConciliacao: (...args: unknown[]) => carregarConciliacao(...args),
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

const BANCO = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const SISTEMA = "7a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d";

const buscarConciliacao = vi.fn();
const registrarDecisaoNoMock = vi.fn();
const aceitarValorDoBanco = vi.fn();
const restaurarLinha = vi.fn();

vi.mock("@/lib/mock-data", () => ({
  buscarConciliacao: (id: string) => buscarConciliacao(id),
  registrarDecisaoNoMock: (...args: unknown[]) => registrarDecisaoNoMock(...args),
  aceitarValorDoBanco: (id: string, linha: string) => aceitarValorDoBanco(id, linha),
  restaurarLinha: (id: string, linha: unknown) => restaurarLinha(id, linha),
  formatarMoeda: (valor: number) =>
    valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
}));

const FECHADO: Fechamento = {
  competencia: "2026-09",
  estado: "fechado",
  ressalva: "Pendências conhecidas.",
  fechadoPor: "Maria Financeiro",
  fechadoEm: "2026-10-06T15:20:00Z",
  reabertoPor: null,
  reabertoEm: null,
};

const vigente = {
  numero: 1,
  total: 1,
  extratoSistemaId: SISTEMA,
  arquivoSistema: "erp-setembro.csv",
  executadaEm: "2026-09-29T17:02:00Z",
  periodoInicio: "2026-09-01",
};

const linhaBatida = {
  id: "lc-1",
  chave: "lb-1",
  descricao: "Pagamento Vale Verde",
  data: "02/09",
  dataISO: "2026-09-02",
  valorBanco: 7300,
  valorSistema: 7300,
  status: "match_exato" as const,
  explicacao: null,
  historico: [],
  decisao: null,
};

const pontaBanco = {
  id: "lc-2",
  chave: "lb-2",
  descricao: "Boleto Aço Norte Bobinas",
  data: "04/09",
  dataISO: "2026-09-04",
  valorBanco: 12640,
  valorSistema: null,
  status: "divergente_valor" as const,
  explicacao: "Sem par exato.",
  historico: [],
  decisao: null,
};

const pontaSistema = {
  id: "lc-9",
  chave: "ls-9",
  descricao: "Pagamento Aço Norte",
  data: "04/09",
  dataISO: "2026-09-04",
  dataSistema: "04/09",
  valorBanco: null,
  valorSistema: 12604,
  status: "divergente_valor" as const,
  explicacao: null,
  historico: [],
  decisao: null,
};

const aceitoPendente: Decisao = {
  tipo: "valor_do_banco_aceito",
  texto: null,
  autor: "Ana",
  em: "2026-09-30T13:12:00Z",
  rodada: 1,
  situacao: "pendente",
  loteId: "l1",
  loteTamanho: 2,
};

function dadosDaConciliacao(
  fechamento: Fechamento | null,
  decisaoDasPontas: Decisao | null = null,
) {
  const conciliacao: Conciliacao = {
    id: BANCO,
    extratoSistemaId: SISTEMA,
    mes: "Setembro 2026",
    status: "em_andamento",
    linhas: [
      linhaBatida,
      { ...pontaBanco, decisao: decisaoDasPontas },
      { ...pontaSistema, decisao: decisaoDasPontas },
    ],
  };
  return {
    ok: true as const,
    dados: {
      conciliacao,
      truncada: false,
      rodada: vigente,
      rodadas: [vigente],
      mudancas: null,
      fechamento,
      fechamentoIndisponivel: false,
    },
  };
}

// o que a tela baixa depois da abertura chega antes dos testes, como para quem já está nela
beforeAll(() => Promise.all(Object.values(pedacos).map((pedaco) => pedaco.preparar())), 30_000);

describe("comparação e detalhe no painel abertos juntos (#603)", () => {
  beforeEach(() => {
    rota.id = BANCO;
    rota.busca = `sistema=${SISTEMA}`;
    podeFechar.valor = true;
    nomeLogado.valor = "";
    window.history.replaceState(null, "", "/");
    window.localStorage.clear();
    delete document.documentElement.dataset.densidade;
    navegar.push.mockReset();
    navegar.back.mockReset();
    carregarConciliacao.mockReset();
    registrarDecisao.mockReset();
    explicarDivergencia.mockReset();
    decidirLinhas.mockReset();
    justificarLinhas.mockReset();
    aprovarLote.mockReset();
    rejeitarLote.mockReset();
    buscarConciliacao.mockReset();
    registrarDecisaoNoMock.mockReset();
    aceitarValorDoBanco.mockReset();
    restaurarLinha.mockReset();
  });

  it("relê a comparação atrás do painel quando o detalhe recebe 409 de mês fechado e esconde Enviar nova versão", async () => {
    let mesFechado = false;
    carregarConciliacao.mockImplementation(async () =>
      dadosDaConciliacao(mesFechado ? FECHADO : null),
    );
    const user = userEvent.setup();

    const { rerender } = render(
      <>
        <ConciliacaoPage />
        <PainelDaLinha />
      </>,
    );

    expect(
      await screen.findByRole("button", { name: "Enviar nova versão do extrato do sistema" }, { timeout: 5000 }),
    ).toBeInTheDocument();

    const painel = screen.getByRole("dialog", { name: "Detalhe do lançamento" });
    await user.click(await within(painel).findByRole("button", { name: "Aceitar valor do banco" }));
    const formulario = within(painel).getByRole("form", { name: "Aceitar o valor do banco" });
    expect(within(formulario).getByRole("button", { name: "Confirmar" })).toBeInTheDocument();

    // outra aba fecha o mês antes da confirmação no painel
    mesFechado = true;
    registrarDecisao.mockResolvedValue({
      ok: false,
      status: 409,
      erro: "Este mês está fechado. Reabra o mês para mudar as decisões.",
    });

    await user.click(within(formulario).getByRole("button", { name: "Confirmar" }));

    const aviso = await screen.findByRole("status", { name: "Mês fechado" });
    expect(within(aviso).getByRole("link", { name: "Ver o fechamento" })).toHaveAttribute(
      "href",
      expect.stringContaining("/fechamentos?mes=2026-09"),
    );
    expect(
      screen.queryByRole("button", { name: "Enviar nova versão do extrato do sistema" }),
    ).not.toBeInTheDocument();

    // o detalhe mostra o erro do 409 dentro do formulário, que continua aberto com "Confirmar" (comportamento do develop)
    expect(
      within(formulario).getByText("Este mês está fechado. Reabra o mês para mudar as decisões."),
    ).toBeInTheDocument();
    expect(within(formulario).getByRole("button", { name: "Confirmar" })).toBeInTheDocument();

    // ao sair do formulário, "Aceitar valor do banco" não volta porque o detalhe também releu o fechamento
    await user.click(within(formulario).getByRole("button", { name: "Voltar" }));
    expect(
      within(painel).queryByRole("button", { name: "Aceitar valor do banco" }),
    ).not.toBeInTheDocument();

    // o painel fecha (como router.back()): a comparação segue sem o botão e com o aviso
    rerender(<ConciliacaoPage />);
    expect(
      screen.queryByRole("button", { name: "Enviar nova versão do extrato do sistema" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Mês fechado" })).toBeInTheDocument();

    // nenhuma escrita indevida além da tentativa que recebeu 409
    expect(registrarDecisao).toHaveBeenCalledTimes(1);
    expect(decidirLinhas).not.toHaveBeenCalled();
    expect(justificarLinhas).not.toHaveBeenCalled();
    expect(aprovarLote).not.toHaveBeenCalled();
    expect(rejeitarLote).not.toHaveBeenCalled();
    expect(registrarDecisaoNoMock).not.toHaveBeenCalled();
  });

  it("relê o detalhe no painel quando a comparação recebe 409 de mês fechado e esconde Aceitar valor do banco", async () => {
    let mesFechado = false;
    carregarConciliacao.mockImplementation(async () =>
      dadosDaConciliacao(mesFechado ? FECHADO : null),
    );
    const user = userEvent.setup();

    render(
      <>
        <ConciliacaoPage />
        <PainelDaLinha />
      </>,
    );

    const painel = screen.getByRole("dialog", { name: "Detalhe do lançamento" });
    expect(
      await within(painel).findByRole("button", { name: "Aceitar valor do banco" }),
    ).toBeInTheDocument();
    const marcarOutra = await screen.findByRole("button", {
      name: "Marcar Pagamento Aço Norte como conferida",
    });

    mesFechado = true;
    registrarDecisao.mockResolvedValue({
      ok: false,
      status: 409,
      erro: "Este mês está fechado. Reabra o mês para mudar as decisões.",
    });

    await user.click(marcarOutra);

    await waitFor(() => {
      expect(
        within(painel).queryByRole("button", { name: "Aceitar valor do banco" }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole("status", { name: "Mês fechado" })).toBeInTheDocument();
  });

  it("não relê nenhuma das telas quando o detalhe recebe 422 sem conflito de mês fechado", async () => {
    carregarConciliacao.mockImplementation(async () => dadosDaConciliacao(null));
    const user = userEvent.setup();

    render(
      <>
        <ConciliacaoPage />
        <PainelDaLinha />
      </>,
    );

    expect(
      await screen.findByRole("button", { name: "Enviar nova versão do extrato do sistema" }),
    ).toBeInTheDocument();
    const painel = screen.getByRole("dialog", { name: "Detalhe do lançamento" });
    await user.click(await within(painel).findByRole("button", { name: "Aceitar valor do banco" }));
    expect(carregarConciliacao).toHaveBeenCalledTimes(2);

    registrarDecisao.mockResolvedValue({
      ok: false,
      status: 422,
      erro: "Só dá para aceitar o valor do banco em “Valor diverge”.",
    });

    await user.click(within(painel).getByRole("button", { name: "Confirmar" }));

    expect(
      await within(painel).findByText("Só dá para aceitar o valor do banco em “Valor diverge”."),
    ).toBeInTheDocument();
    expect(carregarConciliacao).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole("button", { name: "Enviar nova versão do extrato do sistema" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Mês fechado" })).not.toBeInTheDocument();
  });

  it("relê a comparação quando o detalhe aceita o valor do banco com sucesso e atualiza as duas pontas", async () => {
    let decisaoDasPontas: Decisao | null = null;
    carregarConciliacao.mockImplementation(async () =>
      dadosDaConciliacao(null, decisaoDasPontas),
    );
    const user = userEvent.setup();

    render(
      <>
        <ConciliacaoPage />
        <PainelDaLinha />
      </>,
    );

    expect(
      await screen.findByRole("button", { name: "Enviar nova versão do extrato do sistema" }),
    ).toBeInTheDocument();
    const painel = screen.getByRole("dialog", { name: "Detalhe do lançamento" });
    await user.click(await within(painel).findByRole("button", { name: "Aceitar valor do banco" }));
    expect(carregarConciliacao).toHaveBeenCalledTimes(2);

    registrarDecisao.mockImplementation(async () => {
      decisaoDasPontas = aceitoPendente;
      return { ok: true, dados: aceitoPendente };
    });

    await user.click(within(painel).getByRole("button", { name: "Confirmar" }));

    await waitFor(() => expect(carregarConciliacao).toHaveBeenCalledTimes(4));
    // a comparação atrás do painel passa a refletir as duas pontas aguardando aprovação
    expect(await screen.findByRole("button", { name: "Aguardando aprovação (2)" })).toBeInTheDocument();
    expect(
      screen.getAllByText("Valor diverge na mesma data · valor do banco aceito, aguardando aprovação"),
    ).toHaveLength(2);
    expect(screen.queryByText("Valor diverge")).not.toBeInTheDocument();
  });
});
