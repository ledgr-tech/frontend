import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { LARGURA_DO_PAINEL, usePainelAtivo } from "./painel-ativo";

type Ouvinte = () => void;

/** Um matchMedia que se pode mexer: `largura` decide o `matches` e `mudar` avisa quem escuta. */
function telaDe(largura: number) {
  let atual = largura;
  const ouvintes = new Set<Ouvinte>();
  const consultas: string[] = [];
  vi.stubGlobal("matchMedia", (consulta: string) => {
    consultas.push(consulta);
    return {
      get matches() {
        return atual >= Number(consulta.match(/\d+/)?.[0]);
      },
      media: consulta,
      addEventListener: (_: string, ouvinte: Ouvinte) => ouvintes.add(ouvinte),
      removeEventListener: (_: string, ouvinte: Ouvinte) => ouvintes.delete(ouvinte),
    } as unknown as MediaQueryList;
  });
  return {
    consultas,
    ouvintes,
    mudar(nova: number) {
      atual = nova;
      ouvintes.forEach((ouvinte) => ouvinte());
    },
  };
}

describe("usePainelAtivo", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.menu;
  });

  it("pergunta pelas larguras do menu aberto e do recolhido", () => {
    const tela = telaDe(1920);
    renderHook(() => usePainelAtivo());
    expect(LARGURA_DO_PAINEL).toEqual({ menuAberto: 1440, menuRecolhido: 1200 });
    expect(new Set(tela.consultas)).toEqual(new Set(["(min-width: 1440px)", "(min-width: 1200px)"]));
  });

  // #560: a 1100px com o menu aberto, a tabela ficava com 473px e as descrições com uma letra
  it.each([
    ["aberto", 1100, false],
    ["aberto", 1366, false],
    ["aberto", 1440, true],
    ["recolhido", 1199, false],
    ["recolhido", 1200, true],
    ["recolhido", 1700, true],
  ])("menu %s, a %ipx, painel ativo: %s", (menu, largura, ativo) => {
    document.documentElement.dataset.menu = menu;
    telaDe(largura);
    expect(renderHook(() => usePainelAtivo()).result.current).toBe(ativo);
  });

  it("acompanha a janela quando ela muda de largura, e para de escutar ao sair", () => {
    const tela = telaDe(1439);
    const { result, unmount } = renderHook(() => usePainelAtivo());
    expect(result.current).toBe(false);
    act(() => tela.mudar(1440));
    expect(result.current).toBe(true);
    act(() => tela.mudar(1439));
    expect(result.current).toBe(false);
    unmount();
    expect(tela.ouvintes.size).toBe(0);
  });

  it("acompanha o menu recolhido e aberto, sem a janela mudar", async () => {
    telaDe(1280);
    const { result } = renderHook(() => usePainelAtivo());
    expect(result.current).toBe(false);
    await act(async () => {
      document.documentElement.dataset.menu = "recolhido";
    });
    expect(result.current).toBe(true);
    await act(async () => {
      document.documentElement.dataset.menu = "aberto";
    });
    expect(result.current).toBe(false);
  });
});
