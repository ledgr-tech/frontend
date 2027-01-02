import type { Metadata } from "next";
import { ENDERECO_DO_SITE } from "@/lib/site";

export const TITULO = "Ledgr · Conciliação bancária";

/** O texto da prévia do link, do manifesto e dos dados para buscadores: o mesmo argumento do subtítulo do hero. */
export const DESCRICAO =
  "Concilie o extrato do banco com o do sistema de gestão que você já usa: em minutos o Ledgr confere linha por linha e aponta só o que não bate.";

/** O fundo do site, o --color-bg do globals.css: a barra do navegador continua a página. */
export const COR_DO_TEMA = "#f3f2f2";

/** O endereço de uma página pública no domínio do site, escrito como no sitemap. */
export const enderecoCanonico = (pagina: string) => `${ENDERECO_DO_SITE}${pagina === "/" ? "" : pagina}`;

/** A prévia do link (Open Graph). Só as páginas públicas têm endereço para dar. */
export function previaDoLink({ title, description, caminho }: { title: string; description: string; caminho?: string }): Metadata["openGraph"] {
  return {
    title,
    description,
    ...(caminho && { url: enderecoCanonico(caminho) }),
    siteName: "Ledgr",
    locale: "pt_BR",
    type: "website",
  };
}

/**
 * Título, descrição e prévia de uma página pública que não é a inicial. O `openGraph` da página substitui o do layout
 * inteiro, e a imagem de `app/opengraph-image.tsx` sairia junto: por isso ela é dita aqui.
 */
export function metadadosDaPagina(caminho: string, title: string, description: string): Metadata {
  const imagem = { url: "/opengraph-image", width: 1200, height: 630, alt: "Ledgr: pare de conciliar extrato à mão." };
  return { title, description, openGraph: { ...previaDoLink({ title, description, caminho }), images: imagem } };
}
