"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useInView, useTransform } from "motion/react";
import { useProgressoDaRolagem } from "./progresso-da-rolagem";
import * as m from "motion/react-m";
import { LogoBarras } from "@/app/(app)/e/[empresa]/logo-barras";
import { useMovimentoReduzido } from "@/app/reveal";
import { cobrancaNoSite } from "@/lib/assinatura";
import { MascoteDoControle } from "./mascote-vivo/mascote-do-controle";
import { DicaDeArrastar, LARGURA_DO_CELULAR, usePasseioNoCelular } from "./rolagem-lateral";

/**
 * O vídeo do produto refeito em HTML: a Nova conciliação, a comparação com o painel da direita, onde o valor do banco
 * é aceito numa linha e outra leva a justificativa, e o mês que fecha em Fechamentos, como as telas de verdade do app,
 * nítidas em qualquer tamanho, com o cursor, a digitação e uma abertura. Só as telas, numa janela do Mac, sem o menu lateral e a barra de cima do app: o nome
 * da tela vai na barra da janela, como em "Na prática". As telas vêm de `./cenas`, gravadas do app por
 * `scripts/ajuda-videos/gravar.mjs --landing` (HTML estático, sem script), com o que o cursor procura marcado
 * em data-mockup.
 *
 * A janela espera o play na abertura: do mascote, que entra com o controle remoto, do botão, ou sozinha depois
 * de um tempo (PLAY_SOZINHO).
 * O roteiro (`rodar`) só anda enquanto a janela está na tela. Com movimento reduzido não anda: fica a
 * comparação com a linha aberta no painel.
 *
 * ponytail: as telas são cópias do app; se o desenho dele mudar, grave de novo (gravar.mjs --landing, com o ajuste que
 * está na issue #732: sem ele, voltam as cenas antigas).
 */

const LARGURA = 1280;
// a altura das telas gravadas (MOCKUP em gravar.mjs): a Nova conciliação cabe inteira
const ALTURA = 860;
// quanto a abertura espera o play antes de começar sozinha
const PLAY_SOZINHO = 12_000;

// quem rola é a cena: o painel da comparação gruda nela, e não na página do site, e sem a barra do topo do app por cima
const TELA_QUE_ROLA = {
  position: "absolute", inset: 0, overflow: "hidden", scrollBehavior: "smooth", "--app-topo-altura": "0px",
} as CSSProperties;
// Fechamentos encolhe para o painel do mês caber inteiro. Com scale, e não com o zoom do globals.css: a posição do cursor
// se mede, e navegadores de uns anos atrás medem de outro jeito dentro do zoom
const TELA_INTEIRA: CSSProperties = { zoom: 1, scale: "0.82", transformOrigin: "0 0", width: `${100 / 0.82}%` };

type Cenas = typeof import("./cenas");
type Cena =
  | "novaVazia"
  | "novaBanco"
  | "novaPronta"
  | "comparando"
  | "comparacao"
  | "comparacaoFoco"
  | "aceitando"
  | "valorAceito"
  | "tarifa"
  | "justificando"
  | "comparacaoJustificada"
  | "fechamentos"
  | "mesFechado";

// o nome da tela na barra da janela, no lugar do menu e da barra de cima do app
const TITULO: Record<Cena, string> = {
  novaVazia: "Nova conciliação",
  novaBanco: "Nova conciliação",
  novaPronta: "Nova conciliação",
  comparando: "Nova conciliação",
  comparacao: "Comparação direta",
  comparacaoFoco: "Comparação direta",
  aceitando: "Comparação direta",
  valorAceito: "Comparação direta",
  tarifa: "Comparação direta",
  justificando: "Comparação direta",
  comparacaoJustificada: "Comparação direta",
  fechamentos: "Fechamentos",
  mesFechado: "Fechamentos",
};

class Interrompido extends Error {}

function dorme(ms: number, sinal: AbortSignal) {
  return new Promise<void>((ok, nao) => {
    if (sinal.aborted) return nao(new Interrompido());
    const interromper = () => {
      window.clearTimeout(t);
      nao(new Interrompido());
    };
    const t = window.setTimeout(() => {
      // O mesmo sinal dura muitas voltas. Só a espera em curso precisa ouvir o cancelamento.
      sinal.removeEventListener("abort", interromper);
      ok();
    }, ms);
    sinal.addEventListener("abort", interromper, { once: true });
  });
}

function observarAba(avisar: () => void) {
  document.addEventListener("visibilitychange", avisar);
  return () => document.removeEventListener("visibilitychange", avisar);
}

export function MockupDemo({ descricao }: { descricao: string }) {
  const palco = useRef<HTMLElement>(null);
  const quadro = useRef<HTMLDivElement>(null);
  const app = useRef<HTMLDivElement>(null);
  const cenaRef = useRef<HTMLDivElement>(null);
  const reduzido = useMovimentoReduzido();
  const perto = useInView(palco, { margin: "600px 0px", once: true });
  const naTela = useInView(quadro, { amount: 0.4 });
  const abaVisivel = useSyncExternalStore(observarAba, () => !document.hidden, () => false);
  const animar = naTela && abaVisivel && !reduzido;

  const [cenas, setCenas] = useState<Cenas | null>(null);
  const [escala, setEscala] = useState<number | null>(null);
  const escalaRef = useRef(1);

  const [cena, setCena] = useState<Cena>("comparacaoFoco");
  const [tocando, setTocando] = useState(false);
  const darPlay = useCallback(() => setTocando(true), []);
  // a pessoa clicou no play antes do mascote
  const [adiantou, setAdiantou] = useState(false);
  const primeiraVez = useRef(true);
  const [intro, setIntro] = useState(false);
  const [fim, setFim] = useState(false);
  const [cursor, setCursor] = useState<{ x: number; y: number; visivel: boolean; clique: number }>({ x: 640, y: 420, visivel: false, clique: 0 });
  const cenaVisivel = reduzido ? "comparacaoFoco" : cena;

  // as cenas pesam ~260 KB (~14 KB comprimidas): só baixam quando a janela chega perto da tela
  useEffect(() => {
    if (perto && abaVisivel && !cenas) void import("./cenas").then(setCenas);
  }, [perto, abaVisivel, cenas]);

  // no celular a janela fica com 220% da largura e rola para o lado, como a do hero (#496): encolhida inteira
  // nos ~350px da tela, os textos não se liam
  usePasseioNoCelular(palco, ".mockup-demo", { reduzido, largura: LARGURA_DO_CELULAR, espera: 900, espiada: 80 });

  // a janela de 1280 px encolhe inteira para caber (transform, e não zoom: a posição do cursor se mede)
  useLayoutEffect(() => {
    const elemento = quadro.current;
    if (!elemento || typeof ResizeObserver === "undefined") return;
    const medir = (largura: number) => {
      if (largura <= 0) return;
      escalaRef.current = largura / LARGURA;
      setEscala(largura / LARGURA);
    };
    // a primeira medida também vem do observador, com o layout pronto: até lá a tela fica escondida (data-medida)
    const observador = new ResizeObserver(([entrada]) => medir(entrada.contentRect.width));
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  const rodar = useCallback(async (c: Cenas, sinal: AbortSignal) => {
    const posicao = (alvo: HTMLElement | null, dx = 0.35) => {
      const o = app.current?.getBoundingClientRect();
      if (!alvo || !o) return null;
      const r = alvo.getBoundingClientRect();
      const s = escalaRef.current;
      return { x: (r.left - o.left + r.width * dx) / s, y: (r.top - o.top + r.height / 2) / s };
    };
    // o que o cursor procura vem marcado na gravação (data-mockup)
    const alvo = (nome: string) => cenaRef.current?.querySelector<HTMLElement>(`[data-mockup="${nome}"]`) ?? null;
    const mover = async (nome: string) => {
      const p = posicao(alvo(nome));
      if (p) setCursor((a) => ({ ...a, ...p, visivel: true }));
      await dorme(1000, sinal);
    };
    const clicar = async () => {
      setCursor((a) => ({ ...a, clique: a.clique + 1 }));
      await dorme(380, sinal);
    };
    // a tabela começa abaixo da dobra da janela: a tela rola até a linha, e o painel fica preso ao lado, como no app
    const rolarAte = async (nome: string) => {
      const tela = cenaRef.current;
      const linha = alvo(nome);
      if (!tela || !linha) return;
      const topo = (linha.getBoundingClientRect().top - tela.getBoundingClientRect().top) / escalaRef.current;
      tela.scrollTop += topo - ALTURA / 2;
      await dorme(900, sinal);
    };
    const esconder = () => setCursor((a) => ({ ...a, visivel: false }));

    try {
      for (;;) {
        // abertura
        esconder();
        setCena("novaVazia");
        setFim(false);
        setIntro(true);
        // na primeira volta a abertura já foi lida, à espera do play
        await dorme(primeiraVez.current ? 900 : 3600, sinal);
        primeiraVez.current = false;
        setIntro(false);
        await dorme(900, sinal);

        // Nova conciliação: os dois extratos e "Conciliar extratos"
        await mover("banco");
        await clicar();
        setCena("novaBanco");
        await dorme(1100, sinal);
        await mover("sistema");
        await clicar();
        setCena("novaPronta");
        await dorme(1300, sinal);
        await mover("conciliar");
        await clicar();
        setCena("comparando");
        esconder();
        await dorme(2800, sinal);

        // a comparação: o clique numa linha que diverge leva o detalhe e o motivo ao painel da direita
        setCena("comparacao");
        await dorme(1600, sinal);
        await rolarAte("linha");
        await mover("linha");
        await clicar();
        setCena("comparacaoFoco");
        await dorme(3200, sinal);

        // aceitar o valor do banco no próprio painel: as duas pontas do lançamento saem da pendência
        await mover("aceitar");
        await clicar();
        setCena("aceitando");
        await dorme(1800, sinal);
        await mover("confirmar");
        await clicar();
        setCena("valorAceito");
        await dorme(1800, sinal);

        // a tarifa só existe no banco: essa leva uma justificativa
        await rolarAte("linha");
        await mover("linha");
        await clicar();
        setCena("tarifa");
        await dorme(1600, sinal);
        await mover("justificar");
        await clicar();
        setCena("justificando");
        await dorme(700, sinal);
        // A gravação é HTML estático. Digitar direto no campo evita renderizar a janela a cada letra.
        const campo = cenaRef.current?.querySelector("textarea");
        const contador = alvo("contador");
        for (let i = 1; i <= c.TEXTO_DA_JUSTIFICATIVA.length; i++) {
          if (campo) campo.value = c.TEXTO_DA_JUSTIFICATIVA.slice(0, i);
          if (contador) contador.textContent = `${i} de 1.000 caracteres`;
          await dorme(38, sinal);
        }
        await dorme(700, sinal);
        await mover("enviar");
        await clicar();
        setCena("comparacaoJustificada");
        await dorme(2200, sinal);

        // o mês em Fechamentos: com tudo decidido, fecha num clique
        setCena("fechamentos");
        await dorme(1800, sinal);
        await mover("fechar");
        await clicar();
        esconder();
        setCena("mesFechado");
        await dorme(4000, sinal);

        // o encerramento: rápido, simples e prático
        setFim(true);
        await dorme(6200, sinal);
        setFim(false);
        await dorme(900, sinal);
      }
    } catch (erro) {
      if (!(erro instanceof Interrompido)) throw erro;
    }
  }, []);

  useEffect(() => {
    if (!animar || tocando) return;
    const sozinho = window.setTimeout(darPlay, PLAY_SOZINHO);
    return () => window.clearTimeout(sozinho);
  }, [animar, tocando, darPlay]);

  useEffect(() => {
    if (!cenas || !animar || !escala || !tocando) return;
    const controle = new AbortController();
    // fora do corpo do efeito: o roteiro escreve estado a cada passo
    const partida = window.setTimeout(() => void rodar(cenas, controle.signal), 0);
    return () => {
      window.clearTimeout(partida);
      controle.abort();
    };
  }, [cenas, animar, escala, tocando, rodar]);

  // a janela endireita conforme entra na tela, como a do vídeo
  const scrollYProgress = useProgressoDaRolagem(palco, "start end", "start 0.3");
  const inclinada = useTransform(scrollYProgress, (v) =>
    v >= 1 ? "none" : `perspective(1600px) translateY(${70 * (1 - v)}px) rotateX(${20 * (1 - v)}deg) scale(${0.86 + 0.14 * v})`,
  );

  // a justificativa aparece letra a letra no campo que a gravação marcou: só o valor muda. Trocar o HTML a cada letra
  // refaria a tela, e a entrada do painel (comp-foco-entra) recomeçaria a cada uma, deixando-o apagado
  const html = cenaVisivel === "justificando" ? cenas?.justificando.replace("{{TEXTO}}", "") : cenas?.[cenaVisivel];

  return (
    <>
    <figure id="telas" className="vitrine video-demo mockup-demo" ref={palco} data-medida={escala ? "" : undefined}>
      <m.div data-reveal style={reduzido ? undefined : { transform: inclinada }}>
        <div className="vitrine-janela">
          <div className="vitrine-barra" aria-hidden="true">
            <span />
            <span />
            <span />
            <p className="janela-titulo">{TITULO[cenaVisivel]}</p>
          </div>
          <div className="mockup-quadro" ref={quadro} role="img" aria-label={descricao}>
            <div
              className="vitrine-app mockup-app"
              ref={app}
              inert
              style={{ transform: `scale(${escala ?? 1})`, height: ALTURA }}
            >
              <div className="vitrine-principal mockup-principal">
                <div className="mockup-visor">
                  {html && (
                    // a chave é a tela, não a cena: trocar de tela entra com o fade; dentro da mesma tela só muda o
                    // que mudou (o painel, a linha), como no app
                    <div
                      key={TITULO[cenaVisivel]}
                      data-cena={cenaVisivel}
                      ref={cenaRef}
                      className="mockup-cena"
                      style={TITULO[cenaVisivel] === "Fechamentos" ? TELA_INTEIRA : TELA_QUE_ROLA}
                      dangerouslySetInnerHTML={{ __html: html }}
                    />
                  )}
                </div>
              </div>

              <svg
                className="mockup-cursor"
                data-visivel={cursor.visivel && !reduzido ? "" : undefined}
                style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}
                width="22"
                height="26"
                viewBox="0 0 22 26"
                aria-hidden="true"
              >
                <path d="M2 2 2 21l5.2-4.6 3.6 7.6 3.4-1.6-3.6-7.4H18z" fill="#fff" stroke="#201f1d" strokeWidth="1.6" strokeLinejoin="round" />
                <circle key={cursor.clique} className="mockup-clique" cx="2" cy="2" r="14" />
              </svg>
            </div>

            <div className="mockup-intro" data-aberta={intro || !cenas || !tocando ? "" : undefined} aria-hidden="true">
              <LogoBarras className="mockup-intro-logo" />
              <p className="titulo-misto mockup-intro-titulo">
                Do extrato ao <em>fechamento do mês.</em>
              </p>
              <p className="mockup-intro-sub">Um mês conciliado, passo a passo</p>
            </div>

            <div className="mockup-intro mockup-fim" data-aberta={fim && !reduzido ? "" : undefined} aria-hidden="true">
              <LogoBarras className="mockup-intro-logo" />
              <p className="titulo-misto mockup-intro-titulo">
                Rápido, simples e <em>prático.</em>
              </p>
              <ol className="mockup-fim-passos">
                {["Envie os dois extratos", "Aceite ou justifique", "Feche o mês"].map((passo, i) => (
                  <li key={passo} style={{ "--i": i } as CSSProperties}>
                    <span>{i + 1}</span>
                    {passo}
                  </li>
                ))}
              </ol>
              <p className="mockup-intro-sub">Em minutos, o Ledgr confere linha por linha{cobrancaNoSite() && " · 14 dias grátis, sem cartão"}</p>
            </div>
          </div>
          {!reduzido && (
            <button type="button" className="mockup-play" aria-label="Começar a animação" disabled={tocando} onClick={() => (setAdiantou(true), darPlay())}>
              <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                <path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
      </m.div>
      <figcaption className="video-demo-legenda">As telas do Ledgr, com dados de teste · animação de cerca de 1 minuto</figcaption>
    </figure>
    <MascoteDoControle tocando={tocando} adiantou={adiantou} aoTocar={darPlay} />
    {/* só no celular (CSS), onde a janela rola para o lado */}
    <DicaDeArrastar />
    </>
  );
}
