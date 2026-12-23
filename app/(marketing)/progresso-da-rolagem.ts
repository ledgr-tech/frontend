"use client";

import { scroll, useMotionValue, type UseScrollOptions } from "motion/react";
import { useEffect, type RefObject } from "react";

type Limite = NonNullable<UseScrollOptions["offset"]>[number];

// O useScroll com aceleração nativa guarda o alvo no cache de ViewTimeline do Motion
// mesmo depois da navegação. A API de callback usa o mesmo cálculo de progresso e
// devolve a função que desliga o observador sem criar essa referência permanente.
export function useProgressoDaRolagem(alvo: RefObject<HTMLElement | null>, inicio: Limite, fim: Limite) {
  const progresso = useMotionValue(0);
  useEffect(() => {
    const target = alvo.current;
    if (!target) return;
    const acompanhar = () => scroll((valor) => progresso.set(valor), { target, offset: [inicio, fim] });
    if (typeof IntersectionObserver === "undefined") return acompanhar();

    // Medir um elemento distante abre à força o layout adiado por content-visibility.
    let parar: (() => void) | undefined;
    const observer = new IntersectionObserver(
      ([entrada]) => {
        if (!entrada.isIntersecting || parar) return;
        observer.disconnect();
        parar = acompanhar();
      },
      { rootMargin: "500px 0px" },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
      parar?.();
    };
  }, [alvo, inicio, fim, progresso]);
  return progresso;
}
