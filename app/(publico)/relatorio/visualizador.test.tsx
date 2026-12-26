import { describe, expect, it, vi, beforeEach } from "vitest";
import { StrictMode } from "react";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";

const consultar = vi.fn();
vi.mock("./acoes", () => ({ consultarRelatorioPublico: (token: string) => consultar(token) }));

import { Visualizador } from "./visualizador";

beforeEach(() => {
  consultar.mockReset();
  window.history.replaceState(null, "", "/relatorio");
});

describe("Visualizador, link que não abre", () => {
  it("sem token (F5 num link válido), pede para abrir o link de novo, sem dizer que expirou e sem consultar", async () => {
    render(<Visualizador />);
    expect(await screen.findByRole("heading", { name: "Abra de novo o link que você recebeu." })).toBeInTheDocument();
    expect(screen.queryByText(/expirou|revogado|não abre mais/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Conhecer o Ledgr" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).not.toBeInTheDocument();
    expect(consultar).not.toHaveBeenCalled();
  });

  it("ignora a resposta anterior ao abrir outro link na mesma aba", async () => {
    window.history.replaceState(null, "", "/relatorio#primeiro");
    let liberar!: () => void;
    consultar.mockImplementationOnce(() => new Promise((resolve) => {
      liberar = () => resolve({ ok: false, motivo: "invalido" });
    })).mockResolvedValueOnce({ ok: false, motivo: "muitas_tentativas" });
    render(<Visualizador />);
    await waitFor(() => expect(consultar).toHaveBeenCalledWith("primeiro"));
    window.history.replaceState(null, "", "/relatorio#segundo");
    fireEvent(window, new HashChangeEvent("hashchange"));
    expect(await screen.findByRole("heading", { name: "Muitas tentativas seguidas." })).toBeInTheDocument();
    await act(async () => liberar());
    expect(screen.getByRole("heading", { name: "Muitas tentativas seguidas." })).toBeInTheDocument();
    expect(window.location.hash).toBe("");
    expect(consultar.mock.calls).toEqual([["primeiro"], ["segundo"]]);
  });

  it("na falha, Tentar de novo consulta outra vez com o mesmo token, que já saiu da barra", async () => {
    window.history.replaceState(null, "", "/relatorio#abc");
    consultar.mockResolvedValueOnce({ ok: false, motivo: "falha" }).mockResolvedValueOnce({ ok: false, motivo: "invalido" });
    render(<StrictMode><Visualizador /></StrictMode>);
    fireEvent.click(await screen.findByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByRole("heading", { name: "Este link não abre mais." })).toBeInTheDocument();
    expect(consultar.mock.calls).toEqual([["abc"], ["abc"]]);
    expect(window.location.hash).toBe("");
  });
});
