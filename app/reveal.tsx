"use client";

// o `m` vem de "motion/react-m": o módulo "motion/react" monta o `m` e o `motion` juntos, e quem importa um
// leva o outro com arrastar e animação de layout (~70 KB a mais no pacote), o que anula o LazyMotion
import { LazyMotion, MotionConfig, domAnimation, useMotionValue, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { createContext, useContext } from "react";
import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { PONTOS_DA_CURVA } from "@/lib/troca-suave";
import { Reveal as RevealDoApp } from "./efeitos-do-app";
import { useMovimentoReduzido } from "./movimento-reduzido";

export { useMovimentoReduzido };

// na Central, como no app, a troca de tela já anima a chegada; os blocos entrando em cascata por cima dela faziam o
// conteúdo levar quase um segundo para assentar (revisão de animações de 29/10)
const RevelarContexto = createContext(true);

// ponytail: domAnimation (animação + gestos, ~15kb) em vez de domMax.
// Trocar só se a landing precisar de drag ou layout animation.
/**
 * O site e a Central. As telas do app não o usam: ele traz a biblioteca de animação, e o `Reveal` delas é o de
 * `efeitos-do-app.tsx`, que `revelar={false}` (a Central) também usa.
 */
export function MotionRoot({ children, revelar = true }: { children: ReactNode; revelar?: boolean }) {
  return (
    <RevelarContexto.Provider value={revelar}>
      <LazyMotion features={domAnimation} strict>
        <MotionConfig reducedMotion="user">
          {/* sem JS o initial={{opacity:0}} do SSR deixaria a página em branco, o fio das trilhas
              de "Por dentro" e de Preços ficaria recortado, e a tela da vitrine, invisível */}
          <noscript>
            <style>{`[data-reveal]{opacity:1!important;transform:none!important}.por-dentro-fio,.preco-fio{clip-path:none!important}.vitrine-app{visibility:visible!important;display:grid!important}.vitrine-janela::after{display:none!important}`}</style>
          </noscript>
          {children}
        </MotionConfig>
      </LazyMotion>
    </RevelarContexto.Provider>
  );
}

/**
 * Entrada de um bloco na primeira vez que ele aparece na tela, subindo 16px com fade, como
 * Linear e Stripe. Uma vez só: quem volta rolando para reler encontra o conteúdo parado.
 * Sem escala: em blocos grandes ela deixa o texto borrado enquanto anima.
 * `viewport` muda o ponto em que o bloco conta como visível: a trilha de "Por dentro" revela
 * cada etapa na altura em que a ponta do fio desenha.
 *
 * O bloco conta como visível quando a borda de cima passa 60px da base da janela (`amount: 0`),
 * e não quando uma fração da altura dele aparece: uma lista que cresce com os dados (a galeria de
 * extratos com dezenas de arquivos passa de 14 mil px) nunca fica 15% à vista de uma vez, e com
 * `amount: 0.15` ela ficava em opacidade 0 para sempre, com a tela em branco.
 */
export function Reveal({
  delay = 0,
  viewport,
  ...bloco
}: ComponentProps<typeof RevealDoApp> & {
  delay?: number;
  viewport?: { amount?: number; margin?: string };
}) {
  const revelar = useContext(RevelarContexto);
  if (!revelar) return <RevealDoApp {...bloco} />;
  const { children, className, style, tutorial } = bloco;
  return (
    <m.div
      data-reveal
      data-tutorial={tutorial}
      className={className}
      style={style}
      // o transform inteiro, e não o atalho `y`: assim o navegador anima na GPU, sem disputar o processador
      initial={{ opacity: 0, transform: "translateY(16px)" }}
      whileInView={{ opacity: 1, transform: "translateY(0px)" }}
      viewport={{ once: true, amount: 0, margin: "0px 0px -60px 0px", ...viewport }}
      transition={{ duration: 0.45, delay, ease: PONTOS_DA_CURVA }}
    >
      {children}
    </m.div>
  );
}

/**
 * O numeral (I, II, III, IV) das trilhas de "Por dentro" e de Preços: cai de cima girando e crescendo,
 * passa um pouco do ponto e assenta (como o back.out do GSAP), um instante depois do bloco, na altura
 * em que a etapa se revela. Só esses dois usam.
 */
export function NumeralQueDesce({ children, className }: { children: ReactNode; className: string }) {
  const revelar = useContext(RevelarContexto);
  if (!revelar) {
    return (
      <span className={className} aria-hidden="true">
        {children}
      </span>
    );
  }
  // a classe leva o tapume com o fundo da faixa, que esconde o fio: ele fica parado no lugar e só a letra
  // cai e gira por cima; com o fundo no elemento animado, ele aparecia como uma caixa girando junto
  return (
    <span className={className} aria-hidden="true">
      <m.span
        style={{ display: "block" }}
        initial={{ opacity: 0, transform: "translateY(-90px) rotate(-12deg) scale(0.6)" }}
        whileInView={{ opacity: 1, transform: "translateY(0px) rotate(0deg) scale(1)" }}
        viewport={{ once: true, amount: 0, margin: "0px 0px -40% 0px" }}
        // back.out(1.7) do GSAP: passa um pouco do ponto e assenta. O fade termina antes do pouso
        transition={{
          duration: 0.9,
          delay: 0.12,
          ease: [0.34, 1.56, 0.64, 1],
          opacity: { duration: 0.35, delay: 0.12, ease: "easeOut" },
        }}
      >
        {children}
      </m.span>
    </span>
  );
}

export function SpotlightHover({
  children,
  style,
  className,
}: {
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
}) {
  const mouseX = useMotionValue(-9999);
  const mouseY = useMotionValue(-9999);
  const reducedMotion = useMovimentoReduzido();
  const spotlight = useTransform(
    [mouseX, mouseY],
    ([x, y]) =>
      `radial-gradient(180px circle at ${x}px ${y}px, color-mix(in srgb, var(--color-accent-300) 22%, transparent), transparent 80%)`,
  );

  return (
    <m.div
      className={className}
      style={{ position: "relative", overflow: "hidden", ...style, background: spotlight }}
      onMouseMove={(e) => {
        if (reducedMotion) return;
        const r = e.currentTarget.getBoundingClientRect();
        mouseX.set(e.clientX - r.left);
        mouseY.set(e.clientY - r.top);
      }}
      onMouseLeave={() => {
        mouseX.set(-9999);
        mouseY.set(-9999);
      }}
    >
      {children}
    </m.div>
  );
}
