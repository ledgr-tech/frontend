import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NaoEncontrada from "../not-found";
import { CabecalhoSite } from "./cabecalho-site";
import PrivacidadePage from "./privacidade/page";
import TermosPage from "./termos/page";

function menu() {
  // O jsdom inclui no cálculo de papéis os filhos de details fechado.
  const opcoes = document.querySelector<HTMLDetailsElement>("details.site-opcoes");
  return opcoes?.open ? within(opcoes).getByRole("navigation", { name: "Menu do site" }) : null;
}

describe("CabecalhoSite", () => {
  it.each([
    ["Termos", TermosPage],
    ["Privacidade", PrivacidadePage],
    ["404", NaoEncontrada],
  ])("em %s, a marca e os dois menus levam à landing", async (_, Pagina) => {
    const user = userEvent.setup();
    render(<Pagina />);
    const topo = within(await screen.findByRole("banner"));
    expect(topo.getByRole("link", { name: "Ledgr, voltar ao início" })).toHaveAttribute("href", "/");
    // A Política também tem #conexao-ia. O menu do site deve ir à seção da landing.
    const principal = within(topo.getByRole("navigation", { name: "Navegação principal" }));
    expect(principal.getByRole("link", { name: "Com a sua IA" })).toHaveAttribute("href", "/#conexao-ia");

    await user.click(topo.getByRole("button", { name: "Abrir menu" }));
    expect(within(menu()!).getByRole("link", { name: /Com a sua IA/ })).toHaveAttribute("href", "/#conexao-ia");
  });

  it.each(["corrigir", "toque", "teclado", "roda"])("salto com mudança tardia de altura (%s)", (acao) => {
    vi.useFakeTimers();
    const anterior = location.href;
    try {
      render(<><CabecalhoSite /><section id="preco" style={{ scrollMarginTop: "72px" }} /></>);
      const secao = document.querySelector<HTMLElement>("#preco")!;
      secao.scrollIntoView = vi.fn();
      const posicao = vi.spyOn(secao, "getBoundingClientRect").mockReturnValue({ top: 72 } as DOMRect);
      fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));
      const link = within(menu()!).getByRole("link", { name: /Assinatura/ });
      link.addEventListener("click", (e) => e.preventDefault());
      fireEvent.click(link);
      history.replaceState(null, "", "#preco");
      const fim = () => "onscrollend" in document
        ? document.dispatchEvent(new Event("scrollend")) : fireEvent.scroll(window);
      fim();
      vi.advanceTimersByTime(750);
      posicao.mockReturnValue({ top: 82 } as DOMRect);
      fim();
      if (acao === "toque") fireEvent.touchStart(window);
      if (acao === "teclado") fireEvent.keyDown(window, { key: "End" });
      if (acao === "roda") fireEvent.wheel(window);
      vi.advanceTimersByTime(60);
      expect(secao.scrollIntoView).not.toHaveBeenCalled();
      vi.runAllTimers();
      const esperado = acao === "corrigir" ? 1 : 0;
      expect(secao.scrollIntoView).toHaveBeenCalledTimes(esperado);
      fim();
      vi.runAllTimers();
      expect(secao.scrollIntoView).toHaveBeenCalledTimes(esperado);
    } finally {
      history.replaceState(null, "", anterior);
      vi.useRealTimers();
    }
  });

  it("keeps the full navigation for wide screens and the options menu closed", () => {
    render(<CabecalhoSite />);
    const principal = within(screen.getByRole("navigation", { name: "Navegação principal" }));
    expect(principal.getByRole("link", { name: "O problema" })).toHaveAttribute("href", "#problema");
    expect(principal.getByRole("link", { name: "Começar agora" })).toHaveAttribute("href", "/cadastro");

    const botao = screen.getByRole("button", { name: "Abrir menu" });
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(menu()).not.toBeInTheDocument();
  });

  it("draws the gold line that loads on hover under the section links, like the login links", () => {
    render(<CabecalhoSite />);
    const principal = within(screen.getByRole("navigation", { name: "Navegação principal" }));
    for (const secao of ["O problema", "Como funciona", "Com a sua IA", "Assinatura"]) {
      // sem o filete cinza do login: em repouso o link fica limpo, e a linha só aparece no hover
      expect(principal.getByRole("link", { name: secao })).toHaveClass("link-animado", "sem-filete");
    }
  });

  it("opens the options menu from the Ledgr bars, with the sections and the product links", async () => {
    const user = userEvent.setup();
    render(<CabecalhoSite />);

    await user.click(screen.getByRole("button", { name: "Abrir menu" }));

    const botao = screen.getByRole("button", { name: "Fechar menu" });
    expect(botao).toHaveAttribute("aria-expanded", "true");
    // o ícone do botão são as barras do logo (as pintadas, com o grão; o adesivo branco por baixo repete
    // as mesmas três), que viram um X quando o menu abre
    expect(botao.querySelectorAll("g[filter] rect")).toHaveLength(3);
    const opcoes = within(menu()!);
    expect(opcoes.getByRole("link", { name: /O problema/ })).toHaveAttribute("href", "#problema");
    expect(opcoes.getByRole("link", { name: /Como funciona/ })).toHaveAttribute("href", "#como");
    expect(opcoes.getByRole("link", { name: /Com a sua IA/ })).toHaveAttribute("href", "#conexao-ia");
    expect(opcoes.getByRole("link", { name: /Com a sua IA/ })).toHaveTextContent("Cap. IV");
    expect(opcoes.getByRole("link", { name: /Assinatura/ })).toHaveAttribute("href", "#preco");
    expect(opcoes.getByRole("link", { name: /Assinatura/ })).toHaveTextContent("Cap. V");
    expect(opcoes.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/login");
    expect(opcoes.getByRole("link", { name: "Começar agora" })).toHaveAttribute("href", "/cadastro");
  });

  it("closes the menu after choosing an option", async () => {
    const user = userEvent.setup();
    render(<CabecalhoSite />);
    await user.click(screen.getByRole("button", { name: "Abrir menu" }));

    await user.click(within(menu()!).getByRole("link", { name: /Como funciona/ }));

    expect(menu()).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir menu" })).toHaveAttribute("aria-expanded", "false");
  });

  it("accepts Escape before the browser delivers the first toggle event", () => {
    render(<CabecalhoSite />);
    const botao = screen.getByRole("button", { name: "Abrir menu" });
    const painel = botao.closest("details")!;
    painel.open = true;
    fireEvent.keyDown(document, { key: "Escape" });
    expect(painel.open).toBe(false);
    expect(botao).toHaveFocus();
  });

  it("closes on Escape, returning focus to the menu button", async () => {
    const user = userEvent.setup();
    render(<CabecalhoSite />);
    await user.click(screen.getByRole("button", { name: "Abrir menu" }));

    await user.keyboard("{Escape}");

    expect(menu()).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abrir menu" })).toHaveFocus();
  });

  it("takes you back to the start from the Ledgr brand, closing the menu", async () => {
    const user = userEvent.setup();
    render(<CabecalhoSite />);
    const marca = screen.getByRole("link", { name: "Ledgr, voltar ao início" });
    expect(marca).toHaveAttribute("href", "/");
    // o slogan acompanha a marca, mas não faz parte do link
    expect(marca).not.toHaveTextContent("Conciliação bancária");
    await user.click(screen.getByRole("button", { name: "Abrir menu" }));
    const rolar = vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    await user.click(marca);

    // o Link para a mesma página só troca o endereço; quem sobe é a marca
    expect(rolar).toHaveBeenCalledWith({ top: 0 });
    expect(menu()).not.toBeInTheDocument();
    rolar.mockRestore();
  });

  it("closes when tapping outside the header", async () => {
    const user = userEvent.setup();
    render(
      <>
        <CabecalhoSite />
        <p>conteúdo da página</p>
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Abrir menu" }));

    await user.click(screen.getByText("conteúdo da página"));

    expect(menu()).not.toBeInTheDocument();
  });
});
