import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PainelLateral } from "./painel-lateral";

const back = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ back }) }));

describe("PainelLateral", () => {
  beforeEach(() => back.mockReset());

  it("is a dialog over the page, with the content inside", () => {
    render(<PainelLateral rotulo="Lançamento"><p>conteúdo</p></PainelLateral>);
    const painel = screen.getByRole("dialog", { name: "Lançamento" });
    expect(painel).toHaveAttribute("aria-modal", "true");
    expect(painel).toHaveTextContent("conteúdo");
  });

  it("closes with Escape and with a click outside, going back in the history", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<PainelLateral rotulo="Lançamento"><p>conteúdo</p></PainelLateral>);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
    unmount();

    render(<PainelLateral rotulo="Lançamento"><p>conteúdo</p></PainelLateral>);
    await user.click(screen.getByTestId("painel-fundo"));
    await waitFor(() => expect(back).toHaveBeenCalledTimes(2));
  });

  it("fecha uma vez só, mesmo com Esc e clique no fundo em seguida", async () => {
    const user = userEvent.setup();
    render(<PainelLateral rotulo="Lançamento"><p>conteúdo</p></PainelLateral>);

    await user.keyboard("{Escape}");
    await user.click(screen.getByTestId("painel-fundo"));
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
  });

  it("does not close on a click inside", async () => {
    const user = userEvent.setup();
    render(<PainelLateral rotulo="Lançamento"><p>conteúdo</p></PainelLateral>);

    await user.click(screen.getByText("conteúdo"));
    expect(back).not.toHaveBeenCalled();
  });

  it("rola sem barra: o \"Mais abaixo\" aparece enquanto há conteúdo fora da vista", () => {
    render(<PainelLateral rotulo="Lançamento"><p>conteúdo</p></PainelLateral>);
    const caixa = document.querySelector<HTMLElement>(".painel-rolagem")!;
    const mais = document.querySelector(".comp-mais")!;
    expect(caixa).toHaveFocus();
    Object.defineProperty(caixa, "scrollHeight", { configurable: true, value: 900 });
    Object.defineProperty(caixa, "clientHeight", { configurable: true, value: 500 });

    fireEvent.scroll(caixa);
    expect(mais).toHaveAttribute("data-visivel");

    caixa.scrollTop = 400;
    fireEvent.scroll(caixa);
    expect(mais).not.toHaveAttribute("data-visivel");
    expect(caixa).toHaveAttribute("data-acima");
  });

  it("prende o Tab no painel e deixa o fundo inerte", async () => {
    const user = userEvent.setup();
    function Tela({ aberto }: { aberto: boolean }) {
      return (
        <>
          <button type="button">Abrir lançamento</button>
          {aberto && (
            <PainelLateral rotulo="Lançamento">
              <button type="button">Primeiro</button>
              <button type="button">Último</button>
            </PainelLateral>
          )}
        </>
      );
    }
    const { rerender } = render(<Tela aberto={false} />);
    const abrir = screen.getByRole("button", { name: "Abrir lançamento" });
    abrir.focus();
    rerender(<Tela aberto />);

    const painel = screen.getByRole("dialog", { name: "Lançamento" });
    expect(abrir.closest("[inert]")).not.toBeNull();

    await user.tab();
    expect(screen.getByRole("button", { name: "Primeiro" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Último" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Primeiro" })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Último" })).toHaveFocus();
    expect(painel.contains(document.activeElement)).toBe(true);
  });

  it("ao desmontar, o foco volta ao botão que estava ativo", () => {
    const abrir = document.createElement("button");
    abrir.textContent = "Abrir lançamento";
    document.body.append(abrir);
    abrir.focus();
    const { unmount } = render(
      <PainelLateral rotulo="Lançamento">
        <p>conteúdo</p>
      </PainelLateral>,
    );
    expect(abrir).not.toHaveFocus();
    unmount();
    expect(abrir).toHaveFocus();
    abrir.remove();
  });

  it("não deixa o foco no botão \"Mais abaixo\" ao clicar", async () => {
    const user = userEvent.setup();
    render(<PainelLateral rotulo="Lançamento"><p>conteúdo</p></PainelLateral>);
    const caixa = document.querySelector<HTMLElement>(".painel-rolagem")!;
    const mais = document.querySelector<HTMLButtonElement>(".comp-mais")!;
    Object.defineProperty(caixa, "scrollHeight", { configurable: true, value: 900 });
    Object.defineProperty(caixa, "clientHeight", { configurable: true, value: 500 });
    fireEvent.scroll(caixa);

    await user.click(mais);

    expect(mais).not.toHaveFocus();
  });
});
