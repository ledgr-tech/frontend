import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Conciliacao, LinhaComparacao } from "@/lib/mock-data";
import {
  aceitarValorEmLote,
  linhasParaAceite,
  linhasParaVisto,
  marcarVistoEmLote,
  resumoDoAceiteEmLote,
  textoDoAceiteEmLote,
  textoDoVistoEmLote,
} from "./acoes-em-lote";

vi.mock("./decidir", () => ({
  decidir: vi.fn(),
}));
vi.mock("./aceite-do-valor", async (original) => ({
  ...(await original<typeof import("./aceite-do-valor")>()),
  aceitarValorNoBackend: vi.fn(),
}));

const { decidir } = await import("./decidir");
const { aceitarValorNoBackend } = await import("./aceite-do-valor");

function linha(parcial: Partial<LinhaComparacao> & Pick<LinhaComparacao, "id">): LinhaComparacao {
  return {
    descricao: "Lançamento",
    data: "04/09",
    dataISO: "2026-09-04",
    valorBanco: -10,
    valorSistema: -12,
    status: "divergente_valor",
    explicacao: null,
    historico: [],
    chave: `b:${parcial.id}`,
    decisao: null,
    ...parcial,
  };
}

describe("lotes sequenciais da comparação", () => {
  beforeEach(() => {
    vi.mocked(decidir).mockReset();
    vi.mocked(aceitarValorNoBackend).mockReset();
  });

  it("o Visto em lote só pega as que ainda estão a conferir", () => {
    const linhas = [
      linha({ id: "1" }),
      linha({ id: "2", decisao: { tipo: "conferida", texto: null, autor: "Ana", em: "2026-09-30T13:12:00Z", rodada: 1 } }),
      linha({ id: "3", status: "match_exato", valorSistema: -10 }),
    ];
    expect(linhasParaVisto(linhas, 1).map((l) => l.id)).toEqual(["1"]);
  });

  it("o aceite em lote conta o par uma vez só", () => {
    const banco = linha({ id: "b", valorBanco: -100, valorSistema: null, data: "06/09", dataISO: "2026-09-06" });
    const sistema = linha({ id: "s", valorBanco: null, valorSistema: -90, data: "06/09", dataISO: "2026-09-06", descricao: "Sistema" });
    expect(linhasParaAceite([banco, sistema], [banco, sistema], true).map((l) => l.id)).toEqual(["b"]);
  });

  it("duas linhas do banco com o mesmo par: ele vai com a primeira, e a soma o conta uma vez", () => {
    const doDia = { data: "06/09", dataISO: "2026-09-06", descricao: "Boleto" };
    const b1 = linha({ id: "b1", ...doDia, valorBanco: -100, valorSistema: null });
    const b2 = linha({ id: "b2", ...doDia, valorBanco: -100, valorSistema: null });
    const sistema = linha({ id: "s", ...doDia, valorBanco: null, valorSistema: -90 });
    const todas = [b1, b2, sistema];
    const doLote = linhasParaAceite(todas, todas, true);
    expect(doLote.map((l) => l.id)).toEqual(["b1"]);
    expect(resumoDoAceiteEmLote(doLote, todas)).toEqual({ diferenca: 10, semPar: 0 });
  });

  it("marca Visto em sequência e segue depois da recusa de uma linha só", async () => {
    const conciliacao = { id: "c1", mes: "Setembro", status: "em_andamento", linhas: [] } as Conciliacao;
    vi.mocked(decidir)
      .mockResolvedValueOnce({ ok: true, conciliacao })
      .mockResolvedValueOnce({ ok: false, status: 422, erro: "Esta linha não aceita conferência." })
      .mockResolvedValueOnce({ ok: true, conciliacao });
    const progresso: number[] = [];
    const resultado = await marcarVistoEmLote({
      conciliacao,
      real: true,
      linhas: [linha({ id: "1" }), linha({ id: "2" }), linha({ id: "3" })],
      onProgresso: (feita) => progresso.push(feita),
    });
    expect(progresso).toEqual([1, 2, 3]);
    expect(resultado).toEqual({
      feitas: 2, falhas: 1, puladas: 0, faltaram: 0, semGravar: ["b:2"], erro: "Esta linha não aceita conferência.", status: 422,
    });
    expect(textoDoVistoEmLote(resultado)).toBe("2 linhas marcadas como vistas. 1 não gravou: Esta linha não aceita conferência.");
  });

  it.each([403, 429, 500, 503, 504])("para no %i, que se repetiria em todas, e diz quantas faltaram", async (status) => {
    const conciliacao = { id: "c1", mes: "Setembro", status: "em_andamento", linhas: [] } as Conciliacao;
    vi.mocked(decidir)
      .mockResolvedValueOnce({ ok: true, conciliacao })
      .mockResolvedValue({ ok: false, status, erro: "Não deu agora." });
    const linhas = ["1", "2", "3", "4"].map((id) => linha({ id }));
    const resultado = await marcarVistoEmLote({ conciliacao, real: true, linhas });
    expect(decidir).toHaveBeenCalledTimes(2);
    expect(resultado).toMatchObject({ feitas: 1, falhas: 1, faltaram: 2, semGravar: ["b:2", "b:3", "b:4"], status });
    expect(textoDoVistoEmLote(resultado)).toBe(
      "1 linha marcada como vista. 1 não gravou: Não deu agora. O lote parou: faltaram 2.",
    );
  });

  it("a rede que cai no meio também para o lote", async () => {
    const conciliacao = { id: "c1", mes: "Setembro", status: "em_andamento", linhas: [] } as Conciliacao;
    vi.mocked(decidir).mockRejectedValue(new Error("fetch failed"));
    const resultado = await marcarVistoEmLote({ conciliacao, real: true, linhas: [linha({ id: "1" }), linha({ id: "2" })] });
    expect(decidir).toHaveBeenCalledTimes(1);
    expect(resultado).toMatchObject({ feitas: 0, falhas: 1, faltaram: 1, status: 0 });
  });

  it("pula a linha que recebeu outra decisão no meio do lote", async () => {
    const conciliacao = { id: "c1", mes: "Setembro", status: "em_andamento", linhas: [] } as Conciliacao;
    const mexidas = new Set<string>();
    vi.mocked(decidir).mockImplementation(async () => {
      // enquanto a primeira grava, a pessoa justifica a última
      mexidas.add("3");
      return { ok: true, conciliacao };
    });
    const linhas = ["1", "2", "3"].map((id) => linha({ id }));
    const resultado = await marcarVistoEmLote({ conciliacao, real: true, linhas, mudou: (l) => mexidas.has(l.id) });
    expect(vi.mocked(decidir).mock.calls.map(([pedido]) => pedido.linha.id)).toEqual(["1", "2"]);
    expect(resultado).toMatchObject({ feitas: 2, falhas: 0, puladas: 1, faltaram: 0 });
    expect(textoDoVistoEmLote(resultado)).toBe(
      "2 linhas marcadas como vistas. 1 recebeu outra decisão no meio do lote e ficou com ela.",
    );
  });

  it("o aceite pula também quando quem mudou foi o par", async () => {
    const banco = linha({ id: "b", valorBanco: -100, valorSistema: null, data: "06/09", dataISO: "2026-09-06" });
    const sistema = linha({ id: "s", valorBanco: null, valorSistema: -90, data: "06/09", dataISO: "2026-09-06" });
    const resultado = await aceitarValorEmLote({
      extratoBancoId: "c1",
      linhas: [banco],
      todas: [banco, sistema],
      mudou: (l) => l.id === "s",
    });
    expect(aceitarValorNoBackend).not.toHaveBeenCalled();
    expect(resultado).toMatchObject({ feitas: 0, puladas: 1 });
  });

  it("o aceite também para quando a pessoa sai da tela, e diz por quê", async () => {
    let saiu = false;
    vi.mocked(aceitarValorNoBackend).mockImplementation(async () => {
      saiu = true;
      return { ok: true, aviso: "Valor do banco aceito." };
    });
    const resultado = await aceitarValorEmLote({
      extratoBancoId: "c1", linhas: ["1", "2"].map((id) => linha({ id })), todas: [], parar: () => saiu,
    });
    expect(aceitarValorNoBackend).toHaveBeenCalledTimes(1);
    expect(textoDoAceiteEmLote(resultado)).toBe("1 valor do banco aceito. O lote parou quando você saiu da tela: faltou 1.");
  });

  it("o resumo do aceite soma as diferenças dos pares e conta as que vão sozinhas", () => {
    const banco = linha({ id: "b", valorBanco: -100.1, valorSistema: null, data: "06/09", dataISO: "2026-09-06" });
    const sistema = linha({ id: "s", valorBanco: null, valorSistema: -90, data: "06/09", dataISO: "2026-09-06" });
    const sozinha = linha({ id: "z", valorBanco: 55, valorSistema: null, data: "20/09", dataISO: "2026-09-20" });
    const doisLados = linha({ id: "d" });
    expect(resumoDoAceiteEmLote([banco, sozinha, doisLados], [banco, sistema, sozinha, doisLados])).toEqual({ diferenca: 12.1, semPar: 1 });
  });

  it("para o Visto no 409 e não segue nas outras linhas", async () => {
    const conciliacao = { id: "c1", mes: "Setembro", status: "em_andamento", linhas: [] } as Conciliacao;
    vi.mocked(decidir)
      .mockResolvedValueOnce({ ok: true, conciliacao })
      .mockResolvedValueOnce({ ok: false, status: 409, erro: "Este mês está fechado. Reabra o mês para mudar as decisões." })
      .mockResolvedValueOnce({ ok: true, conciliacao });
    const resultado = await marcarVistoEmLote({
      conciliacao,
      real: true,
      linhas: [linha({ id: "1" }), linha({ id: "2" }), linha({ id: "3" })],
    });
    expect(decidir).toHaveBeenCalledTimes(2);
    expect(resultado).toEqual({
      feitas: 1,
      falhas: 1,
      puladas: 0,
      faltaram: 1,
      semGravar: ["b:2", "b:3"],
      erro: "Este mês está fechado. Reabra o mês para mudar as decisões.",
      status: 409,
    });
  });

  it("para o lote no 401", async () => {
    vi.mocked(aceitarValorNoBackend)
      .mockResolvedValueOnce({ ok: true, aviso: "Valor do banco aceito." })
      .mockResolvedValueOnce({ ok: false, status: 401, erro: "Sessão expirada." })
      .mockResolvedValueOnce({ ok: true, aviso: "Valor do banco aceito." });
    const resultado = await aceitarValorEmLote({
      extratoBancoId: "c1",
      linhas: [linha({ id: "1" }), linha({ id: "2" }), linha({ id: "3" })],
      todas: [],
    });
    expect(aceitarValorNoBackend).toHaveBeenCalledTimes(2);
    expect(resultado.feitas).toBe(1);
    expect(resultado.status).toBe(401);
    expect(textoDoAceiteEmLote({ feitas: 2, falhas: 0, puladas: 0, faltaram: 0, semGravar: [], erro: null, status: null })).toBe("2 valores do banco aceitos.");
  });
});
