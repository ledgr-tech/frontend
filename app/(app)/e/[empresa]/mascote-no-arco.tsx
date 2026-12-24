"use client";

import { useEffect, useImperativeHandle, useRef, useSyncExternalStore, type Ref } from "react";
import { MASCOTE_NOTA, type NotaDoMascote } from "@/lib/eventos";
import { useMovimentoReduzido } from "../../../movimento-reduzido";
import { useMovimentoDoMascote } from "./movimento-do-mascote";
import type { Vida } from "./vida-do-mascote";

/** Raio e altura do arco, a curva do pé e o vão entre as duas linhas, em px. O tamanho dele fica no globals.css. */
const ARCO = {
  barra: { raio: 43, altura: 54, pe: 9, vao: 5 },
  chat: { raio: 36, altura: 48, pe: 8, vao: 4 },
};
const JA_ACENOU = "ledgr_mascote_acenou";
const PAROU = "ledgr:mascote-parou";
const GESTO_DA_NOTA = { "extrato-lido": "joinha", "mes-fechado": "comemorar" } as const;

/** O que as telas pedem a ele. Só chegam aqui o gesto e para onde olhar, nunca o texto digitado. */
export type MascoteNoApp = Pick<Vida, "agir" | "seguir" | "passarOMouse">;

// Se o desenho falhar ou o computador não acompanhar, os dois lugares ficam com a pose parada até a próxima página.
let parou = false;
const observarParada = (atualizar: () => void) => {
  window.addEventListener(PAROU, atualizar);
  return () => window.removeEventListener(PAROU, atualizar);
};
function pararDeVez() {
  parou = true;
  window.dispatchEvent(new Event(PAROU));
}

/** O aceno é um por sessão do navegador. Sem `sessionStorage`, ele não acena. */
function primeiraEntrada() {
  try {
    if (sessionStorage.getItem(JA_ACENOU)) return false;
    sessionStorage.setItem(JA_ACENOU, "1");
    return true;
  } catch {
    return false;
  }
}

function naFolga(fazer: () => void) {
  // o Safari não tem requestIdleCallback
  const agendar = () => (window.requestIdleCallback ? window.requestIdleCallback(fazer, { timeout: 5000 }) : setTimeout(fazer, 1500));
  if (document.readyState === "complete") agendar();
  else window.addEventListener("load", agendar, { once: true });
}

function Moldura({ raio, altura, pe, vao }: (typeof ARCO)["barra"]) {
  const largura = 2 * (raio + pe);
  const base = altura - 0.5;
  const topo = raio + 0.5;
  return (
    <svg className="mascote-arco-moldura" width={largura} height={altura}>
      <path d={`M0 ${base}Q${pe} ${base} ${pe} ${base - pe}V${topo}A${raio} ${raio} 0 0 1 ${largura - pe} ${topo}V${base - pe}Q${largura - pe} ${base} ${largura} ${base}`} />
      <path d={`M${pe + vao} ${base}V${topo}A${raio - vao} ${raio - vao} 0 0 1 ${largura - pe - vao} ${topo}V${base}Z`} />
    </svg>
  );
}

/**
 * O mascote no arco: em cima do cartão "Fale com o Ledgr" e no topo do chat. É enfeite, e o motor só é baixado depois
 * da página pronta. Com "Parado", menos movimento ou o desenho fora do ar, o CSS mostra a pose parada.
 */
export function MascoteNoArco({ lugar, mascote, recolhido = false, aoClicar }: {
  lugar: keyof typeof ARCO;
  mascote?: Ref<MascoteNoApp>;
  /** o chat está aberto: o da barra desce para trás do cartão */
  recolhido?: boolean;
  aoClicar?: () => void;
}) {
  const palco = useRef<HTMLSpanElement>(null);
  const frente = useRef<HTMLSpanElement>(null);
  const vida = useRef<Vida | null>(null);
  const pendente = useRef<Parameters<Vida["agir"]> | null>(null);
  const estaRecolhido = useRef(recolhido);
  const permitido = useMovimentoDoMascote();
  const reduzido = useMovimentoReduzido();
  const parado = useSyncExternalStore(observarParada, () => parou, () => false);
  const vivo = permitido === true && !reduzido && !parado;

  useImperativeHandle(mascote, () => ({
    agir: (...pedido) => {
      if (vida.current) vida.current.agir(...pedido);
      else pendente.current = pedido;
    },
    seguir: (x, y) => vida.current?.seguir(x, y),
    passarOMouse: (entrou) => vida.current?.passarOMouse(entrou),
  }), []);

  useEffect(() => {
    const host = palco.current;
    const borda = frente.current;
    const cena = host?.closest(".mascote-arco");
    if (!vivo || !host || !borda || typeof IntersectionObserver === "undefined") return;
    let saiu = false;
    const comecar = () => {
      if (saiu) return;
      import("./vida-do-mascote").then(({ darVida }) => {
        if (saiu) return;
        const nova = darVida({
          palco: host,
          borda,
          chegada: () => {
            cena?.setAttribute("data-pronto", "");
            if (lugar === "chat") return "debruca";
            return !estaRecolhido.current && primeiraEntrada() ? undefined : "apoiar";
          },
          aoParar: pararDeVez,
        });
        vida.current = nova;
        if (estaRecolhido.current) nova.recolher();
        if (pendente.current) nova.agir(...pendente.current);
        pendente.current = null;
      }).catch(pararDeVez);
    };
    if (lugar === "chat") comecar();
    else naFolga(comecar);
    const anotar = (evento: Event) => vida.current?.agir(GESTO_DA_NOTA[(evento as CustomEvent<NotaDoMascote>).detail]);
    window.addEventListener(MASCOTE_NOTA, anotar);
    return () => {
      saiu = true;
      window.removeEventListener(MASCOTE_NOTA, anotar);
      vida.current?.desligar();
      vida.current = null;
      cena?.removeAttribute("data-pronto");
    };
  }, [vivo, lugar]);

  useEffect(() => {
    estaRecolhido.current = recolhido;
    if (recolhido) vida.current?.recolher();
    else vida.current?.voltar();
  }, [recolhido]);

  return (
    <div
      className="mascote-arco"
      data-lugar={lugar}
      data-parado={permitido === false || parado || undefined}
      data-recolhido={recolhido || undefined}
      aria-hidden="true"
      onPointerEnter={() => lugar === "barra" && vida.current?.passarOMouse(true)}
      onPointerLeave={() => vida.current?.passarOMouse(false)}
      onClick={() => (aoClicar ? aoClicar() : vida.current?.agir("cocegas"))}
    >
      <span className="mascote-arco-tras">
        <Moldura {...ARCO[lugar]} />
        <span ref={palco} className="mascote-arco-palco" />
      </span>
      <span ref={frente} className="mascote-arco-frente" />
    </div>
  );
}
