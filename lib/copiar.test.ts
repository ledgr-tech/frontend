import { beforeEach, describe, expect, it, vi } from "vitest";
import { copiarOuSelecionar } from "./copiar";

function areaDeTransferencia(valor: unknown) {
  Object.defineProperty(navigator, "clipboard", { value: valor, configurable: true });
}

describe("copiarOuSelecionar", () => {
  let mostrado: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = "<code>https://api.ledgr.test/mcp</code>";
    mostrado = document.querySelector("code")!;
    window.getSelection()?.removeAllRanges();
  });

  it("copia, e não mexe na seleção", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    areaDeTransferencia({ writeText });
    expect(await copiarOuSelecionar("o texto", mostrado)).toBe(true);
    expect(writeText).toHaveBeenCalledWith("o texto");
    expect(window.getSelection()?.toString()).toBe("");
  });

  it.each([
    ["sem permissão", { writeText: () => Promise.reject(new Error("negado")) }],
    // o navegador só a oferece em página segura
    ["sem a área de transferência", undefined],
  ])("%s, seleciona o texto mostrado e diz que não copiou", async (_caso, valor) => {
    areaDeTransferencia(valor);
    expect(await copiarOuSelecionar("o texto", mostrado)).toBe(false);
    expect(window.getSelection()?.toString()).toBe("https://api.ledgr.test/mcp");
  });
});
