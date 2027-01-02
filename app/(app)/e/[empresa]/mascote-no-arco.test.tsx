import { act, fireEvent, render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { avisarMascote } from "@/lib/eventos";
import { permitirMovimentoDoMascote } from "./movimento-do-mascote";
import { MascoteNoArco, type MascoteNoApp } from "./mascote-no-arco";

type Opcoes = Parameters<typeof import("./vida-do-mascote").darVida>[0];
const vidas: { opcoes: Opcoes; vida: Record<"agir" | "seguir" | "passarOMouse" | "recolher" | "voltar" | "desligar", ReturnType<typeof vi.fn>> }[] = [];
vi.mock("./vida-do-mascote", () => ({
  darVida: (opcoes: Opcoes) => {
    const vida = { agir: vi.fn(), seguir: vi.fn(), passarOMouse: vi.fn(), recolher: vi.fn(), voltar: vi.fn(), desligar: vi.fn() };
    vidas.push({ opcoes, vida });
    return vida;
  },
}));

let menosMovimento = false;
const folga: (() => void)[] = [];
const cena = () => document.querySelector(".mascote-arco")!;
/** O navegador ficou livre e o módulo dele chegou. */
const carregar = () => act(async () => {
  folga.splice(0).forEach((fazer) => fazer());
  await import("./vida-do-mascote");
});

beforeEach(() => {
  menosMovimento = false;
  vidas.length = 0;
  folga.length = 0;
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal("matchMedia", (media: string) => ({
    media, matches: menosMovimento && media.includes("reduced-motion"), addEventListener() {}, removeEventListener() {},
  }));
  vi.stubGlobal("IntersectionObserver", class {});
  vi.stubGlobal("requestIdleCallback", (fazer: () => void) => folga.push(fazer));
});
afterEach(() => vi.unstubAllGlobals());

describe("MascoteNoArco", () => {
  it("na barra, espera a folga do navegador; no chat, chega na hora", async () => {
    render(<MascoteNoArco lugar="barra" />);
    expect(folga).toHaveLength(1);
    expect(vidas).toHaveLength(0);
    await carregar();
    expect(vidas).toHaveLength(1);
    render(<MascoteNoArco lugar="chat" />);
    expect(folga).toHaveLength(0);
    await carregar();
    expect(vidas[1].opcoes.chegada()).toBe("debruca");
  });

  it("acena só na primeira entrada da sessão", async () => {
    const { unmount } = render(<MascoteNoArco lugar="barra" />);
    await carregar();
    expect(vidas[0].opcoes.chegada()).toBeUndefined();
    unmount();
    expect(vidas[0].vida.desligar).toHaveBeenCalledOnce();
    render(<MascoteNoArco lugar="barra" />);
    await carregar();
    expect(vidas[1].opcoes.chegada()).toBe("apoiar");
  });

  it("não gasta o aceno atrás do cartão, se o chat abriu antes de ele chegar", async () => {
    const { rerender } = render(<MascoteNoArco lugar="barra" />);
    rerender(<MascoteNoArco lugar="barra" recolhido />);
    await carregar();
    expect(vidas[0].vida.recolher).toHaveBeenCalledOnce();
    expect(vidas[0].opcoes.chegada()).toBe("apoiar");
    expect(sessionStorage.length).toBe(0);
    rerender(<MascoteNoArco lugar="barra" />);
    expect(vidas[0].vida.voltar).toHaveBeenCalledOnce();
  });

  it("aberto e fechado antes de o módulo baixar, não deixa ninguém para trás", async () => {
    const { unmount } = render(<MascoteNoArco lugar="chat" />);
    unmount();
    await carregar();
    expect(vidas).toHaveLength(0);
  });

  it("guarda o último pedido feito antes de ele chegar", async () => {
    const mascote = createRef<MascoteNoApp>();
    render(<MascoteNoArco lugar="chat" mascote={mascote} />);
    mascote.current!.agir("esperar", 0.2, 0.9);
    mascote.current!.seguir(0.1, 0.9);
    await carregar();
    expect(vidas[0].vida.agir.mock.calls).toEqual([["esperar", 0.2, 0.9]]);
    expect(vidas[0].vida.seguir).not.toHaveBeenCalled();
  });

  it("clicado no chat, ri; na barra, abre a conversa", async () => {
    const abrir = vi.fn();
    const { unmount } = render(<MascoteNoArco lugar="chat" />);
    await carregar();
    fireEvent.click(cena());
    expect(vidas[0].vida.agir).toHaveBeenCalledWith("cocegas");
    unmount();
    render(<MascoteNoArco lugar="barra" aoClicar={abrir} />);
    fireEvent.click(cena());
    expect(abrir).toHaveBeenCalledOnce();
  });

  it("responde ao extrato lido e ao mês fechado", async () => {
    render(<MascoteNoArco lugar="barra" />);
    await carregar();
    avisarMascote("extrato-lido");
    avisarMascote("mes-fechado");
    expect(vidas[0].vida.agir.mock.calls).toEqual([["joinha"], ["comemorar"]]);
  });

  it("com menos movimento, nem baixa o motor", async () => {
    menosMovimento = true;
    render(<MascoteNoArco lugar="chat" />);
    await carregar();
    expect(vidas).toHaveLength(0);
  });

  it("vira a pose parada na hora em que a pessoa escolhe Parado, e volta com Animado", async () => {
    render(<MascoteNoArco lugar="barra" />);
    await carregar();
    expect(cena()).not.toHaveAttribute("data-parado");
    act(() => permitirMovimentoDoMascote(false));
    expect(vidas[0].vida.desligar).toHaveBeenCalledOnce();
    expect(cena()).toHaveAttribute("data-parado");
    act(() => permitirMovimentoDoMascote(true));
    await carregar();
    expect(vidas).toHaveLength(2);
    expect(cena()).not.toHaveAttribute("data-parado");
  });

  // por último: a parada vale até a página recarregar
  it("se o computador não acompanha, os dois lugares ficam com a pose parada", async () => {
    render(<><MascoteNoArco lugar="barra" /><MascoteNoArco lugar="chat" /></>);
    await carregar();
    expect(vidas).toHaveLength(2);
    act(() => vidas[1].opcoes.aoParar());
    expect(document.querySelectorAll(".mascote-arco[data-parado]")).toHaveLength(2);
    expect(vidas.every(({ vida }) => vida.desligar.mock.calls.length === 1)).toBe(true);
    render(<MascoteNoArco lugar="chat" />);
    await carregar();
    expect(vidas).toHaveLength(2);
  });
});
