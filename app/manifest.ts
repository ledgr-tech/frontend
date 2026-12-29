import type { MetadataRoute } from "next";
import { COR_DO_TEMA, DESCRICAO, TITULO } from "./metadados";

/**
 * O nome, a cor e o ícone do Ledgr para quem o salva no celular ou no computador. Público e estático: abre sem login.
 *
 * Abre numa aba comum (`browser`), com o voltar, o imprimir e o baixar do navegador, e sem convite para instalar. Sem
 * `start_url`, o atalho leva à página em que a pessoa estava, e não à landing.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: TITULO,
    short_name: "Ledgr",
    description: DESCRICAO,
    lang: "pt-BR",
    display: "browser",
    background_color: COR_DO_TEMA,
    theme_color: COR_DO_TEMA,
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
      { src: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/x-icon" },
    ],
  };
}
