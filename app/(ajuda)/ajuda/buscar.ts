import type { ConteudoDaAjuda } from "./conteudo";

/** Uma página achada; com `secao`, o link já abre nela. */
export type Achado = { id: string; titulo: string; secao?: string; detalhe: string };

/** As palavras de um texto sem acento, maiúscula, hífen nem plural: "conciliação" acha "Conciliações"; "email", "e-mail". */
const palavrasDe = (texto: string) =>
  (texto.normalize("NFD").replace(/[\p{M}-]/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((texto) => ({
    texto,
    raiz: texto.replace(/^(.{3,}?)(oes|ao|s)$/, "$1"),
  }));

type Palavra = ReturnType<typeof palavrasDe>[number];

// estão em quase todo texto e não dizem o que a pessoa procura
const VAZIAS = new Set(palavrasDe("a o as os e de da do das dos em no na nos nas um uma para por com como que").map(({ texto }) => texto));

/** Quanto a palavra aparece: inteira vale 2, e no começo de outra, 1. Assim "conta" acha "Conta" antes de "contador". */
// Preserve a grafia para os prefixos. A raiz de “conciliações” já perdeu o “ões” enquanto a pessoa digita “conciliaçõ”.
const vezes = (palavras: Palavra[], palavra: Palavra) =>
  palavras.reduce((soma, outra) => soma + (outra.raiz === palavra.raiz ? 2 : outra.texto.startsWith(palavra.texto) ? 1 : 0), 0);

/** Cada página e cada seção dela já em palavras, para a busca não refazer essa conta a cada tecla. */
export const prepararBusca = (paginas: ConteudoDaAjuda["paginas"]) =>
  paginas.map(({ id, titulo, onde, serve, funcoes }) => [
    { achado: { id, titulo, detalhe: serve } as Achado, peso: 18, titulo: palavrasDe(titulo), texto: palavrasDe(`${onde} ${serve}`) },
    ...funcoes.map((funcao) => ({
      achado: { id, titulo, secao: funcao.id, detalhe: funcao.titulo } as Achado,
      peso: 6,
      // o id também conta: "filtros" acha "Filtrar a fila"
      titulo: palavrasDe(`${funcao.id} ${funcao.titulo}`),
      texto: palavrasDe([funcao.faz, ...(funcao.passos ?? []), funcao.nota ?? ""].join(" ")),
    })),
  ]);

/**
 * As páginas com todas as palavras do termo ou, se nenhuma tiver todas, as que têm mais. Cada uma sai uma vez, no trecho
 * de maior nota: o título da página pesa mais que o de uma seção, que pesa mais que o texto, e ter mais palavras do termo
 * pesa mais que repetir uma.
 */
export function buscarNaAjuda(paginas: ReturnType<typeof prepararBusca>, termo: string): Achado[] {
  const todas = palavrasDe(termo);
  const uteis = todas.filter((palavra) => !VAZIAS.has(palavra.texto));
  const palavras = uteis.length > 0 ? uteis : todas;
  const candidatas = paginas.map((trechos) => {
    const notas = trechos.map(({ achado, peso, titulo, texto }) => {
      const porPalavra = palavras.map((palavra) => peso * Math.min(vezes(titulo, palavra), 2) + Math.min(vezes(texto, palavra), 9));
      return { achado, porPalavra, nota: porPalavra.filter(Boolean).length * porPalavra.reduce((a, b) => a + b, 0) };
    });
    const { achado, nota } = notas.reduce((melhor, outra) => (outra.nota > melhor.nota ? outra : melhor));
    return { achado, nota, tem: palavras.filter((_, i) => notas.some(({ porPalavra }) => porPalavra[i] > 0)).length };
  });
  const maximo = Math.max(...candidatas.map(({ tem }) => tem));
  return candidatas
    .filter(({ tem }) => tem > 0 && tem === maximo)
    .sort((a, b) => b.nota - a.nota)
    .map(({ achado }) => achado);
}
