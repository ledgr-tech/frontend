import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { naEmpresa, perguntaAoSair } from "@/tests/aviso-ao-sair";
import { DecisaoEmLote } from "./decisao-em-lote";

describe("DecisaoEmLote", () => {
  it("com o motivo da rejeição escrito, o navegador pergunta antes de fechar a aba, até voltar", async () => {
    const user = userEvent.setup();
    render(naEmpresa(<DecisaoEmLote quantidade={2} objeto={{ um: "justificativa", varios: "justificativas" }} onDecidir={vi.fn()} />));
    await user.click(screen.getByRole("button", { name: "Rejeitar…" }));
    expect(perguntaAoSair()).toBe(false);
    await user.type(screen.getByRole("textbox", { name: "Motivo da rejeição (opcional)" }), "Sem comprovante.");
    expect(perguntaAoSair()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Voltar" }));
    expect(perguntaAoSair()).toBe(false);
  });

  it("o foco vai ao motivo ao abrir a rejeição, e volta ao botão no Voltar", async () => {
    const user = userEvent.setup();
    render(<DecisaoEmLote quantidade={2} objeto={{ um: "justificativa", varios: "justificativas" }} onDecidir={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Rejeitar…" }));
    expect(screen.getByRole("textbox", { name: "Motivo da rejeição (opcional)" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Rejeitar…" })).toHaveFocus());
  });

  it("com outro lote gravando, a rejeição já aberta espera", async () => {
    const onDecidir = vi.fn().mockResolvedValue(null);
    const props = { quantidade: 2, objeto: { um: "justificativa", varios: "justificativas" }, onDecidir };
    const user = userEvent.setup();
    const { rerender } = render(<DecisaoEmLote {...props} />);
    await user.click(screen.getByRole("button", { name: "Rejeitar…" }));
    rerender(<DecisaoEmLote {...props} desligado />);
    expect(screen.getByRole("button", { name: "Rejeitar as 2 justificativas" })).toBeDisabled();
    fireEvent.submit(screen.getByRole("textbox").closest("form")!);
    expect(onDecidir).not.toHaveBeenCalled();
  });

  it("bloqueia a rejeição já aberta se a seleção ultrapassa o limite", async () => {
    const onDecidir = vi.fn().mockResolvedValue(null);
    const props = { objeto: { um: "justificativa", varios: "justificativas" }, onDecidir, limite: 500 };
    const user = userEvent.setup();
    const { rerender } = render(<DecisaoEmLote {...props} quantidade={500} />);

    await user.click(screen.getByRole("button", { name: "Rejeitar…" }));
    const motivo = screen.getByRole("textbox", { name: "Motivo da rejeição (opcional)" });
    await user.type(motivo, "Sem comprovante.");
    rerender(<DecisaoEmLote {...props} quantidade={501} />);

    expect(screen.getByRole("button", { name: "Rejeitar as 501 justificativas" })).toBeDisabled();
    fireEvent.submit(motivo.closest("form")!);
    expect(onDecidir).not.toHaveBeenCalled();

    rerender(<DecisaoEmLote {...props} quantidade={500} />);
    await user.click(screen.getByRole("button", { name: "Rejeitar as 500 justificativas" }));
    expect(onDecidir).toHaveBeenCalledExactlyOnceWith("rejeitar", "Sem comprovante.");
  });
});
