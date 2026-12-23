"use client";

import * as React from "react";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { CURVA_DE_SAIDA } from "@/lib/troca-suave";

// por tipo de navegação: { [tipo]: classe, default: classe }
type Animacao = string | Record<string, string>;
type PropsViewTransition = {
  enter?: Animacao;
  exit?: Animacao;
  default?: string;
  children: ReactNode;
};

/**
 * O tipo da navegação que troca de sistema: do app para a Central e as Novidades (grupo `(ajuda)`, outro
 * layout, sem o menu e a barra do app) e de volta. Vai no `transitionTypes` do `Link` e do `router.push`; quem
 * anima é o CSS (`:active-view-transition-type(sistema)` em globals.css), porque o React não dispara entrada e
 * saída de `ViewTransition` nessa troca de layouts (medido em 22/12).
 */
export const TROCA_DE_SISTEMA = "sistema";

// o ViewTransition vem na versão canary do React que o App Router usa; no React estável (testes) ele não
// existe, então a tela só aparece, sem animação — o mesmo que acontece em navegadores sem View Transitions
const ViewTransition = (React as unknown as { ViewTransition?: ComponentType<PropsViewTransition> }).ViewTransition;

// no voltar e no avançar do navegador o React pinta a tela na hora, para devolver a rolagem, e pula a transição
let voltouEm = -Infinity;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (voltouEm = performance.now()));

/** Nesse caso a tela que chega só esmaece para dentro: sem subir, porque ela volta à rolagem em que estava. */
function useChegadaPeloVoltar() {
  React.useLayoutEffect(() => {
    if (performance.now() - voltouEm > 1000) return;
    voltouEm = -Infinity;
    document.querySelector("main")?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: CURVA_DE_SAIDA });
  }, []);
}

/** Anima a troca de telas: a que sai some rápido e a que entra sobe com fade (classe `tela` em globals.css). */
export function TransicaoDeTela({ children }: { children: ReactNode }) {
  useChegadaPeloVoltar();
  if (!ViewTransition) return <>{children}</>;
  return (
    // na troca de sistema quem anima é a página inteira (globals.css); a tela dentro dela fica parada
    <ViewTransition enter={{ [TROCA_DE_SISTEMA]: "none", default: "tela" }} exit={{ [TROCA_DE_SISTEMA]: "none", default: "tela" }} default="none">
      {children}
    </ViewTransition>
  );
}

/**
 * A caixa de uma tela, no esqueleto e no conteúdo carregado: quando um dá lugar ao outro, o esqueleto esmaece e o
 * conteúdo sobe com fade (classe `conteudo` em globals.css), em vez de trocar de um quadro para o outro. Na chegada
 * direta, sem esqueleto, quem anima é a `TransicaoDeTela` em volta: o React só dispara a mais externa.
 */
export function TelaCarregada({ children, ...props }: ComponentProps<"div">) {
  const caixa = <div {...props}>{children}</div>;
  if (!ViewTransition) return caixa;
  return (
    <ViewTransition enter="conteudo" exit="conteudo" default="none">
      {caixa}
    </ViewTransition>
  );
}

/**
 * Transição do navegador entre páginas inteiras (`@view-transition`), para os links que não podem ser
 * navegação do Next. As duas pontas precisam pedir: renderize na página de onde sai e na que chega.
 */
export function TransicaoEntrePaginas() {
  return <style>{"@view-transition { navigation: auto; }"}</style>;
}
