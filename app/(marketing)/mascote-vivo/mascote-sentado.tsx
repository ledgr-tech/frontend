"use client";

import { useEffect, useRef } from "react";

import { useMovimentoReduzido } from "../../movimento-reduzido";
import type { Reacao } from "./motor";
import { ligarMascote, seguirOMouse, type Ligado } from "./relogio";

// sentado, só as reações curtas: as animações inteiras são de pé
const COM_O_CLIQUE: Reacao[] = ["cocegas", "acenar", "cutucao"];

/**
 * Ele sobe por trás do bloco em que está (que precisa ser `position: relative`), pula e senta na borda de
 * cima, aponta para `mostra` (um seletor), balança os pés e olha o mouse. É enfeite: sem JS ou com menos movimento, não aparece nada.
 */
export function MascoteSentado({ mostra }: { mostra: string }) {
  const palco = useRef<HTMLSpanElement>(null);
  const ligado = useRef<Ligado | null>(null);
  const cliques = useRef(0);
  const parado = useMovimentoReduzido();

  useEffect(() => {
    const host = palco.current;
    if (parado || !host || typeof IntersectionObserver === "undefined") return;
    let espera = 0;
    /** No fim do trecho, do lado em que ele está. */
    function apontar() {
      const alvo = document.querySelector(mostra)?.getBoundingClientRect();
      if (alvo) esteLigado.atual()?.apontar([[alvo.right, alvo.top + alvo.height / 2]]);
    }
    const esteLigado = ligarMascote({
      area: host,
      host,
      opcoes: { sentado: true },
      limiar: 0.9,
      aoAparecer: (mascote, mostrar) => {
        mascote.cair();
        mostrar();
        // depois de subir e se ajeitar
        espera = window.setTimeout(apontar, 2900);
      },
    });
    ligado.current = esteLigado;
    const largar = seguirOMouse(host, esteLigado);
    return () => {
      window.clearTimeout(espera);
      largar();
      esteLigado.desligar();
    };
  }, [parado, mostra]);

  // fora da ordem do teclado: cutucar é brincadeira de mouse, e o do título já oferece o botão
  return <span ref={palco} className="mascote-sentado" aria-hidden="true" onClick={() => ligado.current?.atual()?.reagir(COM_O_CLIQUE[cliques.current++ % COM_O_CLIQUE.length])} />;
}
