import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let responder: (entradas: Partial<IntersectionObserverEntry>[]) => void;
const observe = vi.fn();
const unobserve = vi.fn();

function entrada(target: Element, isIntersecting: boolean, top = 0) {
  return { target, isIntersecting, boundingClientRect: { top } as DOMRectReadOnly };
}

function bloco(pai: Element = document.body) {
  const elemento = document.createElement("div");
  elemento.animate = vi.fn();
  pai.append(elemento);
  return elemento;
}

describe("chegarNaRolagem", () => {
  let chegarNaRolagem: typeof import("./chegada-na-rolagem").chegarNaRolagem;

  beforeEach(async () => {
    vi.resetModules();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(aoCruzar: typeof responder) {
          responder = aoCruzar;
        }
        observe = observe;
        unobserve = unobserve;
      },
    );
    ({ chegarNaRolagem } = await import("./chegada-na-rolagem"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    document.body.replaceChildren();
  });

  it("o que já está à vista não anima", () => {
    const elemento = bloco();
    chegarNaRolagem(elemento);
    responder([entrada(elemento, true, 100)]);
    expect(elemento.animate).not.toHaveBeenCalled();
    expect(elemento).not.toHaveAttribute("data-chegada");
  });

  it("abaixo da dobra, espera e entra uma vez só", () => {
    const elemento = bloco();
    chegarNaRolagem(elemento);
    responder([entrada(elemento, false, 2000)]);
    expect(elemento).toHaveAttribute("data-chegada", "espera");
    responder([entrada(elemento, true, 700)]);
    expect(elemento).not.toHaveAttribute("data-chegada");
    expect(elemento.animate).toHaveBeenCalledTimes(1);
    expect(unobserve).toHaveBeenCalledWith(elemento);
  });

  it("acima da janela ou escondido, fica como está", () => {
    const elemento = bloco();
    chegarNaRolagem(elemento);
    responder([entrada(elemento, false, 0)]);
    expect(elemento).not.toHaveAttribute("data-chegada");
    expect(unobserve).toHaveBeenCalledWith(elemento);
  });

  it("item dentro de um bloco que ainda espera chega com ele, sem animar duas vezes", () => {
    const fora = bloco();
    const dentro = bloco(fora);
    chegarNaRolagem(dentro);
    chegarNaRolagem(fora);
    responder([entrada(dentro, false, 2000), entrada(fora, false, 1900)]);
    responder([entrada(dentro, true, 700), entrada(fora, true, 600)]);
    expect(dentro.animate).not.toHaveBeenCalled();
    expect(dentro).not.toHaveAttribute("data-chegada");
    expect(fora.animate).toHaveBeenCalledTimes(1);
  });

  it("com movimento reduzido, nem observa", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    chegarNaRolagem(bloco());
    expect(observe).not.toHaveBeenCalled();
  });

  it("ao sair da tela, larga o observador e tira a espera", () => {
    const elemento = bloco();
    const largar = chegarNaRolagem(elemento);
    responder([entrada(elemento, false, 2000)]);
    largar?.();
    expect(unobserve).toHaveBeenCalledWith(elemento);
    expect(elemento).not.toHaveAttribute("data-chegada");
  });
});
