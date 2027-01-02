import { describe, expect, it } from "vitest";
import { chaveDaSituacao, classeDoSelo, localDaConta, paginaPedida, prazoDoTeste, ultimaPagina } from "./situacao";

const AGORA = Date.parse("2026-10-28T12:00:00Z");

describe("localDaConta", () => {
  it("mostra o que veio, e diz quando não veio nada", () => {
    expect(localDaConta({ cidade: "Porto Alegre", uf: "RS" })).toBe("Porto Alegre · RS");
    expect(localDaConta({ cidade: null, uf: "RS" })).toBe("RS");
    expect(localDaConta({ cidade: null, uf: null })).toBe("não informada");
  });
});

describe("prazoDoTeste", () => {
  it("diz quanto falta e quanto faz", () => {
    expect(prazoDoTeste("2026-11-02T12:00:00Z", AGORA)).toBe("em 5 dias");
    expect(prazoDoTeste("2026-10-20T12:00:00Z", AGORA)).toBe("há 8 dias");
    expect(prazoDoTeste("2026-10-29T12:00:00Z", AGORA)).toBe("em 1 dia");
    expect(prazoDoTeste("2026-10-28T15:00:00Z", AGORA)).toBe("hoje");
  });

  it("conta os dias do calendário de São Paulo, não blocos de 24 horas", () => {
    // 28/10 às 22h: o teste que termina às 8h do dia 29 é amanhã, e o das 20h do dia 28 foi hoje
    const noite = Date.parse("2026-10-29T01:00:00Z");
    expect(prazoDoTeste("2026-10-29T11:00:00Z", noite)).toBe("em 1 dia");
    expect(prazoDoTeste("2026-10-28T23:00:00Z", noite)).toBe("hoje");
    expect(prazoDoTeste("2026-10-27T23:30:00Z", Date.parse("2026-10-28T11:00:00Z"))).toBe("há 1 dia");
    expect(prazoDoTeste("2027-01-01T12:00:00Z", Date.parse("2027-01-01T02:00:00Z"))).toBe("em 1 dia");
  });
});

describe("página da lista", () => {
  it("aceita só um inteiro a partir de 1, e sabe qual é a última", () => {
    expect(["3", undefined, "", "0", "-1", "1.5", "abc", "1e400"].map(paginaPedida)).toEqual([3, 1, 1, 1, 1, 1, 1, 1]);
    expect([0, 1, 20, 21, 53].map(ultimaPagina)).toEqual([1, 1, 1, 2, 3]);
  });
});

describe("situação da conta", () => {
  it("uma conta inativa vale inativa, qualquer que seja a situação comercial", () => {
    expect(chaveDaSituacao({ situacao: "ativo", inativa: true })).toBe("inativa");
    expect(chaveDaSituacao({ situacao: "teste", inativa: false })).toBe("teste");
  });

  it("o selo é verde, âmbar, vermelho ou neutro", () => {
    expect(classeDoSelo("ativo")).toBe("selo selo-ok");
    expect(classeDoSelo("teste")).toBe("selo selo-atencao");
    expect(classeDoSelo("teste_encerrado")).toBe("selo selo-risco");
    expect(classeDoSelo("inativa")).toBe("selo selo-risco");
    expect(classeDoSelo("sem_plano")).toBe("selo");
  });
});
