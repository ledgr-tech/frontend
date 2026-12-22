"use client";

import { useEffect } from "react";

/**
 * Na comparação a barra do topo (busca, Ajuda, empresa, Avisos) sai ao rolar para baixo e volta ao primeiro
 * gesto para cima, como no Safari do celular: a tabela ganha a altura dela enquanto a pessoa lê. Só marca; o
 * deslize e o painel que sobe junto estão em globals.css ("Barra do topo que some"). Perto do topo da página
 * ela fica sempre à vista.
 *
 * A marca vai na própria barra (`data-oculto`) e no painel lateral (`data-topo-oculto`), não no <html>: no <html>,
 * cada troca recalculava o estilo da página inteira, e com a CPU lenta o quadro da troca passava de 190ms.
 */

export type Rolagem = { oculto: boolean; ancora: number };

/** Abaixo disto a barra nunca some: no começo da página ela não cobre nada. */
export const TOPO_SEMPRE_VISIVEL = 120;
/** Quanto rolar numa direção antes de trocar: tremida do trackpad não pisca a barra. */
export const FOLGA = 24;

/**
 * A âncora segue o ponto mais fundo (com a barra escondida) ou o mais alto (com ela à vista) desde a última troca;
 * passar a folga na direção contrária troca o estado.
 */
export function rolar(estado: Rolagem, y: number): Rolagem {
  if (y < TOPO_SEMPRE_VISIVEL) return { oculto: false, ancora: y };
  if (estado.oculto) {
    if (y >= estado.ancora) return { oculto: true, ancora: y };
    return estado.ancora - y > FOLGA ? { oculto: false, ancora: y } : estado;
  }
  if (y <= estado.ancora) return { oculto: false, ancora: y };
  return y - estado.ancora > FOLGA ? { oculto: true, ancora: y } : estado;
}

/** O painel lateral que abre com a barra já escondida nasce marcado: senão grudaria abaixo de uma barra ausente. */
export function marcarPainelComOTopo(painel: HTMLElement | null) {
  painel?.toggleAttribute("data-topo-oculto", !!document.querySelector(".app-topo[data-oculto]"));
}

/** Marca (ou desmarca) a barra e o painel lateral: só os dois mudam quando a barra sai. */
function marcar(oculto: boolean) {
  document.querySelector(".app-topo")?.toggleAttribute("data-oculto", oculto);
  document.querySelector(".comparacao-lateral")?.toggleAttribute("data-topo-oculto", oculto);
}

export function useTopoQueSome() {
  useEffect(() => {
    let estado: Rolagem = { oculto: false, ancora: window.scrollY };
    let quadro = 0;
    const aplicar = () => {
      quadro = 0;
      const proximo = rolar(estado, window.scrollY);
      if (proximo.oculto !== estado.oculto) marcar(proximo.oculto);
      estado = proximo;
    };
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(aplicar);
    };
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      window.removeEventListener("scroll", aoRolar);
      cancelAnimationFrame(quadro);
      // saindo da comparação a barra volta, senão a próxima tela abriria sem ela
      marcar(false);
    };
  }, []);
}
