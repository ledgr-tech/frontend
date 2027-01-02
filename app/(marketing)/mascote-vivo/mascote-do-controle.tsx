"use client";

import { useEffect, useRef } from "react";

import { useMovimentoReduzido } from "../../movimento-reduzido";
import { ligarMascote } from "./relogio";

/**
 * Entra pelo canto com o controle remoto, dá o play e vai embora, para não tapar o vídeo. `adiantou` diz que
 * a pessoa clicou no play antes dele: ele fica bravo, bate o pé e sai emburrado. `tocando` sem isso é o vídeo
 * que começou sozinho: aí ele nem entra, ou volta do meio do caminho.
 */
export function MascoteDoControle({ tocando, adiantou, aoTocar }: { tocando: boolean; adiantou: boolean; aoTocar: () => void }) {
  const palco = useRef<HTMLSpanElement>(null);
  const dispensar = useRef(() => {});
  const jaToca = useRef({ tocando, adiantou });
  const parado = useMovimentoReduzido();

  useEffect(() => {
    const host = palco.current;
    if (parado || !host || typeof IntersectionObserver === "undefined") return;
    let espera = 0;
    let apertou = false;
    let indo = false;
    const ateABorda = () => document.documentElement.clientWidth - host.getBoundingClientRect().left;
    const depois = (segundos: number, fazer: () => void) => {
      window.clearTimeout(espera);
      espera = window.setTimeout(fazer, segundos * 1000);
    };
    const ligado = ligarMascote({
      area: host,
      host,
      opcoes: {
        aoTocar: () => {
          apertou = true;
          aoTocar();
          depois(2.4, () => ir());
        },
      },
      aoAparecer: (mascote, mostrar) => {
        const { tocando: comecou, adiantou: naFrente } = jaToca.current;
        if (comecou && !naFrente) return;
        const chega = mascote.entrar(ateABorda());
        const chegou = performance.now() + chega * 1000;
        mostrar();
        // quem clicou no meio da entrada vê a bronca quando ele chega: andando, ele não para. Ele sai um
        // segundo antes do fim da animação, ainda de cara fechada
        const brigar = () =>
          depois(Math.max(0, (chegou - performance.now()) / 1000) + 0.1, () => depois((mascote.reagir("bravo") ?? 1) - 1, () => ir("irritado")));
        dispensar.current = () => {
          if (apertou || indo) return;
          if (jaToca.current.adiantou) brigar();
          else ir();
        };
        if (naFrente) brigar();
        else depois(chega + 0.2, () => mascote.reagir("controle"));
      },
      aoFalhar: aoTocar,
    });
    function ir(rosto?: "irritado") {
      if (indo) return;
      indo = true;
      const mascote = ligado.atual();
      if (!mascote) return ligado.desligar();
      depois(mascote.sair(ateABorda(), rosto), () => ligado.desligar());
    }
    return () => {
      dispensar.current = () => {};
      window.clearTimeout(espera);
      ligado.desligar();
    };
  }, [parado, aoTocar]);

  useEffect(() => {
    jaToca.current = { tocando, adiantou };
    if (tocando) dispensar.current();
  }, [tocando, adiantou]);

  return <span ref={palco} className="mascote-do-controle" aria-hidden="true" />;
}
