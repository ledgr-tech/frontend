"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { useMovimentoReduzido } from "../../movimento-reduzido";
import { brincar } from "./brincar";
import type { Mascote, Reacao } from "./motor";
import { ligarMascote, seguirOMouse, semMouse, type Ligado } from "./relogio";
import { naVez } from "./vez";

// o que ele faz com o mouse (ou o dedo) em cada um dos três passos, na ordem da grade
const REACAO_DO_PASSO: Reacao[] = ["banco", "sistema", "divergencias"];
// o que ele faz quando alguém abre uma pergunta, em rodízio
const REACAO_DA_PERGUNTA: Reacao[] = ["duvida", "resposta"];

type Figura = { src: string; alt: string };

/** Passos: reage ao mouse em cada um; sem mouse, ao que está no meio da tela. */
function ouvirPassos(passos: HTMLElement[], ligado: Ligado) {
  const reagir = (passo: HTMLElement) => {
    const reacao = REACAO_DO_PASSO[passos.indexOf(passo)];
    if (reacao) ligado.atual()?.reagir(reacao);
  };
  if (semMouse()) {
    const lendo = new IntersectionObserver(
      (entradas) => {
        const passo = entradas.find((entrada) => entrada.isIntersecting);
        if (passo) reagir(passo.target as HTMLElement);
        else ligado.atual()?.reagir("sereno");
      },
      { rootMargin: "-50% 0px -49% 0px" },
    );
    passos.forEach((passo) => lendo.observe(passo));
    return () => lendo.disconnect();
  }
  const entrar = (evento: Event) => reagir(evento.currentTarget as HTMLElement);
  const sair = (evento: PointerEvent) => {
    // de um passo para o outro ele emenda a reação, sem passar pela calma
    const para = evento.relatedTarget;
    if (para instanceof Node && passos.some((passo) => passo.contains(para))) return;
    ligado.atual()?.reagir("sereno");
  };
  passos.forEach((passo) => {
    passo.addEventListener("pointerenter", entrar);
    passo.addEventListener("pointerleave", sair);
  });
  return () =>
    passos.forEach((passo) => {
      passo.removeEventListener("pointerenter", entrar);
      passo.removeEventListener("pointerleave", sair);
    });
}

/** Perguntas: reage quando uma delas abre. */
function ouvirPerguntas(perguntas: HTMLElement[], ligado: Ligado) {
  let vez = 0;
  const abrir = (evento: Event) => {
    if ((evento.currentTarget as HTMLDetailsElement).open) {
      ligado.atual()?.reagir(REACAO_DA_PERGUNTA[vez++ % REACAO_DA_PERGUNTA.length]);
    }
  };
  perguntas.forEach((pergunta) => pergunta.addEventListener("toggle", abrir));
  return () => perguntas.forEach((pergunta) => pergunta.removeEventListener("toggle", abrir));
}

/**
 * O mascote no lugar de uma ilustração, desenhado em código: entra andando quando a seção aparece, segue o
 * mouse com os olhos, reage ao que a pessoa faz na seção e tem uma brincadeira para cada jeito de mexer com ele. A ilustração de sempre
 * vem no HTML e fica no lugar dele sem JS, com menos movimento pedido, ou se o desenho não carregar. Com JS
 * ela já nasce escondida (globals.css), para ninguém ver uma figura parada sumir e o desenho entrar por cima.
 */
export function MascoteVivo({
  figura,
  className,
  lado = "direita",
  passos,
  perguntas,
  cai = false,
  antesDaPuxada = false,
  chegada,
  passatempos,
}: {
  figura: Figura;
  className: string;
  /** de que lado da tela ele vem */
  lado?: "direita" | "esquerda";
  /** seletor dos passos a que ele reage com o mouse */
  passos?: string;
  /** seletor das perguntas (`details`) a que ele reage quando abrem */
  perguntas?: string;
  /** cai no lugar, em vez de entrar andando */
  cai?: boolean;
  /** vem antes da borda que ele puxa, então não espera a vez */
  antesDaPuxada?: boolean;
  /** o que ele faz assim que chega */
  chegada?: Reacao;
  /** o que ele faz sozinho, em rodízio: passe uma lista fixa, fora do componente */
  passatempos?: Reacao[];
}) {
  const botao = useRef<HTMLButtonElement>(null);
  const palco = useRef<HTMLSpanElement>(null);
  const [estado, setEstado] = useState<"esperando" | "vivo" | "parado">("esperando");
  const parado = useMovimentoReduzido();

  useEffect(() => {
    const area = botao.current;
    const host = palco.current;
    if (parado || !area || !host || typeof IntersectionObserver === "undefined") return;

    const largar: Array<() => void> = [];
    const todos = (seletor: string) => [...document.querySelectorAll<HTMLElement>(seletor)];
    let cancelarVez = () => {};
    let espera = 0;
    const entrar = (mascote: Mascote, mostrar: () => void) => {
      let chega = 1.6;
      if (cai) mascote.cair();
      else {
        // ele vem de fora da tela, por mais larga que ela seja, e só aparece já posto lá fora
        const { left, right } = area.getBoundingClientRect();
        chega = mascote.entrar(lado === "direita" ? document.documentElement.clientWidth - left : right);
      }
      mostrar();
      // A página pode abrir sem nenhuma cena à vista. Só consultar os passos e
      // registrar os gestos quando houver um personagem pronto para reagir.
      largar.push(seguirOMouse(area, esteLigado), brincar(area, esteLigado));
      if (passos) largar.push(ouvirPassos(todos(passos), esteLigado));
      if (perguntas) largar.push(ouvirPerguntas(todos(perguntas), esteLigado));
      setEstado("vivo");
      if (chegada) espera = window.setTimeout(() => mascote.reagir(chegada), (chega + 0.5) * 1000);
    };
    const esteLigado = ligarMascote({
      area,
      host,
      opcoes: { lado, passatempos },
      aoAparecer: (mascote, mostrar) => {
        if (antesDaPuxada) entrar(mascote, mostrar);
        else cancelarVez = naVez(() => entrar(mascote, mostrar));
      },
      aoPreferirImagem: usarImagem,
      aoFalhar: usarImagem,
    });

    function removerInteracoes() {
      cancelarVez();
      window.clearTimeout(espera);
      largar.splice(0).forEach((soltar) => soltar());
    }

    function usarImagem() {
      removerInteracoes();
      setEstado("parado");
    }

    return () => {
      removerInteracoes();
      esteLigado.desligar();
    };
  }, [parado, lado, passos, perguntas, cai, antesDaPuxada, chegada, passatempos]);

  return (
    <button
      ref={botao}
      type="button"
      className={`mascote-vivo ${className}`}
      data-estado={parado ? "esperando" : estado}
      aria-label="Mascote Ledgr: cutucar"
      // parado, é só a ilustração: nada para clicar
      disabled={parado || estado !== "vivo"}
    >
      <Image
        src={figura.src}
        alt={figura.alt}
        width={1000}
        height={1000}
        // o mesmo sizes da marca d'água da seção: as duas pegam a mesma largura do srcset,
        // e a imagem baixa uma vez só
        sizes="(max-width: 760px) 280px, 480px"
        style={{ width: "100%", height: "auto", display: "block" }}
      />
      <span ref={palco} className="mascote-vivo-palco" aria-hidden="true" />
    </button>
  );
}
