import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PromptIa } from "./prompt-ia";

const PROMPT = "linha\n".repeat(80);

function prepararRolagem() {
  const caixa = document.querySelector<HTMLElement>(".ia-prompt-rolagem")!;
  const mais = document.querySelector<HTMLButtonElement>(".comp-mais")!;
  Object.defineProperty(caixa, "scrollHeight", { configurable: true, value: 900 });
  Object.defineProperty(caixa, "clientHeight", { configurable: true, value: 300 });
  return { caixa, mais };
}

describe("PromptIa", () => {
  beforeEach(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
  });

  it("rola ao clicar em \"Mais abaixo\" sem deixar o foco no botão", async () => {
    const user = userEvent.setup();
    render(<PromptIa prompt={PROMPT} />);
    const { caixa, mais } = prepararRolagem();
    const scrollBy = vi.fn();
    caixa.scrollBy = scrollBy;

    fireEvent.scroll(caixa);
    expect(mais).toHaveAttribute("data-visivel");

    await user.click(mais);

    expect(scrollBy).toHaveBeenCalledTimes(1);
    expect((scrollBy.mock.calls[0][0] as ScrollToOptions).top).toBeGreaterThan(0);
    expect(mais).not.toHaveFocus();
  });

  it("previne o mousedown só no \"Mais abaixo\" e mantém o foco ao clicar em \"Copiar prompt\"", async () => {
    const user = userEvent.setup();
    render(<PromptIa prompt={PROMPT} />);
    const { caixa, mais } = prepararRolagem();
    fireEvent.scroll(caixa);

    expect(fireEvent.mouseDown(mais)).toBe(false);

    const copiar = screen.getByRole("button", { name: "Copiar prompt" });
    expect(fireEvent.mouseDown(copiar)).toBe(true);

    await user.click(copiar);

    expect(copiar).toHaveFocus();
  });

  it("mantém o \"Mais abaixo\" fora da navegação por teclado", async () => {
    const user = userEvent.setup();
    render(<PromptIa prompt={PROMPT} />);
    const { caixa, mais } = prepararRolagem();
    fireEvent.scroll(caixa);

    expect(mais).toHaveAttribute("aria-hidden", "true");
    expect(mais).toHaveAttribute("tabindex", "-1");
    expect(mais.tabIndex).toBe(-1);

    const copiar = screen.getByRole("button", { name: "Copiar prompt" });
    const regiao = screen.getByRole("region", { name: "Texto do prompt" });

    await user.tab();
    expect(copiar).toHaveFocus();
    expect(mais).not.toHaveFocus();

    await user.tab();
    expect(regiao).toHaveFocus();
    expect(mais).not.toHaveFocus();

    await user.tab();
    expect(mais).not.toHaveFocus();
  });
});
