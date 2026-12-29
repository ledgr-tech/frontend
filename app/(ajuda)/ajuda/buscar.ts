import type { ConteudoDaAjuda } from "./conteudo";

export type PaginaDoConteudo = ConteudoDaAjuda["paginas"][number];
/** Uma página achada; com `secao`, o link já abre nela. */
export type Achado = { id: string; titulo: string; secao?: string; detalhe: string };

/** Sem acento, maiúscula nem hífen: "email" também acha "e-mail". */
const normalizar = (texto: string) => texto.normalize("NFD").replace(/[\p{M}-]/gu, "").toLowerCase();

const textosDa = (funcao: PaginaDoConteudo["funcoes"][number]) => [
  funcao.titulo,
  funcao.faz,
  ...(funcao.passos ?? []),
  funcao.nota ?? "",
];

/**
 * As páginas da Central que têm todas as palavras do termo, uma vez cada: primeiro as que as têm no título, depois num
 * título de seção, no texto de uma seção e, por fim, espalhadas pela página.
 */
export function buscarNaAjuda(paginas: PaginaDoConteudo[], termo: string): Achado[] {
  const palavras = normalizar(termo).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (palavras.length === 0) return [];
  const tem = (textos: string[]) => {
    const alvo = normalizar(textos.join(" "));
    return palavras.every((palavra) => alvo.includes(palavra));
  };
  return paginas
    .flatMap(({ id, titulo, onde, serve, funcoes }): { peso: number; achado: Achado }[] => {
      if (tem([titulo])) return [{ peso: 0, achado: { id, titulo, detalhe: serve } }];
      const peloTitulo = funcoes.find((funcao) => tem([titulo, funcao.titulo]));
      const secao = peloTitulo ?? funcoes.find((funcao) => tem([titulo, ...textosDa(funcao)]));
      if (secao) return [{ peso: peloTitulo ? 1 : 2, achado: { id, titulo, secao: secao.id, detalhe: secao.titulo } }];
      if (tem([titulo, onde, serve, ...funcoes.flatMap(textosDa)])) return [{ peso: 3, achado: { id, titulo, detalhe: serve } }];
      return [];
    })
    .sort((a, b) => a.peso - b.peso)
    .map(({ achado }) => achado);
}
