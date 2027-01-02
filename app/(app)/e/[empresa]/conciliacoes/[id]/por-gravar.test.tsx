import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useRoteador } from "@/lib/roteador";
import { usePorGravar } from "./por-gravar";
import { DO_LOTE, useRascunhos } from "./rascunhos";

const conta = vi.hoisted(() => ({ email: "financeiro@telhacerta.com.br", demonstracao: false }));
vi.mock("../../conta", () => ({ useEmail: () => conta.email, useDemonstracao: () => conta.demonstracao }));
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

/** Como a página da comparação os usa. */
function useTela({ rodada }: { rodada: string }) {
  const rascunhos = useRascunhos(rodada);
  usePorGravar(rodada, rascunhos);
  return { rascunhos, roteador: useRoteador() };
}
const abrir = (rodada = "empresa|conc|sistema|1") => renderHook(useTela, { initialProps: { rodada } });

/** Escreve numa linha, e a gravação responde 401: a tela vai ao login e sai. */
async function escreverEVencer() {
  const tela = abrir();
  act(() => tela.result.current.rascunhos.da("linha").escrever("justificar", "Tarifa do banco."));
  act(() => tela.result.current.rascunhos.da(DO_LOTE).escrever("justificar", "Juros do mês."));
  expect(sessionStorage).toHaveLength(0);
  await act(async () => {
    await tela.result.current.rascunhos.da("linha").gravar("justificar", async () => {
      tela.result.current.roteador.push("/login");
      return "Sua sessão expirou. Entre de novo para continuar.";
    });
  });
  tela.unmount();
}

describe("useRascunhos com a sessão vencida", () => {
  beforeEach(() => {
    sessionStorage.clear();
    Object.assign(conta, { email: "financeiro@telhacerta.com.br", demonstracao: false });
  });

  it("depois do login, a linha reabre com o texto, que sai do navegador", async () => {
    await escreverEVencer();
    const volta = abrir("");
    volta.rerender({ rodada: "empresa|conc|sistema|1" });
    expect(volta.result.current.rascunhos.da("linha")).toMatchObject({
      aberto: "justificar", textos: { justificar: "Tarifa do banco." }, enviando: false, erro: null,
    });
    expect(volta.result.current.rascunhos.da(DO_LOTE).textos.justificar).toBe("Juros do mês.");
    expect(volta.result.current.rascunhos.da("outra").aberto).toBeNull();
    expect(sessionStorage).toHaveLength(0);
  });

  it("outra comparação não recebe o texto, que espera a dele", async () => {
    await escreverEVencer();
    const outra = abrir("empresa|outra|sistema|1");
    expect(outra.result.current.rascunhos.da("linha").textos).toEqual({});
    outra.rerender({ rodada: "empresa|conc|sistema|1" });
    expect(outra.result.current.rascunhos.da("linha").textos).toEqual({ justificar: "Tarifa do banco." });
  });

  it("quem entra com outra conta não vê o texto", async () => {
    await escreverEVencer();
    conta.email = "analista@telhacerta.com.br";
    expect(abrir().result.current.rascunhos.da("linha").textos).toEqual({});
    expect(sessionStorage).toHaveLength(0);
  });

  it("o que gravou, e o que a demonstração escreve, não fica no navegador", async () => {
    const tela = abrir();
    act(() => tela.result.current.rascunhos.da("linha").escrever("justificar", "Tarifa do banco."));
    await act(async () => void (await tela.result.current.rascunhos.da("linha").gravar("justificar", async () => null)));
    act(() => tela.result.current.roteador.push("/login"));
    expect(sessionStorage).toHaveLength(0);
    tela.unmount();

    conta.demonstracao = true;
    await escreverEVencer();
    expect(sessionStorage).toHaveLength(0);
  });
});
