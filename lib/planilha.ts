/**
 * Uma planilha .xlsx de uma aba só, sem dependência (22/12): o CSV abria no Excel com as colunas estreitas, a data
 * em "########" e o percentual como número solto, porque CSV não leva largura nem formato. Aqui vão a largura de
 * cada coluna, o formato do número (inteiro, porcentagem, data e hora), o cabeçalho em negrito preso no topo e o
 * filtro. O arquivo é o zip do Office Open XML, com as partes guardadas sem compressão (o Excel aceita).
 *
 * Texto entra como `inlineStr`, que o Excel nunca lê como fórmula: o "=HYPERLINK" de um nome de arquivo fica texto.
 */

export type Formato = "texto" | "inteiro" | "porcentagem" | "dataHora";
export type Coluna = { titulo: string; largura: number; formato?: Formato };
/** Texto, número (a porcentagem vai de 0 a 1; a data, em `serialDoExcel`) ou vazio. */
export type Valor = string | number | null;

// o índice de cada formato no cellXfs de styles.xml (o 1 é o cabeçalho)
const ESTILO: Record<Formato, number> = { texto: 2, inteiro: 3, porcentagem: 4, dataHora: 5 };

const ESTILOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1EDE6"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFB8B1A6"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const TIPOS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

const RELACOES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const RELACOES_DO_LIVRO = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

/** "A", "B", ..., "Z", "AA": a letra da coluna (0 é a primeira). */
export function letra(indice: number): string {
  let resto = indice + 1;
  let texto = "";
  while (resto > 0) {
    const casa = (resto - 1) % 26;
    texto = String.fromCharCode(65 + casa) + texto;
    resto = Math.floor((resto - 1) / 26);
  }
  return texto;
}

// os caracteres de controle que o XML 1.0 não aceita (um nome de arquivo com \x01 quebraria o arquivo inteiro)
const CONTROLE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;

function escapar(texto: string): string {
  return texto
    .replace(CONTROLE, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** O instante como o Excel conta (dias desde 30/12/1899), no relógio de Brasília, que é o das telas. */
export function serialDoExcel(iso: string): number {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(iso))
      .map((parte) => [parte.type, Number(parte.value)]),
  );
  const local = Date.UTC(partes.year, partes.month - 1, partes.day, partes.hour, partes.minute, partes.second);
  return local / 86_400_000 + 25_569;
}

function celula(referencia: string, valor: Valor, formato: Formato): string {
  if (valor === null || valor === "") return "";
  if (typeof valor === "number") return `<c r="${referencia}" s="${ESTILO[formato]}"><v>${valor}</v></c>`;
  return `<c r="${referencia}" s="${ESTILO.texto}" t="inlineStr"><is><t xml:space="preserve">${escapar(valor)}</t></is></c>`;
}

function folha(colunas: Coluna[], linhas: Valor[][]): string {
  const ultima = letra(colunas.length - 1);
  const larguras = colunas
    .map((coluna, i) => `<col min="${i + 1}" max="${i + 1}" width="${coluna.largura}" customWidth="1"/>`)
    .join("");
  const cabecalho = `<row r="1" ht="22" customHeight="1">${colunas
    .map((coluna, i) => `<c r="${letra(i)}1" s="1" t="inlineStr"><is><t>${escapar(coluna.titulo)}</t></is></c>`)
    .join("")}</row>`;
  const corpo = linhas
    .map(
      (linha, l) =>
        `<row r="${l + 2}">${linha.map((valor, i) => celula(`${letra(i)}${l + 2}`, valor, colunas[i].formato ?? "texto")).join("")}</row>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${larguras}</cols>
<sheetData>${cabecalho}${corpo}</sheetData>
<autoFilter ref="A1:${ultima}${linhas.length + 1}"/>
</worksheet>`;
}

function livro(nomeDaAba: string): string {
  // o Excel recusa nome de aba com : \ / ? * [ ] ou com mais de 31 caracteres
  const nome = escapar(nomeDaAba.replace(/[:\\/?*[\]]/g, " ").slice(0, 31));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${nome}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;
}

// ── o zip, com as partes guardadas sem compressão ─────────────────────────────────────────────────────────────
const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = TABELA_CRC[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(arquivos: { nome: string; conteudo: string }[]): Uint8Array<ArrayBuffer> {
  const texto = new TextEncoder();
  const locais: Uint8Array[] = [];
  const centrais: Uint8Array[] = [];
  let deslocamento = 0;
  for (const { nome, conteudo } of arquivos) {
    const nomeEmBytes = texto.encode(nome);
    const dados = texto.encode(conteudo);
    const crc = crc32(dados);
    // 1980-01-01 00:00 no relógio do DOS: a data das partes não importa ao Excel
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(8, 0, true); // guardado, sem compressão
    local.setUint16(12, 0x21, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, dados.length, true);
    local.setUint32(22, dados.length, true);
    local.setUint16(26, nomeEmBytes.length, true);
    locais.push(new Uint8Array(local.buffer), nomeEmBytes, dados);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true);
    central.setUint16(14, 0x21, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, dados.length, true);
    central.setUint32(24, dados.length, true);
    central.setUint16(28, nomeEmBytes.length, true);
    central.setUint32(42, deslocamento, true);
    centrais.push(new Uint8Array(central.buffer), nomeEmBytes);
    deslocamento += 30 + nomeEmBytes.length + dados.length;
  }
  const tamanhoCentral = centrais.reduce((soma, parte) => soma + parte.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.length, true);
  fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamanhoCentral, true);
  fim.setUint32(16, deslocamento, true);
  const partes = [...locais, ...centrais, new Uint8Array(fim.buffer)];
  const saida = new Uint8Array(partes.reduce((soma, parte) => soma + parte.length, 0));
  let posicao = 0;
  for (const parte of partes) {
    saida.set(parte, posicao);
    posicao += parte.length;
  }
  return saida;
}

export const TIPO_XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Os bytes do .xlsx: uma aba com o cabeçalho e as linhas. */
export function planilha(nomeDaAba: string, colunas: Coluna[], linhas: Valor[][]): Uint8Array<ArrayBuffer> {
  return zip([
    { nome: "[Content_Types].xml", conteudo: TIPOS },
    { nome: "_rels/.rels", conteudo: RELACOES },
    { nome: "xl/workbook.xml", conteudo: livro(nomeDaAba) },
    { nome: "xl/_rels/workbook.xml.rels", conteudo: RELACOES_DO_LIVRO },
    { nome: "xl/styles.xml", conteudo: ESTILOS },
    { nome: "xl/worksheets/sheet1.xml", conteudo: folha(colunas, linhas) },
  ]);
}
