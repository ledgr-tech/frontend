import { useEffect, useRef, useState } from "react";
import { motivoPoucoClaro } from "./revisao";

/** Os motivos que se repetem todo mês. O botão leva o nome curto: com a frase, os cinco tiravam o campo da vista no painel. */
const MOTIVOS_PRONTOS = [
  { nome: "Tarifa", frase: "Tarifa bancária do período" },
  { nome: "IOF", frase: "IOF / encargo financeiro" },
  { nome: "Juros ou multa", frase: "Juros ou multa por atraso" },
  { nome: "Transferência", frase: "Transferência entre contas próprias" },
  { nome: "Mês seguinte", frase: "Lançamento na competência seguinte" },
];

/**
 * Motivos prontos, entre o rótulo e o campo da justificativa (`campo` é o id dele): depois do campo, seriam cinco
 * paradas do Tab até o Justificar. O clique escreve a frase no fim do campo e leva o foco a ele, para a pessoa
 * completar. Só dá lugar a outra a frase que o clique anterior escreveu e em que ninguém mexeu: o texto da pessoa fica.
 */
export function MotivosProntos({ campo, desligado }: { campo: string; desligado: boolean }) {
  // o texto do campo antes e depois do último clique
  const ultimo = useRef({ antes: "", depois: "" });

  function usar(frase: string) {
    const area = document.getElementById(campo) as HTMLTextAreaElement;
    const escrito = area.value.trimEnd();
    const antes = escrito === ultimo.current.depois ? ultimo.current.antes : area.value;
    // depois de uma palavra a frase começa outra; depois de um espaço, continua a que a pessoa deixou aberta
    const depois = antes + (/[\p{L}\p{N}]$/u.test(antes) ? ". " : /(^|\s)$/.test(antes) ? "" : " ") + frase;
    // o navegador só cobra o maxLength de quem digita
    const cabe = area.maxLength < 0 || depois.length <= area.maxLength;
    if (cabe && !escrito.endsWith(frase)) {
      area.setRangeText(depois, 0, area.value.length, "end");
      // como quem digita: é o onChange de cada formulário que guarda o texto
      area.dispatchEvent(new Event("input", { bubbles: true }));
      ultimo.current = { antes, depois };
    }
    area.focus();
  }

  return (
    <div className="pills motivos-prontos" role="group" aria-label="Motivos prontos">
      {MOTIVOS_PRONTOS.map(({ nome, frase }) => (
        <button key={nome} type="button" className="pill" title={frase} disabled={desligado} onClick={() => usar(frase)}>
          {nome}
        </button>
      ))}
    </div>
  );
}

/** O teto do backend para a justificativa, a observação e o motivo da rejeição. */
export const LIMITE_DA_JUSTIFICATIVA = 1000;
const PERTO_DO_LIMITE = 100;

/**
 * Quantos caracteres já foram, de 1.000. Sempre à vista, para quem cola um texto longo não descobrir
 * o teto só depois de enviar. Perto do limite, o tom de aviso.
 */
export function ContadorDoLimite({
  id,
  texto,
  limite = LIMITE_DA_JUSTIFICATIVA,
}: {
  id: string;
  texto: string;
  limite?: number;
}) {
  const usados = texto.length;
  const perto = usados >= limite - PERTO_DO_LIMITE;
  return (
    <p id={id} className={perto ? "espia-aviso" : "vg-nota"}>
      {`${usados.toLocaleString("pt-BR")} de ${limite.toLocaleString("pt-BR")} caracteres`}
    </p>
  );
}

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
