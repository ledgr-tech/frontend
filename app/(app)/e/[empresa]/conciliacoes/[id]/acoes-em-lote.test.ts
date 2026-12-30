import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Conciliacao, LinhaComparacao } from "@/lib/mock-data";
import {
  aceitarValorEmLote,
  linhasParaAceite,
  linhasParaVisto,
  marcarVistoEmLote,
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

  it("marca Visto em sequência e segue depois de uma falha", async () => {
    const conciliacao = { id: "c1", mes: "Setembro", status: "em_andamento", linhas: [] } as Conciliacao;
    vi.mocked(decidir)
      .mockResolvedValueOnce({ ok: true, conciliacao })
      .mockResolvedValueOnce({ ok: false, status: 500, erro: "O servidor respondeu 500." })
      .mockResolvedValueOnce({ ok: true, conciliacao });
    const progresso: number[] = [];
    const resultado = await marcarVistoEmLote({
      conciliacao,
      real: true,
      linhas: [linha({ id: "1" }), linha({ id: "2" }), linha({ id: "3" })],
      onProgresso: (feita) => progresso.push(feita),
    });
    expect(progresso).toEqual([1, 2, 3]);
    expect(resultado).toEqual({ feitas: 2, falhas: 1, erro: "O servidor respondeu 500.", status: 500 });
    expect(textoDoVistoEmLote(resultado)).toBe("2 linhas marcadas como vistas. 1 não gravou: O servidor respondeu 500.");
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
    expect(textoDoAceiteEmLote({ feitas: 2, falhas: 0, erro: null, status: null })).toBe("2 valores do banco aceitos.");
  });
});
