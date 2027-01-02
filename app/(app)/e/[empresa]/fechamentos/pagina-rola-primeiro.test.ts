import { describe, expect, it } from "vitest";
import { quemRola } from "./pagina-rola-primeiro";

describe("quemRola (a roda sobre o painel de Fechamentos)", () => {
  it("descendo, a página rola primeiro enquanto não chegou ao fim", () => {
    expect(quemRola(100, { y: 0, maximo: 1200 })).toBe("pagina");
    expect(quemRola(100, { y: 1199.5, maximo: 1200 })).toBe("painel");
  });

  it("subindo, a página rola primeiro enquanto não está no topo", () => {
    expect(quemRola(-100, { y: 600, maximo: 1200 })).toBe("pagina");
    expect(quemRola(-100, { y: 0, maximo: 1200 })).toBe("painel");
  });

  it("página que não rola (cabe inteira) deixa a roda para o painel", () => {
    expect(quemRola(100, { y: 0, maximo: 0 })).toBe("painel");
    expect(quemRola(-100, { y: 0, maximo: 0 })).toBe("painel");
  });
});
