import type { Locator } from "@playwright/test";

/** Espera o elemento parar na tela: a mesma posição em 10 quadros seguidos, no ritmo da máquina que roda o teste. */
export async function esperarParar(alvo: Locator) {
  await alvo.evaluate(async (elemento) => {
    let topo = NaN;
    for (let iguais = 0; iguais < 10; ) {
      await new Promise(requestAnimationFrame);
      const agora = elemento.getBoundingClientRect().top;
      iguais = agora === topo ? iguais + 1 : 0;
      topo = agora;
    }
  });
}
