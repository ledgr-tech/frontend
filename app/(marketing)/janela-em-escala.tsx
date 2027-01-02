"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * A janela das réplicas da landing: encolhe a tela de dentro (`.vitrine-app`, desenhada em `base` px) para a
 * largura que tiver. Fora do foco, do clique e do leitor de tela. Os filhos vêm prontos do servidor.
 */
export function JanelaEmEscala({ base, children }: { base: number; children: ReactNode }) {
  const janela = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const elemento = janela.current;
    const app = elemento?.querySelector<HTMLElement>(".vitrine-app");
    if (!elemento || !app || typeof ResizeObserver === "undefined") return;
    // A primeira notificação já traz a largura: não forçar layout na hidratação.
    let anterior = 0;
    const observador = new ResizeObserver(([entrada]) => {
      const largura = entrada.contentRect.width;
      if (largura <= 0 || largura === anterior) return;
      anterior = largura;
      app.style.zoom = String(largura / base);
      elemento.parentElement?.setAttribute("data-medida", "");
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, [base]);

  return (
    <div className="vitrine-janela" ref={janela} inert>
      {children}
    </div>
  );
}
