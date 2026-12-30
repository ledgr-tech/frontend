"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A caixa que rola uma tabela do relatório para o lado, no celular. Com o que rolar, ela recebe o foco do teclado (as
 * setas rolam) e diz ao leitor de tela o que é; cabendo tudo, não é uma parada a mais do Tab.
 */
export function RolagemDaTabela({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [rola, setRola] = useState(false);
  useEffect(() => {
    const elemento = caixa.current;
    if (!elemento || typeof ResizeObserver === "undefined") return;
    // 1px de folga: com zoom, as larguras arredondam para lados diferentes
    const observador = new ResizeObserver(() => setRola(elemento.scrollWidth > elemento.clientWidth + 1));
    observador.observe(elemento);
    // a tabela também: a fonte que chega depois muda a largura dela, e não a da caixa
    if (elemento.firstElementChild) observador.observe(elemento.firstElementChild);
    return () => observador.disconnect();
  }, []);

  return (
    <div ref={caixa} className="rel-rolagem" {...(rola && { tabIndex: 0, role: "region", "aria-label": rotulo })}>
      {children}
    </div>
  );
}
