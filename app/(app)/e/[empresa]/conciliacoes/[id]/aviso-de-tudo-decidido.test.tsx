import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AvisoDeTudoDecidido } from "./aviso-de-tudo-decidido";

const ANUNCIO = "Tudo decidido. A revisão está no topo da comparação.";
type Avisar = (visivel: boolean) => void;
let observadores: Avisar[];
/** O bloco entra ou sai da vista: avisa quem ainda observa. */
const blocoNaVista = (visivel: boolean) => act(() => observadores.forEach((avisar) => avisar(visivel)));

type Props = { decidida: boolean | null; identidade?: string; escondida?: boolean; calado?: boolean };
function Tela({ decidida, identidade = "a", escondida = false, calado = false }: Props) {
  const alvo = useRef<HTMLElement>(null);
  return (
    <>
      {decidida && <section ref={alvo} tabIndex={-1} aria-label="Bloco" />}
      <AvisoDeTudoDecidido identidade={identidade} decidida={decidida} escondida={escondida} calado={calado} alvo={alvo} prender={() => {}} />
    </>
  );
}

const faixa = () => screen.queryByRole("region", { name: "Revisão da conciliação" });

describe("AvisoDeTudoDecidido", () => {
  beforeEach(() => {
    observadores = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        avisar: Avisar;
        constructor(cb: (entradas: { isIntersecting: boolean }[]) => void) {
          this.avisar = (visivel) => cb([{ isIntersecting: visivel }]);
        }
        observe() {
          observadores.push(this.avisar);
        }
        disconnect() {
          observadores = observadores.filter((avisar) => avisar !== this.avisar);
        }
      },
    );
  });
  afterEach(() => void vi.unstubAllGlobals());

  it("aparece quando a última decisão é tomada nesta visita, com o bloco fora da vista", () => {
    const { rerender } = render(<Tela decidida={false} />);
    expect(faixa()).not.toBeInTheDocument();
    rerender(<Tela decidida />);
    blocoNaVista(false);
    expect(faixa()).toHaveTextContent("Tudo decidido.");
  });

  it("com a janela da linha aberta, o anúncio espera: a página atrás dela não é lida", () => {
    const { rerender } = render(<Tela decidida={false} calado />);
    rerender(<Tela decidida calado />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    rerender(<Tela decidida />);
    expect(screen.getByRole("status")).toHaveTextContent(ANUNCIO);
  });

  it("ao rolar até o bloco com o foco na faixa, o foco passa para ele em vez de se perder", () => {
    const { rerender } = render(<Tela decidida={false} />);
    rerender(<Tela decidida />);
    blocoNaVista(false);
    screen.getByRole("button", { name: "Ver a revisão" }).focus();
    blocoNaVista(true);
    expect(faixa()).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Bloco" })).toHaveFocus();
  });

  it("ao rolar até o bloco com o foco em outro lugar, o foco não muda", () => {
    const { rerender } = render(<Tela decidida={false} />);
    rerender(<Tela decidida />);
    blocoNaVista(false);
    blocoNaVista(true);
    expect(document.body).toHaveFocus();
  });

  it("não aparece ao abrir uma conciliação já decidida", () => {
    render(<Tela decidida />);
    blocoNaVista(false);
    expect(faixa()).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("não aparece ao trocar de uma conciliação pendente para uma decidida", () => {
    const { rerender } = render(<Tela decidida={false} identidade="a" />);
    rerender(<Tela decidida identidade="b" />);
    blocoNaVista(false);
    expect(faixa()).not.toBeInTheDocument();
  });

  it("carregar o resto de uma lista já decidida não é uma decisão", () => {
    const { rerender } = render(<Tela decidida={null} />);
    rerender(<Tela decidida />);
    blocoNaVista(false);
    expect(faixa()).not.toBeInTheDocument();
  });

  it("não aparece com o bloco já à vista, mas o leitor de tela é avisado", () => {
    const { rerender } = render(<Tela decidida={false} />);
    rerender(<Tela decidida />);
    expect(faixa()).not.toBeInTheDocument();
    blocoNaVista(true);
    expect(faixa()).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(ANUNCIO);
  });

  it("some quando o bloco entra na vista, e não volta ao rolar de novo", () => {
    const { rerender } = render(<Tela decidida={false} />);
    rerender(<Tela decidida />);
    blocoNaVista(false);
    blocoNaVista(true);
    expect(faixa()).not.toBeInTheDocument();
    blocoNaVista(false);
    expect(faixa()).not.toBeInTheDocument();
  });

  it("Ver a revisão leva o foco ao bloco e fecha a faixa", async () => {
    const { rerender } = render(<Tela decidida={false} />);
    rerender(<Tela decidida />);
    blocoNaVista(false);
    await userEvent.setup().click(screen.getByRole("button", { name: "Ver a revisão" }));
    expect(screen.getByRole("region", { name: "Bloco" })).toHaveFocus();
    expect(faixa()).not.toBeInTheDocument();
  });

  it("desfazer e decidir de novo mostra outra vez", () => {
    const { rerender } = render(<Tela decidida={false} />);
    rerender(<Tela decidida />);
    blocoNaVista(true);
    rerender(<Tela decidida={false} />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    rerender(<Tela decidida />);
    blocoNaVista(false);
    expect(faixa()).toBeInTheDocument();
  });

  it("com linhas selecionadas fica escondida, e aparece quando a seleção acaba", () => {
    const { rerender } = render(<Tela decidida={false} />);
    rerender(<Tela decidida escondida />);
    blocoNaVista(false);
    expect(faixa()).not.toBeInTheDocument();
    rerender(<Tela decidida />);
    expect(faixa()).toBeInTheDocument();
  });

  it("sem IntersectionObserver, fica até o clique", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { rerender } = render(<Tela decidida={false} />);
    rerender(<Tela decidida />);
    expect(faixa()).toBeInTheDocument();
  });
});
