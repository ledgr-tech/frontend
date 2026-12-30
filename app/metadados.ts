import { ENDERECO_DO_SITE } from "@/lib/site";

export const TITULO = "Ledgr · Conciliação bancária";

/** O texto da prévia do link, do manifesto e dos dados para buscadores: o mesmo argumento do subtítulo do hero. */
export const DESCRICAO =
  "Concilie o extrato do banco com o do sistema de gestão que você já usa: em minutos o Ledgr confere linha por linha e aponta só o que não bate.";

/** O fundo do site, o --color-bg do globals.css: a barra do navegador continua a página. */
export const COR_DO_TEMA = "#f3f2f2";

/** O endereço de uma página pública no domínio do site, escrito como no sitemap. */
export const enderecoCanonico = (pagina: string) => `${ENDERECO_DO_SITE}${pagina === "/" ? "" : pagina}`;
