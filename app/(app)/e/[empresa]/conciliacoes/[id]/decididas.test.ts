import { beforeEach, describe, expect, it } from "vitest";
import type { LinhaComparacao } from "@/lib/mock-data";
import { decididas, decidindo } from "./decididas";

const linha = (chave: string) => ({ id: chave, chave }) as LinhaComparacao;

describe("decidindo", () => {
  beforeEach(() => decididas.clear());

  it("marca a linha e o par desde o clique, e a marca fica até a tela reler", async () => {
    let soltar: (resposta: { ok: boolean }) => void = () => undefined;
    const gravacao = decidindo([linha("b:1"), null, linha("s:1")], () => new Promise<{ ok: boolean }>((resolve) => (soltar = resolve)));
    expect([...decididas]).toEqual(["b:1", "s:1"]);
    soltar({ ok: true });
    await gravacao;
    expect([...decididas]).toEqual(["b:1", "s:1"]);
  });

  it("recusada ou sem resposta, as marcas saem", async () => {
    await decidindo([linha("b:1")], async () => ({ ok: false }));
    await expect(decidindo([linha("b:1")], async () => Promise.reject(new Error("rede")))).rejects.toThrow("rede");
    expect(decididas.size).toBe(0);
  });
});
