"use client";

import { useLayoutEffect, useRef } from "react";
import { EDICOES, ORIGENS, filtrarPorOrigem, type Origem } from "@/lib/novidades";

const TODAS = EDICOES.flatMap((edicao) => edicao.novidades);
const OPCOES: { id: Origem | "tudo"; rotulo: string; quantas: number }[] = [
  { id: "tudo", rotulo: "Tudo", quantas: TODAS.length },
  ...(Object.keys(ORIGENS) as Origem[]).map((origem) => ({
    id: origem,
    rotulo: ORIGENS[origem].filtro,
    quantas: filtrarPorOrigem(TODAS, origem).length,
  })),
];

/** Os filtros por origem: o indicador escuro desliza até o escolhido (a transição é do CSS). */
export function Filtros({ valor, onEscolher }: { valor: Origem | "tudo"; onEscolher: (origem: Origem | "tudo") => void }) {
  const grupo = useRef<HTMLDivElement>(null);
  const indicador = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const botao = grupo.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!botao || !indicador.current) return;
    indicador.current.style.left = `${botao.offsetLeft}px`;
    indicador.current.style.width = `${botao.offsetWidth}px`;
  }, [valor]);

  return (
    <div className="nov-filtros" role="group" aria-label="Filtrar por origem" ref={grupo}>
      <span className="nov-indicador" aria-hidden="true" ref={indicador} />
      {OPCOES.map((opcao) => (
        <button
          key={opcao.id}
          type="button"
          className="nov-filtro"
          aria-pressed={valor === opcao.id}
          onClick={() => onEscolher(opcao.id)}
        >
          {opcao.rotulo} <span className="nov-filtro-qtd">{opcao.quantas}</span>
        </button>
      ))}
    </div>
  );
}
