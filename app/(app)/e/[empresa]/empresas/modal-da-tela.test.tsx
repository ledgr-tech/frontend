import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ModalDaTela } from "./modal-da-tela";
import { saltosDeTitulo } from "@/tests/titulos";

describe("ModalDaTela", () => {
  it("o título da janela é o nível 2, acima dos títulos que vêm dentro dela (#734)", () => {
    render(<ModalDaTela titulo="Empresas removidas" aoFechar={vi.fn()}><h3>Telha Certa</h3></ModalDaTela>);
    expect(screen.getByRole("heading", { level: 2, name: "Empresas removidas" })).toBeInTheDocument();
    expect(saltosDeTitulo(screen.getByRole("dialog"), 1)).toEqual([]);
  });

  // com o botão desligado no envio, o foco sai da janela e o Esc chega só como `cancel`
  it("o Esc com o envio em curso não fecha a janela", () => {
    const aoFechar = vi.fn();
    render(<ModalDaTela titulo="Remover" aoFechar={aoFechar} ocupado>texto</ModalDaTela>);
    const janela = screen.getByRole("dialog");
    const cancelar = createEvent("cancel", janela, { cancelable: true });
    fireEvent(janela, cancelar);
    expect(cancelar.defaultPrevented).toBe(true);
    expect(aoFechar).not.toHaveBeenCalled();
  });

  it("o segundo Esc, que o navegador não deixa barrar, não some com a janela no meio do envio", () => {
    const aoFechar = vi.fn();
    render(<ModalDaTela titulo="Dar cupom" aoFechar={aoFechar} ocupado>texto</ModalDaTela>);
    const janela = screen.getByRole("dialog");
    janela.removeAttribute("open");
    fireEvent(janela, createEvent("close", janela));
    expect(janela).toHaveAttribute("open");
    expect(aoFechar).not.toHaveBeenCalled();
  });

  it("sem envio em curso, o mesmo Esc fecha", async () => {
    const aoFechar = vi.fn();
    render(<ModalDaTela titulo="Remover" aoFechar={aoFechar}>texto</ModalDaTela>);
    const janela = screen.getByRole("dialog");
    fireEvent(janela, createEvent("cancel", janela, { cancelable: true }));
    await vi.waitFor(() => expect(aoFechar).toHaveBeenCalledOnce());
  });

  it("o cancelar de um campo de arquivo dentro dela não a fecha", () => {
    const aoFechar = vi.fn();
    render(<ModalDaTela titulo="Enviar" aoFechar={aoFechar}><input type="file" aria-label="Arquivo" /></ModalDaTela>);
    const campo = screen.getByLabelText("Arquivo");
    fireEvent(campo, createEvent("cancel", campo, { bubbles: true }));
    expect(aoFechar).not.toHaveBeenCalled();
  });
});
