import { formatarMoeda, type LinhaComparacao } from "@/lib/mock-data";

/** Quantos caracteres cabem na coluna de valor de 10rem: "-R$ 1.234.567,89". */
const CABE_NO_PADRAO = 16;
/** E na de 8rem da tabela estreita, abaixo de 900px de caixa, com ou sem o painel (@container tabela-comparacao): "R$ 1.234.567,89". */
const CABE_NO_ESTREITO = 15;

/** A largura da coluna de valor quando o padrão não basta, ou null: na tabela larga e na estreita. */
export type LarguraDoValor = { larga: string | null; estreita: string | null };

/**
 * A largura da coluna de valor quando o padrão (globals.css) não basta. Em conciliação o centavo
 * importa: o valor nunca é abreviado nem encolhido, é a coluna que cresce. Medida sobre a conciliação
 * inteira, e não sobre a página, para a coluna não mudar de largura ao paginar ou filtrar.
 * Na tabela larga cada caractere (Newsreader 17px, algarismos tabulares) mede uns 9,4px; na estreita
 * (Inter 14px), até uns 7,8px (#572: "R$ 12.345.678,90" mede 124px). O resto é o respiro da célula.
 */
export function larguraDoValor(linhas: LinhaComparacao[]): LarguraDoValor {
  // reduce, e não Math.max(...): uma conciliação de dezenas de milhares de linhas estoura o
  // limite de argumentos de alguns navegadores
  const maior = linhas.reduce(
    (atual, { valorBanco, valorSistema }) =>
      Math.max(
        atual,
        valorBanco === null ? 0 : formatarMoeda(valorBanco).length,
        valorSistema === null ? 0 : formatarMoeda(valorSistema).length,
      ),
    0,
  );
  return {
    larga: maior > CABE_NO_PADRAO ? `${(maior * 0.59 + 1.25).toFixed(2)}rem` : null,
    estreita: maior > CABE_NO_ESTREITO ? `${(maior * 0.5 + 0.75).toFixed(2)}rem` : null,
  };
}
