"use client";

import { useEffect, useRef } from "react";

import { useMovimentoReduzido } from "../../movimento-reduzido";
import type { Mascote, ReacaoDoLogin } from "../../(marketing)/mascote-vivo/motor";
import { ligarMascote, seguirOMouse, type Ligado } from "../../(marketing)/mascote-vivo/relogio";

type Props = {
  reacao: ReacaoDoLogin;
  /** quantas letras tem o campo em uso (nunca o da senha): os olhos acompanham a ponta do texto */
  letras: number | null;
  /** ao chegar, espia dos dois lados antes de subir, em vez de acenar */
  surpresa?: boolean;
};

function olhar(mascote: Mascote, { reacao, letras }: Props) {
  if (reacao === "esperar") mascote.olhar(0, 0.9);
  else if (letras !== null) mascote.olhar(Math.min(0.9, -0.9 + letras * 0.06), 0.95);
  else mascote.olhar();
}

/**
 * O mascote atrás do cartão do login e do cadastro. Recebe só a reação e uma quantidade de letras: nem o que foi
 * digitado nem o tamanho da senha chegam aqui. É enfeite: sem JS, com menos movimento ou se o desenho não baixar, o CSS mostra a pose parada
 * (`data-parado`, no globals.css); sem altura na tela, o cartão fica sozinho.
 */
export function MascoteNoCartao({ reacao, letras, surpresa }: Props) {
  const palco = useRef<HTMLSpanElement>(null);
  const frente = useRef<HTMLSpanElement>(null);
  const ligado = useRef<Ligado | null>(null);
  const agora = useRef<Props>({ reacao, letras });
  const parado = useMovimentoReduzido();

  useEffect(() => {
    const host = palco.current;
    const borda = frente.current;
    if (parado || !host || !borda || typeof IntersectionObserver === "undefined") return;
    const cena = host.parentElement;
    let reacaoPausada: ReacaoDoLogin;
    const esteLigado = ligarMascote({
      area: host,
      host,
      // sem o "cansar" da landing: cara de tédio para quem está preenchendo o formulário, não
      opcoes: { borda, passatempos: ["debruca", "pensar", "queixo", "esconde", "disfarcar", "embalo"] },
      limiar: 0.9,
      aoAparecer: (mascote, mostrar) => {
        mascote.espreitar(surpresa);
        // quem já começou a digitar não espera o aceno
        if (agora.current.reacao !== "apoiar") mascote.reagir(agora.current.reacao);
        olhar(mascote, agora.current);
        cena?.setAttribute("data-pronto", "");
        mostrar();
      },
      aoPausar: () => {
        reacaoPausada = agora.current.reacao;
      },
      aoRetomar: (mascote) => {
        if (agora.current.reacao !== reacaoPausada) mascote.reagir(agora.current.reacao);
        ligado.current?.acordar?.(agora.current.reacao);
        olhar(mascote, agora.current);
      },
      aoFalhar: () => {
        cena?.setAttribute("data-parado", "");
      },
    });
    ligado.current = esteLigado;
    // os olhos só vão atrás do mouse quando não há nada a acompanhar no formulário
    const livre = () => agora.current.reacao === "apoiar" && agora.current.letras === null;
    const largar = seguirOMouse(host, { ...esteLigado, atual: () => (livre() ? esteLigado.atual() : null) });
    return () => {
      cena?.removeAttribute("data-pronto");
      cena?.removeAttribute("data-parado");
      largar();
      esteLigado.desligar();
    };
  }, [parado, surpresa]);

  useEffect(() => {
    // chegar a um campo também conta: interrompe o passatempo em que ele estiver
    const mudou = agora.current.reacao !== reacao || (letras !== null && agora.current.letras === null);
    agora.current = { reacao, letras };
    const mascote = ligado.current?.atual();
    if (!mascote) return;
    ligado.current?.acordar?.(agora.current.reacao);
    if (mudou) mascote.reagir(reacao);
    olhar(mascote, agora.current);
  }, [reacao, letras]);

  return (
    <div className="login-mascote" aria-hidden="true">
      <span ref={palco} className="login-mascote-palco" />
      <span ref={frente} className="login-mascote-frente" />
    </div>
  );
}
