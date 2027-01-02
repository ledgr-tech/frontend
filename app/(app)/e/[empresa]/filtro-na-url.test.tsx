import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useFiltroNaUrl } from "./filtro-na-url";
import { gravarNoEndereco } from "./gravar-no-endereco";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));

const abrirEm = (busca: string) => {
  window.history.replaceState(null, "", `/extratos${busca}`);
  return renderHook(() => useFiltroNaUrl("filtro", ["todos", "problema", "incompletos"], "todos"));
};

beforeEach(() => window.history.replaceState(null, "", "/"));

describe("useFiltroNaUrl (#714)", () => {
  it("abre no que o endereço pede, e no padrão quando ele pede o que não existe", () => {
    expect(abrirEm("?filtro=problema").result.current[0]).toBe("problema");
    expect(abrirEm("?filtro=qualquer").result.current[0]).toBe("todos");
    expect(abrirEm("").result.current[0]).toBe("todos");
  });

  it("a escolha vai ao endereço sem mexer no resto nem criar um passo no histórico, e o padrão sai dele", () => {
    const { result } = abrirEm("?pagina=2");
    const passos = window.history.length;
    act(() => result.current[1]("incompletos"));
    expect(result.current[0]).toBe("incompletos");
    expect(window.location.search).toBe("?pagina=2&filtro=incompletos");
    act(() => result.current[1]("todos"));
    expect(result.current[0]).toBe("todos");
    expect(window.location.search).toBe("?pagina=2");
    expect(window.history.length).toBe(passos);
  });

  it("um link para a mesma tela troca a escolha sem remontá-la", () => {
    const { result, rerender } = abrirEm("");
    act(() => result.current[1]("incompletos"));
    window.history.replaceState(null, "", "/extratos?filtro=problema");
    rerender();
    expect(result.current[0]).toBe("problema");
    window.history.replaceState(null, "", "/extratos");
    rerender();
    expect(result.current[0]).toBe("todos");
  });
});

describe("gravarNoEndereco", () => {
  it("mantém o plano escolhido ao abrir e fechar Configurações", () => {
    window.history.replaceState(null, "", "/assinatura#plano-padrao");
    gravarNoEndereco("configuracoes", "conta");
    expect(window.location.hash).toBe("#plano-padrao");
    gravarNoEndereco("configuracoes", null);
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("#plano-padrao");
  });

  it("sem nada para mudar, não toca no histórico: o Next largaria uma navegação em curso", () => {
    window.history.replaceState(null, "", "/extratos?configuracoes=conta");
    const replaceState = vi.spyOn(window.history, "replaceState");
    gravarNoEndereco("configuracoes", "conta");
    gravarNoEndereco("filtro", null);
    expect(replaceState).not.toHaveBeenCalled();
    replaceState.mockRestore();
  });

  it("com o estado do histórico, o Next não percebe a troca", () => {
    window.history.replaceState({ __NA: true }, "", "/extratos");
    gravarNoEndereco("configuracoes", "conta", window.history.state);
    expect(window.location.search).toBe("?configuracoes=conta");
    expect(window.history.state).toEqual({ __NA: true });
  });
});
