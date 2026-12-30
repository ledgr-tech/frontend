import { describe, expect, it } from "vitest";
import type { Execucao } from "@/lib/adaptadores";
import { execucoesDoArquivo } from "./busca";

function execucao(parcial: Partial<Execucao> & Pick<Execucao, "id" | "extratoBancoId">): Execucao {
  return {
    extratoSistemaId: `s-${parcial.id}`,
    arquivoBanco: "sicredi.ofx",
    arquivoSistema: "erp.csv",
    executadaEm: "2026-09-24T17:02:11Z",
    lancamentos: 10,
    acerto: 90,
    divergencias: {},
    toleranciaDias: 1,
    atual: true,
    justificadas: 0,
    periodoInicio: "2026-09-01",
    ...parcial,
  };
}

describe("execucoesDoArquivo", () => {
  it("acha pelo arquivo do banco ou do sistema, sem acento nem caixa", () => {
    const lista = [
      execucao({ id: "1", extratoBancoId: "a", arquivoBanco: "Extrato Itaú.ofx", arquivoSistema: "bling.csv" }),
      execucao({ id: "2", extratoBancoId: "b", arquivoBanco: "sicredi.ofx", arquivoSistema: "omie.csv" }),
    ];
    expect(execucoesDoArquivo(lista, "itau").map((item) => item.id)).toEqual(["1"]);
    expect(execucoesDoArquivo(lista, "OMIE").map((item) => item.id)).toEqual(["2"]);
  });

  it("leva as outras rodadas da conciliação que casou", () => {
    const lista = [
      execucao({ id: "2", extratoBancoId: "b", arquivoSistema: "erp-v2.csv" }),
      execucao({ id: "1", extratoBancoId: "b", arquivoSistema: "erp-agosto.csv", atual: false }),
    ];
    expect(execucoesDoArquivo(lista, "agosto").map((item) => item.id)).toEqual(["2", "1"]);
  });
});
