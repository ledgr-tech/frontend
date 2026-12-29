import { within } from "@testing-library/react";

/**
 * Os níveis pulados entre os títulos, na ordem em que o leitor de tela os lê (#734). `antes` é o nível do
 * título que vem antes do trecho e está fora dele: 0 numa tela inteira, 1 numa janela, que começa no h2.
 */
export function saltosDeTitulo(raiz: HTMLElement = document.body, antes = 0): string[] {
  const titulos = within(raiz).queryAllByRole("heading");
  if (titulos.length === 0) return ["nenhum título"];
  return titulos.flatMap((titulo) => {
    const nivel = Number(titulo.getAttribute("aria-level") ?? titulo.tagName[1]);
    const salto = nivel > antes + 1 ? [`h${antes} → h${nivel} “${titulo.textContent}”`] : [];
    antes = nivel;
    return salto;
  });
}
