import type { Reacao } from "../../../(marketing)/mascote-vivo/motor";
import { ligarMascote } from "../../../(marketing)/mascote-vivo/relogio";

/** Intervalos entre as piscadas: irregulares, para ele não parecer um relógio. */
const PISCADAS = [7000, 11_000, 8500, 13_000];
/** Sem nada acontecer: a mão no queixo, e depois o cochilo, que não gasta nem temporizador. */
const QUEIXO = 25_000;
const COCHILO = 75_000;
/** Esperando a resposta: ele tamborila ou se embala, e recomeça. */
const ESPERA = 4000;
/** Quem passa direto para clicar vê só o gesto de abrir o chat. */
const INTENCAO = 350;
const ENTRE_GESTOS = 6000;
const COM_O_MOUSE = ["escapar", "esconde"] as const;
/** Com a resposta por vir, só a conversa muda a pose. */
const DA_CONVERSA: Reacao[] = ["esperar", "apoiar", "consolar"];

export type Vida = ReturnType<typeof darVida>;

/**
 * O ritmo do mascote no app: um gesto para cada momento, a piscada e os descansos, sobre o relógio da landing.
 * `x` e `y` dizem para onde ele olha (-1 a 1). Este módulo só é baixado depois da página pronta (mascote-no-arco.tsx).
 */
export function darVida({ palco, borda, chegada, aoParar }: {
  palco: HTMLElement;
  borda: HTMLElement;
  /** O gesto com que ele aparece, decidido na hora; sem gesto, acena. */
  chegada: () => Reacao | undefined;
  /** O desenho falhou ou o computador não acompanha: no lugar dele fica a pose parada. */
  aoParar: () => void;
}) {
  let descanso: number | undefined;
  let intencao: number | undefined;
  let piscadas = 0;
  let passadas = 0;
  let ultimaPassada = -Infinity;
  let desde = performance.now();
  let pose: "apoiar" | "apoiarQueixo" | "cochilar" | "esperar" = "apoiar";
  let piscando = false;
  let fora = false;
  let pendente: [Reacao, number?, number?] | null = null;

  const ligado = ligarMascote({
    area: palco,
    host: palco,
    noApp: true,
    limiar: 0.6,
    opcoes: { borda, passatempos: [], passo: 0.5 },
    aoAparecer: (mascote, mostrar) => {
      mascote.espreitar(false, chegada());
      mostrar();
      // a chegada já é o gesto: do que veio antes dela, só a espera ainda vale
      if (pendente?.[0] !== "esperar") pendente = null;
      retomar();
    },
    aoPausar: limpar,
    aoRetomar: retomar,
    aoFalhar: parar,
    aoPreferirImagem: parar,
  });

  function limpar() {
    window.clearTimeout(descanso);
    window.clearTimeout(intencao);
  }
  function parar() {
    limpar();
    aoParar();
  }
  function retomar() {
    desde = performance.now();
    const guardado = pendente;
    pendente = null;
    if (guardado) agir(...guardado);
    else agendar();
  }
  function agendar() {
    window.clearTimeout(descanso);
    if (fora || pose === "cochilar") return;
    descanso = window.setTimeout(descansar, pose === "esperar" ? ESPERA : PISCADAS[piscadas++ % PISCADAS.length]);
  }
  function descansar() {
    const parado = performance.now() - desde;
    if (pose === "esperar") fazer(pose);
    else if (parado >= COCHILO) fazer((pose = "cochilar"));
    else if (parado >= QUEIXO && pose === "apoiar") fazer((pose = "apoiarQueixo"));
    else {
      piscando = true;
      ligado.atual()?.piscar();
      ligado.acordar?.("piscar");
    }
    agendar();
  }
  function fazer(gesto: Reacao) {
    piscando = false;
    ligado.atual()?.reagir(gesto);
    ligado.acordar?.(gesto);
  }
  /** Uma piscada não conta: ela não impede o próximo gesto. */
  const ocupado = () => !piscando && !!ligado.atual()?.mexendo;

  function agir(gesto: Reacao, x?: number, y?: number) {
    if (fora || (pose === "esperar" && !DA_CONVERSA.includes(gesto))) return;
    desde = performance.now();
    pose = gesto === "esperar" ? "esperar" : "apoiar";
    const mascote = ligado.atual();
    if (!mascote) {
      pendente = [gesto, x, y];
      return;
    }
    mascote.olhar(x, y);
    fazer(gesto);
    agendar();
  }

  return {
    /** Algo aconteceu: sai do descanso e faz o gesto. "esperar" se repete até a resposta. */
    agir,
    /** Só os olhos, sem interromper o gesto; sem posição, volta a olhar para a frente. */
    seguir(x?: number, y?: number) {
      const mascote = ligado.atual();
      if (!mascote || fora || pose === "esperar") return;
      desde = performance.now();
      if (pose !== "apoiar") fazer((pose = "apoiar"));
      mascote.olhar(x, y);
      ligado.acordar?.("olhar");
      agendar();
    },
    passarOMouse(entrou: boolean) {
      window.clearTimeout(intencao);
      if (!entrou || fora) return;
      intencao = window.setTimeout(() => {
        if (!ligado.atual() || ocupado() || performance.now() - ultimaPassada < ENTRE_GESTOS) return;
        ultimaPassada = performance.now();
        agir(pose === "cochilar" ? "despertar" : COM_O_MOUSE[passadas++ % COM_O_MOUSE.length]);
      }, INTENCAO);
    },
    /** O chat abriu: ele some atrás do cartão e fica quieto até voltar. */
    recolher() {
      if (ocupado()) fazer("apoiar");
      fora = true;
      limpar();
    },
    voltar() {
      fora = false;
      agir("apoiar");
    },
    desligar() {
      limpar();
      ligado.desligar();
    },
  };
}
