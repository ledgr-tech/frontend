import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { Fechamento } from "@/lib/adaptadores";
import type { Conciliacao, LinhaComparacao } from "@/lib/mock-data";
import { useConciliacao } from "./usar-conciliacao";

const push = vi.fn();
vi.mock("@/lib/roteador", () => ({
  useRoteador: () => ({ push }),
}));

const carregarConciliacaoEmRodadas = vi.fn();
const carregarMaisLinhas = vi.fn();
vi.mock("./acoes", () => ({
  carregarMaisLinhas: (...args: unknown[]) => carregarMaisLinhas(...args),
  carregarConciliacaoEmRodadas: (...args: unknown[]) => carregarConciliacaoEmRodadas(...args),
}));

const buscarConciliacao = vi.fn();
vi.mock("@/lib/mock-data", () => ({
  buscarConciliacao: (id: string) => buscarConciliacao(id),
}));

const BANCO_A = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const BANCO_B = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

const FECHADO: Fechamento = {
  competencia: "2026-09",
  estado: "fechado",
  ressalva: "Pendências conhecidas.",
  fechadoPor: "Maria Financeiro",
  fechadoEm: "2026-10-06T15:20:00Z",
  reabertoPor: null,
  reabertoEm: null,
};

function respostaPronta(id: string, fechamento: Fechamento | null = null) {
  const conciliacao: Conciliacao = {
    id,
    mes: "Setembro 2026",
    status: "em_andamento",
    linhas: [],
  };
  return {
    ok: true as const,
    dados: {
      conciliacao,
      truncada: false,
      rodada: null,
      rodadas: [],
      mudancas: null,
      fechamento,
      fechamentoIndisponivel: false,
    },
  };
}

describe("continuação da comparação", () => {
  function linha(id: string, chave = "repetida"): LinhaComparacao {
    return { id, chave, data: "", descricao: id, valorBanco: null, valorSistema: 1, status: "match_exato",
      explicacao: null, historico: [] };
  }

  function parcial(id: string) {
    const resposta = respostaPronta(id);
    resposta.dados.conciliacao.linhas = [linha("a"), linha("b", "repetida#2")];
    resposta.dados.conciliacao.extratoSistemaId = BANCO_B;
    return { ok: true, dados: { ...resposta.dados, truncada: true, totalLinhas: 4 } };
  }

  beforeEach(() => {
    carregarConciliacaoEmRodadas.mockReset().mockImplementation(async (id: string) => parcial(id));
    carregarMaisLinhas.mockReset();
    push.mockReset();
  });

  it("permite repetir após falha, preserva a seleção por chave e recalcula o mês pelo banco", async () => {
    carregarMaisLinhas.mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce({
      ok: true, dados: { anterior: "b", linhas: [
        linha("c"), { ...linha("d"), dataISO: "2026-08-01", valorBanco: 10, camposBanco: [] },
      ] },
    });
    const { result } = renderHook(() => useConciliacao(BANCO_A));
    await waitFor(() => expect(result.current.estado.situacao).toBe("pronta"));
    await act(async () => { await result.current.carregarMais(); });
    expect(result.current.estado).toMatchObject({ continuacao: "falhou", truncada: true });
    await act(async () => { await result.current.carregarMais(); });
    expect(carregarMaisLinhas).toHaveBeenCalledWith(BANCO_A, BANCO_B, 2, 4);
    expect(result.current.estado).toMatchObject({
      truncada: false, conciliacao: { mes: expect.stringMatching(/agosto/i), linhas: [
        { chave: "repetida" }, { chave: "repetida#2" }, { chave: "repetida#3" }, { chave: "repetida#4" },
      ] },
    });
  });

  it.each([["x", "c"], ["b", "a"]])("recusa borda deslocada ou ID repetido (%s, %s)", async (anterior, id) => {
    carregarMaisLinhas.mockResolvedValue({ ok: true, dados: { anterior, linhas: [linha(id)] } });
    const { result } = renderHook(() => useConciliacao(BANCO_A));
    await waitFor(() => expect(result.current.estado.situacao).toBe("pronta"));
    await act(async () => { await result.current.carregarMais(); });
    expect(result.current.estado).toMatchObject({
      continuacao: "mudou", truncada: true, conciliacao: { linhas: [{ id: "a" }, { id: "b" }] },
    });
  });

  it.each(["empresa", "rodada"])("ignora clique duplo e resposta anterior ao trocar de %s", async (troca) => {
    let responder!: (valor: unknown) => void;
    carregarMaisLinhas.mockReturnValue(new Promise((resolve) => { responder = resolve; }));
    const { result, rerender } = renderHook(
      (id: string) => useConciliacao(BANCO_A, troca === "rodada" ? id : BANCO_B, troca === "empresa" ? id : BANCO_B),
      { initialProps: BANCO_B },
    );
    await waitFor(() => expect(result.current.estado.situacao).toBe("pronta"));
    act(() => { result.current.carregarMais(); result.current.carregarMais(); });
    expect(carregarMaisLinhas).toHaveBeenCalledTimes(1);
    rerender(BANCO_A);
    await waitFor(() => expect(result.current.estado).not.toHaveProperty("continuacao"));
    await act(async () => { responder({ ok: true, dados: { anterior: "b", linhas: [linha("c"), linha("d")] } }); });
    expect(result.current.estado).toMatchObject({ truncada: true, conciliacao: { linhas: [{ id: "a" }, { id: "b" }] } });
  });
});

describe("useConciliacao — sincronia de recarregar entre telas da mesma conciliação (#603)", () => {
  beforeEach(() => {
    push.mockReset();
    carregarConciliacaoEmRodadas.mockReset();
    buscarConciliacao.mockReset();
  });

  it("relê todas as instâncias montadas do mesmo id quando uma chama recarregar", async () => {
    let fechamento: Fechamento | null = null;
    carregarConciliacaoEmRodadas.mockImplementation(async (id: string) => respostaPronta(id, fechamento));

    const primeira = renderHook(() => useConciliacao(BANCO_A));
    const segunda = renderHook(() => useConciliacao(BANCO_A));

    await waitFor(() => {
      expect(primeira.result.current.estado.situacao).toBe("pronta");
      expect(segunda.result.current.estado.situacao).toBe("pronta");
    });
    expect(carregarConciliacaoEmRodadas).toHaveBeenCalledTimes(2);

    fechamento = FECHADO;
    act(() => {
      primeira.result.current.recarregar();
    });

    await waitFor(() => {
      expect(carregarConciliacaoEmRodadas).toHaveBeenCalledTimes(4);
      expect(primeira.result.current.estado).toMatchObject({ situacao: "pronta", fechamento: FECHADO });
      expect(segunda.result.current.estado).toMatchObject({ situacao: "pronta", fechamento: FECHADO });
    });
  });

  it("não relê uma instância montada com outro id", async () => {
    let fechamentoA: Fechamento | null = null;
    carregarConciliacaoEmRodadas.mockImplementation(async (id: string) =>
      respostaPronta(id, id === BANCO_A ? fechamentoA : null),
    );

    const telaA = renderHook(() => useConciliacao(BANCO_A));
    const telaB = renderHook(() => useConciliacao(BANCO_B));

    await waitFor(() => {
      expect(telaA.result.current.estado.situacao).toBe("pronta");
      expect(telaB.result.current.estado.situacao).toBe("pronta");
    });

    fechamentoA = FECHADO;
    act(() => {
      telaA.result.current.recarregar();
    });

    await waitFor(() => {
      expect(telaA.result.current.estado).toMatchObject({ situacao: "pronta", fechamento: FECHADO });
    });

    const chamadasA = carregarConciliacaoEmRodadas.mock.calls.filter(([id]) => id === BANCO_A);
    const chamadasB = carregarConciliacaoEmRodadas.mock.calls.filter(([id]) => id === BANCO_B);
    expect(chamadasA).toHaveLength(2);
    expect(chamadasB).toHaveLength(1);
    expect(telaB.result.current.estado).toMatchObject({ situacao: "pronta", fechamento: null });
  });

  it("uma instância sozinha relê exatamente uma vez ao chamar recarregar", async () => {
    carregarConciliacaoEmRodadas.mockImplementation(async (id: string) => respostaPronta(id));

    const unica = renderHook(() => useConciliacao(BANCO_A));
    await waitFor(() => expect(unica.result.current.estado.situacao).toBe("pronta"));
    expect(carregarConciliacaoEmRodadas).toHaveBeenCalledTimes(1);

    act(() => {
      unica.result.current.recarregar();
    });

    await waitFor(() => expect(carregarConciliacaoEmRodadas).toHaveBeenCalledTimes(2));
    expect(carregarConciliacaoEmRodadas).toHaveBeenCalledTimes(2);
  });

  it("recarregar de uma instância já desmontada ainda relê a outra montada, sem chamar na desmontada", async () => {
    let fechamento: Fechamento | null = null;
    carregarConciliacaoEmRodadas.mockImplementation(async (id: string) => respostaPronta(id, fechamento));

    const painel = renderHook(() => useConciliacao(BANCO_A));
    const comparacao = renderHook(() => useConciliacao(BANCO_A));

    await waitFor(() => {
      expect(painel.result.current.estado.situacao).toBe("pronta");
      expect(comparacao.result.current.estado.situacao).toBe("pronta");
    });
    expect(carregarConciliacaoEmRodadas).toHaveBeenCalledTimes(2);

    // o painel fechou antes de a resposta chegar e ainda dispara recarregar
    const recarregarDoPainel = painel.result.current.recarregar;
    painel.unmount();

    fechamento = FECHADO;
    act(() => {
      recarregarDoPainel();
    });

    await waitFor(() => {
      expect(comparacao.result.current.estado).toMatchObject({ situacao: "pronta", fechamento: FECHADO });
    });
    // só a comparação relê: 2 iniciais + 1 dela
    expect(carregarConciliacaoEmRodadas).toHaveBeenCalledTimes(3);
  });
});
