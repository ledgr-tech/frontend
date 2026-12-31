import { chaveDaLinha } from "@/lib/rodadas";
import { sobDemanda } from "../../sob-demanda";
import { focarDescricaoDaLinha } from "./atalhos-da-tabela";

// O que a comparação só desenha depois de um gesto, ou só onde há largura, fica fora do JavaScript da abertura.
// A revisão da conciliação continua junto: ela empurraria a tabela ao chegar, e o aviso de "Tudo decidido" observa
// o bloco dela no mesmo instante em que ele nasce.

export const JustificarEmLote = sobDemanda(() => import("./justificar-em-lote").then((modulo) => modulo.JustificarEmLote));

/** A falha vai na faixa presa no pé da tela: a janela não tem lugar na página. */
export const EspiaDaLinha = sobDemanda(
  () => import("./espia-da-linha").then((modulo) => modulo.EspiaDaLinha),
  ({ linha, onFechar }, falha) =>
    falha && (
      <div className="lote-faixa">
        {falha}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            onFechar();
            focarDescricaoDaLinha(chaveDaLinha(linha));
          }}
        >
          Fechar
        </button>
      </div>
    ),
);

export const PainelDoExtrato = sobDemanda(
  () => import("./painel-do-extrato").then((modulo) => modulo.PainelDoExtrato),
  (_, falha) => (
    <aside className="comp-painel conc-previa" aria-label="Detalhe da linha" data-tutorial="painel" aria-busy={!falha}>
      {falha}
    </aside>
  ),
);
