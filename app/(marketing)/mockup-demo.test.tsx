import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { MockupDemo } from "./mockup-demo";

let apertar: () => void;
let naTela: boolean;
let reduzido: boolean;
vi.mock("./mascote-vivo/mascote-do-controle", () => ({
  MascoteDoControle: ({ aoTocar }: { aoTocar: () => void }) => {
    apertar = aoTocar;
    return null;
  },
}));
vi.mock("motion/react", async (original) => ({
  ...(await original<typeof import("motion/react")>()),
  useInView: (_ref: unknown, opcoes: { once?: boolean }) => opcoes.once || naTela,
}));

const deVerdade = globalThis.setTimeout;
const play = () => screen.getByRole("button", { name: "Começar a animação" });
const carregarCenas = () => act(() => vi.dynamicImportSettled());
const passar = (ms: number) => act(async () => {
  await vi.advanceTimersByTimeAsync(ms);
});

beforeEach(() => {
  naTela = true;
  reduzido = false;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  // o jsdom (31.3) desenha os quadros com setTimeout(1000/60): eles seguem no relógio de verdade, como antes, para
  // a contagem de temporizadores ser só a da animação
  const doTeste = globalThis.setTimeout;
  vi.stubGlobal("setTimeout", (fazer: () => void, ms?: number) => (ms === 1000 / 60 ? deVerdade : doTeste)(fazer, ms));
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: reduzido && media.includes("prefers-reduced-motion"),
    media,
    addEventListener() {},
    removeEventListener() {},
  }));
  // como no navegador, observar já traz a primeira medida
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private avisar: (entradas: { contentRect: { width: number } }[]) => void) {}
      observe() {
        this.avisar([{ contentRect: { width: 1280 } }]);
      }
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals(); // antes: o setTimeout trocado acima guardou o de mentira
  vi.useRealTimers();
});

it("shows only the comparison with reduced motion, without scheduling autoplay", async () => {
  reduzido = true;
  const { container } = render(<MockupDemo descricao="Animação do Ledgr" />);
  await carregarCenas();
  expect(container.querySelector('[data-cena="comparacaoFoco"]')).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Começar a animação" })).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

it("waits for a visible tab and cancels playback when the demo leaves the screen", async () => {
  const oculta = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  const { container, rerender } = render(<MockupDemo descricao="Animação do Ledgr" />);
  await carregarCenas();
  await passar(12_000);
  expect(play()).toBeEnabled();
  expect(container.querySelector(".mockup-cena")).toBeNull();
  oculta.mockReturnValue(false);
  fireEvent(document, new Event("visibilitychange"));
  await carregarCenas();
  fireEvent.click(play());
  await passar(1000);
  expect(container.querySelector('[data-cena="novaVazia"]')).toBeInTheDocument();
  oculta.mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));
  expect(vi.getTimerCount()).toBe(0);
  oculta.mockReturnValue(false);
  fireEvent(document, new Event("visibilitychange"));
  await passar(1000);
  expect(vi.getTimerCount()).toBe(1);
  naTela = false;
  rerender(<MockupDemo descricao="Animação do Ledgr" />);
  expect(vi.getTimerCount()).toBe(0);
});

it("types into the recorded field and keeps just one abort listener across ten loops", async () => {
  const { container, unmount } = render(<MockupDemo descricao="Animação do Ledgr" />);
  await carregarCenas();
  const ouvir = vi.spyOn(AbortSignal.prototype, "addEventListener");
  const soltar = vi.spyOn(AbortSignal.prototype, "removeEventListener");
  fireEvent.click(play());
  // Abre a justificativa aos 19,5 s. A digitação começa 700 ms depois.
  await passar(19_600);
  const campo = container.querySelector<HTMLTextAreaElement>('[data-cena="justificando"] textarea')!;
  expect(campo).toHaveValue("");
  await passar(1_000);
  expect(campo.value.length).toBeGreaterThan(0);
  await passar(450_000);
  const total = ouvir.mock.calls.filter(([nome]) => nome === "abort").length;
  expect(total).toBeGreaterThan(100);
  expect(soltar.mock.calls.filter(([nome]) => nome === "abort")).toHaveLength(total - 1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it("waits for the play: the remote control, the button, or nobody for a while", () => {
  const aberturas = [() => apertar(), () => fireEvent.click(play()), () => vi.advanceTimersByTime(12_000)];
  for (const darPlay of aberturas) {
    const { unmount } = render(<MockupDemo descricao="Animação do Ledgr" />);
    expect(play()).toBeEnabled();
    act(() => void darPlay());
    expect(play()).toBeDisabled();
    unmount();
  }
});
