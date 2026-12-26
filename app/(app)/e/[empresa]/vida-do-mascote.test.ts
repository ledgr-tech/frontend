import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { darVida, type Vida } from "./vida-do-mascote";

type Ligacao = Parameters<typeof import("../../../(marketing)/mascote-vivo/relogio").ligarMascote>[0];
let ligacao: Ligacao;
let naTela: boolean;
const mascote = { espreitar: vi.fn(), reagir: vi.fn(), olhar: vi.fn(), piscar: vi.fn(), mexendo: false };
const acordar = vi.fn();
const desligar = vi.fn();
vi.mock("../../../(marketing)/mascote-vivo/relogio", () => ({
  ligarMascote: (opcoes: Ligacao) => {
    ligacao = opcoes;
    return { atual: () => (naTela ? mascote : null), acordar, desligar };
  },
}));

let vida: Vida;
const aoParar = vi.fn();
const gestos = () => mascote.reagir.mock.calls.map(([gesto]) => gesto);

function criar(chegada?: Parameters<typeof darVida>[0]["chegada"]) {
  naTela = false;
  vida = darVida({ palco: document.createElement("i"), borda: document.createElement("i"), chegada: chegada ?? (() => undefined), aoParar });
}
function aparecer() {
  ligacao.aoAparecer(mascote as never, () => (naTela = true));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mascote.mexendo = false;
  criar();
});
afterEach(() => {
  vida.desligar();
  vi.useRealTimers();
});

describe("a vida do mascote no app", () => {
  it("chega com o gesto do lugar; sem gesto, acena", () => {
    aparecer();
    expect(mascote.espreitar).toHaveBeenCalledWith(false, undefined);
    criar(() => "debruca");
    aparecer();
    expect(mascote.espreitar).toHaveBeenLastCalledWith(false, "debruca");
  });

  it("pisca sem compasso, apoia o queixo e cochila, e no cochilo não sobra temporizador", () => {
    aparecer();
    const piscadas: number[] = [];
    mascote.piscar.mockImplementation(() => piscadas.push(performance.now()));
    const inicio = performance.now();
    vi.advanceTimersByTime(19_000);
    expect(piscadas.map((quando) => quando - inicio)).toEqual([7000, 18_000]);
    expect(gestos()).toEqual([]);
    vi.advanceTimersByTime(20_000);
    expect(gestos()).toEqual(["apoiarQueixo"]);
    vi.advanceTimersByTime(60_000);
    expect(gestos()).toEqual(["apoiarQueixo", "cochilar"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("esperando a resposta, repete o gesto para não congelar, e só a conversa o tira dele", () => {
    aparecer();
    vida.agir("esperar", 0.2, 0.9);
    vi.advanceTimersByTime(12_000);
    vida.agir("cocegas");
    vida.agir("joinha");
    vida.seguir(0.5, 0.9);
    expect(gestos()).toEqual(["esperar", "esperar", "esperar", "esperar"]);
    expect(mascote.piscar).not.toHaveBeenCalled();
    vida.agir("apoiar", 0.4, 0.95);
    vi.advanceTimersByTime(6000);
    expect(gestos().slice(4)).toEqual(["apoiar"]);
    expect(mascote.olhar).toHaveBeenLastCalledWith(0.4, 0.95);
  });

  it("acompanhar o texto só move os olhos, e tira do descanso", () => {
    aparecer();
    vida.seguir(-0.2, 0.95);
    expect(mascote.olhar).toHaveBeenLastCalledWith(-0.2, 0.95);
    expect(acordar).toHaveBeenLastCalledWith("olhar");
    expect(gestos()).toEqual([]);
    vi.advanceTimersByTime(40_000);
    expect(gestos()).toEqual(["apoiarQueixo"]);
    vida.seguir(0, 0.95);
    expect(gestos()).toEqual(["apoiarQueixo", "apoiar"]);
  });

  describe("com o mouse no cartão", () => {
    const passar = (ms = 400) => {
      vida.passarOMouse(true);
      vi.advanceTimersByTime(ms);
      vida.passarOMouse(false);
    };

    it("reveza os gestos, com 0,35 s de espera e no máximo um a cada 6 s", () => {
      aparecer();
      passar(300);
      vi.advanceTimersByTime(1000);
      expect(gestos()).toEqual([]);
      passar();
      passar();
      expect(gestos()).toEqual(["escapar"]);
      vi.advanceTimersByTime(6000);
      passar();
      expect(gestos()).toEqual(["escapar", "esconde"]);
    });

    it("não corta um gesto, mas uma piscada não o impede", () => {
      aparecer();
      mascote.mexendo = true;
      passar();
      expect(gestos()).toEqual([]);
      mascote.mexendo = false;
      vi.advanceTimersByTime(6600);
      expect(mascote.piscar).toHaveBeenCalledOnce();
      mascote.mexendo = true;
      passar();
      expect(gestos()).toEqual(["escapar"]);
    });

    it("acorda do cochilo com um sustinho", () => {
      aparecer();
      vi.advanceTimersByTime(100_000);
      expect(gestos().at(-1)).toBe("cochilar");
      passar();
      expect(gestos().at(-1)).toBe("despertar");
    });
  });

  it("recolhido atrás do cartão, não faz nada até voltar", () => {
    aparecer();
    vida.passarOMouse(true);
    vida.recolher();
    vida.agir("joinha");
    vi.advanceTimersByTime(120_000);
    expect(gestos()).toEqual([]);
    expect(mascote.piscar).not.toHaveBeenCalled();
    vida.voltar();
    expect(gestos()).toEqual(["apoiar"]);
    vi.advanceTimersByTime(12_000);
    expect(mascote.piscar).toHaveBeenCalledOnce();
  });

  it("guarda o que aconteceu enquanto ele não estava na tela", () => {
    vida.agir("esperar", 0.2, 0.9);
    aparecer();
    expect(gestos()).toEqual(["esperar"]);
    naTela = false;
    ligacao.aoPausar!();
    vida.agir("consolar", 0, 0.6);
    vi.advanceTimersByTime(120_000);
    expect(gestos()).toEqual(["esperar"]);
    naTela = true;
    ligacao.aoRetomar!(mascote as never);
    expect(gestos()).toEqual(["esperar", "consolar"]);
  });

  it("para de vez se o desenho falhar ou o computador não acompanhar", () => {
    aparecer();
    ligacao.aoPreferirImagem!();
    expect(aoParar).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    ligacao.aoFalhar!();
    expect(aoParar).toHaveBeenCalledTimes(2);
  });
});
