import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { AbrirAosPoucos } from "./abrir-aos-poucos";

let folgas: (() => void)[];
const folga = () => folgas.splice(0).forEach((fazer) => fazer());
const raiz = document.documentElement;

beforeEach(() => {
  folgas = [];
  vi.stubGlobal("requestIdleCallback", (fazer: () => void) => folgas.push(fazer));
  vi.stubGlobal("cancelIdleCallback", () => void (folgas = []));
  raiz.setAttribute("data-abrindo", "");
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.unstubAllGlobals();
  raiz.removeAttribute("data-abrindo");
});

const landing = () =>
  render(
    <main className="landing">
      <AbrirAosPoucos />
      <section data-testid="a" />
      <section data-testid="b" />
    </main>,
  );

it("opens one section per idle period and leaves nothing behind", () => {
  const { getByTestId } = landing();
  expect(getByTestId("a").style.contentVisibility).toBe("");
  folga();
  expect(getByTestId("a").style.contentVisibility).toBe("visible");
  expect(getByTestId("b").style.contentVisibility).toBe("");
  folga();
  folga();
  expect(raiz).not.toHaveAttribute("data-abrindo");
  expect(getByTestId("a").style.contentVisibility).toBe("");
});

it("leaving the page takes the mark away", () => {
  landing().unmount();
  expect(raiz).not.toHaveAttribute("data-abrindo");
});

it("does nothing when the page was not opened from the start", () => {
  raiz.removeAttribute("data-abrindo");
  landing();
  expect(folgas).toHaveLength(0);
});

function noCelular(aberto = false) {
  const largura = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal("matchMedia", () => largura);
  let avisar!: (entradas: { target: Element; isIntersecting: boolean }[]) => void;
  const desligar = vi.fn();
  const liberar = vi.fn();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: typeof avisar) { avisar = callback; }
    observe() {}
    unobserve = liberar;
    disconnect = desligar;
  });
  const { getByTestId, getByText, unmount } = render(
    <main className="landing">
      <AbrirAosPoucos />
      <details className="site-opcoes" open={aberto}>
        <summary className="site-menu-botao"><svg data-testid="barras" /></summary>
      </details>
      <a href="#preco">Assinatura</a>
      <section data-testid="topo" />
      <section data-testid="numeros" />
      <section data-testid="problema" />
      <section data-testid="preco" />
      <footer />
    </main>,
  );
  return { getByTestId, getByText, unmount, avisar, liberar, desligar, largura };
}

it("mantém o topo livre e abre cada seção do celular só quando se aproxima", () => {
  const { getByTestId, avisar, liberar, desligar, unmount } = noCelular();
  expect(folgas).toHaveLength(0);
  expect(raiz).not.toHaveAttribute("data-abrindo");
  expect(getByTestId("topo")).not.toHaveAttribute("data-adiada");
  expect(getByTestId("numeros")).not.toHaveAttribute("data-adiada");
  const problema = getByTestId("problema");
  const preco = getByTestId("preco");
  expect(problema).toHaveAttribute("data-adiada");
  avisar([{ target: problema, isIntersecting: true }, { target: preco, isIntersecting: false }]);
  expect(problema).not.toHaveAttribute("data-adiada");
  expect(liberar).toHaveBeenCalledWith(problema);
  expect(preco).toHaveAttribute("data-adiada");
  unmount();
  expect(desligar).toHaveBeenCalled();
  expect(preco).not.toHaveAttribute("data-adiada");
});

it.each(["End", "largura", "hash"])("libera as alturas antes do salto ou mudança de tela (%s)", (acao) => {
  const { largura, desligar } = noCelular();
  expect(document.querySelectorAll("[data-adiada]")).toHaveLength(3);
  if (acao === "End") fireEvent.keyDown(document, { key: "End" });
  if (acao === "largura") largura.dispatchEvent(new Event("change"));
  if (acao === "hash") window.dispatchEvent(new Event("hashchange"));
  expect(document.querySelector("[data-adiada]")).toBeNull();
  expect(desligar).toHaveBeenCalledOnce();
});

it("prepara o salto se o menu já estava aberto antes da hidratação", () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const { getByTestId } = noCelular(true);
  vi.runAllTimers();
  expect(folgas).toHaveLength(1);
  folga();
  expect(getByTestId("problema")).not.toHaveAttribute("data-adiada");
});

it("para de adiantar as seções se a pessoa desistir do menu", () => {
  const { getByTestId } = noCelular();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const menu = getByTestId("barras").closest("details")!;
  menu.open = true;
  fireEvent(menu, new Event("toggle"));
  vi.runAllTimers();
  folga();
  menu.open = false;
  fireEvent(menu, new Event("toggle"));
  folga();
  expect(folgas).toHaveLength(0);
  expect(getByTestId("preco")).toHaveAttribute("data-adiada");
});

it("com o menu aberto, adianta uma seção por folga, e o clique no link solta o resto", () => {
  const { getByTestId, getByText } = noCelular();
  const adiadas = () => document.querySelectorAll("[data-adiada]").length;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  // o toque cai no desenho dentro do botão
  fireEvent.click(getByTestId("barras"));
  const menu = getByTestId("barras").closest("details")!;
  expect(menu.open).toBe(true);
  fireEvent(menu, new Event("toggle"));
  // a animação do botão acaba antes
  expect(folgas).toHaveLength(0);
  vi.runAllTimers();
  expect(adiadas()).toBe(3);
  folga();
  expect(adiadas()).toBe(2);
  expect(getByTestId("problema")).not.toHaveAttribute("data-adiada");
  // fechar o menu não começa uma segunda fila
  fireEvent.click(getByTestId("barras"));
  fireEvent(menu, new Event("toggle"));
  vi.runAllTimers();
  expect(folgas).toHaveLength(1);
  fireEvent.click(getByText("Assinatura"));
  expect(adiadas()).toBe(0);
  expect(folgas).toHaveLength(0);
});
