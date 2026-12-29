"use client";

import { useEffect, useState } from "react";
import type { Edicao } from "@/lib/novidades";
import { ancoraDaEdicao } from "./edicao";

const DIA_E_MES = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });

/** Datas das edições agrupadas por ano. No celular, uma fileira no topo. */
export function LinhaDoTempo({ edicoes }: { edicoes: Edicao[] }) {
  const [atual, setAtual] = useState(edicoes[0]?.id);

  // Marca a edição que está no alto da janela.
  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return;
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (entrada.isIntersecting) setAtual(entrada.target.id.replace(/^edicao-/, ""));
        }
      },
      { rootMargin: "0px 0px -70% 0px" },
    );
    for (const edicao of edicoes) {
      const secao = document.getElementById(ancoraDaEdicao(edicao.id));
      if (secao) observador.observe(secao);
    }
    return () => observador.disconnect();
  }, [edicoes]);

  const anos = [...new Set(edicoes.map((edicao) => edicao.data.slice(0, 4)))];
  return (
    <nav className="nov-linha" aria-label="Edições">
      {anos.map((ano) => (
        <div key={ano} className="nov-linha-ano">
          <span className="nov-linha-rotulo">{ano}</span>
          <ol className="nov-linha-lista">
            {edicoes
              .filter((edicao) => edicao.data.startsWith(ano))
              .map((edicao) => (
                <li key={edicao.id}>
                  <a
                    className="nov-mes"
                    href={`#${ancoraDaEdicao(edicao.id)}`}
                    aria-current={atual === edicao.id ? "true" : undefined}
                    onClick={() => setAtual(edicao.id)}
                  >
                    {DIA_E_MES.format(new Date(`${edicao.data}T00:00:00Z`))}
                  </a>
                </li>
              ))}
          </ol>
        </div>
      ))}
    </nav>
  );
}
