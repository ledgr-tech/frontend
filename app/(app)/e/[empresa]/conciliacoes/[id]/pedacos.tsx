import { sobDemanda } from "../../sob-demanda";

// O que a comparação só desenha depois de um gesto, ou só onde há largura, fica fora do JavaScript da abertura.
// A revisão da conciliação continua junto: ela empurraria a tabela ao chegar, e o aviso de "Tudo decidido" observa
// o bloco dela no mesmo instante em que ele nasce.

export const JustificarEmLote = sobDemanda(() => import("./justificar-em-lote").then((modulo) => modulo.JustificarEmLote));

/** A falha vai na faixa presa no pé da tela: a janela não tem lugar na página. */
export const EspiaDaLinha = sobDemanda(
  () => import("./espia-da-linha").then((modulo) => modulo.EspiaDaLinha),
  (_, falha) => falha && <div className="lote-faixa">{falha}</div>,
);

export const PainelDoExtrato = sobDemanda(
  () => import("./painel-do-extrato").then((modulo) => modulo.PainelDoExtrato),
  (_, falha) => (
    <aside className="comp-painel conc-previa" aria-label="Detalhe da linha" aria-busy={!falha}>
      {falha}
    </aside>
  ),
);
