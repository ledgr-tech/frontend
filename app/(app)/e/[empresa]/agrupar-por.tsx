"use client";

import { useEffect, useState } from "react";
import { agrupamentoSalvo, salvarAgrupamento, type Agrupamento } from "./extratos/agrupamento";

const ROTULO: Record<Agrupamento, string> = { mes: "Mês", ano: "Ano", nenhum: "Nenhum" };

/**
 * A escolha de agrupamento de uma tela, lembrada no navegador. Começa no padrão até ler a escolha salva: ela só
 * existe no navegador, e lida já no primeiro render o HTML do servidor divergiria.
 */
export function useAgrupamento(tela: string, opcoes: readonly Agrupamento[], padrao: Agrupamento) {
  const [agrupamento, setAgrupamento] = useState<Agrupamento>(padrao);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAgrupamento(agrupamentoSalvo(tela, opcoes, padrao));
    // as opções e o padrão são constantes de cada tela
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tela]);
  const escolher = (proximo: Agrupamento) => {
    salvarAgrupamento(proximo, tela);
    setAgrupamento(proximo);
  };
  return [agrupamento, escolher] as const;
}

/** "Agrupar por" e o controle segmentado, à direita da faixa de filtros (Extratos, Conciliações, Fechamentos). */
export function AgruparPor({
  id,
  opcoes,
  valor,
  onEscolher,
}: {
  /** Prefixo do id do rótulo; único na tela. */
  id: string;
  opcoes: readonly Agrupamento[];
  valor: Agrupamento;
  onEscolher: (agrupamento: Agrupamento) => void;
}) {
  return (
    <div className="extratos-agrupar">
      <span id={`${id}-agrupar-rotulo`} className="extratos-agrupar-rotulo">
        Agrupar por
      </span>
      <div className="pills segmentado" role="group" aria-labelledby={`${id}-agrupar-rotulo`}>
        {opcoes.map((opcao) => (
          <button key={opcao} type="button" className="pill" aria-pressed={valor === opcao} onClick={() => onEscolher(opcao)}>
            {ROTULO[opcao]}
          </button>
        ))}
      </div>
    </div>
  );
}
