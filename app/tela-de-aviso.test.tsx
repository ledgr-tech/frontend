import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import Erro from "./error";
import ErroGlobal from "./global-error";
import NaoEncontrada from "./not-found";
import { ErroInesperado } from "./tela-de-aviso";

vi.mock("@/lib/avisar-erro", () => ({ useAvisarErro: () => {} }));

describe("NaoEncontrada (404)", () => {
  it("says the page does not exist and offers the app and the site", () => {
    render(<NaoEncontrada />);
    expect(screen.getByRole("heading", { level: 1, name: "Esta página não existe." })).toBeInTheDocument();
    // quem não está logado cai no login pelo layout do app: o mesmo link serve aos dois
    expect(screen.getByRole("link", { name: "Ir para o Ledgr" })).toHaveAttribute("href", "/visao-geral");
    expect(screen.getByRole("link", { name: "Ver o site" })).toHaveAttribute("href", "/");
    // o que não foi achado, o mascote procura de lupa
    expect(screen.getByRole("main").querySelector("img")?.getAttribute("src")).toContain("mascote-lupa");
  });
});

describe("o nome da aba quando a tela pedida não aparece (#714)", () => {
  // o layout do app não dá título (é o TituloDaAba, que some junto com o Shell): sem estes, a aba ficaria sem nome
  it("no 404 e no erro inesperado", () => {
    const { unmount } = render(<NaoEncontrada />);
    expect(document.title).toBe("Página não encontrada · Ledgr");
    unmount();
    render(<Erro error={new Error("falhou")} retry={() => {}} />);
    expect(document.title).toBe("Algo deu errado · Ledgr");
  });

  it("no erro que derruba o layout raiz, que troca o documento inteiro", () => {
    const pagina = renderToStaticMarkup(<ErroGlobal error={new Error("falhou")} retry={() => {}} />);
    expect(pagina).toContain("<title>Algo deu errado · Ledgr</title>");
  });
});

describe("ErroInesperado", () => {
  const voltar = { href: "/visao-geral", rotulo: "Ir para a visão geral" };

  it("tries again and shows the server's error code for support, never the raw message", async () => {
    const user = userEvent.setup();
    const retry = vi.fn();
    const erro = Object.assign(new Error("relation \"conciliacoes\" does not exist"), { digest: "3141592653" });
    render(<ErroInesperado error={erro} retry={retry} voltar={voltar} />);

    expect(screen.getByRole("heading", { name: "Algo deu errado nesta tela." })).toBeInTheDocument();
    expect(document.querySelector("img")?.getAttribute("src")).toContain("mascote-neutro");
    expect(screen.getByText("3141592653")).toBeInTheDocument();
    expect(screen.queryByText(/does not exist/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "suporte@ledgrfinance.com.br" })).toHaveAttribute("href", "mailto:suporte@ledgrfinance.com.br");
    expect(screen.getByRole("link", { name: "Ir para a visão geral" })).toHaveAttribute("href", "/visao-geral");

    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("leaves the code out when the error has none", () => {
    render(<ErroInesperado error={new Error("falhou no navegador")} retry={() => {}} voltar={voltar} />);
    expect(screen.queryByText(/com o código/)).not.toBeInTheDocument();
  });
});
