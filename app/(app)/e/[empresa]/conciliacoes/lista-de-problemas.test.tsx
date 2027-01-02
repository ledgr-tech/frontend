import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ListaDeProblemas } from "./lista-de-problemas";

const linhas = (quantas: number) =>
  Array.from({ length: quantas }, (_, i) => ({ linha: i + 2, motivo: `Data que não dá para ler: "${i}".` }));
const copiar = () => screen.getByRole("button", { name: /^Copiar lista/ });

describe("ListaDeProblemas", () => {
  const writeText = vi.fn();

  function montar(quantas: number) {
    const user = userEvent.setup();
    // depois do setup: o user-event põe a área de transferência dele
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    return { user, ...render(<ListaDeProblemas origem="sistema" linhas={linhas(quantas)} />) };
  }

  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
  });

  it("mostra todas as linhas, não só as primeiras", () => {
    montar(40);
    expect(screen.getAllByRole("listitem")).toHaveLength(40);
    expect(screen.getByText('Linha 41: Data que não dá para ler: "39".')).toBeInTheDocument();
  });

  it("copia a lista inteira, uma linha por linha, e diz que copiou", async () => {
    const { user } = montar(3);
    await user.click(copiar());
    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      'Linha 2: Data que não dá para ler: "0".\nLinha 3: Data que não dá para ler: "1".\nLinha 4: Data que não dá para ler: "2".',
    );
    expect(await screen.findByRole("button", { name: /^Lista copiada/ })).toHaveFocus();
  });

  it("a lista que mudou depois da cópia volta a oferecer a cópia", async () => {
    const { user, rerender } = montar(3);
    await user.click(copiar());
    await screen.findByRole("button", { name: /^Lista copiada/ });
    rerender(<ListaDeProblemas origem="sistema" linhas={linhas(2)} />);
    expect(copiar()).toBeInTheDocument();
  });

  it("diz quando o navegador não deixou copiar", async () => {
    writeText.mockRejectedValue(new Error("NotAllowedError"));
    const { user } = montar(3);
    await user.click(copiar());
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível copiar. Selecione a lista e copie à mão.");
    expect(copiar()).toHaveAccessibleDescription(/Não foi possível copiar/);
  });

  it("com uma linha só, não há lista para copiar", () => {
    montar(1);
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^Copiar lista/ })).not.toBeInTheDocument();
  });

  it("acima de 1.000, a tela conta o resto e a cópia leva todas", async () => {
    const { user } = montar(1203);
    expect(screen.getAllByRole("listitem")).toHaveLength(1001);
    expect(screen.getByText("e mais 203, que a cópia leva.")).toBeInTheDocument();
    await user.click(copiar());
    expect(writeText.mock.calls[0][0].split("\n")).toHaveLength(1203);
  });

  it("a caixa só entra no Tab quando tem o que rolar, e o “Mais abaixo” é só do ponteiro", () => {
    montar(40);
    const caixa = screen.getByRole("region", { name: "Linhas não lidas do extrato do sistema" });
    expect(caixa).not.toHaveAttribute("tabindex");
    Object.defineProperty(caixa, "scrollHeight", { configurable: true, value: 900 });
    Object.defineProperty(caixa, "clientHeight", { configurable: true, value: 240 });
    fireEvent.scroll(caixa);
    expect(caixa).toHaveAttribute("tabindex", "0");
    const mais = screen.getByText("Mais abaixo").closest("button")!;
    expect(mais).toHaveAttribute("data-visivel");
    expect(mais).toHaveAttribute("tabindex", "-1");
    expect(mais).toHaveAttribute("aria-hidden", "true");
  });
});
