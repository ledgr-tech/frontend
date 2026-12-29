import { Fragment } from "react";
import type { Fechamento } from "@/lib/adaptadores";
import { formatarDataHora } from "../dashboard/resumo";
import "./linha-do-tempo.css";

/** Quantos fechamentos ficam à vista: dois já contam "fechado, reaberto e fechado de novo". */
const A_VISTA = 2;

/**
 * Quem fechou e reabriu o mês, e quando, do mais recente ao mais antigo, cada fechamento com a ressalva dele. Fica
 * no alto do painel, acima das ações (#505), por isso é curta: os mais antigos abrem num clique. O mês fechado uma
 * vez só lê como uma frase, sem ponto nem recuo (linha-do-tempo.css).
 */
export function LinhaDoTempo({ registros }: { registros: Fechamento[] }) {
  if (registros.length === 0) return null;
  const antigos = registros.slice(A_VISTA);
  return (
    <div className="fech-encerrado">
      <Eventos rotulo="Fechamentos e reaberturas" registros={registros.slice(0, A_VISTA)} />
      {antigos.length > 0 && (
        <details className="recolhivel">
          <summary className="recolhivel-titulo">
            <span className="fech-passo-texto">{`Fechamentos mais antigos (${antigos.length})`}</span>
          </summary>
          <Eventos rotulo="Fechamentos mais antigos" registros={antigos} />
        </details>
      )}
    </div>
  );
}

function Eventos({ rotulo, registros }: { rotulo: string; registros: Fechamento[] }) {
  return (
    <ol className="fech-eventos" aria-label={rotulo}>
      {registros.map((registro) => (
        <Fragment key={registro.fechadoEm}>
          {registro.reabertoEm && (
            <li className="fech-evento fech-passo-texto" data-reaberto>
              {`Reaberto em ${formatarDataHora(registro.reabertoEm)} por ${registro.reabertoPor}.`}
            </li>
          )}
          <li className="fech-evento fech-passo-texto">
            {`Fechado em ${formatarDataHora(registro.fechadoEm)} por ${registro.fechadoPor}.`}
            {registro.ressalva && (
              <blockquote className="fech-ressalva">
                <span className="fech-ressalva-rotulo">Ressalva</span>
                <span>{registro.ressalva}</span>
              </blockquote>
            )}
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
