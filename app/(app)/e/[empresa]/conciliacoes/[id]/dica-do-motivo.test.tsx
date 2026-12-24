import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { DicaDoMotivo } from "./dica-do-motivo";

const DICA = "Diga o que aconteceu, por exemplo: tarifa cobrada pelo banco e não lançada.";
const passar = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("DicaDoMotivo", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("com 'ok', aparece 600 ms depois da última letra", () => {
    render(<DicaDoMotivo id="dica" texto="ok" />);
    passar(599);
    expect(screen.queryByText(DICA)).not.toBeInTheDocument();
    passar(1);
    expect(screen.getByText(DICA)).toHaveAttribute("id", "dica");
  });

  it("o anúncio já está na página antes do texto: sem isso, o leitor de tela não o lê", () => {
    render(<DicaDoMotivo id="dica" texto="ok" />);
    const anuncio = screen.getByRole("status");
    expect(anuncio).toBeEmptyDOMElement();
    passar(600);
    expect(anuncio).toHaveTextContent(DICA);
  });

  it("quem segue digitando não vê a dica piscar", () => {
    const { rerender } = render(<DicaDoMotivo id="dica" texto="" />);
    for (const texto of ["t", "ta", "tar", "tari"]) {
      rerender(<DicaDoMotivo id="dica" texto={texto} />);
      passar(300);
      expect(screen.queryByText(DICA)).not.toBeInTheDocument();
    }
    passar(600);
    expect(screen.queryByText(DICA)).not.toBeInTheDocument();
  });

  it("campo vazio não mostra a dica", () => {
    render(<DicaDoMotivo id="dica" texto="   " />);
    passar(600);
    expect(screen.queryByText(DICA)).not.toBeInTheDocument();
  });

  it("some assim que o motivo fica claro", () => {
    const { rerender } = render(<DicaDoMotivo id="dica" texto="ok" />);
    passar(600);
    rerender(<DicaDoMotivo id="dica" texto="ok, tarifa do pacote" />);
    expect(screen.queryByText(DICA)).not.toBeInTheDocument();
  });
});
