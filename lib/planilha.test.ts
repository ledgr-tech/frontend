import { describe, expect, it } from "vitest";
import { crc32, letra, planilha, serialDoExcel } from "./planilha";

/** Lê o zip guardado sem compressão (o que `planilha` gera): nome → texto, conferindo o CRC de cada parte. */
function abrir(bytes: Uint8Array): Record<string, string> {
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const partes: Record<string, string> = {};
  let p = 0;
  while (vista.getUint32(p, true) === 0x04034b50) {
    const crc = vista.getUint32(p + 14, true);
    const tamanho = vista.getUint32(p + 18, true);
    const tamanhoDoNome = vista.getUint16(p + 26, true);
    const nome = new TextDecoder().decode(bytes.subarray(p + 30, p + 30 + tamanhoDoNome));
    const dados = bytes.subarray(p + 30 + tamanhoDoNome, p + 30 + tamanhoDoNome + tamanho);
    expect(crc32(dados), nome).toBe(crc);
    partes[nome] = new TextDecoder().decode(dados);
    p += 30 + tamanhoDoNome + tamanho;
  }
  return partes;
}

describe("planilha", () => {
  it("monta o .xlsx com as seis partes, o cabeçalho preso, o filtro e a largura de cada coluna", () => {
    const partes = abrir(
      planilha("Histórico", [{ titulo: "Arquivo", largura: 30 }, { titulo: "Taxa", largura: 12, formato: "porcentagem" }], [["a.ofx", 0.881]]),
    );
    expect(Object.keys(partes)).toEqual([
      "[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml",
    ]);
    const folha = partes["xl/worksheets/sheet1.xml"];
    expect(folha).toContain('state="frozen"');
    expect(folha).toContain('<autoFilter ref="A1:B2"/>');
    expect(folha).toContain('<col min="1" max="1" width="30" customWidth="1"/>');
    expect(folha).toContain('<c r="B2" s="4"><v>0.881</v></c>');
    expect(partes["xl/workbook.xml"]).toContain('name="Histórico"');
  });

  it("texto nunca vira fórmula, e o que o XML não aceita sai do caminho", () => {
    const folha = abrir(planilha("A", [{ titulo: "Nome", largura: 10 }], [['=HYPERLINK("x")<&>\u0001'], [null]]))["xl/worksheets/sheet1.xml"];
    expect(folha).toContain('t="inlineStr"><is><t xml:space="preserve">=HYPERLINK(&quot;x&quot;)&lt;&amp;&gt;</t>');
    expect(folha).not.toContain("<f>");
    expect(folha).toContain('<row r="3"></row>');
  });

  it("a data no relógio de Brasília, como as telas", () => {
    // 24/09/2026 14:02:00 em Brasília (17:02 UTC)
    expect(serialDoExcel("2026-09-24T17:02:00Z")).toBeCloseTo(46289 + (14 * 60 + 2) / 1440, 6);
  });

  it("dá a letra de cada coluna, passando do Z", () => {
    expect([0, 25, 26, 27].map(letra)).toEqual(["A", "Z", "AA", "AB"]);
  });
});
