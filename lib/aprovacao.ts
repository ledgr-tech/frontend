import type { Decisao } from "./mock-data";

/**
 * Justificada, ou com o valor do banco aceito (backend #217), mas ainda esperando o admin ou o gestor aprovar
 * (backend #132): não libera o fechamento.
 */
export function aguardaAprovacao(decisao: Decisao | null | undefined): boolean {
  return (decisao?.tipo === "justificada" || decisao?.tipo === "valor_do_banco_aceito") && decisao.situacao === "pendente";
}

/** Justificada e valendo: a aprovada, ou a de um backend em que a aprovação não existe. */
export function estaJustificada(decisao: Decisao | null | undefined): boolean {
  return decisao?.tipo === "justificada" && decisao.situacao !== "pendente";
}

/** O valor do banco aceito e valendo (backend #217): a linha conta como resolvida. Pendente, ainda aguarda. */
export function valorDoBancoAceito(decisao: Decisao | null | undefined): boolean {
  return decisao?.tipo === "valor_do_banco_aceito" && decisao.situacao !== "pendente";
}

/**
 * Aprovada por alguém depois de justificada, ou depois de aceito o valor do banco (backend #217). Com a aprovação
 * desligada (backend #132) a decisão já nasce aprovada em nome de quem decidiu, um microssegundo depois dela: essa
 * não conta. Aprovada depois, só sai quando quem aprovou desfaz a aprovação (o backend responde 409).
 * shortcut: o segundo de folga separa a dos dois casos sem um campo do backend; troque por ele se vier.
 */
export function aprovadaDepois(decisao: Decisao | null | undefined): boolean {
  if (!decisao || !(estaJustificada(decisao) || valorDoBancoAceito(decisao))) return false;
  if (decisao.podeDesfazerAprovacao === true) return true;
  if (!decisao.aprovadaPor || !decisao.aprovadaEm) return false;
  return Date.parse(decisao.aprovadaEm) - Date.parse(decisao.em) >= 1000;
}

/**
 * Só quem aprovou desfaz a aprovação (backend #164), e o admin quando quem aprovou saiu ou foi rebaixado.
 * O backend #174 manda a resposta pronta, calculada para quem está logado. Sem ela (o backend da `main`),
 * a tela compara o nome de quem aprovou com o de quem está logado; quem decide de verdade é o 403.
 */
export function podeDesfazerAprovacao(decisao: Decisao | null | undefined, nome: string): boolean {
  if (typeof decisao?.podeDesfazerAprovacao === "boolean") return decisao.podeDesfazerAprovacao;
  return aprovadaDepois(decisao) && nome.trim() !== "" && decisao?.aprovadaPor?.trim() === nome.trim();
}
