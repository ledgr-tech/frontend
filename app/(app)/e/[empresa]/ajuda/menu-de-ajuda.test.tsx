import { describe, it, expect, vi, afterEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MenuDeAjuda } from "./menu-de-ajuda";
import { contarNaoVistas, dataMaisNova, EDICOES } from "@/lib/novidades";
import { marcarNovidadesComoVistas } from "@/lib/novidades-vistas";

let caminho = "/conciliacoes/nova";
let busca = "";
vi.mock("next/navigation", () => ({ usePathname: () => caminho, useSearchParams: () => new URLSearchParams(busca) }));
const EMAIL = "ana@exemplo.com";
vi.mock("../conta", () => ({ useEmail: () => EMAIL }));

function ouvir(evento: string) {
  const ouvinte = vi.fn();
  window.addEventListener(evento, ouvinte);
  return { ouvinte, parar: () => window.removeEventListener(evento, ouvinte) };
}

describe("MenuDeAjuda", () => {
  afterEach(() => {
    caminho = "/conciliacoes/nova";
    busca = "";
    localStorage.clear();
    sessionStorage.clear();
  });

  describe("Novidades", () => {
    const TODAS = contarNaoVistas(EDICOES, null);

    it("sem nada visto, mostra a bolinha no botão e o selo com todas as notas", async () => {
      const user = userEvent.setup();
      const { container } = render(<MenuDeAjuda />);
      expect(container.querySelector(".ajd-botao-ponto")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Ajuda" }));
      const link = screen.getByRole("link", { name: /Novidades/ });
      expect(link).toHaveAttribute("href", "/novidades");
      expect(link).toHaveTextContent(`${TODAS} novas`);
    });

    it("com tudo visto, nem bolinha nem selo", async () => {
      marcarNovidadesComoVistas(EMAIL, dataMaisNova(EDICOES)!);
      const user = userEvent.setup();
      const { container } = render(<MenuDeAjuda />);
      expect(container.querySelector(".ajd-botao-ponto")).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Ajuda" }));
      expect(screen.getByRole("link", { name: /Novidades/ })).not.toHaveTextContent(/nova/);
    });

    it("apaga a bolinha quando outra aba marca como visto", () => {
      const { container } = render(<MenuDeAjuda />);
      expect(container.querySelector(".ajd-botao-ponto")).toBeInTheDocument();
      marcarNovidadesComoVistas(EMAIL, dataMaisNova(EDICOES)!);
      act(() => {
        window.dispatchEvent(new StorageEvent("storage"));
      });
      expect(container.querySelector(".ajd-botao-ponto")).not.toBeInTheDocument();
    });

    it("o link guarda de onde a pessoa veio, para o Voltar ao Ledgr", async () => {
      const user = userEvent.setup();
      render(<MenuDeAjuda />);
      await user.click(screen.getByRole("button", { name: "Ajuda" }));
      const link = screen.getByRole("link", { name: /Novidades/ });
      link.addEventListener("click", (evento) => evento.preventDefault());
      await user.click(link);
      expect(sessionStorage.getItem("ledgr:voltar-da-ajuda")).toBe(location.pathname + location.search);
    });
  });

  it("numa tela com página, oferece a ajuda dela, o tutorial e a Central", async () => {
    const user = userEvent.setup();
    render(<MenuDeAjuda />);
    const botao = screen.getByRole("button", { name: "Ajuda" });
    expect(botao).toHaveAttribute("aria-expanded", "false");

    await user.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("button", { name: /Ajuda desta tela/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Rever o tutorial/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Central de ajuda/ }),
    ).toHaveAttribute("href", "/ajuda/nova-conciliacao");
  });

  it('"Ajuda desta tela" abre o painel e fecha o menu', async () => {
    const { ouvinte, parar } = ouvir("ledgr:abrir-ajuda");
    const user = userEvent.setup();
    render(<MenuDeAjuda />);
    await user.click(screen.getByRole("button", { name: "Ajuda" }));
    await user.click(screen.getByRole("button", { name: /Ajuda desta tela/ }));
    expect(ouvinte).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /Rever o tutorial/ })).not.toBeInTheDocument(),
    );
    parar();
  });

  it("no reenvio, que não tem tutorial, não oferece rever um", async () => {
    busca = "banco=b1&sistemaAnterior=s1";
    const user = userEvent.setup();
    render(<MenuDeAjuda />);
    await user.click(screen.getByRole("button", { name: "Ajuda" }));
    expect(screen.getByRole("button", { name: /Ajuda desta tela/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rever o tutorial/ })).not.toBeInTheDocument();
  });

  it('"Rever o tutorial" abre com o foco no botão Ajuda, para onde ele volta ao fechar', async () => {
    let foco: Element | null = null;
    const ouvir = () => { foco = document.activeElement; };
    window.addEventListener("ledgr:abrir-tutorial", ouvir);
    const user = userEvent.setup();
    render(<MenuDeAjuda />);
    const botao = screen.getByRole("button", { name: "Ajuda" });
    await user.click(botao);
    await user.click(screen.getByRole("button", { name: /Rever o tutorial/ }));
    window.removeEventListener("ledgr:abrir-tutorial", ouvir);
    expect(foco).toBe(botao);
  });

  it("numa tela sem tutorial, só a Central", async () => {
    caminho = "/assinatura";
    const user = userEvent.setup();
    render(<MenuDeAjuda />);
    await user.click(screen.getByRole("button", { name: "Ajuda" }));
    expect(
      screen.queryByRole("button", { name: /Rever o tutorial/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Central de ajuda/ }),
    ).toBeInTheDocument();
  });

  it("Esc fecha o menu e devolve o foco ao botão", async () => {
    const user = userEvent.setup();
    render(<MenuDeAjuda />);
    const botao = screen.getByRole("button", { name: "Ajuda" });
    await user.click(botao);
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: /Central de ajuda/ })).not.toBeInTheDocument(),
    );
    expect(botao).toHaveFocus();
  });
});
