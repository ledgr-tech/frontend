import { describe, expect, it } from "vitest";
import { observarFluidez } from "./fluidez";

describe("fluidez do mascote", () => {
  it("ignora uma travada isolada e telas a 30 Hz", () => {
    const ritmo = observarFluidez();
    ritmo.quadro(100);
    ritmo.quadro(550);
    for (let t = 583; t < 2500; t += 33) expect(ritmo.quadro(t)).toBe("normal");
  });

  it("diminui o ritmo antes de desistir e só desiste após duas janelas graves seguidas", () => {
    const ritmo = observarFluidez();
    let t = 100;
    ritmo.quadro(t);
    function janela(ms: number) {
      for (let i = 1; i < 700 / ms; i++) ritmo.quadro(t += ms);
      return ritmo.quadro(t += ms);
    }
    expect(janela(50)).toBe("reduzir");
    expect(janela(100)).toBe("reduzir");
    expect(janela(20)).toBe("reduzir");
    expect(janela(100)).toBe("reduzir");
    ritmo.reiniciar();
    ritmo.quadro(t += 20000);
    expect(janela(100)).toBe("reduzir");
    expect(janela(100)).toBe("parar");
  });
});
