/**
 * Violações de acessibilidade já presentes nas telas medidas por `acessibilidade.spec.ts`.
 * Cada entrada é tela + regra + alvo: uma violação nova (outra regra, outro alvo, outra tela)
 * continua reprovando. Não acrescente item para calar uma regressão; corrija a tela.
 *
 * Lista preenchida depois da primeira medição. Vazia = nenhuma violação conhecida nessas telas.
 */
export type ViolacaoConhecida = {
  tela: string;
  id: string;
  alvo: string;
};

export const VIOLACOES_CONHECIDAS: ViolacaoConhecida[] = [];

export function chaveDaViolacao(tela: string, id: string, alvo: string) {
  return `${tela} ${id} ${alvo}`;
}

export function ehViolacaoConhecida(tela: string, id: string, alvo: string) {
  return VIOLACOES_CONHECIDAS.some((v) => v.tela === tela && v.id === id && v.alvo === alvo);
}
