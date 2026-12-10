/** "2026-12-02" → "02/12" */
const diaEMes = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;

/**
 * A pílula fixa no rodapé, de vidro como o menu: quantas novidades a pessoa ainda não viu e "Marcar como visto".
 * Só aparece depois que o navegador disse o que ela já viu (`novas` null antes disso).
 */
export function PilulaVisto({ novas, vistaEm, onMarcar }: { novas: number | null; vistaEm: string | null; onMarcar: () => void }) {
  if (novas === null) return null;
  const texto =
    novas === 0
      ? "Tudo em dia"
      : `${novas} ${novas === 1 ? "novidade" : "novidades"} ${vistaEm ? `desde ${diaEMes(vistaEm)}` : "para você"}`;
  return (
    <div className="nov-visto">
      <div className="nov-visto-pilula">
        <span role="status">{texto}</span>
        {novas > 0 && (
          <button type="button" onClick={onMarcar}>
            Marcar como visto
          </button>
        )}
      </div>
    </div>
  );
}
