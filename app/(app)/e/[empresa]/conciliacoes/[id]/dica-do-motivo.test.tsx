import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ContadorDoLimite, DicaDoMotivo, MotivosProntos } from "./dica-do-motivo";
import { motivoPoucoClaro } from "./revisao";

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

type Props = { inicial?: string; limite?: number; desligado?: boolean; onEnviar?: () => void };

/** Como os três formulários que usam os motivos prontos: quem guarda o texto é o onChange do campo. */
function Formulario({ inicial = "", limite, desligado = false, onEnviar }: Props) {
  const [texto, setTexto] = useState(inicial);
  return (
    <form onSubmit={onEnviar}>
      <MotivosProntos campo="campo" desligado={desligado} />
      <textarea id="campo" aria-label="Motivo" maxLength={limite} value={texto} onChange={(evento) => setTexto(evento.target.value)} />
      <output>{texto}</output>
    </form>
  );
}

describe("MotivosProntos", () => {
  const motivos = () => within(screen.getByRole("group", { name: "Motivos prontos" })).getAllByRole("button");
  const motivo = (nome: string) => screen.getByRole("button", { name: nome });
  const campo = () => screen.getByRole("textbox", { name: "Motivo" });

  it("cada botão, de nome curto, escreve a frase inteira, e nenhuma é vaga", async () => {
    const user = userEvent.setup();
    render(<Formulario />);
    const frases: Record<string, string> = {};
    for (const botao of motivos()) {
      await user.click(botao);
      frases[botao.textContent!] = (campo() as HTMLTextAreaElement).value;
      // e quem para em cima dele lê a frase antes de clicar
      expect(botao).toHaveAccessibleDescription(frases[botao.textContent!]);
    }
    expect(frases).toEqual({
      Tarifa: "Tarifa bancária do período",
      IOF: "IOF / encargo financeiro",
      "Juros ou multa": "Juros ou multa por atraso",
      Transferência: "Transferência entre contas próprias",
      "Mês seguinte": "Lançamento na competência seguinte",
    });
    expect(Object.values(frases).filter(motivoPoucoClaro)).toEqual([]);
  });

  it("o clique escreve no campo, com o cursor no fim para completar, e não envia o formulário", async () => {
    const onEnviar = vi.fn();
    const user = userEvent.setup();
    render(<Formulario onEnviar={onEnviar} />);

    await user.click(motivo("Tarifa"));
    expect(campo()).toHaveFocus();
    await user.keyboard(", pacote de serviços");

    expect(campo()).toHaveValue("Tarifa bancária do período, pacote de serviços");
    // o que vai ao backend é o estado do formulário, não só o que o campo mostra
    expect(screen.getByRole("status")).toHaveTextContent("Tarifa bancária do período, pacote de serviços");
    expect(onEnviar).not.toHaveBeenCalled();
  });

  it("pelo teclado, Enter no motivo também escreve e leva ao campo", async () => {
    const user = userEvent.setup();
    render(<Formulario />);
    await user.tab();
    expect(motivo("Tarifa")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(campo()).toHaveFocus();
    expect(campo()).toHaveValue("Tarifa bancária do período");
  });

  it.each([
    ["", "Juros ou multa por atraso"],
    ["Cobrado em duplicidade.", "Cobrado em duplicidade. Juros ou multa por atraso"],
    ["Estorno de ", "Estorno de Juros ou multa por atraso"],
  ])("um motivo pronto dá lugar ao próximo, e o clique duplo não o repete (%j)", async (inicial, final) => {
    const user = userEvent.setup();
    render(<Formulario inicial={inicial} />);
    await user.click(motivo("Tarifa"));
    // ia completar e mudou de ideia: o espaço sozinho não é texto da pessoa
    await user.keyboard(" ");
    await user.dblClick(motivo("Juros ou multa"));
    expect(campo()).toHaveValue(final);
  });

  it.each([
    ["Cobrado em duplicidade", "Cobrado em duplicidade. IOF / encargo financeiro"],
    ["Cobrado em duplicidade. ", "Cobrado em duplicidade. IOF / encargo financeiro"],
    // a frase que ela deixou aberta continua, sem ponto no meio
    ["Tarifa do pacote e ", "Tarifa do pacote e IOF / encargo financeiro"],
    ["1) Aluguel\n2) ", "1) Aluguel\n2) IOF / encargo financeiro"],
    // um motivo pronto no fim do texto dela é texto dela, e o mesmo motivo não entra de novo
    ["Estorno de Tarifa bancária do período", "Estorno de Tarifa bancária do período. IOF / encargo financeiro"],
    ["Estorno de IOF / encargo financeiro", "Estorno de IOF / encargo financeiro"],
  ])("o que a pessoa escreveu fica, e o motivo entra no fim (%j)", async (inicial, final) => {
    const user = userEvent.setup();
    render(<Formulario inicial={inicial} />);
    await user.click(motivo("IOF"));
    expect(campo()).toHaveValue(final);
    expect(campo()).toHaveFocus();
  });

  it("o motivo que a pessoa completou pela frente também fica", async () => {
    const user = userEvent.setup();
    render(<Formulario />);
    await user.click(motivo("IOF"));
    await user.type(campo(), "Estorno de ", { initialSelectionStart: 0, initialSelectionEnd: 0 });
    await user.click(motivo("Juros ou multa"));
    expect(campo()).toHaveValue("Estorno de IOF / encargo financeiro. Juros ou multa por atraso");
  });

  it("a frase que não cabe no limite do campo não entra pela metade", async () => {
    const user = userEvent.setup();
    render(<Formulario inicial="Cobrado em duplicidade" limite={30} />);
    await user.click(motivo("IOF"));
    expect(campo()).toHaveValue("Cobrado em duplicidade");
    expect(campo()).toHaveFocus();
  });

  it("desligados enquanto o formulário grava", () => {
    render(<Formulario desligado />);
    for (const botao of motivos()) expect(botao).toBeDisabled();
  });
});

describe("ContadorDoLimite", () => {
  it("mostra o uso e o teto, e muda de tom perto do limite", () => {
    const { rerender } = render(<ContadorDoLimite id="limite" texto="Tarifa." />);
    expect(screen.getByText("7 de 1.000 caracteres")).toHaveClass("vg-nota");
    rerender(<ContadorDoLimite id="limite" texto={"a".repeat(900)} />);
    expect(screen.getByText("900 de 1.000 caracteres")).toHaveClass("espia-aviso");
  });
});
