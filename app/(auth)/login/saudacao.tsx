"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { voltouAoLoginSemSair } from "@/lib/sessao-vencida";
import { CHAVE_SAUDACAO, SAUDACOES, SESSAO_VENCEU, escolherSaudacao } from "./saudacoes";

// a saudação fica sempre em uma linha: a fonte encolhe dentro desse intervalo até caber
const TITULO_MAX_PX = 44;
const TITULO_MIN_PX = 16;

// digitação da saudação: o traço dourado acompanha a frase e depois volta ao tamanho de repouso
const PAUSA_ANTES_DE_DIGITAR_MS = 250;
const VELOCIDADE_DIGITACAO_MS = 45;
const PAUSA_LINHA_VOLTAR_MS = 450;
const LINHA_REPOUSO_PX = 68;

function lerSaudacaoAnterior(): number | null {
  try {
    const salva = window.localStorage.getItem(CHAVE_SAUDACAO);
    return salva === null ? null : Number(salva);
  } catch {
    return null;
  }
}

/**
 * Deixa no elemento a maior fonte inteira, entre o mínimo e o máximo, em que o texto cabe numa linha. A largura
 * cresce na proporção da fonte: uma medida no máximo já diz perto de quanto fica, e só os vizinhos são conferidos.
 * Descer de 1 em 1 px obrigava o navegador a refazer o layout até 20 vezes seguidas na hidratação (rodada 14).
 */
export function ajustarTitulo(elemento: HTMLElement) {
  const cabe = (tamanho: number) => {
    elemento.style.fontSize = `${tamanho}px`;
    return elemento.scrollWidth <= elemento.clientWidth;
  };
  if (cabe(TITULO_MAX_PX)) return;
  const estimado = Math.floor((TITULO_MAX_PX * elemento.clientWidth) / elemento.scrollWidth);
  let tamanho = Math.min(TITULO_MAX_PX - 1, Math.max(TITULO_MIN_PX, estimado));
  if (cabe(tamanho)) {
    while (tamanho + 1 < TITULO_MAX_PX && cabe(tamanho + 1)) tamanho += 1;
    elemento.style.fontSize = `${tamanho}px`;
  } else {
    while (tamanho > TITULO_MIN_PX && !cabe(--tamanho));
  }
}

/** A saudação do login, sorteada e digitada. À parte do formulário: cada letra redesenha só este pedaço. */
export function Saudacao() {
  const [saudacao, setSaudacao] = useState<string | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  // o StrictMode roda o efeito duas vezes em dev — sem isso o segundo sorteio podia repetir a visita anterior
  const saudacaoSorteada = useRef(false);
  const [semAnimacao, setSemAnimacao] = useState(false);
  const [digitados, setDigitados] = useState(0);
  const [linhaVoltou, setLinhaVoltou] = useState(false);
  const trechoDigitado = useRef<HTMLSpanElement>(null);
  const linha = useRef<HTMLDivElement>(null);

  const textoCompleto = saudacao ?? SAUDACOES[0];
  const digitacaoCompleta = saudacao !== null && (semAnimacao || digitados >= saudacao.length);
  const digitando = saudacao !== null && !digitacaoCompleta;
  const textoDigitado = saudacao === null ? "" : digitacaoCompleta ? saudacao : saudacao.slice(0, digitados);
  const textoRestante = textoCompleto.slice(textoDigitado.length);

  useEffect(() => {
    if (saudacaoSorteada.current) return;
    saudacaoSorteada.current = true;
    const indice = escolherSaudacao(lerSaudacaoAnterior());
    try {
      window.localStorage.setItem(CHAVE_SAUDACAO, String(indice));
    } catch {
      // sem localStorage (aba privada): só não evita repetição
    }
    // o sorteio (localStorage) e a preferência de movimento só existem no cliente
    setSemAnimacao(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
    // quem saiu por conta própria chega sem o `voltar`
    const venceu = new URLSearchParams(window.location.search).has("voltar") && voltouAoLoginSemSair();
    setSaudacao(venceu ? SESSAO_VENCEU : SAUDACOES[indice]);
  }, []);

  useEffect(() => {
    if (!saudacao || semAnimacao) return;
    let quantos = 0;
    let intervalo: ReturnType<typeof setInterval> | undefined;
    const inicio = setTimeout(() => {
      intervalo = setInterval(() => {
        quantos += 1;
        setDigitados(quantos);
        if (quantos >= saudacao.length) clearInterval(intervalo);
      }, VELOCIDADE_DIGITACAO_MS);
    }, PAUSA_ANTES_DE_DIGITAR_MS);
    return () => {
      clearTimeout(inicio);
      clearInterval(intervalo);
    };
  }, [saudacao, semAnimacao]);

  useEffect(() => {
    if (!digitacaoCompleta) return;
    const volta = setTimeout(() => setLinhaVoltou(true), semAnimacao ? 0 : PAUSA_LINHA_VOLTAR_MS);
    return () => clearTimeout(volta);
  }, [digitacaoCompleta, semAnimacao]);

  // largura aplicada direto no DOM: durante a digitação o traço vai até onde a frase chegou
  useLayoutEffect(() => {
    const elementoLinha = linha.current;
    const elementoDigitado = trechoDigitado.current;
    if (!elementoLinha || !elementoDigitado) return;
    // sem letra nenhuma a largura é a de repouso: não vale pedir um layout para descobrir
    const largura = linhaVoltou || !elementoDigitado.textContent
      ? LINHA_REPOUSO_PX
      : Math.max(LINHA_REPOUSO_PX, elementoDigitado.offsetWidth);
    elementoLinha.style.width = `${largura}px`;
  }, [digitados, linhaVoltou, saudacao]);

  useLayoutEffect(() => {
    const elemento = titulo.current;
    // antes do sorteio o título está invisível e com outra frase: medir ali era trabalho jogado fora
    if (!elemento || saudacao === null) return;
    let vale = true;
    let largura = 0;
    const ajustar = () => {
      if (!vale) return;
      ajustarTitulo(elemento);
      largura = elemento.clientWidth;
    };
    // o teclado do celular também dispara resize, sem mudar a largura
    const aoRedimensionar = () => {
      if (elemento.clientWidth !== largura) ajustar();
    };

    ajustar();
    // a fonte do título pode chegar depois do primeiro paint e mudar a largura do texto
    if (document.fonts && document.fonts.status !== "loaded") void document.fonts.ready.then(ajustar);
    window.addEventListener("resize", aoRedimensionar);
    return () => {
      vale = false;
      window.removeEventListener("resize", aoRedimensionar);
    };
  }, [saudacao]);

  return (
    <>
      <h1
        ref={titulo}
        aria-label={textoCompleto}
        data-digitando={digitando ? "true" : "false"}
        className="login-titulo"
        // só aparece depois do sorteio, para não piscar a saudação padrão do HTML estático
        style={{ opacity: saudacao ? 1 : 0 }}
      >
        <span ref={trechoDigitado}>{textoDigitado}</span>
        {digitando && <span className="login-cursor" aria-hidden="true" />}
        {/* o resto invisível segura a largura final, então o ajuste de fonte mede a frase inteira */}
        <span aria-hidden="true" className="login-titulo-resto">
          {textoRestante}
        </span>
      </h1>
      <div
        ref={linha}
        data-testid="linha-saudacao"
        data-estado={linhaVoltou ? "repouso" : digitacaoCompleta ? "cheia" : "digitando"}
        className="login-saudacao-linha"
      />
    </>
  );
}
