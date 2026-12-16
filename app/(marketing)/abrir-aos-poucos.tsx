"use client";

import { useEffect } from "react";
import { LARGURA_DO_CELULAR } from "./rolagem-lateral";

// No celular, abrir todas as seções nas primeiras folgas ainda custa vários
// quadros de layout. Liberar cada uma antes que a borda entre na tela e
// mantê-la aberta, inclusive para o mascote que passa de uma seção à outra.
function abrirPorProximidade(secoes: HTMLElement[], celular: MediaQueryList) {
  const pendentes = new Set<Element>(secoes);
  const observador = new IntersectionObserver(
    (entradas) => {
      for (const { target, isIntersecting } of entradas) {
        if (!isIntersecting) continue;
        target.removeAttribute("data-adiada");
        observador.unobserve(target);
        pendentes.delete(target);
      }
      if (!pendentes.size) terminar();
    },
    { rootMargin: "1000px 0px" },
  );

  function terminar() {
    observador.disconnect();
    for (const secao of pendentes) secao.removeAttribute("data-adiada");
    pendentes.clear();
    celular.removeEventListener("change", terminar);
    window.removeEventListener("hashchange", terminar);
    document.removeEventListener("click", seguirLink, true);
    document.removeEventListener("keydown", irAoFim);
  }
  function seguirLink(evento: MouseEvent) {
    // Inclusive "Ver o meu plano", que rola por JS sem mudar o hash.
    if (evento.target instanceof Element && evento.target.closest('a[href^="#"]')) terminar();
  }
  function irAoFim(evento: KeyboardEvent) {
    if (evento.key === "End") terminar();
  }
  for (const secao of secoes) {
    secao.setAttribute("data-adiada", "");
    observador.observe(secao);
  }
  celular.addEventListener("change", terminar);
  window.addEventListener("hashchange", terminar);
  document.addEventListener("click", seguirLink, true);
  document.addEventListener("keydown", irAoFim);
  return terminar;
}

/**
 * Na abertura da landing, as seções abaixo da primeira tela entram sem layout nem pintura (`html[data-abrindo]` no
 * globals.css, posto pelo script do layout raiz): a página tem ~20 mil px, e montá-la inteira atrasava o topo. Aqui elas
 * voltam ao normal por proximidade no celular ou uma a cada folga nas demais telas. O efeito é temporário: `content-visibility`
 * cortaria o que passa da borda da seção (o mascote que puxa a folha) e estimaria as alturas que as âncoras usam.
 */
export function AbrirAosPoucos() {
  useEffect(() => {
    const raiz = document.documentElement;
    if (!raiz.hasAttribute("data-abrindo")) return;
    const secoes = [...document.querySelectorAll<HTMLElement>(".landing > :is(section, footer)")];
    const celular = window.matchMedia?.(`(max-width: ${LARGURA_DO_CELULAR}px)`);
    if (celular?.matches && typeof IntersectionObserver !== "undefined" && !location.hash) {
      // O hero e os números logo embaixo já estão próximos. A partir do
      // problema, manter o mesmo espaço reservado pelo CSS da abertura.
      const limpar = abrirPorProximidade(secoes.slice(2), celular);
      raiz.removeAttribute("data-abrindo");
      return limpar;
    }
    const temFolga = typeof window.requestIdleCallback === "function";
    let pedido = 0;

    function acabar() {
      raiz.removeAttribute("data-abrindo");
      for (const secao of secoes) secao.style.contentVisibility = "";
    }
    function abrirUma(i: number) {
      if (i === secoes.length || !raiz.hasAttribute("data-abrindo")) return acabar();
      secoes[i].style.contentVisibility = "visible";
      naFolga(() => abrirUma(i + 1));
    }
    // o Safari não tem requestIdleCallback
    function naFolga(fazer: () => void) {
      pedido = temFolga ? window.requestIdleCallback(fazer, { timeout: 500 }) : window.setTimeout(fazer, 50);
    }
    const comecar = () => naFolga(() => abrirUma(0));

    if (document.readyState === "complete") comecar();
    else window.addEventListener("load", comecar, { once: true });
    return () => {
      window.removeEventListener("load", comecar);
      if (temFolga) window.cancelIdleCallback(pedido);
      else window.clearTimeout(pedido);
      acabar();
    };
  }, []);
  return null;
}
