import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LinhaComparacao } from "@/lib/mock-data";
import { AceitarEmLote } from "./aceitar-em-lote";

const LINHA = {
  id: "1", chave: "b:1", descricao: "Boleto", data: "04/09", dataISO: "2026-09-04", valorBanco: -10, valorSistema: -12,
  status: "divergente_valor", explicacao: null, historico: [], decisao: null,
} as LinhaComparacao;

it("a pergunta aberta some quando outro lote começa e não volta sozinha, puxando o foco", async () => {
  const user = userEvent.setup();
  const faixa = (desligado: boolean) => <AceitarEmLote linhas={[LINHA]} todas={[LINHA]} desligado={desligado} onAceitar={vi.fn()} />;
  const { rerender } = render(faixa(false));
  await user.click(screen.getByRole("button"));
  expect(screen.getByRole("group")).toHaveTextContent("As diferenças somam R$ 2,00.");

  rerender(faixa(true));
  rerender(faixa(false));
  expect(screen.queryByRole("group")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Aceitar valor do banco na selecionada" })).not.toHaveFocus();
});
