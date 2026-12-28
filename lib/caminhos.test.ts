import { describe, expect, it } from "vitest";
import { caminhoDaCategoria, caminhoDaConciliacao, caminhoDoCsv } from "./caminhos";

const BANCO = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const SISTEMA = "7a2b9c4d-1e3f-4a5b-8c6d-9e0f1a2b3c4d";

describe("caminhoDaConciliacao", () => {
  it("leva o extrato do sistema na URL, que é o que separa um par do outro", () => {
    expect(caminhoDaConciliacao(BANCO, SISTEMA)).toBe(`/conciliacoes/${BANCO}?sistema=${SISTEMA}`);
  });

  it("abre uma linha do mesmo par", () => {
    expect(caminhoDaConciliacao(BANCO, SISTEMA, "c-1")).toBe(
      `/conciliacoes/${BANCO}/c-1?sistema=${SISTEMA}`,
    );
  });

  it("leva o filtro e a ordem da tabela, para voltar da linha ao mesmo recorte, e mais nada do endereço (#714)", () => {
    const endereco = new URLSearchParams("sistema=outro&status=revisao&direcao=saidas&ordem=-valorBanco&busca=Boleto");
    expect(caminhoDaConciliacao(BANCO, SISTEMA, "c-1", endereco)).toBe(
      `/conciliacoes/${BANCO}/c-1?sistema=${SISTEMA}&status=revisao&direcao=saidas&ordem=-valorBanco`,
    );
    expect(caminhoDaConciliacao("conc-1", undefined, undefined, new URLSearchParams("ordem=status"))).toBe("/conciliacoes/conc-1?ordem=status");
  });

  it("codifica os ids, que vêm do backend, para não mudarem o caminho", () => {
    expect(caminhoDaConciliacao("a/b", undefined, "c#d")).toBe("/conciliacoes/a%2Fb/c%23d");
    expect(caminhoDaCategoria("a/b", undefined, "duplicado")).toBe("/conciliacoes/a%2Fb?status=duplicado");
    expect(caminhoDoCsv("a?b")).toBe("/api/conciliacoes/a%3Fb/exportar");
  });

  it("sem o extrato do sistema (a conciliação do mock), fica só o id", () => {
    expect(caminhoDaConciliacao("conc-1")).toBe("/conciliacoes/conc-1");
    expect(caminhoDaConciliacao("conc-1", undefined, "lc-2")).toBe("/conciliacoes/conc-1/lc-2");
  });
});

describe("caminhoDaCategoria", () => {
  it("abre a conciliação do par já filtrada na categoria", () => {
    expect(caminhoDaCategoria(BANCO, SISTEMA, "duplicado")).toBe(
      `/conciliacoes/${BANCO}?sistema=${SISTEMA}&status=duplicado`,
    );
    expect(caminhoDaCategoria(BANCO, undefined, "tarifa_bancaria")).toBe(
      `/conciliacoes/${BANCO}?status=tarifa_bancaria`,
    );
  });
});

describe("caminhoDoCsv e a empresa ativa (#169)", () => {
  const EMPRESA = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

  it("leva a empresa na query, depois do par e da categoria", () => {
    expect(caminhoDoCsv(BANCO, SISTEMA, "duplicado", EMPRESA)).toBe(
      `/api/conciliacoes/${BANCO}/exportar?sistema=${SISTEMA}&status=duplicado&empresa=${EMPRESA}`,
    );
    expect(caminhoDoCsv(BANCO, undefined, undefined, EMPRESA)).toBe(`/api/conciliacoes/${BANCO}/exportar?empresa=${EMPRESA}`);
  });

  it("sem empresa, fica como era", () => {
    expect(caminhoDoCsv(BANCO, SISTEMA)).toBe(`/api/conciliacoes/${BANCO}/exportar?sistema=${SISTEMA}`);
  });
});

describe("caminhoDoCsv", () => {
  it("pede o CSV do mesmo par que a tela mostra", () => {
    expect(caminhoDoCsv(BANCO, SISTEMA)).toBe(`/api/conciliacoes/${BANCO}/exportar?sistema=${SISTEMA}`);
  });

  it("sem o par, o extrato do banco inteiro", () => {
    expect(caminhoDoCsv(BANCO)).toBe(`/api/conciliacoes/${BANCO}/exportar`);
  });

  it("leva a categoria escolhida no relatório, para o arquivo ter só ela", () => {
    expect(caminhoDoCsv(BANCO, SISTEMA, "duplicado")).toBe(
      `/api/conciliacoes/${BANCO}/exportar?sistema=${SISTEMA}&status=duplicado`,
    );
    expect(caminhoDoCsv(BANCO, undefined, "tarifa_bancaria")).toBe(
      `/api/conciliacoes/${BANCO}/exportar?status=tarifa_bancaria`,
    );
  });
});
