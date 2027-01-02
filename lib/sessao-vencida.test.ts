import { beforeEach, describe, expect, it } from "vitest";
import { entrouNoApp, esquecerPorGravar, guardarPorGravar, retomarPorGravar, voltouAoLoginSemSair } from "./sessao-vencida";

const DONA = "financeiro@telhacerta.com.br";
const guardado = () => JSON.stringify({ ...sessionStorage });

describe("o texto por gravar quando a sessão vence", () => {
  beforeEach(() => sessionStorage.clear());

  it("volta uma vez só, e só o da tela que pediu", () => {
    guardarPorGravar(DONA, { "a#1": "Tarifa do banco.", "b#1": "Juros." });
    expect(retomarPorGravar(DONA, "a#")).toEqual({ "a#1": "Tarifa do banco." });
    expect(retomarPorGravar(DONA, "a#")).toEqual({});
    expect(retomarPorGravar(DONA.toUpperCase(), "b#")).toEqual({ "b#1": "Juros." });
    expect(sessionStorage).toHaveLength(0);
  });

  it("dois campos da mesma tela guardam um depois do outro", () => {
    guardarPorGravar(DONA, { "a#1": "Tarifa." });
    guardarPorGravar(DONA, { "lote|a": "Juros do mês." });
    expect(retomarPorGravar(DONA, "a#")).toEqual({ "a#1": "Tarifa." });
    expect(retomarPorGravar(DONA, "lote|a")).toEqual({ "lote|a": "Juros do mês." });
  });

  it("outra pessoa na mesma aba não lê, e o texto sai", () => {
    guardarPorGravar(DONA, { "a#1": "Tarifa do banco." });
    expect(retomarPorGravar("outra@telhacerta.com.br", "a#")).toEqual({});
    expect(sessionStorage).toHaveLength(0);
  });

  it("sem saber quem entrou (o GET /me falhou), o texto espera", () => {
    guardarPorGravar(DONA, { "a#1": "Tarifa do banco." });
    expect(retomarPorGravar("", "a#")).toEqual({});
    expect(retomarPorGravar(DONA, "a#")).toEqual({ "a#1": "Tarifa do banco." });
  });

  it("não guarda o e-mail, nem campo em branco, nem nada da demonstração", () => {
    guardarPorGravar(DONA, { "a#1": "  " });
    guardarPorGravar("", { "a#1": "Tarifa." });
    expect(sessionStorage).toHaveLength(0);
    guardarPorGravar(DONA, { "a#1": "Tarifa.", "a#2": "" });
    expect(guardado()).not.toContain("telhacerta");
    expect(guardado()).not.toContain("a#2");
  });

  it("ao sair, apaga", () => {
    guardarPorGravar(DONA, { "a#1": "Tarifa." });
    esquecerPorGravar();
    expect(sessionStorage).toHaveLength(0);
  });

  it("um valor estragado não derruba a tela", () => {
    sessionStorage.setItem("ledgr:por-gravar", "{");
    expect(retomarPorGravar(DONA, "a#")).toEqual({});
  });
});

it("quem estava no app e caiu no login é avisado uma vez", () => {
  expect(voltouAoLoginSemSair()).toBe(false);
  entrouNoApp();
  expect(voltouAoLoginSemSair()).toBe(true);
  expect(voltouAoLoginSemSair()).toBe(false);
});
