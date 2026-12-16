import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { marcarNovidadesComoVistas, novidadesVistasEm } from "./novidades-vistas";

const EMAIL = "ana@example.com";

describe("novidades vistas no navegador", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("começa sem data", () => {
    expect(novidadesVistasEm(EMAIL)).toBeNull();
  });

  it("guarda por e-mail, sem diferença de maiúsculas", () => {
    marcarNovidadesComoVistas("Ana@Example.com", "2026-12-01");
    expect(novidadesVistasEm(EMAIL)).toBe("2026-12-01");
    expect(novidadesVistasEm("bruno@example.com")).toBeNull();
  });

  it("sem dono, não guarda nem lê", () => {
    marcarNovidadesComoVistas("", "2026-12-01");
    expect(window.localStorage.length).toBe(0);
    expect(novidadesVistasEm("")).toBeNull();
  });

  it("ignora o que não é uma data", () => {
    marcarNovidadesComoVistas(EMAIL, "ontem");
    expect(novidadesVistasEm(EMAIL)).toBeNull();
    window.localStorage.setItem(`ledgr:novidades-vistas:${EMAIL}`, "<script>");
    expect(novidadesVistasEm(EMAIL)).toBeNull();
  });

  it("sem armazenamento (aba privada), não quebra", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    expect(() => marcarNovidadesComoVistas(EMAIL, "2026-12-01")).not.toThrow();
    expect(novidadesVistasEm(EMAIL)).toBeNull();
  });
});
