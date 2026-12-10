"use client";

import { useEffect, useState } from "react";
import type { Edicao } from "@/lib/novidades";
import { ancoraDaEdicao } from "./edicao";

const nomeDoMes = (data: string) => {
  const mes = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(new Date(`${data}T00:00:00Z`));
  return mes.charAt(0).toUpperCase() + mes.slice(1);
};

/** A linha do tempo: os anos e os meses das edições, com o mês à vista marcado. No celular, uma fileira no topo. */
export function LinhaDoTempo({ edicoes }: { edicoes: Edicao[] }) {
  const [atual, setAtual] = useState(edicoes[0]?.id);

  // o mês à vista é o da edição que está no alto da janela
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
                    {nomeDoMes(edicao.data)}
                  </a>
                </li>
              ))}
          </ol>
        </div>
      ))}
    </nav>
  );
}
