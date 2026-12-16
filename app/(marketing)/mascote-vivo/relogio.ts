import type { Mascote, OpcoesDoMascote } from "./motor";

/** No celular a tela é menor e o desenho divide tempo com os gestos de toque. */
export const semMouse = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;

export interface Ligado {
  /** O mascote, só enquanto ele está na tela e desenhando. */
  atual(): Mascote | null;
  desligar(): void;
}

/**
 * O que toda aparição do mascote tem em comum: baixa o motor quando o lugar dele está chegando, espera ser
 * visto, desenha só enquanto está na tela e some sem deixar rastro se algo falhar.
 */
export function ligarMascote({
  area,
  host,
  opcoes,
  limiar = 0.35,
  aoMontar,
  aoAparecer,
  aoPausar,
  aoRetomar,
  aoFalhar,
}: {
  /** o que precisa estar à vista */
  area: Element;
  host: HTMLElement;
  opcoes?: OpcoesDoMascote;
  limiar?: number;
  aoMontar?: () => void;
  /** A entrada (entrar, cair ou espreitar) já pinta a primeira pose. Depois dela, chamar `mostrar`. */
  aoAparecer: (mascote: Mascote, mostrar: () => void) => void;
  aoPausar?: () => void;
  aoRetomar?: (mascote: Mascote) => void;
  aoFalhar?: () => void;
}): Ligado {
  let mascote: Mascote | null = null;
  let quadro = 0;
  let antes = 0;
  let marco = 0;
  let rolandoAte = 0;
  let interagindoAte = 0;
  let naTela = false;
  let apareceu = false;
  let mostrado = false;
  let pausado = false;
  let fim = false;
  const toque = semMouse();
  let montagem: typeof import("./motor").montar | undefined;
  let carregando = false;

  const rolou = () => {
    rolandoAte = performance.now() + 150;
  };
  const interagiu = () => {
    interagindoAte = performance.now() + 1200;
  };

  function parar() {
    if (!quadro) return;
    cancelAnimationFrame(quadro);
    quadro = 0;
    window.removeEventListener("scroll", rolou);
    area.removeEventListener("pointerdown", interagiu);
    area.removeEventListener("keydown", interagiu);
    pausado = true;
    if (!fim) aoPausar?.();
  }
  function desligar() {
    fim = true;
    chegando.disconnect();
    visivel.disconnect();
    document.removeEventListener("visibilitychange", atualizar);
    parar();
    mascote?.destruir();
    mascote = null;
  }
  function desistir() {
    if (fim) return;
    desligar();
    aoFalhar?.();
  }
  function tocar(agora: number) {
    quadro = requestAnimationFrame(tocar);
    // O relógio da cena continua em tempo real. Durante a rolagem, priorizar a página.
    let fps = toque ? 20 : 30;
    if (agora < interagindoAte) fps = toque ? 30 : 60;
    if (agora < rolandoAte) fps = 15;
    const intervalo = 1000 / fps;
    // Compensa a fração restante em monitores de 90/144 Hz, sem tentar recuperar quadros perdidos.
    if (agora - marco < intervalo - 1) return;
    marco = Math.max(marco + intervalo, agora - intervalo / 2);
    const passou = (agora - antes) / 1000;
    antes = agora;
    try {
      mascote?.desenhar(passou);
    } catch {
      // um erro no desenho devolve a página como era, nunca um buraco
      desistir();
    }
  }
  function ligar() {
    if (quadro || !montagem) return;
    if (!mascote) {
      // O download pode adiantar. Criar centenas de nós SVG só quando a cena for aparecer.
      host.style.opacity = "0";
      mascote = montagem(host, opcoes);
      aoMontar?.();
    }
    if (mostrado) {
      antes = marco = performance.now();
      window.addEventListener("scroll", rolou, { passive: true });
      area.addEventListener("pointerdown", interagiu, { passive: true });
      area.addEventListener("keydown", interagiu);
      quadro = requestAnimationFrame(tocar);
      if (pausado) aoRetomar?.(mascote);
      pausado = false;
    } else if (!apareceu) {
      apareceu = true;
      aoAparecer(mascote, () => {
        if (fim) return;
        mostrado = true;
        host.style.opacity = "";
        atualizar();
      });
    }
  }

  function atualizar() {
    if (fim) return;
    if (document.hidden || !naTela) return parar();
    try {
      if (!montagem) baixar();
      else ligar();
    } catch {
      desistir();
    }
  }
  function baixar() {
    if (fim || carregando || document.hidden) return;
    carregando = true;
    chegando.disconnect();
    import("./motor")
      .then(({ montar }) => {
        montagem = montar;
        atualizar();
      })
      .catch(desistir);
  }
  const chegando = new IntersectionObserver(
    ([entrada]) => {
      if (entrada.isIntersecting) baixar();
    },
    { rootMargin: "400px 0px" },
  );
  const visivel = new IntersectionObserver(
    (entradas) => {
      const entrada = entradas[entradas.length - 1];
      naTela = entrada.isIntersecting && entrada.intersectionRatio >= limiar;
      atualizar();
    },
    { threshold: limiar },
  );
  chegando.observe(area);
  visivel.observe(area);
  document.addEventListener("visibilitychange", atualizar);

  return {
    atual: () => (quadro ? mascote : null),
    desligar,
  };
}

/** Os olhos seguem o mouse a partir do rosto dele. Devolve o cancelamento. */
export function seguirOMouse(area: Element, ligado: Ligado) {
  let quadro = 0;
  let x = 0;
  let y = 0;
  function seguir(evento: PointerEvent) {
    if (evento.pointerType === "touch" || !ligado.atual()) return;
    x = evento.clientX;
    y = evento.clientY;
    if (!quadro) quadro = requestAnimationFrame(olhar);
  }
  function olhar() {
    quadro = 0;
    const mascote = ligado.atual();
    if (!mascote) return;
    const { left, top, width, height } = area.getBoundingClientRect();
    const alcance = Math.max(260, window.innerWidth * 0.3);
    mascote.olhar(
      (x - (left + width / 2)) / alcance,
      (y - (top + height * 0.36)) / (alcance * 0.7),
    );
  }
  const largar = () => {
    cancelAnimationFrame(quadro);
    quadro = 0;
    ligado.atual()?.olhar();
  };
  window.addEventListener("pointermove", seguir, { passive: true });
  document.documentElement.addEventListener("pointerleave", largar);
  return () => {
    cancelAnimationFrame(quadro);
    window.removeEventListener("pointermove", seguir);
    document.documentElement.removeEventListener("pointerleave", largar);
  };
}
