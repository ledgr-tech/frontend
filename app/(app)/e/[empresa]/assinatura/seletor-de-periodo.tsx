"use client";

import { useState } from "react";
import { PERIODOS, type Periodo } from "@/lib/assinatura";

const NOMES: Record<Periodo, string> = { mensal: "Mensal", trimestral: "Trimestral", semestral: "Semestral", anual: "Anual" };
const DESTAQUE: Periodo[] = ["mensal", "anual"];

/**
 * Só os períodos que vieram em GET /assinatura/precos (`disponiveis`): Mensal e Anual em destaque, e "Ver
 * outros períodos" acrescenta os demais. Quem chama esconde o seletor quando só há um período.
 */
export function SeletorDePeriodo({
  periodo,
  disponiveis,
  onMudar,
}: {
  periodo: Periodo;
  disponiveis: Periodo[];
  onMudar: (periodo: Periodo) => void;
}) {
  const [abrir, setAbertos] = useState(false);
  const todos = PERIODOS.filter((p) => disponiveis.includes(p));
  const destaque = todos.filter((p) => DESTAQUE.includes(p));
  // sem nenhum dos dois em destaque, ou com o escolhido fora deles, já abre tudo
  const abertos = abrir || destaque.length === 0 || !destaque.includes(periodo);
  const opcoes = abertos ? todos : destaque;
  return (
    <div className="ass-periodos">
      <div className="pills segmentado" role="group" aria-label="Período da cobrança">
        {opcoes.map((opcao) => (
          <button key={opcao} type="button" className="pill" aria-pressed={opcao === periodo} onClick={() => onMudar(opcao)}>
            {NOMES[opcao]}
          </button>
        ))}
      </div>
      {!abertos && todos.length > destaque.length && (
        <button type="button" className="btn btn-ghost" onClick={() => setAbertos(true)}>
          Ver outros períodos
        </button>
      )}
    </div>
  );
}
