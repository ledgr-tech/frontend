import { describe, expect, it } from "vitest";
import { ajustarTitulo } from "./saudacao";

/** Um título em que cada px de fonte vale `fator` px de largura. Conta as medidas, que no navegador refazem o layout. */
function tituloFalso(largura: number, fator: number) {
  let medidas = 0;
  const estilo = { fontSize: "" };
  const elemento = {
    style: estilo,
    clientWidth: largura,
    get scrollWidth() {
      medidas += 1;
      return Math.max(largura, Math.round(parseFloat(estilo.fontSize) * fator));
    },
  };
  return { elemento: elemento as unknown as HTMLElement, fonte: () => parseFloat(estilo.fontSize), medidas: () => medidas };
}

/** O que a versão anterior fazia: descer de 1 em 1 até caber. */
function deUmEmUm(largura: number, fator: number) {
  let tamanho = 44;
  while (Math.round(tamanho * fator) > largura && tamanho > 16) tamanho -= 1;
  return tamanho;
}

describe("ajustarTitulo", () => {
  it("chega ao mesmo tamanho de descer de 1 em 1, sem refazer o layout a cada pixel", () => {
    for (let largura = 180; largura <= 440; largura += 13) {
      for (const fator of [7.2, 9.85, 11.4, 13.31, 15.9]) {
        const titulo = tituloFalso(largura, fator);
        ajustarTitulo(titulo.elemento);
        expect(titulo.fonte(), `largura ${largura}, fator ${fator}`).toBe(deUmEmUm(largura, fator));
        expect(titulo.medidas()).toBeLessThanOrEqual(5);
      }
    }
  });
});
