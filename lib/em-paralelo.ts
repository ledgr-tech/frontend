/**
 * `Promise.all` com teto: no máximo `limite` chamadas ao mesmo tempo, e os resultados na ordem dos itens.
 * Uma falha rejeita o conjunto, como no `Promise.all`, e nenhuma chamada nova começa depois dela.
 */
export async function emParalelo<T, R>(itens: readonly T[], limite: number, ler: (item: T) => Promise<R>): Promise<R[]> {
  const resultados = new Array<R>(itens.length);
  let proximo = 0;
  let falhou = false;
  async function trabalhar() {
    while (!falhou && proximo < itens.length) {
      const indice = proximo++;
      try {
        resultados[indice] = await ler(itens[indice]);
      } catch (erro) {
        falhou = true;
        throw erro;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhar));
  return resultados;
}

/** Uma fila por carga. Leituras avulsas e lotes diferentes dividem as mesmas vagas, na ordem de chegada. */
export function criarFila(limite: number) {
  if (!Number.isInteger(limite) || limite < 1) throw new RangeError("O limite deve ser um inteiro positivo.");
  let livres = limite;
  const espera: Array<() => void> = [];

  async function executar<T>(ler: () => Promise<T>): Promise<T> {
    if (livres > 0) livres--;
    else await new Promise<void>((resolver) => espera.push(resolver));
    try {
      return await ler();
    } finally {
      const proxima = espera.shift();
      if (proxima) proxima(); // transfere a vaga diretamente, sem deixar outra leitura furar a fila
      else livres++;
    }
  }

  // Cada lote põe na fila no máximo um pedido por vaga, mesmo com milhares de itens.
  function mapear<T, R>(itens: readonly T[], ler: (item: T) => Promise<R>) {
    return emParalelo(itens, limite, (item) => executar(() => ler(item)));
  }
  return { executar, mapear };
}
