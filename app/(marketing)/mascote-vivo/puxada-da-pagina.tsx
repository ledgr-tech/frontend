"use client";

import { useEffect, useRef } from "react";

import { useMovimentoReduzido } from "../../movimento-reduzido";
import type { Puxada } from "./motor";
import { semMouse } from "./relogio";
import { liberar, ocupar } from "./vez";

/**
 * O mascote atrás da borda de uma seção: quem desce a página o vê espiar, fazer força, puxar a folha para
 * cima e escapar. Fica no fim da seção anterior a ela (`alvo`), que sobe por transform: a rolagem continua sendo só de
 * quem rola. Uma vez por visita, e nunca com menos movimento pedido.
 */
export function PuxadaDaPagina({ alvo }: { alvo: string }) {
  const borda = useRef<HTMLDivElement>(null);
  const atras = useRef<HTMLSpanElement>(null);
  const frente = useRef<HTMLSpanElement>(null);
  const parado = useMovimentoReduzido();

  useEffect(() => {
    const marca = borda.current;
    const folha = document.querySelector<HTMLElement>(alvo);
    if (parado || !marca || !folha || typeof IntersectionObserver === "undefined") return;

    let quadro = 0;
    let puxada: Puxada | null = null;
    let carregando: Promise<typeof import("./motor")> | null = null;
    let desmontado = false;
    const altura = () => marca.getBoundingClientRect().top / window.innerHeight;

    function encerrar() {
      cancelAnimationFrame(quadro);
      puxada?.destruir();
      puxada = null;
      folha!.style.transform = "";
      folha!.style.willChange = "";
      liberar();
    }

    function largar() {
      const some = { duration: 180, easing: "ease-out", fill: "forwards" } as const;
      const volta = folha!.animate?.([{ transform: folha!.style.transform }, { transform: "none" }], some);
      const apaga = marca!.animate?.([{ opacity: 1 }, { opacity: 0 }], some);
      if (!volta || !apaga) return encerrar();
      volta.onfinish = () => {
        encerrar();
        volta.cancel();
        apaga.cancel();
      };
    }

    function comecar({ montarPuxada }: typeof import("./motor")) {
      // baixou tarde, e a borda já passou: ele deixa para lá
      if (desmontado) return;
      const inicio = altura();
      if (inicio > 0.85 || inicio < 0.3) return encerrar();
      let antes = performance.now();
      const intervalo = semMouse() ? 30 : 0;
      function tocar(agora: number) {
        if (desmontado) return;
        if (agora - antes < intervalo) {
          quadro = requestAnimationFrame(tocar);
          return;
        }
        try {
          // Ler a posição antes das escritas no SVG evita recalcular o layout no meio do quadro.
          const posicao = altura();
          if (posicao < 0.2 || posicao > 1) return largar();
          const { pagina, acabou } = puxada!.desenhar((agora - antes) / 1000);
          if (acabou) return encerrar();
          folha!.style.transform = `translateY(${pagina.toFixed(1)}px)`;
        } catch {
          return encerrar();
        }
        antes = agora;
        quadro = requestAnimationFrame(tocar);
      }
      puxada = montarPuxada(atras.current!, frente.current!);
      folha!.style.willChange = "transform";
      quadro = requestAnimationFrame(tocar);
    }

    const baixar = () => (carregando ??= import("./motor"));
    const perto = new IntersectionObserver(([entrada]) => {
      if (!entrada.isIntersecting) return;
      perto.disconnect();
      baixar().catch(() => {});
    }, { rootMargin: "400px 0px" });
    // a margem de cima sem fim faz o aviso chegar também para quem pula por um link para abaixo da borda
    const chegou = new IntersectionObserver(
      ([entrada]) => {
        if (!entrada.isIntersecting) return;
        chegou.disconnect();
        // já passou da borda: sem puxada, e o do título pode entrar
        if (altura() < 0.3) return encerrar();
        baixar().then(comecar).catch(encerrar);
      },
      { rootMargin: "1000000px 0px -26% 0px" },
    );
    // a vez é dele desde já, e o do título espera a puxada acabar. Se a borda já passou, o primeiro aviso do observador
    // a devolve: medir a posição aqui obrigaria o navegador a montar a página no meio da hidratação
    ocupar();
    perto.observe(marca);
    chegou.observe(marca);

    return () => {
      desmontado = true;
      perto.disconnect();
      chegou.disconnect();
      encerrar();
    };
  }, [parado, alvo]);

  return (
    <div ref={borda} className="puxada" aria-hidden="true">
      <span ref={atras} className="puxada-atras" />
      <span ref={frente} className="puxada-frente" />
    </div>
  );
}
