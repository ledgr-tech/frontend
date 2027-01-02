import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import LoginPage from "./page";
import { MascoteNoCartao } from "../_compartilhado/mascote-no-cartao";

const mascote = { desenhar: vi.fn(), espreitar: vi.fn(), olhar: vi.fn(), reagir: vi.fn(), destruir: vi.fn(), distrair: vi.fn(() => false), mexendo: false };
const montar = vi.fn((...argumentos: unknown[]) => argumentos && mascote);
vi.mock("../../(marketing)/mascote-vivo/motor", () => ({ montar: (...argumentos: unknown[]) => montar(...argumentos) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
const entrar = vi.fn();
vi.mock("../acoes", () => ({
  entrar: (...argumentos: unknown[]) => entrar(...argumentos),
  entrarComGoogle: vi.fn(),
  entrarLigandoGoogle: vi.fn(),
  emailParaLigarGoogle: vi.fn(),
  entrarNaDemonstracao: vi.fn(),
  manteveSessaoNaIdaAoGoogle: vi.fn(async () => true),
  voltarDaIdaAoGoogle: vi.fn(),
}));

type Aviso = (entradas: Partial<IntersectionObserverEntry>[]) => void;
let avisos: Aviso[];
let menosMovimento: boolean;

async function abrir() {
  render(<LoginPage />);
  await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
  await act(async () => {});
  // o motor é avaliado, montado e desenhado em tarefas separadas (relogio.ts)
  if (!menosMovimento && !("requestIdleCallback" in window)) await waitFor(() => expect(mascote.espreitar).toHaveBeenCalledOnce());
}

beforeEach(() => {
  avisos = [];
  menosMovimento = false;
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.stubGlobal("matchMedia", (consulta: string) => ({
    matches: menosMovimento && consulta.includes("reduced-motion"),
    media: consulta,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(avisar: Aviso) {
        avisos.push(avisar);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("MascoteNoCartao", () => {
  describe.each([["no computador", false], ["no celular", true]])("descanso %s", (_, toque) => {
    let quadro: FrameRequestCallback | undefined;
    let agora: number;
    async function montarCena() {
      vi.stubGlobal("matchMedia", (media: string) => ({
        media, matches: toque && media.includes("pointer: coarse"), addEventListener() {}, removeEventListener() {},
      }));
      vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
        quadro = fn;
        return 1;
      });
      const cena = render(<MascoteNoCartao reacao="apoiar" letras={null} />);
      await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
      await waitFor(() => expect(mascote.espreitar).toHaveBeenCalledOnce());
      agora = performance.now();
      return cena;
    }
    /** Quantos desenhos ele fez, a 60 quadros por segundo. */
    function passar(segundos: number) {
      mascote.desenhar.mockClear();
      for (let i = 0; i < segundos * 60 && quadro; i++) {
        const tocar: FrameRequestCallback = quadro;
        quadro = undefined;
        tocar(agora += 1000 / 60);
      }
      return mascote.desenhar.mock.calls.length;
    }

    it("para de desenhar depois do aceno e volta quando a senha ganha foco", async () => {
      const cena = await montarCena();
      expect(passar(3)).toBeGreaterThan(50);
      passar(2);
      expect(quadro).toBeUndefined();
      cena.rerender(<MascoteNoCartao reacao="tapar" letras={null} />);
      expect(mascote.reagir).toHaveBeenLastCalledWith("tapar");
      expect(passar(1)).toBeGreaterThanOrEqual(19);
      passar(1);
      expect(quadro).toBeUndefined();
    });

    it("não descansa no meio de um gesto demorado", async () => {
      await montarCena();
      mascote.mexendo = true;
      passar(8);
      mascote.mexendo = false;
      expect(quadro).toBeDefined();
      passar(1);
      expect(quadro).toBeUndefined();
    });

    it("descansa entre os passatempos", async () => {
      const cena = await montarCena();
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        passar(5);
        expect(quadro).toBeUndefined();
        // com a senha em uso o motor recusa, e nada volta a ser desenhado
        vi.advanceTimersByTime(5000);
        expect(mascote.distrair).toHaveBeenCalledOnce();
        expect(quadro).toBeUndefined();

        mascote.distrair.mockReturnValue(true);
        cena.rerender(<MascoteNoCartao reacao="apoiar" letras={3} />);
        passar(2);
        vi.advanceTimersByTime(4900);
        expect(quadro).toBeUndefined();
        vi.advanceTimersByTime(100);
        expect(quadro).toBeDefined();
        passar(2);
        expect(quadro).toBeUndefined();

        // sair da página não deixa um passatempo marcado
        mascote.distrair.mockClear();
        cena.unmount();
        vi.advanceTimersByTime(20_000);
        expect(mascote.distrair).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
        mascote.distrair.mockReturnValue(false);
      }
    });

    it("não descansa de olho fechado, mas também não espera para sempre", async () => {
      const olho = (altura: number) => `<g data-cara=""><path fill="#020202" d="M400 500L440 ${500 + altura}"></path></g>`;
      montar.mockImplementationOnce((host) => {
        (host as HTMLElement).innerHTML = olho(16);
        return mascote;
      });
      const cena = await montarCena();
      passar(5);
      expect(quadro).toBeDefined();
      cena.container.querySelector(".login-mascote-palco")!.innerHTML = olho(90);
      passar(0.1);
      expect(quadro).toBeUndefined();

      cena.container.querySelector(".login-mascote-palco")!.innerHTML = olho(16);
      cena.rerender(<MascoteNoCartao reacao="tapar" letras={null} />);
      passar(3);
      expect(quadro).toBeDefined();
      passar(2);
      expect(quadro).toBeUndefined();
    });
  });

  it("acorda com o mouse para os olhos o acompanharem", async () => {
    const quadros: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => quadros.push(fn));
    render(<MascoteNoCartao reacao="apoiar" letras={null} />);
    await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
    await waitFor(() => expect(mascote.espreitar).toHaveBeenCalledOnce());
    let agora = performance.now();
    for (let i = 0; i < 300 && quadros.length; i++) quadros.shift()!(agora += 1000 / 60);
    expect(quadros).toHaveLength(0);
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 10, clientY: 10 }));
    // o quadro que move os olhos liga de novo o relógio
    quadros.shift()!(agora);
    expect(mascote.olhar).toHaveBeenLastCalledWith(expect.any(Number), expect.any(Number));
    expect(quadros).toHaveLength(1);
  });

  it("completa a reação de erro a 12 tempos por segundo antes de voltar ao repouso", async () => {
    vi.stubGlobal("matchMedia", (media: string) => ({
      media, matches: media.includes("pointer: coarse"), addEventListener() {}, removeEventListener() {},
    }));
    let quadro: FrameRequestCallback | undefined;
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
      quadro = fn;
      return 1;
    });
    const cena = render(<MascoteNoCartao reacao="apoiar" letras={null} />);
    await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
    await waitFor(() => expect(mascote.espreitar).toHaveBeenCalledOnce());
    expect(cena.container.firstElementChild).toHaveAttribute("data-pronto");
    function ateDescansar() {
      const inicio = performance.now();
      for (let i = 1; i <= 55 && quadro; i++) {
        const tocar: FrameRequestCallback = quadro;
        quadro = undefined;
        tocar(inicio + i * 100);
      }
      expect(quadro).toBeUndefined();
    }
    ateDescansar();
    mascote.desenhar.mockClear();
    cena.rerender(<MascoteNoCartao reacao="consolar" letras={null} />);
    expect(mascote.reagir).toHaveBeenLastCalledWith("consolar");
    ateDescansar();
    // As mãos chegam à borda no tempo 31,5, depois de 2,625 s.
    expect(mascote.desenhar.mock.calls.length).toBeGreaterThanOrEqual(27);
  });

  it("waits for idle on touch, rests after a slow greeting and wakes up on password focus", async () => {
    vi.stubGlobal("matchMedia", (media: string) => ({
      media, matches: media.includes("pointer: coarse"), addEventListener() {}, removeEventListener() {},
    }));
    let folga!: () => void;
    vi.stubGlobal("requestIdleCallback", (fn: () => void) => {
      folga = fn;
      return 2;
    });
    let quadro: FrameRequestCallback | undefined;
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
      quadro = fn;
      return 1;
    });
    const cancelar = vi.fn();
    vi.stubGlobal("cancelIdleCallback", cancelar);
    await abrir();
    expect(montar).not.toHaveBeenCalled();
    await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: false, intersectionRatio: 0 }])));
    expect(cancelar).toHaveBeenCalledWith(2);
    await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
    await act(async () => folga());
    await waitFor(() => expect(mascote.espreitar).toHaveBeenCalledOnce());
    const inicio = performance.now();
    for (let i = 1; i <= 55 && quadro; i++) {
      const tocar: FrameRequestCallback = quadro;
      quadro = undefined;
      tocar(inicio + i * 100);
    }
    expect(mascote.desenhar.mock.calls.length).toBeGreaterThanOrEqual(40);
    expect(quadro).toBeUndefined();
    act(() => screen.getByLabelText("Senha").focus());
    expect(mascote.reagir).toHaveBeenLastCalledWith("tapar");
    expect(quadro).toBeDefined();
  });

  it("lets the browser answer the form between building the drawing and its first pose", async () => {
    const ordem: string[] = [];
    montar.mockImplementationOnce(() => {
      ordem.push("montar");
      setTimeout(() => ordem.push("tecla"));
      return mascote;
    });
    mascote.espreitar.mockImplementationOnce(() => ordem.push("espreitar"));
    await abrir();
    expect(ordem).toEqual(["montar", "tecla", "espreitar"]);
  });

  it("applies a password focus that lands between building the drawing and its first pose", async () => {
    montar.mockImplementationOnce(() => {
      setTimeout(() => act(() => screen.getByLabelText("Senha").focus()));
      return mascote;
    });
    await abrir();
    expect(mascote.reagir).toHaveBeenLastCalledWith("tapar");
  });

  it("covers its eyes on the password and peeks only while it is visible", async () => {
    const user = userEvent.setup();
    await abrir();
    expect(mascote.espreitar).toHaveBeenCalledOnce();
    expect(mascote.desenhar).not.toHaveBeenCalledWith(0);

    await user.type(screen.getByLabelText("Senha"), "abc");
    expect(mascote.reagir.mock.calls).toEqual([["tapar"]]);
    await user.click(screen.getByRole("button", { name: "Mostrar senha" }));
    expect(mascote.reagir).toHaveBeenLastCalledWith("espiar");
    await user.click(screen.getByRole("button", { name: "Ocultar senha" }));
    expect(mascote.reagir).toHaveBeenLastCalledWith("tapar");
    await user.click(screen.getByLabelText("E-mail"));
    expect(mascote.reagir).toHaveBeenLastCalledWith("apoiar");
  });

  it("comforts on a wrong password and celebrates the entry", async () => {
    const user = userEvent.setup();
    const resposta = Promise.withResolvers<{ ok: false; erro: "credenciais_invalidas" }>();
    entrar.mockReturnValueOnce(resposta.promise).mockResolvedValueOnce({ ok: true });
    await abrir();
    await user.type(screen.getByLabelText("E-mail"), "ana@telhacerta.com.br");
    await user.type(screen.getByLabelText("Senha"), "errada");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(mascote.reagir).toHaveBeenLastCalledWith("esperar");
    await act(async () => resposta.resolve({ ok: false, erro: "credenciais_invalidas" }));
    expect(mascote.reagir).toHaveBeenLastCalledWith("consolar");

    await user.type(screen.getByLabelText("Senha"), "1");
    expect(mascote.reagir).toHaveBeenLastCalledWith("tapar");
    await user.click(screen.getByRole("button", { name: "Entrar" }));
    expect(mascote.reagir).toHaveBeenLastCalledWith("entrou");
  });

  it("applies the current field reaction after the login mascot comes back into view", async () => {
    const user = userEvent.setup();
    await abrir();
    await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 0.4 }])));
    await user.click(screen.getByLabelText("Senha"));
    expect(mascote.reagir).not.toHaveBeenCalled();
    await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
    expect(mascote.reagir).toHaveBeenLastCalledWith("tapar");
  });

  it("stops consoling about Google once the person is back at the fields", async () => {
    window.history.replaceState(null, "", "/login?google=falha");
    const user = userEvent.setup();
    await abrir();
    expect(mascote.reagir).toHaveBeenLastCalledWith("consolar");
    await user.type(screen.getByLabelText("Senha"), "1");
    expect(mascote.reagir).toHaveBeenLastCalledWith("tapar");
    // o aviso em texto continua lá
    expect(document.getElementById("login-erro-google")).toBeInTheDocument();
  });

  it("drops the pastime when the person reaches the e-mail and never looks bored", async () => {
    const user = userEvent.setup();
    await abrir();
    const { passatempos } = montar.mock.calls[0][1] as { passatempos: string[] };
    expect(passatempos).not.toContain("cansar");
    // sozinho, ele não repete o mesmo gesto duas vezes seguidas
    expect(new Set(passatempos).size).toBe(passatempos.length);
    expect(passatempos.length).toBeGreaterThan(4);
    // no login ele chega acenando; a chegada de surpresa é a do cadastro
    expect(mascote.espreitar).toHaveBeenCalledWith(undefined);
    await user.click(screen.getByLabelText("E-mail"));
    expect(mascote.reagir.mock.calls).toEqual([["apoiar"]]);
    await user.keyboard("ana");
    expect(mascote.reagir).toHaveBeenCalledOnce();
  });

  it("leaves the still pose on the card when the drawing fails to load", async () => {
    montar.mockImplementationOnce(() => {
      throw new Error("sem desenho");
    });
    const { container } = render(<LoginPage />);
    await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
    await waitFor(() => expect(container.querySelector(".login-mascote")).toHaveAttribute("data-parado"));
    expect(screen.getByLabelText("Senha")).toBeEnabled();
  });

  it("never receives what was typed", async () => {
    const user = userEvent.setup();
    await abrir();
    await user.type(screen.getByLabelText("E-mail"), "ana@telhacerta.com.br");
    await user.type(screen.getByLabelText("Senha"), "segredo");
    const recebido = JSON.stringify([mascote.reagir.mock.calls, mascote.olhar.mock.calls]);
    expect(recebido).not.toMatch(/ana@|segredo/);
  });

  it("stays out with reduced motion", async () => {
    menosMovimento = true;
    await abrir();
    expect(montar).not.toHaveBeenCalled();
  });
});
