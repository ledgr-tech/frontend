import { describe, expect, it } from "vitest";
import { FOLGA, rolar, TOPO_SEMPRE_VISIVEL, type Rolagem } from "./topo-que-some";

const rolarPor = (inicio: Rolagem, ys: number[]) => ys.reduce(rolar, inicio);
const fundo = TOPO_SEMPRE_VISIVEL + 500;

describe("rolar (a barra do topo que some na comparação)", () => {
  it("perto do topo da página a barra fica sempre à vista", () => {
    expect(rolar({ oculto: true, ancora: 400 }, TOPO_SEMPRE_VISIVEL - 1).oculto).toBe(false);
  });

  it("some só depois de passar a folga rolando para baixo", () => {
    const inicio: Rolagem = { oculto: false, ancora: fundo };
    expect(rolar(inicio, fundo + FOLGA).oculto).toBe(false);
    expect(rolar(inicio, fundo + FOLGA + 1).oculto).toBe(true);
  });

  it("rolagem lenta, de poucos pixels por quadro, também esconde", () => {
    const ys = Array.from({ length: 20 }, (_, i) => fundo + (i + 1) * 2);
    expect(rolarPor({ oculto: false, ancora: fundo }, ys).oculto).toBe(true);
  });

  it("volta ao subir mais que a folga a partir do ponto mais fundo", () => {
    const escondida = rolarPor({ oculto: false, ancora: fundo }, [fundo + 100, fundo + 300]);
    expect(escondida).toEqual({ oculto: true, ancora: fundo + 300 });
    expect(rolar(escondida, fundo + 300 - FOLGA).oculto).toBe(true);
    expect(rolar(escondida, fundo + 300 - FOLGA - 1).oculto).toBe(false);
  });

  it("tremida para cima e para baixo dentro da folga não troca o estado", () => {
    const ys = [fundo + 10, fundo + 2, fundo + 12, fundo + 4];
    expect(rolarPor({ oculto: false, ancora: fundo }, ys).oculto).toBe(false);
  });
});

describe("marcarPainelComOTopo", () => {
  it("o painel que abre com a barra escondida já nasce marcado, e com a barra à vista nasce sem a marca", async () => {
    const { marcarPainelComOTopo } = await import("./topo-que-some");
    const topo = document.createElement("header");
    topo.className = "app-topo";
    document.body.append(topo);
    const painel = document.createElement("div");
    topo.toggleAttribute("data-oculto", true);
    marcarPainelComOTopo(painel);
    expect(painel.hasAttribute("data-topo-oculto")).toBe(true);
    topo.toggleAttribute("data-oculto", false);
    marcarPainelComOTopo(painel);
    expect(painel.hasAttribute("data-topo-oculto")).toBe(false);
    topo.remove();
  });
});
