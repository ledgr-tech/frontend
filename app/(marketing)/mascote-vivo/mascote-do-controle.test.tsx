import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { MascoteDoControle } from "./mascote-do-controle";

const mascote = { desenhar: vi.fn(), entrar: vi.fn(() => 1), sair: vi.fn(() => 1), reagir: vi.fn(() => 3), destruir: vi.fn() };
const montar = vi.fn(() => mascote);
vi.mock("./motor", () => ({ montar }));

let avisos: ((entradas: Partial<IntersectionObserverEntry>[]) => void)[];
const aparecer = () => act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
const passar = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const aoTocar = vi.fn();
const tela = (tocando: boolean, adiantou: boolean) => <MascoteDoControle tocando={tocando} adiantou={adiantou} aoTocar={aoTocar} />;

beforeEach(() => {
  avisos = [];
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(avisar: (typeof avisos)[number]) {
        avisos.push(avisar);
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("gets angry, only once it has arrived, when the person presses play first, and leaves angry", async () => {
  const { rerender } = render(tela(false, false));
  await aparecer();
  await vi.waitFor(() => expect(mascote.entrar).toHaveBeenCalled());
  passar(200);
  rerender(tela(true, true));
  expect(mascote.reagir).not.toHaveBeenCalled();
  passar(1200);
  expect(mascote.reagir.mock.calls).toEqual([["bravo"]]);
  passar(2100);
  expect(mascote.sair).toHaveBeenCalledWith(expect.any(Number), "irritado");
});

it("comes in angry when the person pressed play before it showed up", async () => {
  render(tela(true, true));
  await aparecer();
  await vi.waitFor(() => expect(mascote.entrar).toHaveBeenCalled());
  passar(1200);
  expect(mascote.reagir.mock.calls).toEqual([["bravo"]]);
});

it("does not come when the video started by itself", async () => {
  render(tela(true, false));
  await aparecer();
  await vi.waitFor(() => expect(montar).toHaveBeenCalledOnce());
  expect(mascote.desenhar).not.toHaveBeenCalled();
  expect(mascote.entrar).not.toHaveBeenCalled();
});
