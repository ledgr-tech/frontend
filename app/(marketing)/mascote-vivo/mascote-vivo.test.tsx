import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MascoteVivo } from "./mascote-vivo";
import { liberar, ocupar } from "./vez";

const mascote = { desenhar: vi.fn(), entrar: vi.fn(), olhar: vi.fn(), reagir: vi.fn(), destruir: vi.fn() };
const montar = vi.fn(() => mascote);
vi.mock("./motor", () => ({ montar: () => montar() }));

type Aviso = (entradas: Partial<IntersectionObserverEntry>[]) => void;
let avisos: Aviso[];
const aparecer = (visivel = true) => act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: visivel, intersectionRatio: visivel ? 1 : 0 }])));

function pagina() {
  return render(
    <>
      <MascoteVivo figura={{ src: "/mascotes/mascote-explicando.png", alt: "Mascote Ledgr explicando" }} className="como-mascote" passos=".grade > *" />
      <div className="grade">
        <p>Passo I</p>
        <p>Passo II</p>
        <p>Passo III</p>
      </div>
    </>,
  );
}

beforeEach(() => {
  avisos = [];
  vi.clearAllMocks();
  montar.mockImplementation(() => mascote);
  mascote.desenhar.mockImplementation(() => {});
  vi.stubGlobal("matchMedia", (consulta: string) => ({ matches: false, media: consulta, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(avisar: Aviso) {
        avisos.push(avisar);
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("MascoteVivo", () => {
  it.each([true, false])("falls back after persistent stalls only on touch screens (touch=%s)", async (toque) => {
    vi.stubGlobal("matchMedia", (media: string) => ({
      media, matches: toque && media.includes("pointer: coarse"), addEventListener() {}, removeEventListener() {},
    }));
    let quadro: FrameRequestCallback;
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
      quadro = fn;
      return 1;
    });
    vi.spyOn(performance, "now").mockReturnValue(1000);
    render(<MascoteVivo figura={{ src: "/mascotes/mascote-explicando.png", alt: "Mascote" }} className="como-mascote" />);
    await aparecer();
    await waitFor(() => expect(mascote.entrar).toHaveBeenCalledOnce());
    const botao = screen.getByRole("button");
    act(() => {
      for (let t = 1100; t <= 1800; t += 100) quadro(t);
    });
    expect(botao).toBeEnabled();
    act(() => {
      for (let t = 1900; t <= 2500; t += 100) quadro(t);
    });
    expect(botao).toHaveAttribute("data-estado", toque ? "parado" : "vivo");
    expect(mascote.destruir).toHaveBeenCalledTimes(toque ? 1 : 0);
    if (toque) expect(botao).toBeDisabled();
  });

  it("preloads without creating the SVG and pauses when clipped or in a background tab", async () => {
    const oculto = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const cancelar = vi.fn();
    vi.stubGlobal("requestAnimationFrame", () => 42);
    vi.stubGlobal("cancelAnimationFrame", cancelar);
    const { unmount } = pagina();
    const prever = avisos[0];
    const mostrar = (intersectionRatio: number) =>
      act(async () => avisos[1]([{ isIntersecting: true, intersectionRatio }]));
    await act(async () => prever([{ isIntersecting: true }]));
    await mostrar(0.2);
    expect(montar).not.toHaveBeenCalled();
    await mostrar(0.35);
    await waitFor(() => expect(mascote.entrar).toHaveBeenCalledOnce());
    expect(mascote.desenhar).not.toHaveBeenCalledWith(0);
    await mostrar(0.1);
    expect(cancelar).toHaveBeenCalledWith(42);
    await mostrar(1);
    oculto.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cancelar).toHaveBeenCalledTimes(2);
    oculto.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    fireEvent.click(screen.getByRole("button"));
    expect(mascote.reagir).toHaveBeenCalledWith("cutucao");
    expect(mascote.entrar).toHaveBeenCalledOnce();
    unmount();
    expect(mascote.destruir).toHaveBeenCalledOnce();
  });

  it("gives scrolling priority without slowing down the animation clock", async () => {
    let quadro: FrameRequestCallback;
    vi.stubGlobal("requestAnimationFrame", (tocar: FrameRequestCallback) => {
      quadro = tocar;
      return 1;
    });
    const agora = vi.spyOn(performance, "now").mockReturnValue(1000);
    pagina();
    await aparecer();
    await waitFor(() => expect(mascote.entrar).toHaveBeenCalledOnce());
    mascote.desenhar.mockClear();
    for (let i = 1; i <= 6; i++) quadro!(1000 + i * 1000 / 60);
    expect(mascote.desenhar).toHaveBeenCalledTimes(3);
    agora.mockReturnValue(1100);
    fireEvent.scroll(window);
    quadro!(1133);
    expect(mascote.desenhar).toHaveBeenCalledTimes(3);
    quadro!(1167);
    expect(mascote.desenhar).toHaveBeenLastCalledWith(0.067);
  });

  it("shows the still illustration until the drawing is ready, with nothing to click", () => {
    pagina();
    expect(screen.getByRole("button", { name: "Mascote Ledgr: cutucar" })).toBeDisabled();
    expect(screen.getByAltText("Mascote Ledgr explicando")).toBeInTheDocument();
    expect(montar).not.toHaveBeenCalled();
  });

  it("never loads the drawing for who asked for less motion", async () => {
    vi.stubGlobal("matchMedia", (consulta: string) => ({ matches: consulta.includes("reduce"), media: consulta, addEventListener() {}, removeEventListener() {} }));
    pagina();
    await aparecer();
    expect(montar).not.toHaveBeenCalled();
  });

  it("only looks up the steps once the scene appears", async () => {
    const buscar = vi.spyOn(document, "querySelectorAll");
    pagina();
    expect(buscar).not.toHaveBeenCalledWith(".grade > *");
    await aparecer();
    await waitFor(() => expect(buscar).toHaveBeenCalledWith(".grade > *"));
    await aparecer(false);
    await aparecer();
    expect(buscar.mock.calls.filter(([seletor]) => seletor === ".grade > *")).toHaveLength(1);
  });

  it("reacts to each step and to a click", async () => {
    pagina();
    await aparecer();
    const botao = screen.getByRole("button");
    await waitFor(() => expect(botao).toBeEnabled());
    fireEvent.pointerEnter(screen.getByText("Passo II"));
    expect(mascote.reagir).toHaveBeenLastCalledWith("sistema");
    fireEvent.pointerLeave(screen.getByText("Passo II"));
    expect(mascote.reagir).toHaveBeenLastCalledWith("sereno");
    fireEvent.click(botao);
    expect(mascote.reagir).toHaveBeenLastCalledWith("cutucao");
  });

  it("waits for the one pulling the page before walking in", async () => {
    ocupar();
    pagina();
    await aparecer();
    await waitFor(() => expect(montar).toHaveBeenCalledOnce());
    expect(screen.getByRole("button")).toBeDisabled();
    expect(mascote.entrar).not.toHaveBeenCalled();
    act(() => liberar());
    await waitFor(() => expect(mascote.entrar).toHaveBeenCalledOnce());
    expect(screen.getByRole("button")).toBeEnabled();
  });

  it("gives the illustration back when the drawing fails", async () => {
    montar.mockImplementation(() => {
      throw new Error("sem SVG");
    });
    pagina();
    await aparecer();
    await waitFor(() => expect(montar).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button")).toHaveAttribute("data-estado", "parado"));
    expect(screen.getByRole("button")).toBeDisabled();
  });
});
