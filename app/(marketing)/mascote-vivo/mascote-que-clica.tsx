"use client";

import { useEffect, useRef, useState } from "react";

import { useMovimentoReduzido } from "../../movimento-reduzido";
import { brincar } from "./brincar";
import { fixarATela } from "./fixar-a-tela";
import type { Reacao } from "./motor";
import { ligarMascote, seguirOMouse } from "./relogio";

// o que ele faz quando a pessoa passa de uma linha para outra
const COM_A_PESSOA: Reacao[] = ["divergencias", "conferir", "sistema"];
// onde ele para na tela: logo abaixo do cabeçalho fixo da landing, que tem 78px
const TOPO = 84;
// quanto ele aceita subir para trás do cabeçalho, se faltar altura para as linhas
const APERTO = 34;
const LINHAS = 2;

/**
 * Apresenta a janela: cai de pé na borda de cima dela, a tela para, e ele encosta a vareta no nome de uma
 * linha que diverge e de uma que bate, com o painel "Em foco" mudando a cada toque. No fim a página volta a
 * rolar e a vez é da pessoa: ele reage à linha em foco, junta as folhas a cada linha resolvida e dança na
 * última. Enquanto apresenta, nem o mouse na tabela nem o clique nele interrompem; para sair antes, Esc ou
 * "Pular". Fica dentro de um bloco `position: relative` que começa onde a janela começa.
 */
export function MascoteQueClica({ janela, linha }: { janela: string; linha: string }) {
  const palco = useRef<HTMLSpanElement>(null);
  const pular = useRef(() => {});
  const [apresentando, setApresentando] = useState(false);
  const parado = useMovimentoReduzido();

  useEffect(() => {
    const host = palco.current;
    const tela = document.querySelector<HTMLElement>(janela);
    if (parado || !host || !tela || typeof IntersectionObserver === "undefined") return;

    const linhas = () => [...tela.querySelectorAll<HTMLElement>(linha)];
    const diverge = (alvo: HTMLElement) => alvo.dataset.situacao === "a_conferir";
    let alvos: HTMLElement[] = [];
    let espera = 0;
    let noLugar = 0;
    let estado: "antes" | "durante" | "depois" = "antes";
    let soltar = () => {};

    const ligado = ligarMascote({
      area: host,
      host,
      opcoes: { aoTocar: tocar, passatempos: ["pensar", "acenar", "cansar"] },
      limiar: 0.6,
      aoAparecer: (mascote, mostrar) => {
        mascote.cair();
        mostrar();
        depois(0.6, esperarALeitura);
      },
      aoPausar: () => {
        noLugar = 0;
        window.clearTimeout(espera);
        if (estado === "durante") terminar(false);
      },
      aoRetomar: () => {
        if (estado === "antes") depois(0.12, esperarALeitura);
      },
      aoFalhar: () => terminar(false),
    });
    function depois(segundos: number, fazer: () => void) {
      window.clearTimeout(espera);
      espera = window.setTimeout(fazer, segundos * 1000);
    }

    /** Só segura a tela de quem está lendo este trecho, nunca de quem passa por ele a caminho de outro. */
    function esperarALeitura() {
      if (estado !== "antes") return;
      const { top } = host!.getBoundingClientRect();
      noLugar = top > -20 && top < window.innerHeight * 0.45 ? noLugar + 1 : 0;
      if (noLugar >= 2 && ligado.atual()) apresentar();
      else depois(0.12, esperarALeitura);
    }

    function apresentar() {
      const { top } = host!.getBoundingClientRect();
      const cabeAte = window.innerHeight - 14 + APERTO;
      // a linha em foco não mudaria nada; e só vale apontar o que vai ficar à vista
      const possiveis = linhas().filter((alvo) => !alvo.hasAttribute("data-foco") && alvo.getBoundingClientRect().bottom - top + TOPO < cabeAte);
      const primeira = possiveis.findIndex(diverge);
      const escolhidas = [possiveis[primeira], possiveis.find((alvo, i) => i > primeira && !diverge(alvo)), ...possiveis];
      alvos = [...new Set(escolhidas.filter((alvo) => alvo !== undefined))].slice(0, LINHAS);
      if (!alvos.length) return terminar(false);

      estado = "durante";
      setApresentando(true);
      // o mouse parado sobre a tabela não disputa o painel com ele
      tela!.style.pointerEvents = "none";
      const sobra = Math.max(0, ...alvos.map((alvo) => alvo.getBoundingClientRect().bottom - top + TOPO - window.innerHeight + 14));
      soltar = fixarATela(Math.round(window.scrollY + top - TOPO + sobra), () => terminar(true));
      pular.current = () => terminar(true);
      depois(0.9, () => {
        const mascote = ligado.atual();
        if (!mascote) return terminar(false);
        // o fim da animação é ele guardando a vareta: a página já pode andar
        depois(mascote.apontar(alvos.map(ponto)) - 1.4, () => terminar(false));
      });
    }

    function terminar(interrompeu: boolean) {
      if (estado === "depois") return;
      estado = "depois";
      window.clearTimeout(espera);
      soltar();
      tela!.style.pointerEvents = "";
      setApresentando(false);
      if (interrompeu) ligado.atual()?.reagir("acenar");
    }

    /** Onde a vareta encosta: no fim do nome do lançamento, do lado mais perto dele que estiver à vista. */
    function ponto(alvo: HTMLElement): [number, number] {
      const largura = document.documentElement.clientWidth;
      const nomes = [...alvo.querySelectorAll<HTMLElement>("[data-rotulo^='Descrição']")].filter((nome) => nome.getBoundingClientRect().left < largura - 60);
      const celula = nomes.at(-1) ?? alvo;
      const { left, right, top, height } = celula.getBoundingClientRect();
      return [Math.min(left + 104, right - 14, largura - 20), top + height / 2 + 4];
    }

    function tocar(vez: number) {
      const alvo = alvos[vez];
      if (estado !== "durante" || !alvo?.isConnected) return;
      const { left, top } = host!.getBoundingClientRect();
      const [x, y] = ponto(alvo);
      const onda = document.createElement("i");
      onda.className = "mascote-toque";
      onda.style.left = `${x - left}px`;
      onda.style.top = `${y - top}px`;
      onda.addEventListener("animationend", () => onda.remove());
      host!.append(onda);
      // o mesmo aviso do mouse passando: a linha vai ao painel, sem ficar presa nela
      alvo.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    }

    const emFoco = () => tela.querySelector("[data-foco]");
    const resolvidas = () => tela.querySelectorAll(":is([data-situacao='conferida'], [data-situacao='justificada'])").length;
    let foco = emFoco();
    let prontas = resolvidas();
    let vez = 0;
    let reagiu = 0;
    const acompanhar = new MutationObserver(() => {
      const mascote = estado === "depois" ? ligado.atual() : null;
      const agora = resolvidas();
      const anterior = foco;
      foco = emFoco();
      if (agora > prontas) mascote?.reagir(linhas().some(diverge) ? "juntar" : "danca");
      else if (foco !== anterior && mascote && !mascote.ocupado && performance.now() - reagiu > 2600) {
        reagiu = performance.now();
        mascote.reagir(COM_A_PESSOA[vez++ % COM_A_PESSOA.length]);
      }
      prontas = agora;
    });
    acompanhar.observe(tela, { subtree: true, attributes: true, attributeFilter: ["data-foco", "data-situacao"] });
    // quem já clicou numa linha não precisa da apresentação
    const jaSabe = () => void (estado === "antes" && terminar(false));
    tela.addEventListener("click", jaSabe);
    // as brincadeiras com ele ficam para depois da apresentação
    const livre = { ...ligado, atual: () => (estado === "depois" ? ligado.atual() : null) };
    const largar = [seguirOMouse(host, livre), brincar(host, livre)];

    return () => {
      terminar(false);
      acompanhar.disconnect();
      tela.removeEventListener("click", jaSabe);
      largar.forEach((largarUm) => largarUm());
      ligado.desligar();
    };
  }, [parado, janela, linha]);

  return (
    <>
      <span ref={palco} className="mascote-que-clica" aria-hidden="true" data-apresentando={apresentando || undefined} />
      {apresentando && (
        <button type="button" className="mascote-pular" onClick={() => pular.current()}>
          Pular
        </button>
      )}
    </>
  );
}
