import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PuxadaDaPagina } from "./puxada-da-pagina";
import { liberar, naVez } from "./vez";

const puxada = { desenhar: vi.fn(() => ({ pagina: -40, acabou: false })), destruir: vi.fn() };
vi.mock("./motor", () => ({ montarPuxada: () => puxada }));

let avisos: ((entradas: { isIntersecting: boolean }[]) => void)[];
let quadros: FrameRequestCallback[];
let borda: number;
const avisar = () => act(async () => avisos.forEach((aviso) => aviso([{ isIntersecting: true }])));
const quadro = () => act(async () => quadros.splice(0).forEach((tocar) => tocar(performance.now())));
const folha = () => document.getElementById("folha")!;

beforeEach(() => {
  avisos = [];
  quadros = [];
  vi.clearAllMocks();
  liberar();
  puxada.desenhar.mockImplementation(() => ({ pagina: -40, acabou: false }));
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("requestAnimationFrame", (tocar: FrameRequestCallback) => quadros.push(tocar));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(aviso: (typeof avisos)[number]) {
        avisos.push(aviso);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: borda }) as DOMRect);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const pagina = () =>
  render(
    <>
      <PuxadaDaPagina alvo="#folha" />
      <section id="folha" />
    </>,
  );

it("lifts the section, then leaves it clean and gives the turn away", async () => {
  borda = window.innerHeight * 0.7;
  pagina();
  const entrar = vi.fn();
  naVez(entrar);
  expect(entrar).not.toHaveBeenCalled();
  await avisar();
  await vi.waitFor(() => expect(quadros.length).toBeGreaterThan(0));
  await quadro();
  expect(folha().style.transform).toBe("translateY(-40px)");
  puxada.desenhar.mockImplementation(() => ({ pagina: 0, acabou: true }));
  await quadro();
  expect(folha().style.transform).toBe("");
  expect(entrar).toHaveBeenCalledOnce();
});

it("never pulls the page for who lands below the edge, and holds nobody", async () => {
  borda = -200;
  pagina();
  await avisar();
  const entrar = vi.fn();
  naVez(entrar);
  expect(entrar).toHaveBeenCalledOnce();
  expect(puxada.desenhar).not.toHaveBeenCalled();
});
