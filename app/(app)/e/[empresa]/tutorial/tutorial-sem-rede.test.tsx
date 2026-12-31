import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { abrirTutorial } from "@/lib/eventos";
import { PREFERENCIAS_VAZIAS } from "@/lib/preferencias";
import { ProvedorDaConta } from "../conta";
import { TutorialDaRota } from "./tutorial-da-rota";

const rede = vi.hoisted(() => ({ fora: true, falhas: 0 }));

vi.mock("next/navigation", () => ({ usePathname: () => "/extratos", useSearchParams: () => new URLSearchParams() }));
vi.mock("../../../../(auth)/acoes", () => ({ salvarPreferencias: vi.fn(async () => true) }));
vi.mock("./tutorial", async (original) => {
  const modulo = await original<typeof import("./tutorial")>();
  return {
    get Tutorial() {
      if (rede.fora) {
        rede.falhas += 1;
        throw new Error("sem rede");
      }
      return modulo.Tutorial;
    },
  };
});

const FALHA = "Não foi possível abrir o tutorial. Tente de novo ou recarregue a página.";

// um teste só: o cartão que baixou uma vez vale para o arquivo inteiro
it("sem rede, só quem pede o tutorial fica sabendo, e cada pedido tenta de novo", async () => {
  render(
    <ProvedorDaConta preferencias={PREFERENCIAS_VAZIAS}>
      <div data-tutorial="filtros" />
      <TutorialDaRota atraso={0} espera={0} />
    </ProvedorDaConta>,
  );
  await waitFor(() => expect(rede.falhas).toBe(1));
  await act(async () => {});
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  act(() => abrirTutorial());
  expect(await screen.findByText(FALHA)).toHaveAttribute("role", "alert");
  expect(rede.falhas).toBe(2);
  await userEvent.click(screen.getByRole("button", { name: "Fechar" }));
  expect(screen.queryByText(FALHA)).not.toBeInTheDocument();

  act(() => abrirTutorial());
  await screen.findByText(FALHA);
  rede.fora = false;
  await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
  expect(await screen.findByText("Extratos · 1 de 1")).toBeInTheDocument();
  expect(screen.queryByText(FALHA)).not.toBeInTheDocument();
});
