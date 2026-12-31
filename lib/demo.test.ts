import { afterEach, describe, expect, it, vi } from "vitest";
import { ehContaDeDemonstracao } from "./demo";

afterEach(() => void vi.unstubAllEnvs());

describe("ehContaDeDemonstracao", () => {
  it("reconhece a conta configurada, sem ligar para caixa nem espaço na configuração", () => {
    vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", " Demo@Ledgr.com.br ");

    expect(ehContaDeDemonstracao("demo@ledgr.com.br")).toBe(true);
    expect(ehContaDeDemonstracao("DEMO@ledgr.com.br")).toBe(true);
    expect(ehContaDeDemonstracao("ana@telhacerta.com.br")).toBe(false);
  });

  it.each([null, "", "  "])("com a conta configurada, sem e-mail (%j) também é recusa", (email) => {
    vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", "demo@ledgr.com.br");

    expect(ehContaDeDemonstracao(email)).toBe(true);
  });

  it.each([undefined, "", "  "])("sem conta configurada (%j), ninguém é recusado", (configurado) => {
    vi.stubEnv("LEDGR_CONTA_TESTE_EMAIL", configurado);

    expect(ehContaDeDemonstracao(null)).toBe(false);
    expect(ehContaDeDemonstracao("ana@telhacerta.com.br")).toBe(false);
  });
});
