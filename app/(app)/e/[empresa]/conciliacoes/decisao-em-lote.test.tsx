import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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
