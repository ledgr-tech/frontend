import type { LinhaComparacao } from "@/lib/mock-data";
import { aprovadaDepois, podeDesfazerAprovacao } from "@/lib/aprovacao";
import { estaResolvida } from "../../dashboard/resumo";
import { situacaoDaLinha } from "./situacao";
import { podeAceitarValor } from "./aceite-do-valor";
import type { Modo } from "./rascunhos";

/** O que o painel oferece para decidir a linha em foco: as mesmas ações, com as mesmas regras, da janela da linha (#368). */
export type AcoesDoPainel = {
  /** O campo "Justificativa": qualquer papel justifica a divergência que ainda pede decisão. */
  justificar: boolean;
  /** "Aprovar" e "Rejeitar" a justificativa que espera: só o admin e o gestor. */
  aprovar: boolean;
  /** "Aprovar as N do lote": a que espera e veio num lote de mais de uma linha (backend #237). */
  aprovarLote: boolean;
  /** "Rejeitar as N do lote": a mesma regra de "Aprovar as N do lote", com o campo de rejeição aberto. */
  rejeitarLote: boolean;
  /** O analista vê que a justificativa espera, e não ganha botão. */
  avisoDeAprovacao: boolean;
  /** "Desfazer justificativa": a que espera aprovação, ou a que vale sem ter sido aprovada por alguém. */
  desfazer: boolean;
  /** "Desfazer aprovação…": só quem aprovou (backend #164/#174). */
  desfazerAprovacao: boolean;
  /** A aprovada por outra pessoa: o painel diz quem precisa desfazer a aprovação. */
  avisoDeQuemAprovou: boolean;
  /**
   * "Aceitar valor do banco" (#607): só com dado do backend, nas travas de podeDecidir, numa "Valor diverge" sem
   * aceite e sem aprovação de outro.
   */
  aceitarValor: boolean;
};

export function acoesDoPainel({
  linha,
  rodada,
  podeDecidir,
  podeAprovar,
  nome = "",
  real = false,
}: {
  linha: LinhaComparacao;
  rodada: number;
  /** Há onde gravar, a rodada é a que vale e o mês está aberto (a mesma regra da tela). */
  podeDecidir: boolean;
  podeAprovar: boolean;
  /** O nome de quem está logado: sem a resposta do backend #174, é ele que diz quem aprovou. */
  nome?: string;
  /** Dado do backend; no mock o aceite fica no detalhe. */
  real?: boolean;
}): AcoesDoPainel {
  const situacao = situacaoDaLinha(linha, rodada);
  const aguardando = situacao === "aguardando";
  // aprovada por alguém: não se retira (o backend responde 409) antes de quem aprovou desfazer a aprovação
  const aprovada = podeDecidir && (situacao === "justificada" || situacao === "aceita") && aprovadaDepois(linha.decisao);
  const souQuemAprovou = podeAprovar && podeDesfazerAprovacao(linha.decisao, nome);
  // o valor do banco aceito (backend #217) se desfaz no detalhe da linha, ponta a ponta: aqui não vira "Desfazer justificativa"
  const aceito = linha.decisao?.tipo === "valor_do_banco_aceito";
  const podeLote =
    podeDecidir && podeAprovar && aguardando && Boolean(linha.decisao?.loteId) && (linha.decisao?.loteTamanho ?? 0) > 1;
  return {
    justificar: podeDecidir && (situacao === "a_conferir" || situacao === "conferida"),
    aprovar: podeDecidir && podeAprovar && aguardando,
    aprovarLote: podeLote,
    rejeitarLote: podeLote,
    avisoDeAprovacao: aguardando && !podeAprovar,
    desfazer: podeDecidir && !aceito && (aguardando || (situacao === "justificada" && !aprovada)),
    desfazerAprovacao: aprovada && souQuemAprovou,
    avisoDeQuemAprovou: aprovada && !souQuemAprovou,
    aceitarValor: real && podeAceitarValor(linha, podeDecidir),
  };
}

/**
 * Se aquele campo ainda cabe na linha. O mês fechado no meio não o tira da tela: o texto fica à vista, com o motivo da
 * recusa, e vale se o mês reabrir. A linha decidida por outra pessoa tira: o texto espera guardado, e volta com ela.
 */
export function cabeNaLinha(modo: Modo, onde: Omit<Parameters<typeof acoesDoPainel>[0], "podeDecidir">): boolean {
  return acoesDoPainel({ ...onde, podeDecidir: true })[modo === "rejeitar" ? "aprovar" : modo];
}

/**
 * Se o painel oferece "Explicar esta divergência": só com dado do backend (o mock não tem o que pedir), só
 * em divergência e só enquanto a linha não veio explicada. A mesma regra do detalhe da linha.
 */
export function ofereceExplicacao(linha: LinhaComparacao, real: boolean): boolean {
  return real && !linha.explicacao && !estaResolvida(linha.status);
}
