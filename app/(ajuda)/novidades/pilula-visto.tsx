"use client";

import { useRef } from "react";

/** "2026-12-02" → "02/12" */
const diaEMes = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;

/**
 * A pílula fixa no rodapé, de vidro como o menu: quantas novidades a pessoa ainda não viu e "Marcar como visto".
 * Só aparece depois que o navegador disse o que ela já viu (`novas` null antes disso).
 */
export function PilulaVisto({ novas, vistaEm, onMarcar }: { novas: number | null; vistaEm: string | null; onMarcar: () => void }) {
  const situacao = useRef<HTMLSpanElement>(null);
  if (novas === null) return null;
  const texto =
    novas === 0
      ? "Tudo em dia"
      : `${novas} ${novas === 1 ? "novidade" : "novidades"} ${vistaEm ? `desde ${diaEMes(vistaEm)}` : "para você"}`;
  return (
    <div className="nov-visto">
      <div className="nov-visto-pilula">
        {/* o botão some depois do clique: o foco do teclado fica no texto, em vez de cair no começo da página */}
        <span role="status" tabIndex={-1} ref={situacao}>
          {texto}
        </span>
        {novas > 0 && (
          <button
            type="button"
            onClick={() => {
              onMarcar();
              situacao.current?.focus();
            }}
          >
            Marcar como visto
          </button>
        )}
      </div>
    </div>
  );
}
