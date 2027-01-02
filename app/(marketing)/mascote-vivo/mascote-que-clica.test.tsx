import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { MascoteQueClica } from "./mascote-que-clica";

let aoTocar: (vez: number) => void;
const mascote = {
  desenhar: vi.fn(), cair: vi.fn(), olhar: vi.fn(), destruir: vi.fn(), reagir: vi.fn(), ocupado: false,
  apontar: vi.fn((pontos: unknown[]) => {
    pontos.forEach((_, vez) => aoTocar(vez));
    return 1;
  }),
};
vi.mock("./motor", () => ({
  montar: (_host: HTMLElement, opcoes: { aoTocar: (vez: number) => void }) => {
    aoTocar = opcoes.aoTocar;
    return mascote;
  },
}));

let avisos: ((entradas: Partial<IntersectionObserverEntry>[]) => void)[];
const passou = vi.fn();
const pagina = async () => {
  render(
    <div>
      <div id="janela">
        {["04/08", "05/08", "06/08"].map((dia, i) => (
          <p key={dia} className="linha" data-situacao={i < 2 ? "a_conferir" : "bate"} data-foco={i === 0 ? "" : undefined} onMouseEnter={() => passou(dia)}>
            {dia}
          </p>
        ))}
      </div>
      <MascoteQueClica janela="#janela" linha=".linha" />
    </div>,
  );
  await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
  await vi.waitFor(() => expect(mascote.cair).toHaveBeenCalledOnce());
};
const janela = () => document.getElementById("janela")!;

beforeEach(() => {
  avisos = [];
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true });
  vi.stubGlobal("scrollTo", vi.fn());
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

const apresentou = () => act(() => void vi.advanceTimersByTime(4000));
const rodou = () => !fireEvent.wheel(window, { cancelable: true });

it("stops measuring when out of view and resumes when the reader comes back", async () => {
  await pagina();
  const host = document.querySelector(".mascote-que-clica")!;
  const medir = vi.spyOn(host, "getBoundingClientRect");
  await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: false, intersectionRatio: 0 }])));
  apresentou();
  expect(medir).not.toHaveBeenCalled();
  await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
  apresentou();
  expect(mascote.apontar).toHaveBeenCalledOnce();
});

it("holds the page while it touches a line that differs and one that matches, then lets go", async () => {
  await pagina();
  expect(rodou()).toBe(false);
  act(() => void vi.advanceTimersByTime(1000));
  expect(rodou()).toBe(true);
  expect(screen.getByRole("button", { name: "Pular" })).toBeInTheDocument();
  apresentou();
  expect(passou.mock.calls.flat()).toEqual(["05/08", "06/08"]);
  expect(rodou()).toBe(false);
  expect(screen.queryByRole("button", { name: "Pular" })).not.toBeInTheDocument();
});

it("keeps presenting when the person clicks on the mascot or moves over the window", async () => {
  await pagina();
  act(() => void vi.advanceTimersByTime(1000));
  fireEvent.pointerMove(janela());
  fireEvent.click(document.querySelector(".mascote-que-clica")!);
  expect(mascote.reagir).not.toHaveBeenCalled();
  apresentou();
  expect(mascote.apontar).toHaveBeenCalledOnce();
});

it.each([
  ["Esc", () => fireEvent.keyDown(window, { key: "Escape" })],
  ["Pular", () => fireEvent.click(screen.getByRole("button", { name: "Pular" }))],
])("lets go at once with %s", async (_nome, sair) => {
  await pagina();
  act(() => void vi.advanceTimersByTime(1000));
  sair();
  expect(rodou()).toBe(false);
  apresentou();
  expect(mascote.apontar).not.toHaveBeenCalled();
});

it("does not present to who already clicked on a line", async () => {
  await pagina();
  fireEvent.click(janela());
  act(() => void vi.advanceTimersByTime(30_000));
  expect(mascote.apontar).not.toHaveBeenCalled();
  expect(rodou()).toBe(false);
});

it("celebrates each line the person settles, and dances on the last one", async () => {
  await pagina();
  fireEvent.click(janela());
  const [primeira, ...resto] = janela().querySelectorAll(".linha");
  await act(async () => primeira.setAttribute("data-situacao", "conferida"));
  expect(mascote.reagir).toHaveBeenLastCalledWith("juntar");
  await act(async () =>
    janela().querySelectorAll(".linha").forEach((linha) => {
      linha.className = "";
      linha.setAttribute("data-situacao", "conferida");
    }),
  );
  expect(resto).toHaveLength(2);
  expect(mascote.reagir).toHaveBeenLastCalledWith("danca");
});
