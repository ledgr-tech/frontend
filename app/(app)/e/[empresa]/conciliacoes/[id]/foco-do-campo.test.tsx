import { StrictMode, useRef } from "react";
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useFocoDoCampo } from "./foco-do-campo";

/** O que o painel e a janela têm em comum: um botão que grava, e o lugar do foco quando ele some. */
function Painel({ enviando, decidida = false }: { enviando: boolean; decidida?: boolean }) {
  const raiz = useRef<HTMLDivElement>(null);
  useFocoDoCampo(raiz, null, enviando);
  return (
    <div ref={raiz}>
      <h3 tabIndex={-1} data-descanso>Linha</h3>
      {!decidida && <button disabled={enviando}>Aprovar</button>}
    </div>
  );
}

// o navegador tira o foco do botão que desliga; o jsdom não
const perder = () => (document.activeElement as HTMLElement).blur();

it("a gravação que falha devolve o foco ao botão usado, e a que o tira da tela, ao descanso", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<Painel enviando={false} />);
  await user.tab();
  await user.keyboard("{Enter}");
  rerender(<Painel enviando />);
  perder();
  rerender(<Painel enviando={false} />);
  expect(screen.getByRole("button", { name: "Aprovar" })).toHaveFocus();

  rerender(<Painel enviando />);
  perder();
  rerender(<Painel enviando={false} decidida />);
  expect(screen.getByRole("heading")).toHaveFocus();
});

it("com o mouse, a decisão que tira o botão da tela não leva o foco para dentro do painel", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<Painel enviando={false} />);
  await user.click(screen.getByRole("button", { name: "Aprovar" }));
  rerender(<Painel enviando />);
  perder();
  rerender(<Painel enviando={false} decidida />);
  expect(document.body).toHaveFocus();
});

it("ao montar sem campo aberto, não mexe no foco, nem no modo estrito do React", () => {
  render(<StrictMode><Painel enviando={false} /></StrictMode>);
  expect(document.body).toHaveFocus();
});
