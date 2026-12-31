"use client";

// Os efeitos das telas do app, sem a biblioteca de animação: ela ia a toda tela só porque morava no mesmo arquivo
// (reveal.tsx, do site). `app/pacotes.guarda.test.ts` não a deixa voltar.
import { useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import { chegarNaRolagem } from "@/lib/chegada-na-rolagem";
import { useMovimentoReduzido } from "./movimento-reduzido";

/** Um bloco do app: à vista, chega no lugar com a troca de tela; abaixo da dobra, entra quando a rolagem chega nele. */
export function Reveal({
  children,
  style,
  className,
  tutorial,
}: {
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
  /** O `data-tutorial` do bloco, para o tutorial do mascote destacar. */
  tutorial?: string;
}) {
  return (
    <div ref={chegarNaRolagem} data-tutorial={tutorial} className={className} style={style}>
      {children}
    </div>
  );
}

const INK_STROKE_MIN_DISTANCE = 16;

// teto de traços ao mesmo tempo, caso o animationend não chegue (bloco escondido não anima)
const INK_MAX_DROPS = 12;

export function InkHover({
  children,
  style,
  className,
  tone = "dark",
  clip = true,
  as: Tag = "div",
  "aria-labelledby": rotuladoPor,
}: {
  children: ReactNode;
  style?: CSSProperties;
  className?: string;
  tone?: "dark" | "light";
  clip?: boolean;
  /** `section` para o bloco que é uma região da tela, com o título em `aria-labelledby` */
  as?: "div" | "section";
  "aria-labelledby"?: string;
}) {
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const reducedMotion = useMovimentoReduzido();

  return (
    <Tag
      className={className}
      aria-labelledby={rotuladoPor}
      style={{ position: "relative", overflow: clip ? "hidden" : "visible", ...style }}
      onMouseMove={(e) => {
        const bloco = e.currentTarget;
        const r = bloco.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;

        const last = lastPoint.current;
        lastPoint.current = { x, y };
        if (!last || reducedMotion) return;
        const dx = x - last.x;
        const dy = y - last.y;
        const length = Math.hypot(dx, dy);
        if (length < INK_STROKE_MIN_DISTANCE) return;

        // o traço vai direto para o DOM, fora do React: mexer o mouse não re-renderiza o bloco inteiro
        const anteriores = bloco.querySelectorAll(":scope > [data-ink-drop]");
        if (anteriores.length >= INK_MAX_DROPS) anteriores[0].remove();
        const drop = document.createElement("span");
        drop.dataset.inkDrop = "";
        drop.className = tone === "light" ? "ink-drop ink-drop-light" : "ink-drop";
        drop.style.left = `${(x + last.x) / 2}px`;
        drop.style.top = `${(y + last.y) / 2}px`;
        drop.style.width = `${length}px`;
        drop.style.transform = `translate(-50%, -50%) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI}deg)`;
        drop.addEventListener("animationend", () => drop.remove(), { once: true });
        bloco.append(drop);
      }}
      onMouseLeave={() => {
        lastPoint.current = null;
      }}
    >
      {children}
    </Tag>
  );
}
