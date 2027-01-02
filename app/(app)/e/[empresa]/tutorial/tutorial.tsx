"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { X } from "lucide-react";
import { ABRIR_TUTORIAL } from "@/lib/eventos";
import type { TelaDoTutorial } from "@/lib/preferencias";
import { useEmail, usePreferencias } from "../conta";
import { passosDaAbertura, TUTORIAIS, type PassoDoTutorial } from "./roteiros";

const ATIVO = "data-tutorial-ativo";
/** De quanto em quanto tempo o cartão olha se a tela já mostrou o que ele vai destacar. */
const INTERVALO_MS = 100;
/** A folga entre o alvo e a borda do buraco no véu, para o desfoque não encostar no conteúdo. */
const FOLGA = 8;
/** O canto do buraco: o --radius-md (16px) dos cartões mais a folga. */
const RAIO = 20;
/** A distância do cartão até a borda da tela. */
const MARGEM = 24;
/** Por quantos quadros o alvo fica parado antes de o cartão conferir o lado de novo. */
const QUADROS_PARADO = 10;

/** No celular, o cartão ocupa a largura toda: não há lado para onde desviar. */
function naLarguraToda(largura: number): boolean {
  return largura > window.innerWidth / 2 + 120;
}

type Caixa = { left: number; top: number; right: number; bottom: number };

function areaEmComum(a: Caixa, b: Caixa): number {
  const largura = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const altura = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return largura > 0 && altura > 0 ? largura * altura : 0;
}

/**
 * Se o cartão fica no canto esquerdo. Ele continua onde está e só troca quando, no outro canto, ele e o
 * mascote cobririam menos da metade do que cobrem do alvo neste: por pouco, ou para voltar ao canto de
 * antes, não vale tirar o botão de baixo do ponteiro de quem vai clicar.
 */
export function cartaoVaiParaEsquerda(
  alvo: Caixa,
  cartao: { top: number; width: number; height: number },
  mascote: { acima: number; largura: number },
  naEsquerda = false,
): boolean {
  if (naLarguraToda(cartao.width)) return false;
  const cobertoCom = (left: number) => {
    const right = left + cartao.width;
    const { top } = cartao;
    return (
      areaEmComum(alvo, { left, top, right, bottom: top + cartao.height }) +
      areaEmComum(alvo, { left: right - mascote.largura, top: top - mascote.acima, right, bottom: top })
    );
  };
  const esquerda = cobertoCom(MARGEM);
  const direita = cobertoCom(window.innerWidth - MARGEM - cartao.width);
  const [aqui, la] = naEsquerda ? [esquerda, direita] : [direita, esquerda];
  return aqui > 0 && la < aqui / 2 ? !naEsquerda : naEsquerda;
}

/** O elemento do passo, se está desenhado: no celular, a coluna Visto da comparação some, e em Empresas a aba fechada fica com `hidden`. */
function alvoDe(passo: PassoDoTutorial): HTMLElement | null {
  const alvo = document.querySelector<HTMLElement>(`[data-tutorial="${passo.alvo}"]`);
  return alvo && !alvo.closest("[hidden]") && (alvo.checkVisibility?.() ?? true) ? alvo : null;
}

/**
 * O recorte do véu: a tela inteira menos um retângulo de cantos arredondados em volta do alvo, que
 * fica nítido no meio do desfoque (o evenodd faz do segundo retângulo um buraco no primeiro).
 */
function furo(x: number, y: number, largura: number, altura: number): string {
  const r = Math.min(RAIO, largura / 2, altura / 2);
  const l = largura - 2 * r;
  const a = altura - 2 * r;
  const tela = `M0 0H${window.innerWidth}V${window.innerHeight}H0Z`;
  const buraco =
    `M${x + r} ${y}h${l}a${r} ${r} 0 0 1 ${r} ${r}v${a}a${r} ${r} 0 0 1 ${-r} ${r}` +
    `h${-l}a${r} ${r} 0 0 1 ${-r} ${-r}v${-a}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
  return `path(evenodd, "${tela} ${buraco}")`;
}

/** Quanto o alvo anda na tela com o `block: "nearest"`, na faixa livre de `cima` a `baixo`, até onde a página rola. */
export function desvioDaRolagem(topo: number, base: number, cima: number, baixo: number): number {
  const saiEmCima = topo < cima;
  const saiEmbaixo = base > baixo;
  if (saiEmCima === saiEmbaixo) return 0;
  const cabe = base - topo <= baixo - cima;
  const desvio = saiEmCima === cabe ? cima - topo : baixo - base;
  const rolagemMaxima = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  return window.scrollY - Math.min(rolagemMaxima, Math.max(0, window.scrollY - desvio));
}

/**
 * Rola até o alvo ficar na parte livre da tela: abaixo da barra do topo, que gruda na rolagem, e
 * acima do cartão e do mascote que sai por cima dele, quando o cartão ocupa a largura toda (celular).
 * Com "nearest", o que já está à vista não se mexe; o alvo mais alto que o espaço livre fica com o
 * começo à vista. Devolve onde o alvo vai parar: o lado do cartão sai daí, sem esperar a rolagem.
 */
function trazerParaAVista(alvo: HTMLElement, cartao: HTMLElement | null, mascote: HTMLElement | null): Caixa {
  const naJanela = alvo.closest("dialog") !== null;
  // no celular a barra que gruda é a do menu (.app-aside-topo), e a .app-topo some com o menu fechado
  const topo = naJanela
    ? 0
    : Math.max(0, ...[".app-topo", ".app-aside-topo"].map((s) => document.querySelector(s)?.getBoundingClientRect().bottom ?? 0));
  const caixa = cartao?.getBoundingClientRect();
  // offsetTop, não o retângulo: o mascote pode estar no meio da subida da animação
  const acima = Math.max(0, -(mascote?.offsetTop ?? 0));
  const embaixo = caixa && naLarguraToda(caixa.width) ? window.innerHeight - caixa.top + acima : 0;
  const cima = Math.max(0, topo) + 2 * FOLGA;
  const baixo = Math.max(0, embaixo) + 2 * FOLGA;
  alvo.style.scrollMarginTop = `${cima}px`;
  alvo.style.scrollMarginBottom = `${baixo}px`;
  const { left, right, top, bottom } = alvo.getBoundingClientRect();
  // dentro de uma janela quem rola é ela: ali o lado se acerta quando o alvo para
  const desvio = naJanela ? 0 : desvioDaRolagem(top, bottom, cima, window.innerHeight - baixo);
  const suave = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  alvo.scrollIntoView?.({ block: "nearest", behavior: suave ? "smooth" : "auto" });
  return { left, right, top: top + desvio, bottom: bottom + desvio };
}

/**
 * O tutorial de uma tela (spec 2026-10-15-primeiro-uso, parte 3): um cartão de vidro no canto, com
 * o mascote do passo atrás dele, que destaca a parte da tela de cada passo. Abre sozinho só na primeira visita
 * à tela (abrir já guarda na conta); "Não mostrar mais tutoriais" dispensa todas; o "?" da barra do topo reabre. Não é modal: dá para clicar fora.
 */
export function Tutorial({
  tela,
  atraso = 600,
  espera = 3000,
  abrirNaChegada = false,
}: {
  tela: TelaDoTutorial;
  atraso?: number;
  /** Quanto o cartão espera a tela mostrar algum alvo antes de abrir assim mesmo, sem destaque. */
  espera?: number;
  /** "Rever o tutorial" foi clicado antes de este código chegar: o evento já passou. */
  abrirNaChegada?: boolean;
}) {
  const { carregado, tutorialDispensado, dispensarTutorial, dispensarTodosOsTutoriais, boasVindasVista } = usePreferencias();
  const dono = useEmail().toLowerCase();
  const { nome, mascote, passos: todos } = TUTORIAIS[tela];
  // os passos desta abertura: só os do que está na tela
  const [passos, setPassos] = useState<PassoDoTutorial[]>(todos);
  const [donoDaAbertura, setDonoDaAbertura] = useState<string | null>(null);
  const aberto = donoDaAbertura === dono;
  const [indice, setIndice] = useState(0);
  const [naoMostrar, setNaoMostrar] = useState(false);
  const [naEsquerda, setNaEsquerda] = useState(false);
  const cartao = useRef<HTMLDivElement>(null);
  const destaque = useRef<HTMLDivElement>(null);
  const mascoteAtras = useRef<HTMLImageElement>(null);
  const focoAnterior = useRef<HTMLElement | null>(null);
  const titulo = useId();

  // A caixa marcada pertence à pessoa que abriu o cartão.
  if (donoDaAbertura !== null && !aberto) setDonoDaAbertura(null);

  function abrir() {
    focoAnterior.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPassos(passosDaAbertura(todos, (passo) => alvoDe(passo) !== null));
    setIndice(0);
    setNaoMostrar(false);
    setNaEsquerda(false);
    setDonoDaAbertura(dono);
    // abriu uma vez, não abre mais sozinho: rever é pelo menu Ajuda
    if (!tutorialDispensado(tela)) dispensarTutorial(tela);
  }

  function fechar() {
    if (aberto && naoMostrar) dispensarTodosOsTutoriais();
    setNaoMostrar(false); // a desmontagem chama fechar() de novo: não grava duas vezes
    setDonoDaAbertura(null);
  }

  // o Esc da janela e o "?" chamam sempre a versão atual (com a caixa como está agora)
  const acoes = useRef({ abrir, fechar });
  useEffect(() => {
    acoes.current = { abrir, fechar };
  });

  // a caixa marcada vale mesmo se o cartão sai sem Pular ou Entendi: trocar de tela ou fechar o
  // painel do detalhe da linha desmonta o tutorial
  useEffect(() => () => acoes.current.fechar(), []);

  // primeira visita à tela: abre quando a tela mostra o que o tutorial explica. Numa tela vazia
  // (a conta nova, sem extratos) não abre nem conta como vista: espera uma visita com conteúdo
  const dispensado = tutorialDispensado(tela);
  // a janela de boas-vindas da Visão geral vem antes: enquanto ela está pendente, o cartão espera
  const esperaBoasVindas = tela === "visao-geral" && !boasVindasVista;
  useEffect(() => {
    if (!carregado || dispensado || esperaBoasVindas) return;
    const inicio = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const tentar = () => {
      if (todos.some((passo) => alvoDe(passo))) {
        acoes.current.abrir();
      } else if (Date.now() - inicio < espera) {
        timer = setTimeout(tentar, INTERVALO_MS);
      }
    };
    timer = setTimeout(tentar, atraso);
    return () => clearTimeout(timer);
  }, [atraso, carregado, dispensado, esperaBoasVindas, espera, tela, todos]);

  // só o valor da montagem conta: depois dela, o pedido chega pelo evento, aqui embaixo
  const [pedidoNaChegada] = useState(abrirNaChegada);
  useEffect(() => {
    if (pedidoNaChegada) acoes.current.abrir();
  }, [pedidoNaChegada]);

  // o "?" da barra do topo
  useEffect(() => {
    const reabrir = () => acoes.current.abrir();
    window.addEventListener(ABRIR_TUTORIAL, reabrir);
    return () => window.removeEventListener(ABRIR_TUTORIAL, reabrir);
  }, []);

  // Esc com o foco em qualquer lugar da página; dentro de uma janela <dialog>, o Esc é dela
  useEffect(() => {
    if (!aberto) return;
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape" || document.querySelector("dialog[open]")) return;
      acoes.current.fechar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aberto]);

  // destaque do passo atual: espera o alvo aparecer (a tela pode ainda estar carregando) e sai ao
  // trocar de passo, fechar ou desmontar. O véu é uma camada fixa por cima da tela inteira (o menu
  // desfoca junto) com um buraco que segue o alvo quadro a quadro, enquanto a página rola ou muda
  // de tamanho; só reescreve o recorte quando ele muda, para não repintar o desfoque à toa
  useEffect(() => {
    if (!aberto) return;
    const passo = passos[indice];
    const veu = destaque.current;
    const inicio = Date.now();
    let alvo: HTMLElement | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let quadro = 0;
    let ultimo = "";
    let parado = 0;
    const escolherLado = (caixa: Caixa) => {
      const medida = cartao.current?.getBoundingClientRect();
      if (!medida) return;
      const imagem = mascoteAtras.current;
      const tamanho = { acima: Math.max(0, -(imagem?.offsetTop ?? 0)), largura: imagem?.offsetWidth ?? 0 };
      setNaEsquerda((atual) => cartaoVaiParaEsquerda(caixa, medida, tamanho, atual));
    };
    const seguir = () => {
      if (!alvo || !veu) return;
      const { top, left, width, height } = alvo.getBoundingClientRect();
      veu.hidden = width === 0 && height === 0;
      const recorte = furo(left - FOLGA, top - FOLGA, width + 2 * FOLGA, height + 2 * FOLGA);
      if (recorte !== ultimo) {
        veu.style.clipPath = ultimo = recorte;
        parado = 0;
      }
      // o lado já saiu na troca de passo; aqui só se a tela mudou depois (a pessoa rolou, algo carregou), com o
      // alvo parado e nunca com o ponteiro no cartão: ele fugiria do clique
      if (++parado === QUADROS_PARADO && !cartao.current?.matches(":hover")) escolherLado(alvo.getBoundingClientRect());
      quadro = requestAnimationFrame(seguir);
    };
    const destacar = () => {
      alvo = alvoDe(passo);
      if (!alvo) {
        if (Date.now() - inicio < espera) timer = setTimeout(destacar, INTERVALO_MS);
        return;
      }
      alvo.setAttribute(ATIVO, "");
      escolherLado(trazerParaAVista(alvo, cartao.current, mascoteAtras.current));
      seguir();
    };
    destacar();
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(quadro);
      if (veu) veu.hidden = true;
      if (!alvo) return;
      alvo.removeAttribute(ATIVO);
      alvo.style.scrollMarginTop = "";
      alvo.style.scrollMarginBottom = "";
    };
  }, [aberto, indice, passos, espera]);

  useLayoutEffect(() => {
    if (aberto) {
      cartao.current?.focus();
    } else {
      // O chat só volta a ficar visível quando o cartão sai do DOM.
      focoAnterior.current?.focus({ preventScroll: true });
      focoAnterior.current = null;
    }
  }, [aberto, indice]);

  if (!aberto) return null;
  const passo = passos[indice];
  const ultimo = indice === passos.length - 1;
  const proximo = passos[indice + 1];

  return (
    <>
      <div ref={destaque} className="tutorial-destaque" aria-hidden="true" hidden />
      <div className="tutorial-envelope" data-lado={naEsquerda ? "esquerda" : undefined}>
        {/* a key troca a imagem a cada passo, e a nova sobe com a animação de entrada */}
        <Image
          key={passo.mascote ?? mascote}
          ref={mascoteAtras}
          src={passo.mascote ?? mascote}
          alt=""
          width={240}
          height={240}
          loading="eager"
          className="tutorial-mascote-atras"
        />
        {/* já baixa o mascote do próximo passo, para ele não aparecer só depois de subir */}
        {proximo && <Image src={proximo.mascote ?? mascote} alt="" width={240} height={240} loading="eager" hidden />}
        <div
          ref={cartao}
          role="dialog"
          aria-labelledby={titulo}
          tabIndex={-1}
          className="card tutorial"
          onKeyDown={(evento) => {
            if (evento.key !== "Escape") return;
            // dentro da janela de Configurações, o Esc fecha só o tutorial, não a janela
            evento.preventDefault();
            evento.stopPropagation();
            fechar();
          }}
        >
          <div className="tutorial-topo">
            <span className="tutorial-contagem">{`${nome} · ${indice + 1} de ${passos.length}`}</span>
            <button type="button" className="app-icone-botao" aria-label="Fechar o tutorial" onClick={fechar}>
              <X size={16} />
            </button>
          </div>
          <h2 id={titulo} className="tutorial-titulo">
            {passo.titulo}
          </h2>
          <p className="tutorial-texto">{passo.texto}</p>
          <label className="tutorial-caixa">
            <input type="checkbox" checked={naoMostrar} onChange={(evento) => setNaoMostrar(evento.target.checked)} />
            Não mostrar mais tutoriais
          </label>
          <div className="tutorial-acoes">
            <span className="tutorial-pontos" aria-hidden="true">
              {passos.map((item, i) => (
                <span key={item.titulo} data-atual={i === indice || undefined} />
              ))}
            </span>
            <button type="button" className="btn btn-ghost" onClick={fechar}>
              Pular
            </button>
            <button type="button" className="btn btn-primary" onClick={() => (ultimo ? fechar() : setIndice(indice + 1))}>
              {ultimo ? "Entendi" : "Próximo"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
