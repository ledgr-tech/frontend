import type { LinhaComparacao } from "@/lib/mock-data";
import { chaveDaLinha } from "@/lib/rodadas";

/**
 * As linhas decididas uma a uma que a comparação ainda não releu: o lote em curso, ou o que começa antes da releitura,
 * as pula em vez de gravar por cima. Fica no módulo porque o detalhe decide no painel aberto por cima da comparação.
 */
export const decididas = new Set<string>();

/** Marca todas as linhas que a decisão alcança (o par do aceite, as do lote); recusada, as marcas saem. */
export async function decidindo<T extends { ok: boolean }>(
  linhas: (LinhaComparacao | null | undefined)[],
  acao: () => Promise<T>,
): Promise<T> {
  const chaves = linhas.filter((linha) => linha != null).map(chaveDaLinha);
  for (const chave of chaves) decididas.add(chave);
  let gravou = false;
  try {
    const resposta = await acao();
    gravou = resposta.ok;
    return resposta;
  } finally {
    if (!gravou) for (const chave of chaves) decididas.delete(chave);
  }
}
