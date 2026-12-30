import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "./manifest";
import { COR_DO_TEMA } from "./metadados";

describe("o manifesto", () => {
  it("leva o nome, as cores do site e os ícones que já existem, no tamanho de cada um", () => {
    const dados = manifest();
    expect(dados).toMatchObject({ short_name: "Ledgr", lang: "pt-BR", background_color: COR_DO_TEMA, theme_color: COR_DO_TEMA });
    expect(dados.name).toMatch(/^Ledgr/);
    const png = dados.icons!.filter((icone) => icone.type === "image/png");
    expect(png.map((icone) => icone.src)).toEqual(["/icon.png", "/apple-icon.png"]);
    for (const { src, sizes } of png) {
      const bytes = readFileSync(`app${src}`);
      expect(sizes, src).toBe(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`);
    }
    expect(readFileSync("app/favicon.ico").length).toBeGreaterThan(0);
  });

  it("não aponta para tela nenhuma do app nem instala nada", () => {
    expect(manifest()).not.toHaveProperty("start_url");
    expect(manifest()).not.toHaveProperty("shortcuts");
    expect(manifest().display).toBe("browser");
  });
});
