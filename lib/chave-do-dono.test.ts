import { beforeEach, describe, expect, it } from "vitest";
import { chaveDoDono } from "./chave-do-dono";
import { marcarNovidadesComoVistas, novidadesVistasEm } from "./novidades-vistas";
import { guardarLocal, preferenciasLocais, PREFERENCIAS_VAZIAS } from "./preferencias";

const EMPRESA = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const chaves = () => Object.keys(window.localStorage);

describe("a chave de cada pessoa no navegador", () => {
  beforeEach(() => window.localStorage.clear());

  it("é a mesma para o mesmo e-mail, muda de pessoa para pessoa e não mostra o e-mail", () => {
    const chave = chaveDoDono("ledgr:x", "Ana@Example.com", EMPRESA);
    expect(chave).toBe(chaveDoDono("ledgr:x", "ana@example.com", EMPRESA));
    expect(chave).toMatch(new RegExp(`^ledgr:x:[0-9a-z]+:${EMPRESA}$`));
    expect(chave).not.toBe(chaveDoDono("ledgr:x", "bia@example.com", EMPRESA));
  });

  it("nada do que o app guarda por pessoa leva o e-mail na chave", () => {
    guardarLocal("ana@example.com", PREFERENCIAS_VAZIAS);
    marcarNovidadesComoVistas("ana@example.com", "2026-12-01");
    expect(chaves()).toHaveLength(2);
    expect(chaves().join()).not.toMatch(/ana|@|example/);
  });

  it("renomeia as chaves antigas, de todas as pessoas, sem perder o que guardavam", () => {
    window.localStorage.setItem("ledgr:novidades-vistas:ana@example.com", "2026-12-01");
    window.localStorage.setItem("ledgr:novidades-vistas:bia@example.com", "2026-11-01");
    window.localStorage.setItem(`ledgr:colunas-do-csv:bia@example.com:${EMPRESA}`, "[]");
    window.localStorage.setItem("ledgr:preferencias:ana@example.com", '{"tutoriaisDispensados":["extratos"]}');
    window.localStorage.setItem("ledgr_tema", "escuro");

    expect(novidadesVistasEm("ana@example.com")).toBe("2026-12-01");
    expect(novidadesVistasEm("bia@example.com")).toBe("2026-11-01");
    expect(preferenciasLocais("ana@example.com").tutoriaisDispensados).toEqual(["extratos"]);
    expect(window.localStorage.getItem(chaveDoDono("ledgr:colunas-do-csv", "bia@example.com", EMPRESA))).toBe("[]");
    expect(window.localStorage.getItem("ledgr_tema")).toBe("escuro");
    expect(chaves().join()).not.toContain("@");
    expect(chaves()).toHaveLength(5);
  });

  it("a chave antiga que reaparece foi escrita depois, por uma aba com a versão anterior, e vale", () => {
    marcarNovidadesComoVistas("ana@example.com", "2026-12-01");
    window.localStorage.setItem("ledgr:novidades-vistas:ana@example.com", "2026-12-20");
    expect(novidadesVistasEm("ana@example.com")).toBe("2026-12-20");
    expect(chaves()).toHaveLength(1);
  });
});
