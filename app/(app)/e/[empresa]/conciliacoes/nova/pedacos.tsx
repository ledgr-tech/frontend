import type { ReactNode } from "react";
import { sobDemanda } from "../../sob-demanda";

// O que a Nova conciliação só mostra em alguns casos (teste acabado, CSV fora do formato, reenvio, integração ligada)
// fica fora do JavaScript da abertura.

const carregando = (_: unknown, falha: ReactNode) => falha || <p role="status">Carregando…</p>;

export const PlanosBloqueados = sobDemanda(() => import("./planos-bloqueados").then((modulo) => modulo.PlanosBloqueados), carregando);
export const ImportacaoInterrompida = sobDemanda(
  () => import("./importacao-interrompida").then((modulo) => modulo.ImportacaoInterrompida),
  (props, falha) =>
    falha ? (
      <>
        {falha}
        <button type="button" className="btn btn-secondary" onClick={props.onOutroArquivo}>
          Subir outro arquivo
        </button>
      </>
    ) : (
      carregando(props, falha)
    ),
);
/** O cartão já nasce com o título, para o que vem abaixo dele quase não descer quando o resto chega. */
export const ImportarDoSistema = sobDemanda(
  () => import("./importar-do-sistema").then((modulo) => modulo.ImportarDoSistema),
  (_, falha) => (
    <section className="nova-sistema-card" aria-busy={!falha}>
      <h2 className="font-titulo">Importar de um sistema</h2>
      {falha || <p>Carregando…</p>}
    </section>
  ),
);
export const CartaoDaIaNoReenvio = sobDemanda(() => import("./cartao-da-ia-no-reenvio").then((modulo) => modulo.CartaoDaIaNoReenvio));
