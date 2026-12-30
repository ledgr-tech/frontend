// @vitest-environment node
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CONTATO, SUPORTE, escreverPara } from "./contatos";

function arquivos(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const caminho = path.join(dir, entrada.name);
    if (entrada.isDirectory()) return arquivos(caminho);
    return /\.tsx?$/.test(entrada.name) && !/\.test\.tsx?$/.test(entrada.name) ? [caminho] : [];
  });
}

describe("os endereços de contato", () => {
  it("monta o mailto, com o assunto quando há um", () => {
    expect(escreverPara(CONTATO)).toBe("mailto:contato@ledgrfinance.com.br");
    expect(escreverPara(CONTATO, "Dúvida & sugestão")).toBe("mailto:contato@ledgrfinance.com.br?subject=D%C3%BAvida%20%26%20sugest%C3%A3o");
  });

  it("só são escritos em lib/contatos.ts", () => {
    const ofensores = [...arquivos("app"), ...arquivos("lib")]
      .map((arquivo) => arquivo.split(path.sep).join("/"))
      .filter((arquivo) => arquivo !== "lib/contatos.ts" && /ledgrtech@|@ledgrfinance\.com\.br|mailto:ledgr/.test(fs.readFileSync(arquivo, "utf8")));
    expect(ofensores).toEqual([]);
  });

  it("são os mesmos na tela gravada de Configurações, na Central", () => {
    const gravados = fs.readFileSync("public/ajuda/configuracoes.json", "utf8").match(/[\w.]+@(?:ledgrfinance\.com\.br|gmail\.com)/g);
    expect([...new Set(gravados)]).toEqual([SUPORTE]);
  });
});
