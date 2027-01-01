import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { Conciliacao, LinhaComparacao } from "@/lib/mock-data";
import { useDecisoes } from "./usar-decisoes";

const { registrarDecisao, justificarLinhas, decidirLinhas, empurrar } = vi.hoisted(() => ({
  registrarDecisao: vi.fn(), justificarLinhas: vi.fn(), decidirLinhas: vi.fn(), empurrar: vi.fn(),
}));
vi.mock("../acoes", () => ({ registrarDecisao, justificarLinhas, decidirLinhas, aprovarLote: vi.fn(), rejeitarLote: vi.fn() }));
vi.mock("@/lib/roteador", () => ({ useRoteador: () => ({ push: empurrar }) }));

const linha = (id: string): LinhaComparacao => ({
  id, chave: id, dataBanco: "2026-12-01", dataSistema: null, descricao: id, valorBanco: 10, valorSistema: null, status: "so_no_banco", decisao: null,
}) as unknown as LinhaComparacao;
const LINHAS = ["a", "b", "c"].map(linha);

function montar() {
  const conciliacao = { id: "11111111-1111-4111-8111-111111111111", extratoSistemaId: "s1", linhas: LINHAS } as unknown as Conciliacao;
  const leitura = {
    estado: { situacao: "pronta", conciliacao, real: true, rodadas: [] }, substituir: vi.fn(), recarregar: vi.fn(),
  };
  const aoConcluirLote = vi.fn();
  const aoContinuar = vi.fn();
  const { result } = renderHook(() =>
    useDecisoes({ conciliacao: leitura as never, rodada: 1, aoConcluirLote, aoContinuar }),
  );
  return { result, leitura, aoConcluirLote, aoContinuar };
}

beforeEach(() => vi.resetAllMocks());

describe("useDecisoes", () => {
  it("um lote por vez: o segundo espera o primeiro terminar", async () => {
    const primeiro = Promise.withResolvers<unknown>();
    justificarLinhas.mockReturnValueOnce(primeiro.promise);
    registrarDecisao.mockResolvedValue({ ok: true, dados: null });
    const { result, leitura, aoConcluirLote } = montar();

    let justificando!: Promise<string | null>;
    act(() => void (justificando = result.current.justificarSelecionadas(LINHAS, "Tarifa")));
    expect(result.current.andamento).toBe("");
    await act(() => result.current.marcarVisto(LINHAS));
    expect(registrarDecisao).not.toHaveBeenCalled();

    await act(async () => {
      primeiro.resolve({ ok: true, dados: { processadas: 3, porMotivo: { naoEncontrada: 0, naoDiverge: 0, repetida: 0, aprovada: 0 } } });
      await justificando;
    });
    expect(result.current.andamento).toBeNull();
    expect(result.current.aviso).toBe("3 linhas justificadas.");
    expect(aoConcluirLote).toHaveBeenCalledOnce();
    expect(leitura.recarregar).toHaveBeenCalledOnce();

    await act(() => result.current.marcarVisto(LINHAS));
    expect(registrarDecisao).toHaveBeenCalledTimes(3);
  });

  it("o lote pula a linha que a pessoa decidiu no meio dele", async () => {
    const primeira = Promise.withResolvers<unknown>();
    registrarDecisao.mockReturnValueOnce(primeira.promise).mockResolvedValue({ ok: true, dados: null });
    const { result, aoContinuar } = montar();

    let lote!: Promise<void>;
    act(() => void (lote = result.current.marcarVisto(LINHAS)));
    await act(() => result.current.decidirLinha(LINHAS[1], "justificada", "Tarifa"));
    await act(async () => {
      primeira.resolve({ ok: true, dados: null });
      await lote;
    });

    expect(registrarDecisao.mock.calls.map(([, chave, tipo]) => `${chave} ${tipo}`)).toEqual(["a conferida", "b justificada", "c conferida"]);
    expect(result.current.aviso).toBe("2 linhas marcadas como vistas. 1 recebeu outra decisão no meio do lote e ficou com ela.");
    expect(aoContinuar).toHaveBeenCalledOnce();
  });

  it("o segundo clique no círculo não manda o contrário por cima, e a recusa é dita", async () => {
    const gravacao = Promise.withResolvers<unknown>();
    registrarDecisao.mockReturnValueOnce(gravacao.promise);
    const { result, leitura } = montar();
    const semFoco = () => () => undefined;

    let primeiro!: Promise<void>;
    act(() => void (primeiro = result.current.conferir(LINHAS[0], semFoco)));
    await act(() => result.current.conferir(LINHAS[0], semFoco));
    expect(registrarDecisao).toHaveBeenCalledOnce();

    await act(async () => {
      gravacao.resolve({ ok: false, status: 409, erro: "O mês está fechado." });
      await primeiro;
    });
    await waitFor(() => expect(result.current.erro).toBe("O mês está fechado."));
    expect(leitura.recarregar).toHaveBeenCalledOnce();
  });
});
