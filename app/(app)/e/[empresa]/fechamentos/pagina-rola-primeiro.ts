"use client";

import { useEffect, type RefObject } from "react";

/**
 * O painel de Fechamentos rola por dentro (cabe na janela e o resto rola sem barra), e prendia a roda do mouse:
 * quem chegava à tela com o ponteiro em cima dele girava a roda e a página não descia (22/12). Agora a página
 * rola primeiro, enquanto puder ir naquela direção; no fim (ou no começo) dela, a roda passa a rolar o painel.
 */
export function quemRola(deltaY: number, pagina: { y: number; maximo: number }): "pagina" | "painel" {
  // 1px de folga: zoom e frações de pixel deixam o fim um tico antes do máximo
  if (deltaY > 0) return pagina.y < pagina.maximo - 1 ? "pagina" : "painel";
  if (deltaY < 0) return pagina.y > 1 ? "pagina" : "painel";
  return "painel";
}

// a roda em linhas (Firefox) ou páginas vira pixels
const emPixels = (evento: WheelEvent) =>
  evento.deltaMode === 1 ? evento.deltaY * 16 : evento.deltaMode === 2 ? evento.deltaY * window.innerHeight : evento.deltaY;

export function usePaginaRolaPrimeiro(caixa: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const aoGirar = (evento: WheelEvent) => {
      // pinça de zoom e rolagem de lado ficam com o navegador
      if (evento.ctrlKey || Math.abs(evento.deltaX) > Math.abs(evento.deltaY)) return;
      const raiz = document.scrollingElement ?? document.documentElement;
      const pagina = { y: window.scrollY, maximo: raiz.scrollHeight - window.innerHeight };
      if (quemRola(evento.deltaY, pagina) !== "pagina") return;
      evento.preventDefault();
      window.scrollBy({ top: emPixels(evento), behavior: "instant" });
    };
    el.addEventListener("wheel", aoGirar, { passive: false });
    return () => el.removeEventListener("wheel", aoGirar);
  }, [caixa]);
}
