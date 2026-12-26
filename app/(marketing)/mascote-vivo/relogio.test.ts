import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Reacao } from "./motor";
import { ligarMascote, type Ligado } from "./relogio";

const mascote = { desenhar: vi.fn(), destruir: vi.fn(), distrair: vi.fn(() => false), piscar: vi.fn(), reagir: vi.fn(), apontar: vi.fn(() => 3), sair: vi.fn(() => 2), mexendo: false };
vi.mock("./motor", () => ({ montar: () => mascote }));

let avisos: ((entradas: Partial<IntersectionObserverEntry>[]) => void)[];
let quadro: FrameRequestCallback | undefined;
let agora: number;
let ligado: Ligado;
const aoPreferirImagem = vi.fn();
const olho = (alturas: number[]) => `<g data-cara><path fill="#020202" d="${alturas.map((y) => `M0 ${y}`).join("")}"></path></g>`;

async function ligar(noApp: boolean) {
  const host = document.createElement("span");
  host.innerHTML = olho([0, 90]);
  ligado = ligarMascote({
    area: host, host, noApp, opcoes: { borda: document.createElement("span"), passatempos: noApp ? [] : undefined }, aoPreferirImagem,
    aoAparecer: (_, mostrar) => mostrar(),
  });
  avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }]));
  await vi.waitFor(() => expect(quadro).toBeDefined());
  agora = performance.now();
  mascote.desenhar.mockClear();
  return host;
}
/** Quadros do navegador a cada `intervalo` ms; devolve quantos viraram desenho. */
function correr(ms: number, intervalo = 1000 / 60) {
  const antes = mascote.desenhar.mock.calls.length;
  for (const fim = agora + ms; agora < fim && quadro; ) {
    const este = quadro;
    quadro = undefined;
    agora += intervalo;
    este(agora);
  }
  return mascote.desenhar.mock.calls.length - antes;
}

beforeEach(() => {
  avisos = [];
  quadro = undefined;
  mascote.mexendo = false;
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => ((quadro = fn), 1));
  vi.stubGlobal("cancelAnimationFrame", () => (quadro = undefined));
  vi.stubGlobal("IntersectionObserver", class {
    constructor(avisar: (typeof avisos)[number]) {
      avisos.push(avisar);
    }
    observe() {}
    disconnect() {}
  });
});
afterEach(() => {
  ligado.desligar();
  vi.unstubAllGlobals();
});

describe("o relógio do mascote no app", () => {
  it("desenha a 24 quadros por segundo; no login, a 30", async () => {
    await ligar(true);
    expect(correr(1000)).toBeLessThanOrEqual(25);
    ligado.desligar();
    avisos = [];
    quadro = undefined;
    await ligar(false);
    expect(correr(1000)).toBeGreaterThanOrEqual(28);
  });

  it("uma piscada ou uma olhada acorda por cerca de meio segundo", async () => {
    await ligar(true);
    correr(6000);
    expect(quadro).toBeUndefined();
    for (const curta of ["piscar", "olhar"] as const) {
      ligado.acordar!(curta);
      const desenhos = correr(3000);
      expect(desenhos).toBeGreaterThan(8);
      expect(desenhos).toBeLessThan(18);
      expect(quadro).toBeUndefined();
    }
  });

  it("no cochilo descansa de olho fechado, sem esperar que ele abra", async () => {
    const host = await ligar(true);
    correr(6000);
    host.innerHTML = olho([40, 50]);
    ligado.acordar!("cochilar");
    correr(1600);
    expect(quadro).toBeUndefined();
  });

  it("na espera, só descansa depois que os dedos baixam (23 dos doze avos de segundo)", async () => {
    await ligar(true);
    correr(6000);
    ligado.acordar!("esperar");
    correr(1950);
    expect(quadro).toBeDefined();
    correr(500);
    expect(quadro).toBeUndefined();
  });

  it("descansando sem passatempos, não deixa temporizador", async () => {
    await ligar(true);
    const temporizador = vi.spyOn(window, "setTimeout");
    correr(6000);
    expect(quadro).toBeUndefined();
    expect(temporizador).not.toHaveBeenCalled();
    temporizador.mockRestore();
  });

  it.each([130, 300])("um computador que não acompanha (%i ms por quadro) troca o desenho pela imagem", async (intervalo) => {
    await ligar(true);
    correr(3000, intervalo);
    expect(aoPreferirImagem).toHaveBeenCalledOnce();
    expect(mascote.destruir).toHaveBeenCalledOnce();
  });

  it("fora do app, o computador lento segue como estava", async () => {
    await ligar(false);
    correr(3000, 130);
    expect(aoPreferirImagem).not.toHaveBeenCalled();
  });
});

describe("o relógio do mascote na landing", () => {
  async function ligarNaPagina(passatempos?: Reacao[]) {
    const host = document.createElement("span");
    host.innerHTML = olho([0, 90]);
    ligado = ligarMascote({ area: host, host, opcoes: { passatempos }, aoAparecer: (_, mostrar) => mostrar() });
    avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }]));
    await vi.waitFor(() => expect(quadro).toBeDefined());
    agora = performance.now();
    // só os temporizadores: o relógio dos quadros é o `agora` do teste
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  }
  afterEach(() => void vi.useRealTimers());

  it("para de desenhar quando o gesto acaba, e não antes", async () => {
    await ligarNaPagina();
    mascote.mexendo = true;
    correr(8000);
    expect(quadro).toBeDefined();
    mascote.mexendo = false;
    correr(1000);
    expect(quadro).toBeUndefined();
    expect(ligado.atual()).not.toBeNull();
  });

  it("freia antes de parar e acelera ao recomeçar, sem tranco; a um pedido, responde na hora", async () => {
    await ligarNaPagina();
    correr(6000);
    const passos = () => mascote.desenhar.mock.calls.map(([segundos]) => segundos as number);
    const ultimos = passos().slice(-6);
    expect(ultimos).toEqual([...ultimos].sort((a, b) => b - a));
    expect(ultimos.at(-1)).toBeLessThan(0.006);
    mascote.desenhar.mockClear();
    vi.advanceTimersByTime(2500);
    agora = performance.now();
    correr(300);
    expect(passos()[0]).toBeLessThan(0.012);
    expect(Math.max(...passos())).toBeGreaterThan(0.025);
    correr(3000);
    expect(quadro).toBeUndefined();
    mascote.desenhar.mockClear();
    ligado.atual()!.reagir("banco");
    agora = performance.now();
    correr(200);
    expect(passos()[1]).toBeGreaterThan(0.025);
  });

  it("no descanso pisca, volta a descansar e começa o próximo passatempo", async () => {
    await ligarNaPagina();
    correr(6000);
    expect(quadro).toBeUndefined();
    vi.advanceTimersByTime(2500);
    expect(mascote.piscar).toHaveBeenCalledOnce();
    expect(mascote.distrair).not.toHaveBeenCalled();
    correr(2000);
    expect(quadro).toBeUndefined();
    mascote.distrair.mockReturnValueOnce(true);
    vi.advanceTimersByTime(2500);
    expect(mascote.distrair).toHaveBeenCalledOnce();
    expect(quadro).toBeDefined();
  });

  it("segurando uma pose que não é de calma, continua piscando", async () => {
    await ligarNaPagina();
    correr(6000);
    for (let vez = 1; vez <= 3; vez++) {
      vi.advanceTimersByTime(2500);
      expect(mascote.piscar).toHaveBeenCalledTimes(vez);
      correr(2000);
      // a vez do passatempo, que ele recusa
      vi.advanceTimersByTime(2500);
      expect(quadro).toBeUndefined();
    }
  });

  it.each(["reagir", "apontar", "sair"] as const)("%s acorda o relógio e devolve o que o motor devolveu", async (acao) => {
    await ligarNaPagina();
    correr(6000);
    expect(quadro).toBeUndefined();
    const mandar = { reagir: () => ligado.atual()!.reagir("banco"), apontar: () => ligado.atual()!.apontar([[1, 2]]), sair: () => ligado.atual()!.sair(40) };
    const devolvido = mandar[acao]();
    expect(quadro).toBeDefined();
    expect(mascote[acao]).toHaveBeenCalledOnce();
    expect(devolvido).toBe(mascote[acao].mock.results[0].value);
  });

  it("ao voltar para a tela, mexe antes de descansar de novo", async () => {
    await ligarNaPagina();
    correr(6000);
    const visivel = avisos[1];
    visivel([{ isIntersecting: false, intersectionRatio: 0 }]);
    vi.advanceTimersByTime(20_000);
    expect(mascote.piscar).not.toHaveBeenCalled();
    visivel([{ isIntersecting: true, intersectionRatio: 1 }]);
    agora = performance.now();
    expect(correr(1000)).toBeGreaterThan(10);
  });
});
