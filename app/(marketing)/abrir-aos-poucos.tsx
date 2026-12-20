"use client";

import { useEffect } from "react";
import { LARGURA_DO_CELULAR } from "./rolagem-lateral";

// o Safari não tem requestIdleCallback
const temFolga = () => typeof window.requestIdleCallback === "function";
const naFolga = (fazer: () => void) =>
  temFolga() ? window.requestIdleCallback(fazer, { timeout: 500 }) : window.setTimeout(fazer, 50);
const cancelarFolga = (pedido: number) => (temFolga() ? window.cancelIdleCallback(pedido) : window.clearTimeout(pedido));

// o botão do menu leva 300 ms para virar X (--dur-painel): abrir uma seção no meio travava a animação
const ESPERA_DO_MENU = 350;

// No celular, abrir todas as seções nas primeiras folgas ainda custa vários
// quadros de layout. Liberar cada uma antes que a borda entre na tela e
// mantê-la aberta, inclusive para o mascote que passa de uma seção à outra.
function abrirPorProximidade(secoes: HTMLElement[], celular: MediaQueryList) {
  const pendentes = new Set<Element>(secoes);
  const menu = document.querySelector<HTMLDetailsElement>(".site-opcoes");
  let espera = 0;
  let pedido = 0;
  const observador = new IntersectionObserver(
    (entradas) => {
      for (const { target, isIntersecting } of entradas) {
        if (isIntersecting) abrir(target);
      }
      if (!pendentes.size) terminar();
    },
    { rootMargin: "1000px 0px" },
  );

  function abrir(secao: Element) {
    secao.removeAttribute("data-adiada");
    observador.unobserve(secao);
    pendentes.delete(secao);
  }
  // Com o menu aberto, o próximo toque costuma ser num link para uma seção distante, e abrir todas nesse clique
  // segurava a tela por ~1 s. Adiantar uma por folga enquanto a pessoa lê as opções; o clique solta o que faltar.
  function adiantar() {
    if (!menu?.open) {
      espera = 0;
      return;
    }
    const [proxima] = pendentes;
    if (!proxima) return terminar();
    abrir(proxima);
    pedido = naFolga(adiantar);
  }
  function terminar() {
    window.clearTimeout(espera);
    cancelarFolga(pedido);
    menu?.removeEventListener("toggle", prepararMenu);
    observador.disconnect();
    for (const secao of pendentes) secao.removeAttribute("data-adiada");
    pendentes.clear();
    celular.removeEventListener("change", terminar);
    window.removeEventListener("hashchange", terminar);
    document.removeEventListener("click", aoClicar, true);
    document.removeEventListener("keydown", irAoFim);
  }
  function aoClicar({ target }: MouseEvent) {
    if (!(target instanceof Element)) return;
    // Inclusive "Ver o meu plano", que rola por JS sem mudar o hash.
    if (target.closest('a[href^="#"]')) return terminar();
  }
  function prepararMenu() {
    if (!menu?.open || espera) return;
    espera = window.setTimeout(() => {
      pedido = naFolga(adiantar);
    }, ESPERA_DO_MENU);
  }
  function irAoFim(evento: KeyboardEvent) {
    if (evento.key === "End") terminar();
  }
  for (const secao of secoes) {
    secao.setAttribute("data-adiada", "");
    observador.observe(secao);
  }
  // O HTML do menu pode ter sido aberto antes de este efeito existir.
  menu?.addEventListener("toggle", prepararMenu);
  prepararMenu();
  celular.addEventListener("change", terminar);
  window.addEventListener("hashchange", terminar);
  document.addEventListener("click", aoClicar, true);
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
    let pedido = 0;

    function acabar() {
      raiz.removeAttribute("data-abrindo");
      for (const secao of secoes) secao.style.contentVisibility = "";
    }
    function abrirUma(i: number) {
      if (i === secoes.length || !raiz.hasAttribute("data-abrindo")) return acabar();
      secoes[i].style.contentVisibility = "visible";
      pedido = naFolga(() => abrirUma(i + 1));
    }
    const comecar = () => {
      pedido = naFolga(() => abrirUma(0));
    };

    if (document.readyState === "complete") comecar();
    else window.addEventListener("load", comecar, { once: true });
    return () => {
      window.removeEventListener("load", comecar);
      cancelarFolga(pedido);
      acabar();
    };
  }, []);
  return null;
}
