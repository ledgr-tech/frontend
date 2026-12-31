import type { ComponentProps } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { EspiaDaLinha, PainelDoExtrato } from "./[id]/pedacos";
import { ImportacaoInterrompida } from "./nova/pedacos";

const semRede = () => {
  throw new Error("sem rede");
};
vi.mock("./[id]/espia-da-linha", () => ({ get EspiaDaLinha() { return semRede(); } }));
vi.mock("./[id]/painel-do-extrato", () => ({ get PainelDoExtrato() { return semRede(); } }));
vi.mock("./nova/importacao-interrompida", () => ({ get ImportacaoInterrompida() { return semRede(); } }));

const FALHA = /Não foi possível carregar esta parte da tela\. Tente de novo ou recarregue a página\./;

it("a janela da linha que não baixou se fecha, e o foco volta à linha", async () => {
  const onFechar = vi.fn();
  const linha = { id: "l1", chave: "lb-1" } as ComponentProps<typeof EspiaDaLinha>["linha"];
  render(
    <>
      <div data-chave-linha="lb-1">
        <button className="celula-abrir">PIX</button>
      </div>
      <EspiaDaLinha {...({ linha, onFechar } as unknown as ComponentProps<typeof EspiaDaLinha>)} />
    </>,
  );
  expect(await screen.findByText(FALHA)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Fechar" }));
  expect(onFechar).toHaveBeenCalledOnce();
  expect(screen.getByRole("button", { name: "PIX" })).toHaveFocus();
});

it("o painel que não baixou guarda o lugar que o tutorial destaca", async () => {
  render(<PainelDoExtrato {...({} as ComponentProps<typeof PainelDoExtrato>)} />);
  expect(screen.getByRole("complementary", { name: "Detalhe da linha" })).toHaveAttribute("data-tutorial", "painel");
  expect(await screen.findByText(FALHA)).toBeInTheDocument();
});

it("a importação interrompida que não baixou ainda deixa subir outro arquivo", async () => {
  const onOutroArquivo = vi.fn();
  render(<ImportacaoInterrompida {...({ onOutroArquivo } as unknown as ComponentProps<typeof ImportacaoInterrompida>)} />);
  expect(await screen.findByText(FALHA)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Subir outro arquivo" }));
  expect(onOutroArquivo).toHaveBeenCalledOnce();
});
