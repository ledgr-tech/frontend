"use client";

import { CURVA_DE_SAIDA } from "./troca-suave";

// os que chegam juntos (uma fileira de maços) entram em leque curto; do sexto em diante, com o último
const PASSO_MS = 40;
const ULTIMO_DO_LEQUE = 5;

let observador: IntersectionObserver | null = null;

function aoCruzar(entradas: IntersectionObserverEntry[]) {
  let ordem = 0;
  for (const { target, isIntersecting, boundingClientRect } of entradas) {
    const elemento = target as HTMLElement;
    if (isIntersecting) {
      observador?.unobserve(elemento);
      // já estava à vista na chegada da tela: a troca de tela cuidou da entrada dele
      if (elemento.dataset.chegada !== "espera") continue;
      delete elemento.dataset.chegada;
      // dentro de um bloco que ainda não entrou, chega junto com ele
      if (elemento.parentElement?.closest('[data-chegada="espera"]')) continue;
      elemento.animate?.(
        [
          { opacity: 0, transform: "translateY(14px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        { duration: 450, delay: Math.min(ordem++, ULTIMO_DO_LEQUE) * PASSO_MS, easing: CURVA_DE_SAIDA, fill: "backwards" },
      );
    } else if (boundingClientRect.top > 0) {
      elemento.dataset.chegada = "espera";
    } else {
      // acima da janela (voltou com a rolagem guardada) ou escondido: fica como está
      observador?.unobserve(elemento);
    }
  }
}

/**
 * `ref` de um bloco ou item de lista do app: abaixo da dobra, ele entra uma vez, com fade e 14px de subida, quando a
 * rolagem chega nele. O que já está à vista não se mexe. A posição vem da primeira resposta do observador, sem medir a
 * página (desempenho.md); a espera só apaga na tela (globals.css), então a impressão sai inteira. Para quem pediu menos
 * movimento, nada acontece.
 */
export function chegarNaRolagem(elemento: HTMLElement | null) {
  if (!elemento || typeof IntersectionObserver === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
  observador ??= new IntersectionObserver(aoCruzar);
  observador.observe(elemento);
  return () => {
    observador?.unobserve(elemento);
    delete elemento.dataset.chegada;
  };
}
