import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Fechamento } from "@/lib/adaptadores";
import { LinhaDoTempo } from "./linha-do-tempo";

/** Um fechamento de agosto no dia dado, às 12:20 de Brasília; `reabertoPor` diz que ele foi reaberto no dia seguinte. */
function registro(dia: string, parcial: Partial<Fechamento> = {}): Fechamento {
  const seguinte = String(Number(dia) + 1).padStart(2, "0");
  return {
    competencia: "2026-08",
    estado: parcial.reabertoPor ? "reaberto" : "fechado",
    ressalva: null,
    fechadoPor: "Maria",
    fechadoEm: `2026-10-${dia}T15:20:00Z`,
    reabertoPor: null,
    reabertoEm: parcial.reabertoPor ? `2026-10-${seguinte}T15:20:00Z` : null,
    ...parcial,
  };
}

const eventos = (lista: HTMLElement) => within(lista).getAllByRole("listitem").map((item) => item.textContent);

describe("a linha do tempo do mês", () => {
  it("mostra cada fechamento e cada reabertura, do mais recente ao mais antigo, com a ressalva de cada um", () => {
    render(
      <LinhaDoTempo
        registros={[registro("10", { fechadoPor: "Bruno", ressalva: "Tarifa em análise." }), registro("06", { reabertoPor: "Ana", ressalva: "Falta o extrato do dia 31." })]}
      />,
    );
    expect(eventos(screen.getByRole("list", { name: "Fechamentos e reaberturas" }))).toEqual([
      "Fechado em 10/10/2026 12:20 por Bruno.RessalvaTarifa em análise.",
      "Reaberto em 07/10/2026 12:20 por Ana.",
      "Fechado em 06/10/2026 12:20 por Maria.RessalvaFalta o extrato do dia 31.",
    ]);
    expect(screen.queryByText(/mais antigos/)).not.toBeInTheDocument();
  });

  it("reaberto agora: a reabertura vem antes do fechamento que ela desfez", () => {
    render(<LinhaDoTempo registros={[registro("06", { reabertoPor: "Ana" })]} />);
    expect(eventos(screen.getByRole("list"))).toEqual(["Reaberto em 07/10/2026 12:20 por Ana.", "Fechado em 06/10/2026 12:20 por Maria."]);
  });

  it("fica curta: do terceiro fechamento em diante, os mais antigos abrem num clique", async () => {
    const user = userEvent.setup();
    render(
      <LinhaDoTempo registros={[registro("20"), registro("15", { reabertoPor: "Ana" }), registro("10", { reabertoPor: "Ana" }), registro("05", { reabertoPor: "Bruno" })]} />,
    );
    expect(eventos(screen.getByRole("list", { name: "Fechamentos e reaberturas" }))).toHaveLength(3);
    const resumo = screen.getByText("Fechamentos mais antigos (2)");
    expect(resumo.closest("details")).not.toHaveAttribute("open");

    await user.click(resumo);
    expect(resumo.closest("details")).toHaveAttribute("open");
    expect(eventos(screen.getByRole("list", { name: "Fechamentos mais antigos" }))).toEqual([
      "Reaberto em 11/10/2026 12:20 por Ana.",
      "Fechado em 10/10/2026 12:20 por Maria.",
      "Reaberto em 06/10/2026 12:20 por Bruno.",
      "Fechado em 05/10/2026 12:20 por Maria.",
    ]);
  });

  it("nunca fechado, não mostra nada", () => {
    const { container } = render(<LinhaDoTempo registros={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
