import type { ReactNode } from "react";
import { sobDemanda } from "../../sob-demanda";

// O que a Nova conciliação só mostra em alguns casos (teste acabado, CSV fora do formato, reenvio, integração ligada)
// fica fora do JavaScript da abertura.

const carregando = (_: unknown, falha: ReactNode) => falha || <p role="status">Carregando…</p>;

export const PlanosBloqueados = sobDemanda(() => import("./planos-bloqueados").then((modulo) => modulo.PlanosBloqueados), carregando);
export const ImportacaoInterrompida = sobDemanda(
  () => import("./importacao-interrompida").then((modulo) => modulo.ImportacaoInterrompida),
  carregando,
);
export const ImportarDoSistema = sobDemanda(() => import("./importar-do-sistema").then((modulo) => modulo.ImportarDoSistema));
export const CartaoDaIaNoReenvio = sobDemanda(() => import("./cartao-da-ia-no-reenvio").then((modulo) => modulo.CartaoDaIaNoReenvio));
