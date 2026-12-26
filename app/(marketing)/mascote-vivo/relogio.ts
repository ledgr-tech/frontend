import type { Mascote, OpcoesDoMascote, Reacao } from "./motor";
import { observarFluidez } from "./fluidez";

/** No celular a tela é menor e o desenho divide tempo com os gestos de toque. */
export const semMouse = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;

/**
 * Devolve a vez ao navegador antes do próximo pedaço de trabalho: um toque ou uma tecla que chegou no meio é atendido
 * ali, e não depois de tudo. Não espera tempo nenhum: sem nada na fila, continua em seguida.
 */
const ceder = (continuar: () => void) => {
  const agendador = (window as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (agendador?.yield) void agendador.yield().then(continuar);
  else window.setTimeout(continuar);
};

export interface Ligado {
  /** O mascote, só enquanto ele está na tela e desenhando. */
  atual(): Mascote | null;
  desligar(): void;
  /** O mouse, o formulário ou uma reação nova tiram o mascote do repouso. Uma piscada ou uma olhada acordam por menos tempo. */
  acordar?(reacao?: Reacao | "piscar" | "olhar"): void;
}

/**
 * O motor pisca e boceja sozinho: descansar num desses quadros deixaria o mascote de olho fechado. A altura da pupila
 * (90 com o olho aberto, menos de 60 num bocejo) sai do próprio traço. Sem achar o olho, vale descansar.
 */
function deOlhosAbertos(host: HTMLElement) {
  const traco = host.querySelector('[data-cara] > [fill="#020202"]')?.getAttribute("d");
  const alturas = traco?.match(/-?[\d.]+ -?[\d.]+/g)?.map((ponto) => Number(ponto.split(" ")[1]));
  return !alturas || Math.max(...alturas) - Math.min(...alturas) > 75;
}

/** Quanto ele fica parado, sem desenhar, entre um passatempo e outro. Na página, pisca no meio. */
const DESCANSO = 5000;

/**
 * O que toda aparição do mascote tem em comum: baixa o motor quando o lugar dele está chegando, espera ser
 * visto, desenha só enquanto está na tela e some sem deixar rastro se algo falhar.
 */
export function ligarMascote({
  area,
  host,
  opcoes,
  limiar = 0.35,
  noApp = false,
  aoAparecer,
  aoPausar,
  aoRetomar,
  aoFalhar,
  aoPreferirImagem,
}: {
  /** o que precisa estar à vista */
  area: Element;
  host: HTMLElement;
  opcoes?: OpcoesDoMascote;
  limiar?: number;
  /** No app: 24 desenhos por segundo (com `passo: 0.5`) e, se o computador não acompanhar, a imagem no lugar. */
  noApp?: boolean;
  /** A entrada (entrar, cair ou espreitar) já pinta a primeira pose. Depois dela, chamar `mostrar`. */
  aoAparecer: (mascote: Mascote, mostrar: () => void) => void;
  aoPausar?: () => void;
  aoRetomar?: (mascote: Mascote) => void;
  aoFalhar?: () => void;
  /** Somente cenas com uma ilustração equivalente podem trocar o SVG pela imagem. */
  aoPreferirImagem?: () => void;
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
  /** As cenas da landing. Atrás de um cartão (login, cadastro e app), quem manda o gesto também acorda o relógio. */
  const naPagina = !opcoes?.borda;
  const fluidez = toque || noApp ? observarFluidez(noApp ? 4 : 0) : null;
  // No login, dar tempo para concluir o aceno antes de descansar na borda.
  let animarPor = 4;
  let descansando = false;
  let cochilando = false;
  let folga: number | undefined;
  let piscou = false;
  /** Na página, a velocidade do tempo da cena, de 0 a 1: parar no meio do balanço do corpo parecia um tranco. */
  let embalo = 1;
  let montagem: typeof import("./motor").montar | undefined;
  let carregando = false;
  let espera: number | undefined;

  const rolou = () => {
    rolandoAte = performance.now() + 150;
  };
  const interagiu = () => {
    interagindoAte = performance.now() + 1200;
  };

  /** Conserva a pose e as duas camadas. O mouse, o formulário ou o próximo passatempo acordam o relógio. */
  function descansar(comPassatempo: boolean) {
    quadro = 0;
    descansando = true;
    if (naPagina ? opcoes?.passatempos?.length === 0 : !comPassatempo || !opcoes?.passatempos?.length) return;
    folga = window.setTimeout(() => {
      try {
        if (naPagina && !piscou) {
          piscou = true;
          mascote?.piscar();
          acordar("piscar");
          return;
        }
        piscou = false;
        // com a senha em uso ou a resposta por vir, ele não está calmo e segue como está; na página, segue piscando
        if (comPassatempo && mascote?.distrair()) acordar();
        else if (naPagina) descansar(comPassatempo);
      } catch {
        desistir();
      }
    }, naPagina ? DESCANSO / 2 : DESCANSO);
  }
  function acordar(reacao?: Parameters<NonNullable<Ligado["acordar"]>>[0]) {
    cochilando = reacao === "cochilar";
    // O gesto de erro volta à pose de apoio perto do tempo 32. O ator avança 12 tempos/s.
    const curta = reacao === "piscar" || reacao === "olhar";
    // No app, a espera pela resposta é longa: ele só para com os dedos já baixados.
    const naEspera = noApp && reacao === "esperar";
    animarPor = Math.max(reacao === "consolar" ? 2.75 : naEspera ? 2.25 : curta ? 0.55 : 1.25, animarPor);
    if (!descansando || fim) return;
    window.clearTimeout(folga);
    descansando = false;
    fluidez?.reiniciar();
    antes = marco = performance.now();
    quadro = requestAnimationFrame(tocar);
  }
  /** Na página, passos, perguntas, mouse e vareta pedem gestos: acordar aqui dispensa cada um de lembrar disso. */
  function queAcorda(motor: Mascote): Mascote {
    const acordado = <A extends unknown[], R>(fazer: (...pedido: A) => R) => (...pedido: A) => {
      acordar();
      embalo = 1;
      return fazer(...pedido);
    };
    return Object.assign(Object.create(motor) as Mascote, {
      reagir: acordado(motor.reagir),
      apontar: acordado(motor.apontar),
      sair: acordado(motor.sair),
    });
  }
  function parar() {
    window.clearTimeout(folga);
    if (espera !== undefined) {
      window.cancelIdleCallback(espera);
      espera = undefined;
    }
    if (!quadro && !descansando) return;
    if (quadro) cancelAnimationFrame(quadro);
    fluidez?.reiniciar();
    descansando = false;
    quadro = 0;
    window.removeEventListener("scroll", rolou);
    area.removeEventListener("pointerdown", interagiu);
    area.removeEventListener("keydown", interagiu);
    pausado = true;
    if (!fim) aoPausar?.();
  }
  function desligar() {
    fim = true;
    chegando?.disconnect();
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
    const ritmo = fluidez?.quadro(agora) ?? "normal";
    if (ritmo === "parar" && aoPreferirImagem) {
      desligar();
      aoPreferirImagem();
      return;
    }
    // Com a senha, os olhos ficam cobertos: depois de 3 s, descansa como estiver. Cochilando, eles já estão fechados.
    const querDescansar = animarPor <= 0 && (cochilando || animarPor < -3 || deOlhosAbertos(host));
    if (querDescansar && (!naPagina || embalo <= 0)) {
      // Num aparelho sem folga, nada de passatempos.
      descansar(ritmo === "normal");
      return;
    }
    quadro = requestAnimationFrame(tocar);
    // O relógio da cena continua em tempo real. Durante a rolagem, priorizar a página.
    let fps = noApp ? 24 : toque ? 20 : 30;
    if (!noApp && agora < interagindoAte) fps = toque ? 30 : 60;
    if (agora < rolandoAte) fps = 15;
    // O motor avança no máximo 100 ms por desenho. Não descer de 10 FPS
    // nas cenas com ações sincronizadas, como o controle e a vareta.
    // Passado o prazo, só falta abrir os olhos (ou tê-los cobertos pela senha) para descansar: basta a cadência da animação.
    if (ritmo !== "normal") fps = 10;
    else if (!naPagina && animarPor <= 0) fps = toque ? 10 : 12;
    const intervalo = 1000 / fps;
    // Compensa a fração restante em monitores de 90/144 Hz, sem tentar recuperar quadros perdidos.
    if (agora - marco < intervalo - 1) return;
    marco = Math.max(marco + intervalo, agora - intervalo / 2);
    const passou = (agora - antes) / 1000;
    antes = agora;
    try {
      if (naPagina) embalo = Math.min(1, Math.max(0, embalo + (querDescansar ? -passou / 0.5 : passou / 0.25)));
      mascote?.desenhar(passou * embalo);
      animarPor -= Math.min(0.1, Math.max(0, passou));
      // Um gesto pode durar mais que o prazo: descansa só quando ele termina.
      if (mascote?.mexendo) animarPor = Math.max(animarPor, 0.2);
    } catch {
      // um erro no desenho devolve a página como era, nunca um buraco
      desistir();
    }
  }
  function ligar() {
    if (quadro || descansando || !montagem) return;
    if (!mascote) {
      // O download pode adiantar. Criar centenas de nós SVG só quando a cena for aparecer.
      host.style.opacity = "0";
      mascote = montagem(host, opcoes);
      if (naPagina) mascote = queAcorda(mascote);
      // Avaliar o motor, criar o SVG e desenhar a primeira pose somavam ~0,5 s numa tarefa só no celular do
      // Lighthouse (rodada 14). Cada parte na sua tarefa: no login, o formulário responde entre elas.
      ceder(atualizar);
      return;
    }
    if (mostrado) {
      antes = marco = performance.now();
      window.addEventListener("scroll", rolou, { passive: true });
      area.addEventListener("pointerdown", interagiu, { passive: true });
      area.addEventListener("keydown", interagiu);
      quadro = requestAnimationFrame(tocar);
      if (pausado) aoRetomar?.(mascote);
      // quem volta à cena o vê se mexer
      if (pausado && naPagina) animarPor = Math.max(1.25, animarPor);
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
      if (montagem) ligar();
      else if (toque && opcoes?.borda && typeof window.requestIdleCallback === "function") {
        // Na abertura do login, dê prioridade à hidratação dos campos.
        if (!carregando && espera === undefined) {
          espera = window.requestIdleCallback(() => {
            espera = undefined;
            baixar();
          }, { timeout: 200 });
        }
      } else baixar();
    } catch {
      desistir();
    }
  }
  function baixar() {
    if (fim || carregando || document.hidden) return;
    carregando = true;
    chegando?.disconnect();
    import("./motor")
      .then(({ montar }) => {
        montagem = montar;
        ceder(atualizar);
      })
      .catch(desistir);
  }
  const chegando = toque && opcoes?.borda ? null : new IntersectionObserver(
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
  chegando?.observe(area);
  visivel.observe(area);
  document.addEventListener("visibilitychange", atualizar);

  return {
    atual: () => (quadro || descansando ? mascote : null),
    acordar,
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
    ligado.acordar?.();
  }
  const largar = () => {
    cancelAnimationFrame(quadro);
    quadro = 0;
    const mascote = ligado.atual();
    if (!mascote) return;
    mascote.olhar();
    ligado.acordar?.();
  };
  window.addEventListener("pointermove", seguir, { passive: true });
  document.documentElement.addEventListener("pointerleave", largar);
  return () => {
    cancelAnimationFrame(quadro);
    window.removeEventListener("pointermove", seguir);
    document.documentElement.removeEventListener("pointerleave", largar);
  };
}
