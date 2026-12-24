import { useEffect, useState } from "react";
import { motivoPoucoClaro } from "./revisao";

/** Sob o campo da justificativa, quando o motivo é vago ("ok"). Só orienta: o Justificar grava do mesmo jeito. */
export function DicaDoMotivo({ id, texto }: { id: string; texto: string }) {
  // só depois de uma pausa: as primeiras letras de "tarifa" também são poucas, e a nota piscaria
  const [parado, setParado] = useState("");
  useEffect(() => {
    const espera = setTimeout(() => setParado(texto), 600);
    return () => clearTimeout(espera);
  }, [texto]);
  const vago = parado === texto && texto.trim() !== "" && motivoPoucoClaro(texto);
  return (
    // sempre montado, como os outros anúncios da tela: a região que já nasce com o texto não é lida
    <p id={id} role="status" className={vago ? "espia-aviso" : "sr-only"}>
      {vago && "Diga o que aconteceu, por exemplo: tarifa cobrada pelo banco e não lançada."}
    </p>
  );
}
