import { describe, expect, it } from "vitest";
import { criarFila, emParalelo } from "./em-paralelo";

describe("emParalelo", () => {
  it("nunca passa do limite e devolve na ordem dos itens, mesmo com respostas fora de ordem", async () => {
    let ativas = 0;
    let pico = 0;
    const dobros = await emParalelo([5, 1, 4, 2, 3, 0], 2, async (n) => {
      pico = Math.max(pico, ++ativas);
      await new Promise((resolver) => setTimeout(resolver, n));
      ativas--;
      return n * 2;
    });
    expect(dobros).toEqual([10, 2, 8, 4, 6, 0]);
    expect(pico).toBe(2);
  });

  it("sem itens, não chama nada", async () => {
    expect(await emParalelo([], 3, async () => 1)).toEqual([]);
  });

  it("uma falha rejeita o conjunto e não começa chamada nova", async () => {
    const lidas: number[] = [];
    await expect(
      emParalelo([1, 2, 3, 4], 1, async (n) => {
        lidas.push(n);
        if (n === 2) throw new Error("caiu");
      }),
    ).rejects.toThrow("caiu");
    expect(lidas).toEqual([1, 2]);
  });
});

describe("criarFila", () => {
  it("divide o limite entre lotes e leituras avulsas, preservando a ordem de cada lote", async () => {
    const fila = criarFila(3);
    let ativas = 0;
    let pico = 0;
    const ler = async (n: number) => {
      pico = Math.max(pico, ++ativas);
      await new Promise((resolver) => setTimeout(resolver, n));
      ativas--;
      return n;
    };
    const leituras = await Promise.all([
      fila.executar(() => ler(4)),
      fila.mapear([3, 2, 1, 5], ler),
      fila.mapear([4, 3, 0], ler),
    ]);
    expect(leituras).toEqual([4, [3, 2, 1, 5], [4, 3, 0]]);
    expect(pico).toBe(3);
  });

  it("devolve a vaga depois de erro e não trava outra carga", async () => {
    const fila = criarFila(1);
    const falha = fila.executar(async () => { throw new Error("fora"); });
    const outra = fila.mapear([1, 2], async (n) => n);
    await expect(falha).rejects.toThrow("fora");
    expect(await outra).toEqual([1, 2]);
    expect(() => criarFila(0)).toThrow(RangeError);
  });
});
