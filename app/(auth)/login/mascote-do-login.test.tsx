import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import LoginPage from "./page";

const mascote = { desenhar: vi.fn(), espreitar: vi.fn(), olhar: vi.fn(), reagir: vi.fn(), destruir: vi.fn() };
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
  voltarDaIdaAoGoogle: vi.fn(),
}));

type Aviso = (entradas: Partial<IntersectionObserverEntry>[]) => void;
let avisos: Aviso[];
let menosMovimento: boolean;

async function abrir() {
  render(<LoginPage />);
  await act(async () => avisos.forEach((avisar) => avisar([{ isIntersecting: true, intersectionRatio: 1 }])));
  await act(async () => {});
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

describe("MascoteDoLogin", () => {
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
