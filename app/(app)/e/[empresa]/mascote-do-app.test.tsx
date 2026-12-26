import { readFile } from "node:fs/promises";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { MascoteDoApp } from "./mascote-do-app";

describe("Gestos curtos do app", () => {
  it("reserva o espaço sem antecipar um download antes de saber a preferência", () => {
    const html = renderToStaticMarkup(<MascoteDoApp gesto="comemorar" />);
    expect(html).toContain("comemoracao-medalha");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<source");
  });

  it.each(["acenar", "comemorar"])("%s tem uma única passagem de até dois segundos", async (gesto) => {
    const arquivo = await readFile(`public/mascotes/app-${gesto}.webp`);
    expect(arquivo.byteLength).toBeLessThanOrEqual(100_000);
    const meta = await sharp(arquivo, { animated: true }).metadata();
    expect(meta.hasAlpha).toBe(true);
    expect(meta.width).toBe(meta.pageHeight);
    expect(meta.pages).toBeGreaterThan(1);
    expect(meta.loop).toBe(1);
    const duracao = meta.delay?.reduce((total, ms) => total + ms, 0);
    expect(duracao).toBeGreaterThan(0);
    expect(duracao).toBeLessThanOrEqual(2000);
  });
});
