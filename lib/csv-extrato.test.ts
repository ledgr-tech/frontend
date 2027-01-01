import { describe, expect, it } from "vitest";
import {
  analisarCsv,
  debitoJaNegativo,
  decodificar,
  detectarDelimitador,
  gerarCsv,
  lerTabela,
  linhaDoArquivo,
  mapaCompleto,
  montarLancamentos,
  montarEmBlocos,
  normalizarData,
  normalizarValor,
  reconhecerColuna,
  sugerirMapa,
  type Tabela,
} from "./csv-extrato";

it("em blocos mantém números de linha, sinais, centavos, aspas e problemas", async () => {
  const colunas = ["Data", "Histórico", "Valor", "D/C"];
  const linhas = Array.from({ length: 2001 }, (_, i) =>
    ["01/02/2026", 'Compra; "café"', i === 500 ? "erro" : "10,01", i % 2 ? "D" : "C"]);
  const tabela = { colunas, linhas };
  const mapa = sugerirMapa(tabela);
  const opcoes = { inverterDebito: true };
  const resultado = await montarEmBlocos(tabela, mapa, opcoes, new AbortController().signal);
  const referencia = montarLancamentos(tabela, mapa, opcoes);
  expect(resultado?.problemas).toEqual(referencia.problemas);
  expect(resultado?.problemas[0].linha).toBe(502);
  expect(resultado?.quantidade).toBe(2000);
  expect(resultado?.partes.join("")).toBe(gerarCsv(referencia.lancamentos, referencia.problemas));
  expect(resultado?.partes[1]).toContain(";-10.01;");
});

it("abandona o mapeamento anterior ao trocar as colunas", async () => {
  const controle = new AbortController();
  const tarefa = montarEmBlocos({ colunas: [], linhas: [[]] }, [], { inverterDebito: false }, controle.signal);
  controle.abort();
  expect(await tarefa).toBeNull();
});

const utf8 = (texto: string) => new TextEncoder().encode(texto);

/** Latin-1 na mão: cada caractere até 255 vira um byte (é o que o Cigam exporta). */
const latin1 = (texto: string) => Uint8Array.from([...texto].map((c) => c.charCodeAt(0)));

// O layout do design: débito e crédito em colunas separadas, vírgula decimal.
const CIGAM = [
  "DT_LANC;HISTORICO;DOC;DEB;CRED;CTA_CONTABIL",
  "04/09/2026;Boleto Aço Norte;00071.4482-9;12.604,00;0,00;2.01.01",
  "05/09/2026;Repasse cartão D+30;4471;0,00;7.912,40;1.01.02",
  "15/09/2026;Folha de setembro;FP-09;38.420,17;0,00;3.01.01",
].join("\n");

describe("decodificar", () => {
  it("lê UTF-8 e tira o BOM que o Excel põe no começo", () => {
    expect(decodificar(utf8("﻿data;descrição"))).toBe("data;descrição");
  });

  it("cai para Latin-1 quando os bytes não são UTF-8 válido", () => {
    expect(decodificar(latin1("HISTORICO;Aço Norte"))).toBe("HISTORICO;Aço Norte");
  });
});

describe("detectarDelimitador", () => {
  it("acha o ponto e vírgula mesmo com vírgula decimal nos valores", () => {
    expect(detectarDelimitador(CIGAM)).toBe(";");
  });

  it("acha a vírgula e a tabulação", () => {
    expect(detectarDelimitador("data,valor,descricao\n2026-09-04,10.00,Pix")).toBe(",");
    expect(detectarDelimitador("data\tvalor\tdescricao\n2026-09-04\t10.00\tPix")).toBe("\t");
  });

  it("não chuta quando não há separador nenhum", () => {
    expect(detectarDelimitador("só uma coluna\noutra linha")).toBeNull();
  });
});

describe("lerTabela", () => {
  it("respeita aspas: separador e quebra de linha dentro do campo não cortam a coluna", () => {
    const tabela = lerTabela('data;descricao;valor\n2026-09-04;"Pix; ref ""A""\nsegunda linha";10.00\n', ";");
    expect(tabela).toEqual({
      colunas: ["data", "descricao", "valor"],
      linhas: [["2026-09-04", 'Pix; ref "A"\nsegunda linha', "10.00"]],
      maiorLinha: 3,
    });
  });

  it("ignora linha em branco e deixa curta a linha curta", () => {
    expect(lerTabela("a;b;c\r\n1;2\r\n\r\n", ";").linhas).toEqual([["1", "2"]]);
  });
});

describe("normalizarValor", () => {
  it.each([
    ["1.500,75", "1500.75"],
    ["12.604,00", "12604.00"],
    ["1500,75", "1500.75"],
    ["1,500.75", "1500.75"],
    ["1500.75", "1500.75"],
    ["-980,00", "-980.00"],
    ["(980,00)", "-980.00"],
    ["980,00-", "-980.00"],
    ["R$ 7.912,40", "7912.40"],
    ["-R$ 20,00", "-20.00"],
    ["(R$ 20,00)", "-20.00"],
    ["R$ -20,00", "-20.00"],
    ["0", "0"],
  ])("%s → %s", (bruto, esperado) => {
    expect(normalizarValor(bruto)).toBe(esperado);
  });

  it("devolve null para o que não é número", () => {
    expect(normalizarValor("abc")).toBeNull();
    expect(normalizarValor("")).toBeNull();
    expect(normalizarValor("12,604,00")).toBeNull();
  });
});

describe("normalizarData", () => {
  it.each([
    ["2026-09-04", "2026-09-04"],
    ["04/09/2026", "2026-09-04"],
    ["4/9/2026", "2026-09-04"],
    ["04-09-2026", "2026-09-04"],
    ["04.09.2026", "2026-09-04"],
    ["04/09/26", "2026-09-04"],
  ])("%s → %s", (bruto, esperado) => {
    expect(normalizarData(bruto)).toBe(esperado);
  });

  it("recusa data que não existe", () => {
    expect(normalizarData("31/02/2026")).toBeNull();
    expect(normalizarData("2026-13-01")).toBeNull();
    expect(normalizarData("ontem")).toBeNull();
  });
});

describe("reconhecerColuna", () => {
  it.each([
    ["DT_LANC", "data"],
    ["Data", "data"],
    ["data_movimento", "data"],
    ["HISTORICO", "historico"],
    ["Descrição", "historico"],
    ["valor", "valor"],
    ["VLR_LANCAMENTO", "valor"],
    ["DEB", "ambigua"],
    ["Crédito", "ambigua"],
    ["CTA_CONTABIL", "ignorar"],
    ["DOC", "ignorar"],
  ])("%s → %s", (nome, papel) => {
    expect(reconhecerColuna(nome)).toBe(papel);
  });
});

describe("sugerirMapa", () => {
  it("aponta o que reconhece e deixa débito e crédito para a pessoa decidir", () => {
    const tabela = lerTabela(CIGAM, ";");
    expect(sugerirMapa(tabela)).toEqual(["data", "historico", "ignorar", null, null, "ignorar"]);
  });

  it("não aponta duas colunas de data", () => {
    const tabela: Tabela = { colunas: ["data", "data_compensacao", "valor", "historico"], linhas: [] };
    expect(sugerirMapa(tabela)).toEqual(["data", "ignorar", "valor", "historico"]);
  });
});

describe("mapaCompleto", () => {
  it("pede uma data, um histórico e uma ou duas colunas de valor", () => {
    expect(mapaCompleto(["data", "historico", "valor"])).toBe(true);
    expect(mapaCompleto(["data", "historico", "valor", "valor"])).toBe(true);
    expect(mapaCompleto(["data", "historico", null])).toBe(false);
    expect(mapaCompleto(["data", "valor", "ignorar"])).toBe(false);
    expect(mapaCompleto(["data", "historico", "valor", "valor", "valor"])).toBe(false);
  });
});

describe("montarLancamentos", () => {
  const tabela = lerTabela(CIGAM, ";");

  it("une débito e crédito num valor só, com o débito negativo", () => {
    const { lancamentos, problemas } = montarLancamentos(
      tabela,
      ["data", "historico", "ignorar", "valor", "valor", "ignorar"],
      { inverterDebito: true },
    );
    expect(problemas).toEqual([]);
    expect(lancamentos).toEqual([
      { linha: 2, data: "2026-09-04", valor: "-12604.00", descricao: "Boleto Aço Norte" },
      { linha: 3, data: "2026-09-05", valor: "7912.40", descricao: "Repasse cartão D+30" },
      { linha: 4, data: "2026-09-15", valor: "-38420.17", descricao: "Folha de setembro" },
    ]);
  });

  it("soma as duas colunas como vieram quando o sinal já está no arquivo", () => {
    const comSinal: Tabela = {
      colunas: ["data", "historico", "saida", "entrada"],
      linhas: [["04/09/2026", "Boleto", "-100,00", "0,00"]],
    };
    const { lancamentos } = montarLancamentos(comSinal, ["data", "historico", "valor", "valor"], {
      inverterDebito: false,
    });
    expect(lancamentos[0].valor).toBe("-100.00");
  });

  it("deixa de fora, com o motivo, a linha que não dá para ler", () => {
    const comLixo: Tabela = {
      colunas: ["data", "historico", "valor"],
      linhas: [
        ["04/09/2026", "Pix", "10,00"],
        ["amanhã", "Pix", "10,00"],
        ["05/09/2026", "Pix", "dez reais"],
      ],
    };
    const { lancamentos, problemas } = montarLancamentos(comLixo, ["data", "historico", "valor"], {
      inverterDebito: true,
    });
    expect(lancamentos.map((l) => l.linha)).toEqual([2]);
    // linha 1 é o cabeçalho: a numeração bate com o que a pessoa vê no editor
    expect(problemas).toEqual([
      { linha: 3, motivo: 'Data que não dá para ler: "amanhã".' },
      { linha: 4, motivo: 'Valor que não dá para ler: "dez reais".' },
    ]);
  });
});

describe("gerarCsv", () => {
  it("escreve no formato que o backend lê, com aspas só onde precisa", () => {
    const csv = gerarCsv([
      { linha: 2, data: "2026-09-04", valor: "-12604.00", descricao: "Boleto Aço Norte" },
      { linha: 3, data: "2026-09-05", valor: "7912.40", descricao: 'Repasse; ref "A"' },
    ], []);
    expect(csv).toBe(
      'data;valor;descricao\n2026-09-04;-12604.00;Boleto Aço Norte\n2026-09-05;7912.40;"Repasse; ref ""A"""\n',
    );
  });
});

describe("analisarCsv", () => {
  it("deixa passar o arquivo que o backend já lê", () => {
    const pronto = utf8("data;valor;descricao\n2026-09-04;-12604.00;Boleto\n05/09/2026;7912.40;Repasse\n");
    expect(analisarCsv(pronto)).toEqual({ pronto: true });
  });

  it("para o arquivo sem as colunas que o backend exige, com o mapa sugerido", () => {
    const analise = analisarCsv(latin1(CIGAM));
    expect(analise).toMatchObject({
      pronto: false,
      motivo: "colunas",
      delimitador: ";",
      mapa: ["data", "historico", "ignorar", null, null, "ignorar"],
      faltando: ["valor"],
    });
    if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
    expect(analise.tabela.linhas).toHaveLength(3);
    // o Latin-1 foi lido direito
    expect(analise.tabela.linhas[0][1]).toBe("Boleto Aço Norte");
  });

  it("para o arquivo com as colunas certas mas valor com vírgula decimal", () => {
    const analise = analisarCsv(utf8("data;valor;descricao\n04/09/2026;1.500,75;Pix\n"));
    expect(analise).toMatchObject({
      pronto: false,
      motivo: "formato",
      mapa: ["data", "valor", "historico"],
      faltando: [],
    });
  });

  it("explica o arquivo que nem dá para ler como tabela", () => {
    expect(analisarCsv(utf8(""))).toEqual({
      pronto: false,
      motivo: "ilegivel",
      mensagem: "O arquivo está vazio.",
    });
    expect(analisarCsv(utf8("uma coluna só\nsem separador"))).toMatchObject({
      pronto: false,
      motivo: "ilegivel",
    });
    expect(analisarCsv(utf8("data;valor;descricao\n"))).toEqual({
      pronto: false,
      motivo: "ilegivel",
      mensagem: "O arquivo tem só o cabeçalho, sem nenhum lançamento.",
    });
  });

  it("recusa a linha com mais de 256 colunas, sem contar as vazias que sobram no fim dos lançamentos", () => {
    const ler = (texto: string) => analisarCsv(new TextEncoder().encode(texto));
    const largo = (colunas: number) => `data;descricao;valor${";x".repeat(colunas - 3)}`;
    expect(ler(`${largo(257)}\n01/02/2026;Pix;10,00\n`)).toEqual({
      pronto: false,
      motivo: "ilegivel",
      mensagem: "A linha 1 tem 257 colunas, mais do que um extrato costuma ter. Apague as colunas vazias que sobraram na planilha ou confira se o arquivo é o certo, e envie outra vez.",
    });
    const lancamento = "data;descricao;valor\n01/02/2026;Pix;10,00";
    expect(ler(`${lancamento}${";x".repeat(300)}\n`)).toMatchObject({ motivo: "ilegivel", mensagem: expect.stringMatching(/^A linha 2 tem 303 colunas/) });
    expect(ler(`${lancamento}${";".repeat(300)}\n`)).toMatchObject({ motivo: "formato" });
    expect(ler(`${largo(256)}\n01/02/2026;Pix;10,00\n`)).not.toMatchObject({ mensagem: expect.stringContaining("colunas, mais") });
  });

  it("acima de 100 colunas, o teto do backend, o arquivo vai para o mapeamento em vez de subir como está", () => {
    const arquivo = (extras: number) =>
      new TextEncoder().encode(`data;descricao;valor${";x".repeat(extras)}\n2026-02-01;Pix;10.00${";".repeat(extras)}\n`);
    expect(analisarCsv(arquivo(97))).toEqual({ pronto: true });
    expect(analisarCsv(arquivo(98))).toMatchObject({ pronto: false, motivo: "formato", faltando: [] });
  });

  it.each([
    ["descricao;descrição", "descrição"],
    ["descricao;DESCRICAO", "DESCRICAO"],
    ["descricao;saldo;Saldo", "Saldo"],
  ])("a coluna repetida (%s), que o backend recusa, vai para o mapeamento", (colunas, repetida) => {
    const extras = ";x".repeat(colunas.split(";").length - 1);
    const ler = (cabecalho: string) => analisarCsv(new TextEncoder().encode(`data;valor;${cabecalho}\n2026-02-01;10.00;Pix${extras}\n`));
    expect(ler(colunas)).toMatchObject({ pronto: false, motivo: "formato", repetida });
    // repetida fora das que o backend lê não atrapalha
    expect(ler(`descricao${";obs".repeat(colunas.split(";").length - 1)}`)).toEqual({ pronto: true });
  });
});

// Backend #255: as regras do upload ficaram mais estritas, e o "pronto" segue o contrato novo.
describe("analisarCsv com as regras do backend #255", () => {
  const ilegivel = (mensagem: string) => ({ pronto: false, motivo: "ilegivel", mensagem });
  const cortado = (linha: number, tem: number, de: number) =>
    ilegivel(
      `A linha ${linha} tem menos colunas que o cabeçalho (${tem} de ${de}). O arquivo pode ter sido cortado no download: baixe de novo e envie outra vez.`,
    );

  describe("arquivo cortado", () => {
    it("não é pronto quando a última linha tem menos campos que o cabeçalho", () => {
      const csv = "data,valor,descricao\n2026-10-12,-120.00,Tarifa\n2026-10-13,-780";
      expect(analisarCsv(utf8(csv))).toEqual(cortado(3, 2, 3));
    });

    it("pega também a linha curta no meio do arquivo", () => {
      const csv = "data;valor;descricao;saldo\n2026-10-12;-120.00;Tarifa;10.00\n2026-10-13;-780.40\n2026-10-14;5.00;Pix;15.00\n";
      expect(analisarCsv(utf8(csv))).toEqual(cortado(3, 2, 4));
    });

    it("conta a linha do editor, com quebra de linha dentro de aspas e linha em branco antes", () => {
      const csv = 'data;valor;descricao\r\n2026-10-12;-120.00;"Tarifa\r\nde setembro"\r\n\r\n2026-10-13';
      expect(analisarCsv(utf8(csv))).toEqual(cortado(5, 1, 3));
    });

    it("não confunde separador e quebra de linha dentro de aspas com linha curta", () => {
      const csv = 'data,valor,descricao\n2026-10-12,-120.00,"Tarifa, ref. 9"\n2026-10-13,-780.40,"Pix\nsegunda linha"\n';
      expect(analisarCsv(utf8(csv))).toEqual({ pronto: true });
    });

    it("deixa passar o corte no meio da descrição: a linha fica completa (limite do backend)", () => {
      const csv = "data,valor,descricao\n2026-10-12,-120.00,Tarifa\n2026-10-13,-780.40,Comb";
      expect(analisarCsv(utf8(csv))).toEqual({ pronto: true });
    });
  });

  describe("descrição vazia", () => {
    it.each([
      ["vazia", "data;valor;descricao\n2026-10-12;-120.00;\n"],
      ["só espaços", "data;valor;descricao\n2026-10-12;-120.00;   \n"],
      ["entre aspas", 'data;valor;descricao\n2026-10-12;-120.00;" "\n'],
    ])("não é pronto com a descrição %s, e volta com o mapa sugerido", (_, csv) => {
      expect(analisarCsv(utf8(csv))).toMatchObject({
        pronto: false,
        motivo: "formato",
        mapa: ["data", "valor", "historico"],
        faltando: [],
      });
    });
  });

  describe("valor no formato do contrato", () => {
    const comValor = (valor: string) => utf8(`data;valor;descricao\n2026-10-12;${valor};Pix\n`);

    it.each(["-780.", "1E3", ".5", "+5.00", "1.234", "1234567890123", "-1234567890123.00"])(
      "%s não é pronto",
      (valor) => {
        expect(analisarCsv(comValor(valor))).toMatchObject({ pronto: false, motivo: "formato" });
      },
    );

    it.each(["-78", "-780.4", "0", " 12.50 ", "123456789012.99", "-123456789012"])("%s continua pronto", (valor) => {
      expect(analisarCsv(comValor(valor))).toEqual({ pronto: true });
    });

    it("não aplica o formato do contrato ao saldo", () => {
      const csv = "data;valor;descricao;saldo\n2026-10-12;-120.00;Tarifa;1.234,56\n2026-10-13;5.00;Pix;+5\n";
      expect(analisarCsv(utf8(csv))).toEqual({ pronto: true });
    });
  });

  describe("o que continua pronto", () => {
    const linhas = ["2026-09-04;-12604.00;Boleto Aço Norte", "05/09/2026;7912.40;Repasse cartão D+30"];

    it.each([
      ["UTF-8", utf8(`data;valor;descricao\n${linhas.join("\n")}\n`)],
      ["Latin-1", latin1(`data;valor;descricao\n${linhas.join("\n")}\n`)],
      ["com saldo", utf8(`data;valor;descricao;saldo\n${linhas.map((l) => `${l};100.00`).join("\n")}\n`)],
      ["Latin-1 com saldo", latin1(`data;valor;descricao;saldo\n${linhas.map((l) => `${l};100.00`).join("\n")}\n`)],
      ["CRLF", utf8(`data;valor;descricao\r\n${linhas.join("\r\n")}\r\n`)],
      ["sem quebra no fim", utf8(`data;valor;descricao\n${linhas.join("\n")}`)],
      ["campo entre aspas com vírgula", utf8('data,valor,descricao\n2026-09-04,-12604.00,"Boleto, Aço Norte"\n')],
      ["campo entre aspas com quebra de linha", utf8('data;valor;descricao\n2026-09-04;-12604.00;"Boleto\nAço Norte"\n')],
      ["linha em branco no meio e no fim", utf8(`data;valor;descricao\n${linhas[0]}\n\n${linhas[1]}\n\n\n`)],
      ["linha só de espaços no meio e no fim", utf8(`data;valor;descricao\n${linhas[0]}\n   \n${linhas[1]}\n \t \n`)],
      ["linha em branco com CRLF", utf8(`data;valor;descricao\r\n${linhas[0]}\r\n\r\n${linhas[1]}\r\n\r\n`)],
    ])("%s", (_, bytes) => {
      expect(analisarCsv(bytes)).toEqual({ pronto: true });
    });
  });
});

describe("montarLancamentos com as regras do backend #255", () => {
  const tabela: Tabela = {
    colunas: ["data", "historico", "valor"],
    linhas: [
      ["04/09/2026", "Pix", "10,00"],
      ["05/09/2026", "  ", "10,00"],
      ["06/09/2026", "Boleto", "1.234"],
      ["07/09/2026", "Boleto", "1234567890123"],
      ["08/09/2026", "Boleto", "+5,00"],
    ],
  };

  it("deixa de fora a linha sem histórico e o valor que o backend recusa, com o motivo", () => {
    const { lancamentos, problemas } = montarLancamentos(tabela, ["data", "historico", "valor"], {
      inverterDebito: true,
    });
    expect(lancamentos.map(({ linha, valor }) => [linha, valor])).toEqual([
      [2, "10.00"],
      [6, "5.00"],
    ]);
    expect(problemas).toEqual([
      { linha: 3, motivo: "Linha sem histórico." },
      { linha: 4, motivo: 'Valor com mais de 2 casas decimais ou mais de 12 dígitos: "1.234".' },
      { linha: 5, motivo: 'Valor com mais de 2 casas decimais ou mais de 12 dígitos: "1234567890123".' },
    ]);
  });

  it("o arquivo reescrito a partir da descrição vazia volta pronto", () => {
    const analise = analisarCsv(utf8("data;valor;descricao\n2026-10-12;-120.00;\n2026-10-13;-780.40;Posto\n"));
    if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
    const { lancamentos } = montarLancamentos(analise.tabela, analise.mapa, { inverterDebito: true });
    expect(analisarCsv(utf8(gerarCsv(lancamentos, [])))).toEqual({ pronto: true });
  });
});

describe("sentido do lançamento (#637)", () => {
  it.each(["D/C", "Natureza", "Tipo", "Outra"])("aplica o sinal da coluna %s", (nome) => {
    const tabela = lerTabela([
      "Data;Histórico;Valor;" + nome,
      "02/09/2026;TARIFA;12,50;D",
      "03/09/2026;PIX RECEBIDO;100,00;C",
      "04/09/2026;Taxa;-2,00; déb ",
      "05/09/2026;PIX;3,00;Crédito",
      "06/09/2026;Taxa;4,00;Débito",
      "07/09/2026;PIX;5,00;cred",
    ].join("\n"), ";");
    const resultado = montarLancamentos(tabela, sugerirMapa(tabela), { inverterDebito: false });
    expect(resultado.problemas).toEqual([]);
    expect(resultado.lancamentos.map((l) => l.valor)).toEqual(["-12.50", "100.00", "-2.00", "3.00", "-4.00", "5.00"]);
    expect(gerarCsv(resultado.lancamentos, resultado.problemas)).toContain("2026-09-02;-12.50;TARIFA");
  });

  it("separa crédito negativo e sentido ausente, inclusive com cabeçalhos canônicos", () => {
    const csv = "data;valor;descricao;tipo\n2026-09-01;-1;A;C\n2026-09-02;2;B;\n2026-09-03;3;Z;D";
    expect(analisarCsv(utf8(csv))).toMatchObject({ pronto: false, motivo: "formato" });
    const tabela = lerTabela(csv, ";");
    const { problemas, lancamentos } = montarLancamentos(tabela, sugerirMapa(tabela), { inverterDebito: false });
    expect(problemas.map((p) => p.linha)).toEqual([2, 3]);
    expect(lancamentos.map((l) => l.valor)).toEqual(["-3"]);
  });

  it("reconhece o sentido antes da descrição mesmo com um título que sugere histórico", () => {
    const tabela = lerTabela("data;detalhe;descricao;valor\n2026-09-02;D;Tarifa;12,50", ";");
    expect(sugerirMapa(tabela)).toEqual(["data", "sentido", "historico", "valor"]);
  });

  describe("coluna de status com um D no meio (#687)", () => {
    const D = "01/09/2026;PIX;100,00;D;ok";
    const P = "02/09/2026;TED;20,00;P;";
    const mapaDe = (csv: string) => sugerirMapa(lerTabela(csv, ";"));
    const lerTudo = (csv: string) => {
      const { lancamentos, problemas } = montarLancamentos(lerTabela(csv, ";"), mapaDe(csv), { inverterDebito: false });
      return { valores: lancamentos.map((l) => l.valor), linhas: problemas.map((p) => p.linha) };
    };

    // o nome não decide: "Tipo" e "Outra" também servem a uma coluna de débito e crédito
    it.each(["situacao", "Status", "Tipo", "Outra"])("a observação vazia não faz de %s débito e crédito, em qualquer ordem", async (nome) => {
      for (const linhas of [[D, P], [P, D], [D, "02/09/2026;TED;20,00;Pendente;"], [D, "02/09/2026;TED;20,00;7;"]]) {
        const csv = `data;historico;valor;${nome};obs\n${linhas.join("\n")}`;
        const analise = analisarCsv(utf8(csv));
        if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia abrir o mapeamento");
        expect(analise.mapa).toEqual(["data", "historico", "valor", "ignorar", "ignorar"]);
        const esperado = linhas[0] === P ? ["20.00", "100.00"] : ["100.00", "20.00"];
        const { lancamentos, problemas } = montarLancamentos(analise.tabela, analise.mapa, { inverterDebito: false });
        expect({ valores: lancamentos.map((l) => l.valor), problemas }).toEqual({ valores: esperado, problemas: [] });
        const blocos = await montarEmBlocos(analise.tabela, analise.mapa, { inverterDebito: false }, new AbortController().signal);
        expect(blocos).toMatchObject({ quantidade: 2, problemas: [] });
        expect(blocos?.partes.join("")).toBe(gerarCsv(lancamentos, problemas));
      }
    });

    it.each(["D/C", "Débito/Crédito", "Tipo (D/C)"])("um número inválido em %s não muda o débito de outra linha", async (nome) => {
      for (const final of ["387", "387;", "387;ok"]) {
        const csv = ["data;historico;valor;" + nome + ";obs", D, "02/09/2026;TED;20,00;" + final].join("\n");
        const analise = analisarCsv(utf8(csv));
        if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia abrir o mapeamento");
        expect(analise.mapa[3]).toBe("sentido");
        const opcoes = { inverterDebito: false };
        const { lancamentos, problemas } = montarLancamentos(analise.tabela, analise.mapa, opcoes);
        expect(lancamentos.map((l) => l.valor)).toEqual(["-100.00"]);
        expect(problemas.map((p) => p.linha)).toEqual([3]);
        const blocos = await montarEmBlocos(analise.tabela, analise.mapa, opcoes, new AbortController().signal);
        expect(blocos?.partes.join("")).toBe(gerarCsv(lancamentos, problemas));
        expect(blocos?.problemas).toEqual(problemas);
      }
    });

    it("impede o envio direto quando o D/C contém um número no formato do backend", () => {
      const csv = "data;valor;descricao;D/C\n2026-09-01;100.00;PIX;D\n2026-09-02;20.00;TED;387";
      expect(analisarCsv(utf8(csv))).toMatchObject({ pronto: false, motivo: "formato" });
      expect(lerTudo(csv)).toEqual({ valores: ["-100.00"], linhas: [3] });
    });

    it.each(["D/C saldo", "Saldo (D/C)", "Status DC"])("o nome %s não impõe o sinal ao lançamento com conteúdo misto", async (nome) => {
      const csv = [
        `data;historico;valor;saldo;${nome}`,
        "01/09/2026;PIX recebido;100,00;-300,00;D",
        "02/09/2026;TED recebida;300,00;0,00;0",
      ].join("\n");
      const mapa = mapaDe(csv);
      expect(mapa[4]).toBe("ignorar");
      expect(lerTudo(csv)).toEqual({ valores: ["100.00", "300.00"], linhas: [] });
      const blocos = await montarEmBlocos(lerTabela(csv, ";"), mapa, { inverterDebito: false }, new AbortController().signal);
      expect(blocos).toMatchObject({ quantidade: 2, problemas: [] });
      expect(blocos?.partes.join("")).toContain("2026-09-01;100.00;PIX recebido");
    });

    it.each(["situação", "status", "statusLancamento", "situacaoOperacao"])("um status raro em %s não inverte valores ao crescer a lista", (nome) => {
      for (const n of [10, 11, 24]) {
        const linhas = Array.from({ length: n }, (_, i) => (i % 2 ? D.replace(";D;", ";C;") : D));
        const csv = ["data;historico;valor;" + nome + ";obs", ...linhas, P].join("\n");
        expect(mapaDe(csv)[3]).toBe("ignorar");
        expect(lerTudo(csv)).toEqual({ valores: [...Array<string>(n).fill("100.00"), "20.00"], linhas: [] });
      }
    });

    it("nem a observação cortada da linha", () => {
      expect(mapaDe(`data;historico;valor;situacao;obs\n${D}\n02/09/2026;TED;20,00;P`)[3]).toBe("ignorar");
    });

    it.each([
      ["na ordem do arquivo", ["01/09/2026;PIX;100,00;D;C;ok", "02/09/2026;TED;20,00;P;C;"]],
      ["na ordem inversa", ["02/09/2026;TED;20,00;P;C;", "01/09/2026;PIX;100,00;D;C;ok"]],
    ])("não disputa com a coluna D/C de verdade nem recusa o arquivo, %s", (_, linhas) => {
      const csv = `data;historico;valor;situacao;dc;obs\n${linhas.join("\n")}`;
      expect(analisarCsv(utf8(csv))).toMatchObject({ pronto: false, motivo: "colunas" });
      const tabela = lerTabela(csv, ";");
      expect(sugerirMapa(tabela)).toEqual(["data", "historico", "valor", "ignorar", "sentido", "ignorar"]);
      const { lancamentos, problemas } = montarLancamentos(tabela, sugerirMapa(tabela), { inverterDebito: false });
      expect(problemas).toEqual([]);
      expect(lancamentos.map((l) => l.valor).sort()).toEqual(["100.00", "20.00"]);
    });

    it.each([
      ["um número, com o valor logo depois", "situacao;valor;obs", ["D;100,00;ok", "1;20,00;"]],
      ["um número, com o valor logo depois e a observação cortada", "situacao;valor;obs", ["D;100,00;ok", "1;20,00"]],
      ["um número, com o documento vazio", "valor;situacao;documento", ["100,00;D;123", "20,00;7;"]],
      ["um número, com o saldo vazio", "valor;situacao;saldo", ["100,00;D;500,00", "20,00;1;"]],
      ["um texto que também aparece na observação", "valor;situacao;obs", ["100,00;D;Baixado", "20,00;Baixado;"]],
      ["um texto com a observação cortada, e D e C nas outras linhas", "valor;situacao;obs", ["100,00;D;devolvido", "50,00;C;cancelado", "20,00;P"]],
      ["um texto antes do valor, com D e C nas outras linhas", "tipo;valor;obs", ["D;100,00;ok", "NF;20,00", "C;30,00;ok", "D;40,00;ok"]],
      ["o tipo do documento, com a observação cortada", "valor;tipo_documento;obs", ["100,00;D;ok", "20,00;NF", "30,00;DUP"]],
    ])("o status pode ser %s", (_, colunas, linhas) => {
      for (const ordem of [linhas, [...linhas].reverse()]) {
        const csv = `data;historico;${colunas}\n${ordem.map((linha, n) => `0${n + 1}/09/2026;H${n};${linha}`).join("\n")}`;
        expect(mapaDe(csv)).not.toContain("sentido");
        const { valores, linhas: fora } = lerTudo(csv);
        expect(fora).toEqual([]);
        expect(valores).toHaveLength(linhas.length);
        expect(valores.every((valor) => !valor.startsWith("-"))).toBe(true);
      }
    });

    // aqui a célula é da coluna seguinte: a coluna segue sendo D/C, e só a linha deslocada fica de fora
    it.each([
      ["o nome diz que a coluna é D/C", "D/C", "02/09/2026;TED;20,00;estorno;"],
      ["o nome diz que a coluna é débito/crédito", "Débito/Crédito", "02/09/2026;TED;20,00;estorno;"],
    ])("não tira o sinal das outras linhas quando %s", (_, nome, deslocada) => {
      const csv = `data;historico;valor;${nome};obs\n01/09/2026;PIX;1,00;D;tarifa\n${deslocada}`;
      expect(mapaDe(csv)[3]).toBe("sentido");
      expect(lerTudo(csv)).toEqual({ valores: ["-1.00"], linhas: [3] });
    });

    it.each([
      ["e a linha curta traz o documento no lugar", ["100,00;D;123;ok", "50,00;D;124;ok", "20,00;387;outra"], ["-100.00", "-50.00"], [4]],
      ["e as linhas curtas empatam com as inteiras", ["100,00;D;123;ok", "50,00;C;124;ok", "20,00;387;outra", "21,00;388;outra"], ["-100.00", "50.00"], [4, 5]],
    ])("não tira o sinal das outras linhas quando falta o tipo %s", (_, linhas, valores, fora) => {
      const csv = `data;historico;valor;tipo;documento;obs\n${linhas.map((linha, n) => `0${n + 1}/09/2026;H${n};${linha}`).join("\n")}`;
      expect(lerTudo(csv)).toEqual({ valores, linhas: fora });
    });

    it("conta contábil com ponto ao lado de um valor inteiro não é dinheiro fora do lugar", () => {
      const csv = "data;historico;conta;valor;obs\n01/09/2026;A;31;100,50;ok\n02/09/2026;B;42;30,25;ok\n03/09/2026;C;3.01;20;";
      expect(lerTudo(csv)).toEqual({ valores: ["100.50", "30.25", "20"], linhas: [] });
    });

    it.each(["estorno;", "estorno"])("uma linha deslocada (%s) não tira o sinal de um arquivo grande, e um status que se repete tira", (fim) => {
      const inteiras = Array.from({ length: 24 }, (_, n) => `01/09/2026;H${n};1,00;${n % 2 ? "C" : "D"};ok`);
      const ler = (contra: number) =>
        lerTudo(["data;historico;valor;Tipo;obs", ...inteiras, ...Array<string>(contra).fill(`02/09/2026;TED;20,00;${fim}`)].join("\n"));
      expect(ler(1).valores.filter((valor) => valor === "-1.00")).toHaveLength(12);
      expect(ler(1).linhas).toEqual([26]);
      expect(ler(3).valores.filter((valor) => valor.startsWith("-"))).toEqual([]);
      expect(ler(3).linhas).toEqual([]);
    });

    it("o valor que foi parar na coluna de antes não deixa entrar o número que ficou no lugar dele", () => {
      for (const status of ["D", "P"]) {
        const csv = `data;historico;referencia;valor;situacao;obs\n01/09/2026;PIX;R1;100,00;${status};ok\n02/09/2026;TED;20,00;1;outra;`;
        expect(lerTudo(csv)).toEqual({ valores: ["100.00"], linhas: [3] });
      }
    });

    it.each([
      ["antes do valor", "referencia;valor", "REF1;1,00"],
      ["entre o valor e o débito/crédito", "valor;referencia", "1,00;REF1"],
    ])("nem quando a coluna que falta está %s, e o D cai na coluna de antes", (_, colunas, celulas) => {
      const csv = `data;historico;${colunas};tipo;obs\n01/09/2026;PIX;${celulas};D;ok\n02/09/2026;TED;20,00;D;outra;`;
      expect(mapaDe(csv)[4]).toBe("sentido");
      const { lancamentos, problemas } = montarLancamentos(lerTabela(csv, ";"), mapaDe(csv), { inverterDebito: false });
      expect(lancamentos.map((l) => l.valor)).toEqual(["-1.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([3]);
    });

    it("o débito/crédito à esquerda do status não conta como célula deslocada", () => {
      const csv = "data;historico;valor;dc;situacao;obs\n01/09/2026;PIX;100,00;C;D;ok\n02/09/2026;TED;20,00;C;P;";
      expect(mapaDe(csv)).toEqual(["data", "historico", "valor", "sentido", "ignorar", "ignorar"]);
    });

    it("a coluna D/C vale pelo nome quando nenhuma linha vem preenchida até o fim", () => {
      const csv = "data;historico;valor;D/C;obs\n01/09/2026;PIX;1,00;D;\n02/09/2026;TED;20,00;estorno";
      const { lancamentos, problemas } = montarLancamentos(lerTabela(csv, ";"), mapaDe(csv), { inverterDebito: false });
      expect(lancamentos.map((l) => l.valor)).toEqual(["-1.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([3]);
    });
  });

  it("preserva o envio direto, ignora PIX/TED e recusa dois sentidos", () => {
    expect(analisarCsv(utf8("data;valor;descricao;tipo\n2026-09-01;5;A;D"))).toEqual({ pronto: true });
    const tabela = lerTabela("Data;Valor;Histórico;Tipo\n01/09/2026;5,00;A;PIX\n01/09/2026;6,00;B;TED", ";");
    expect(sugerirMapa(tabela)).toEqual(["data", "valor", "historico", "ignorar"]);
    expect(analisarCsv(utf8("Data;Valor;Histórico;Tipo;DC\n01/09/2026;5,00;A;D;C")))
      .toMatchObject({ pronto: false, motivo: "ilegivel" });
  });
});

describe("o valor importado é o do arquivo (#683)", () => {
  const ler = (csv: string, escolha?: boolean) => {
    const analise = analisarCsv(utf8(csv));
    if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
    const mapa = analise.mapa.map((papel) => papel ?? "valor");
    const inverterDebito = escolha ?? !debitoJaNegativo(analise.tabela, mapa);
    const { lancamentos, problemas } = montarLancamentos(analise.tabela, mapa, { inverterDebito });
    return { valores: lancamentos.map((l) => l.valor), descricoes: lancamentos.map((l) => l.descricao), problemas };
  };

  it.each([
    ["centavos partidos", "valor_bruto,data,valor,obs,descricao\n100,2026-10-01,95,50,Pagamento\n100,2026-10-02,95,,Pix"],
    ["outra coluna de valor antes", "valor_bruto;data;valor;descricao\n100,00;01/10/2026;95,00;Pix"],
  ])("a coluna valor é a do contrato, não a parecida que vem antes: %s", (_, csv) => {
    const analise = analisarCsv(utf8(csv));
    if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
    expect(analise.mapa[analise.tabela.colunas.indexOf("valor")]).toBe("valor");
    expect(analise.mapa[0]).toBe("ignorar");
  });

  it.each(["Descrição", "Histórico", "descricao"])("prioriza Data e Valor mesmo com %s e colunas parecidas antes", (historico) => {
    const csv = `valor_bruto;Data do pedido;Data;VALOR;${historico}\n100,00;30/09/2026;01/10/2026;95,00;Pix`;
    const analise = analisarCsv(utf8(csv));
    if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
    expect(analise.mapa).toEqual(["ignorar", "ignorar", "data", "valor", "historico"]);
    const resultado = montarLancamentos(analise.tabela, analise.mapa, { inverterDebito: false });
    expect(resultado.problemas).toEqual([]);
    expect(gerarCsv(resultado.lancamentos, resultado.problemas)).toBe("data;valor;descricao\n2026-10-01;95.00;Pix\n");
  });

  it("mantém o valor líquido em todos os blocos quando o cabeçalho tem descrição com acento", async () => {
    const csv = "valor_bruto;data;valor;descrição\n" + "100,00;01/10/2026;95,00;Pix\n".repeat(2001);
    const analise = analisarCsv(utf8(csv));
    if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
    const resultado = await montarEmBlocos(analise.tabela, analise.mapa, { inverterDebito: false }, new AbortController().signal);
    expect(resultado?.problemas).toEqual([]);
    expect(resultado?.partes.join("")).toBe("data;valor;descricao\n" + "2026-10-01;95.00;Pix\n".repeat(2001));
  });

  it("Valor Débito e Valor Crédito são as duas colunas, com o débito negativo", () => {
    const csv = "Data;Histórico;Valor Crédito;Valor Débito\n01/09/2026;Pix;80,00;\n02/09/2026;Boleto;;50,00";
    const analise = analisarCsv(utf8(csv));
    if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
    expect(analise.mapa).toEqual(["data", "historico", null, null]);
    expect(ler(csv).valores).toEqual(["80.00", "-50.00"]);
    expect(reconhecerColuna("Valor débito/crédito")).toBe("valor");
    expect(ler(csv.replace("Valor Crédito;Valor Débito", "Valor Crédito (R$);Valor Débito (R$)")).valores).toEqual(["80.00", "-50.00"]);
  });

  it("com histórico e descrição, o histórico é o que vem antes: a descrição pode ser só o complemento", () => {
    expect(ler("DATA;HISTORICO;DESCRICAO;VALOR\n01/09/2026;TED;Obs;1.500,75\n02/09/2026;PIX;;20,00").descricoes).toEqual(["TED", "PIX"]);
  });

  it("o número do lançamento antes não toma o lugar da descrição, como no arquivo que já vem pronto", () => {
    expect(ler("lancamento;data;valor;descricao\n101;01/09/2026;1.500,75;TED\n102;02/09/2026;20,00;PIX").descricoes).toEqual(["TED", "PIX"]);
  });

  describe("linha com mais colunas que o cabeçalho", () => {
    it("fica de fora com o motivo, em vez de entrar com o valor de outra coluna", () => {
      expect(ler("data;historico;valor\n01/09/2026;PIX;1,00;500,00\n02/09/2026;TED;20,00")).toEqual({
        valores: ["20.00"],
        descricoes: ["TED"],
        problemas: [
          { linha: 2, motivo: "A linha tem 4 colunas e o cabeçalho tem 3. Confira se há separador sobrando." },
        ],
      });
    });

    it("não é pronto nem com os nomes do contrato: o backend recusa o arquivo inteiro", () => {
      const { valores, problemas } = ler("data;valor;descricao\n2026-09-01;5.00;Pix; ref 9\n2026-09-02;6.00;Ted");
      expect(valores).toEqual(["6.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([2]);
    });

    it("não esconde a coluna de débito/crédito das outras linhas", () => {
      const { valores } = ler("data;historico;valor;dc\n01/09/2026;PIX;1,00;500,00;D\n02/09/2026;TARIFA;20,00;D");
      expect(valores).toEqual(["-20.00"]);
    });

    it("separador no fim de todas as linhas não é coluna a mais", () => {
      expect(ler("data;historico;valor\n01/09/2026;PIX;1,00;\n02/09/2026;TED;20,00;")).toMatchObject({
        valores: ["1.00", "20.00"],
        problemas: [],
      });
      // com os nomes do contrato, o backend recusaria: precisa ser reescrito
      expect(ler("data;valor;descricao\n2026-09-01;5.00;Pix;\n2026-09-02;6.00;Ted;").valores).toEqual(["5.00", "6.00"]);
    });

    it.each([
      ["com um rodapé", "01/09/2026;PIX;1,00;\n02/09/2026;TED;20,00;\nTotal de 2 lancamentos", [4]],
      ["sem ele na última linha", "01/09/2026;PIX;1,00;\n02/09/2026;TED;20,00;\n03/09/2026;DOC;3,00", []],
      ["dobrado", "01/09/2026;PIX;1,00;;\n02/09/2026;TED;20,00;;", []],
    ])("separador no fim das linhas, %s", (_, linhas, fora) => {
      const { valores, problemas } = ler(`data;historico;valor\n${linhas}`);
      expect(valores.slice(0, 2)).toEqual(["1.00", "20.00"]);
      expect(problemas.map((p) => p.linha)).toEqual(fora);
    });

    it("separador no fim de uma linha só é suspeito: ela pode estar deslocada", () => {
      const { valores, problemas } = ler(
        "data;historico;valor;obs\n01/09/2026;PIX;1001;500,00;\n02/09/2026;TED;20,00;\n03/09/2026;DOC;3,00;x",
      );
      expect(valores).toEqual(["20.00", "3.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([2]);
    });

    it.each([
      [
        "num arquivo que termina as linhas em separador",
        "data;historico;debito;credito\n01/09/2026;BOLETO;1001;500,00;;\n02/09/2026;TARIFA;20,00;;\n03/09/2026;TED;;80,00;",
        ["-20.00", "80.00"],
      ],
      [
        "entre linhas mais curtas que o cabeçalho",
        "data;historico;valor;obs\n01/09/2026;PIX;1001;500,00;\n02/09/2026;TED;20,00\n03/09/2026;DOC;3,00",
        ["20.00", "3.00"],
      ],
    ])("a linha deslocada com a última coluna vazia fica de fora %s", (_, csv, esperado) => {
      const { valores, problemas } = ler(csv);
      expect(valores).toEqual(esperado);
      expect(problemas.map((p) => p.linha)).toEqual([2]);
    });

    it("primeira linha só com separadores não esconde o separador", () => {
      expect(ler(";;\ndata;historico;valor\n01/09/2026;PIX;10,00").valores).toEqual(["10.00"]);
    });

    it("pega a linha deslocada mesmo quando todas terminam em separador", () => {
      const { valores, problemas } = ler("data;historico;valor\n01/09/2026;PIX;1,00;500,00;\n02/09/2026;TED;20,00;");
      expect(valores).toEqual(["20.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([2]);
    });
  });

  describe("aspas", () => {
    it("no meio do campo são texto: cada linha continua um lançamento", () => {
      const csv = 'data;historico;valor\n01/09/2026;PARAFUSO 1/2" ACO;100,00\n02/09/2026;TUBO 3/4" PVC;200,00';
      expect(ler(csv)).toEqual({
        valores: ["100.00", "200.00"],
        descricoes: ['PARAFUSO 1/2" ACO', 'TUBO 3/4" PVC'],
        problemas: [],
      });
    });

    it("no meio do campo não atrapalham achar o separador", () => {
      const csv = 'Data;Valor (R$, bruto);Histórico;Doc\n01/09/2026;100,00;PARAFUSO 1/2" ACO;1\n02/09/2026;200,00;TUBO 3/4" PVC;2';
      expect(detectarDelimitador(csv)).toBe(";");
    });

    it("depois de um espaço continuam valendo", () => {
      expect(ler('data;historico;valor\n01/09/2026; "PIX; loja 9"; "100,00"')).toMatchObject({
        valores: ["100.00"],
        descricoes: ["PIX; loja 9"],
      });
    });

    it("com vírgula dentro, no cabeçalho, não escondem o separador", () => {
      const csv = '"Data";"Histórico";"Valor (R$, bruto)"\n"01/09/2026";"PIX";"1,00";\n"02/09/2026";"TED";"20,00";';
      expect(ler(csv).valores).toEqual(["1.00", "20.00"]);
    });

    it("em volta de texto com separador e quebra de linha continuam um campo só", () => {
      const csv = 'data;historico;valor\n01/09/2026;"Pix; ref ""A""\nlinha 2; 9";100,00\n02/09/2026;TED;20,00';
      expect(ler(csv)).toMatchObject({ valores: ["100.00", "20.00"], problemas: [] });
    });

    it("sem escape num arquivo todo entre aspas recusam o arquivo: o valor sairia da coluna seguinte", () => {
      const csv = '"data";"historico";"valor";"saldo"\n"01/09/2026";"PARAFUSO 1/2"";"100,00";"500,00"';
      expect(analisarCsv(utf8(csv))).toMatchObject({ motivo: "ilegivel", mensagem: expect.stringContaining("A linha 2 tem aspas") });
    });

    it("que engolem um lançamento recusam até o arquivo com os nomes do contrato", () => {
      const csv = 'data;valor;descricao\n2026-09-01;100.00;"ACO\n2026-09-02;200.00;TUBO 3/4"\n2026-09-03;5.00;Pix\n';
      expect(analisarCsv(utf8(csv))).toMatchObject({ motivo: "ilegivel", mensagem: expect.stringContaining("A linha 2 tem aspas") });
    });

    it.each([
      ["abertas até o fim do arquivo", '02/09/2026;"ACO;100,00\n03/09/2026;TED;200,00\n'],
      ["fechadas pelas aspas de outra linha", '02/09/2026;"ACO;100,00\n03/09/2026;"TUBO;200,00\n'],
      ["fechadas em outra linha, antes de um espaço", '02/09/2026;"ACO;100,00\n03/09/2026;TUBO 3/4" PVC;200,00\n'],
      ["fechadas em outra linha, antes do separador", '02/09/2026;"ACO;100,00\n03/09/2026;TUBO 3/4";200,00\n'],
      ["sozinhas na última linha", '"'],
    ])("%s recusam o arquivo, que perderia lançamentos", (_, linhas) => {
      const csv = `data;historico;valor\n01/09/2026;PIX;1,00\n${linhas}`;
      expect(analisarCsv(utf8(csv))).toEqual({
        pronto: false,
        motivo: "ilegivel",
        mensagem:
          "A linha 3 tem aspas que não fecham no lugar certo. Corrija a linha ou baixe o arquivo de novo e envie outra vez.",
      });
    });
  });

  describe("linha com menos colunas que o cabeçalho (#687)", () => {
    const faltaColuna = (tem: number, de: number) =>
      `A linha tem ${tem} colunas e o cabeçalho tem ${de}: não dá para saber qual falta. No arquivo, ponha uma coluna vazia no lugar da que falta e envie de novo.`;
    const FORA_DO_LUGAR =
      "A linha tem um valor fora do lugar e termina com a coluna vazia: parece faltar uma coluna no meio. Corrija no arquivo e envie de novo.";

    // A linha curta em que o valor lido pela posição também cabe numa coluna seguinte: não há como saber qual é.
    it.each([
      [
        "falta uma coluna entre o histórico e o valor",
        "data;historico;referencia;valor;saldo\n01/09/2026;PIX;REF1;1,00;501,00",
        "02/09/2026;TED;20,00;521,00",
      ],
      [
        "falta uma coluna antes do valor e a do fim está lá",
        "data;historico;referencia;valor;saldo;obs\n01/09/2026;PIX;REF1;1,00;501,00;ok",
        "02/09/2026;TED;20,00;521,00;ok",
      ],
      [
        "faltam duas colunas antes do valor",
        "data;historico;agencia;referencia;valor;saldo\n01/09/2026;PIX;0001;REF1;1,00;501,00",
        "02/09/2026;TED;521,00;90,00",
      ],
      [
        "falta o próprio valor, e no lugar dele viria o saldo",
        "data;historico;valor;saldo\n01/09/2026;PIX;1,00;501,00",
        "02/09/2026;TED;521,00",
      ],
      [
        "falta o valor, e no lugar dele viria o número do documento",
        "data;historico;valor;documento\n01/09/2026;PIX;1,00;4471",
        "02/09/2026;TED;4472",
      ],
      [
        "o valor foi parar na coluna de antes e no lugar dele está a observação",
        "data;historico;referencia;valor;obs\n01/09/2026;PIX;REF1;1,00;ok",
        "02/09/2026;TED;20,00;7",
      ],
      [
        "o saldo ainda não apareceu preenchido",
        "data;historico;referencia;valor;saldo\n01/09/2026;PIX;REF1;1,00;",
        "02/09/2026;TED;REF2;521,00",
      ],
    ])("fica de fora quando %s", (_, inicio, curta) => {
      const { valores, problemas } = ler(`${inicio}\n${curta}`);
      expect(valores).toEqual(["1.00"]);
      const [tem, de] = [curta, inicio.split("\n")[0]].map((linha) => linha.split(";").length);
      expect(problemas).toEqual([{ linha: 3, motivo: faltaColuna(tem, de) }]);
    });

    it("fica de fora quando não dá para saber se é débito ou crédito", () => {
      const { valores, problemas } = ler("data;historico;debito;credito\n01/09/2026;Pix;;80,00\n02/09/2026;Boleto;50,00");
      expect(valores).toEqual(["80.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([3]);
    });

    it("fica de fora quando o D ou C lido pode ser da coluna seguinte", () => {
      const csv = "data;historico;valor;dc;tipo\n01/09/2026;PIX;1,00;D;C\n02/09/2026;DOC;3,00;D;X\n03/09/2026;TED;20,00;C";
      const { valores, problemas } = ler(csv);
      expect(valores).toEqual(["-1.00", "-3.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([4]);
    });

    it("a linha sem o D/C, completada no fim, não faz as outras perderem o sinal", () => {
      const csv = "data;historico;valor;dc;saldo\n01/09/2026;PIX;1,00;D;501,00\n02/09/2026;TED;20,00;521,00;";
      const { valores, problemas } = ler(csv);
      expect(valores).toEqual(["-1.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([3]);
    });

    it("nenhuma linha entra quando a coluna falta no arquivo inteiro", () => {
      const { valores, problemas } = ler(
        "data;historico;referencia;valor;saldo\n01/09/2026;PIX;1,00;501,00\n02/09/2026;TED;20,00;521,00",
      );
      expect(valores).toEqual([]);
      expect(problemas.map((p) => p.linha)).toEqual([2, 3]);
    });

    it.each([
      ["a observação, com o saldo no lugar", "data;historico;referencia;valor;saldo;obs", "01/09/2026;PIX;REF1;1,00;501,00;ok", "02/09/2026;TED;REF2;20,00;521,00"],
      ["a observação que nenhuma linha traz", "data;historico;referencia;valor;saldo;obs", "01/09/2026;PIX;REF1;1,00;501,00", "02/09/2026;TED;REF2;20,00;521,00"],
      ["o separador que só o cabeçalho tem no fim", "data;historico;valor;saldo;", "01/09/2026;PIX;1,00;501,00", "02/09/2026;TED;20,00;521,00"],
      ["duas colunas de texto", "data;historico;valor;obs;centro", "01/09/2026;PIX;1,00;ok;Loja", "02/09/2026;TED;20,00"],
      ["a observação, com uma tarifa antes do valor", "data;historico;tarifa;valor;obs", "01/09/2026;PIX;0,50;1,00;ok", "02/09/2026;TED;0,90;20,00"],
      ["a observação, depois do débito/crédito", "data;historico;valor;dc;obs", "01/09/2026;PIX;1,00;C;ok", "02/09/2026;TED;20,00;C"],
    ])("entra quando só falta no fim %s", (_, cabecalho, primeira, segunda) => {
      expect(ler(`${cabecalho}\n${primeira}\n${segunda}`)).toMatchObject({ valores: ["1.00", "20.00"], problemas: [] });
    });

    // o separador no fim completa a conta de colunas da linha deslocada, e ela parecia inteira
    it.each([
      ["todas as linhas terminam em separador", "01/09/2026;PIX;REF1;1,00;501,00;", "02/09/2026;TED;20,00;521,00;", "03/09/2026;DOC;REF3;3,00;524,00;", faltaColuna(4, 5)],
      ["o separador do fim vem dobrado", "01/09/2026;PIX;REF1;1,00;501,00;;", "02/09/2026;TED;20,00;521,00;;", "03/09/2026;DOC;REF3;3,00;524,00;;", faltaColuna(4, 5)],
      ["a pessoa completou a linha no fim", "01/09/2026;PIX;REF1;1,00;501,00", "02/09/2026;TED;20,00;521,00;", "03/09/2026;DOC;REF3;3,00;524,00", FORA_DO_LUGAR],
    ])("fica de fora também quando %s", (_, antes, deslocada, depois, motivo) => {
      expect(ler(`data;historico;referencia;valor;saldo\n${antes}\n${deslocada}\n${depois}`)).toEqual({
        valores: ["1.00", "3.00"],
        descricoes: ["PIX", "DOC"],
        problemas: [{ linha: 3, motivo }],
      });
    });

    it.each([
      ["sem a referência", "data;historico;referencia;valor;saldo\n01/09/2026;PIX;REF1;1,00;501,00;\n02/09/2026;TED;20,00;521,00;"],
      ["sem o histórico", "data;historico;valor;saldo\n01/09/2026;PIX;1,00;501,00;\n02/09/2026;20,00;521,00;"],
    ])("com só duas linhas terminadas em separador, o saldo da deslocada não entra: %s", (_, csv) => {
      expect(ler(csv).valores).not.toContain("521.00");
      expect(ler(csv).problemas).toContainEqual({ linha: 3, motivo: FORA_DO_LUGAR });
    });

    it("com os nomes do contrato, a linha deslocada e completada no fim não sobe direto", () => {
      const analise = analisarCsv(
        utf8("data;descricao;referencia;valor;saldo\n2026-09-01;PIX;REF1;1.00;501.00\n2026-09-02;TED;20.00;521.00;"),
      );
      expect(analise).toMatchObject({ pronto: false, motivo: "formato" });
    });

    it.each([
      ["o saldo vazio em algumas linhas", "data;historico;referencia;valor;saldo\n01/09/2026;PIX;REF1;1,00;\n02/09/2026;TED;;20,00;521,00"],
      ["o saldo vazio em todas", "data;historico;tarifa;valor;saldo\n01/09/2026;PIX;0,50;1,00;\n02/09/2026;TED;0,90;20,00;"],
      ["encargos antes do valor e nenhuma observação", "data;historico;encargos;valor;obs\n01/09/2026;PIX;0,38;1,00\n02/09/2026;TED;0,40;20,00"],
      ["um documento de números inteiros depois do valor", "data;historico;valor;documento\n01/09/2026;PIX;1,00;4471\n02/09/2026;TED;20,00"],
    ])("a linha certa continua entrando com %s", (_, csv) => {
      expect(ler(csv)).toMatchObject({ valores: ["1.00", "20.00"], problemas: [] });
    });

    it("a referência vazia nas outras linhas não faz da deslocada a maioria", () => {
      const linhas = "01/09/2026;PIX;;1,00;501,00\n02/09/2026;TED;20,00;521,00;\n03/09/2026;DOC;;3,00;524,00";
      expect(ler(`data;historico;referencia;valor;saldo\n${linhas}`)).toMatchObject({
        valores: ["1.00", "3.00"],
        problemas: [{ linha: 3, motivo: FORA_DO_LUGAR }],
      });
    });

    it.each([
      ["e com a observação no lugar dele", "obs", "01/09/2026;PIX;1,00;D;ok\n02/09/2026;TED;20,00;tarifa"],
      ["e com o saldo sem centavos no lugar dele", "saldo", "01/09/2026;PIX;1,00;D;501\n02/09/2026;TED;20,00;521;"],
    ])("a linha sem o D/C %s não apaga o sinal das outras", (_, ultima, linhas) => {
      const { valores, problemas } = ler(`data;historico;valor;dc;${ultima}\n${linhas}`);
      expect(valores).toEqual(["-1.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([3]);
    });

    it("débito e crédito preenchidos com o saldo vazio: um deles pode ser o saldo", () => {
      const cabecalho = "data;historico;debito;credito;saldo\n01/09/2026;PIX;;80,00;80,00\n";
      expect(ler(`${cabecalho}02/09/2026;TED;50,00;130,00;`)).toMatchObject({ valores: ["80.00"], problemas: [{ linha: 3 }] });
      // o zero que o sistema escreve do outro lado não conta
      expect(ler(`${cabecalho}02/09/2026;TED;50,00;0,00;`)).toMatchObject({ valores: ["80.00", "-50.00"], problemas: [] });
    });

    it.each([
      ["uma coluna de S/N chamada bloqueado", "data;historico;valor;bloqueado\n01/09/2026;PIX;1,00;N\n02/09/2026;TED;20,00"],
      ["conta contábil com ponto e valores com vírgula", "data;historico;conta;valor;saldo\n01/09/2026;PIX;1.01.003;1,00;\n02/09/2026;TED;3.01;20,00;"],
    ])("não estranha %s", (_, csv) => {
      expect(ler(csv)).toMatchObject({ valores: ["1.00", "20.00"], problemas: [] });
    });

    it("uma referência com centavos numa linha só não libera a linha deslocada", () => {
      const { valores, problemas } = ler(
        "data;historico;ref;valor;obs\n01/09/2026;NF;12,50;1,00;ok\n01/09/2026;PIX;REF1;2,00;ok\n02/09/2026;TED;-R$ 20,00;7",
      );
      expect(valores).toEqual(["1.00", "2.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([4]);
    });

    it("descrição com o separador entre aspas e débito negativo não contam como coluna a menos", () => {
      const csv = 'data;historico;referencia;valor;saldo\n01/09/2026;"PIX; loja";REF1;-1,00;499,00\n02/09/2026;TED;;-20,00;479,00';
      expect(ler(csv)).toEqual({ valores: ["-1.00", "-20.00"], descricoes: ["PIX; loja", "TED"], problemas: [] });
    });

    it("em blocos, a linha ambígua sai igual: o bloco só com ela não muda a regra", async () => {
      const completas = Array.from({ length: 500 }, () => "01/09/2026;PIX;REF1;1,00;4471").join("\n");
      const analise = analisarCsv(utf8(`data;historico;referencia;valor;documento\n${completas}\n02/09/2026;TED;REF2;4472`));
      if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
      const opcoes = { inverterDebito: false };
      const emBlocos = await montarEmBlocos(analise.tabela, analise.mapa, opcoes, new AbortController().signal);
      expect(emBlocos).toMatchObject({ quantidade: 500, problemas: [{ linha: 502, motivo: faltaColuna(4, 5) }] });
      expect(emBlocos?.problemas).toEqual(montarLancamentos(analise.tabela, analise.mapa, opcoes).problemas);
      expect(emBlocos?.partes.join("")).not.toContain("4472");
    });

    it("o número é o da linha no arquivo, mesmo com linha em branco antes, também no segundo bloco", async () => {
      const boas = Array.from({ length: 501 }, () => '01/09/2026;"PIX\nloja";REF1;1,00;501,00').join("\n");
      const analise = analisarCsv(utf8(`data;historico;referencia;valor;saldo\n\n${boas}\n02/09/2026;TED;20,00;521,00`));
      if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
      const opcoes = { inverterDebito: false };
      expect(montarLancamentos(analise.tabela, analise.mapa, opcoes).problemas.map((p) => p.linha)).toEqual([1005]);
      const emBlocos = await montarEmBlocos(analise.tabela, analise.mapa, opcoes, new AbortController().signal);
      expect(emBlocos?.problemas.map((p) => p.linha)).toEqual([1005]);
    });

    it.each([
      ["o valor no lugar do histórico", "02/09/2026;20,00;521,00"],
      ["uma data no lugar do histórico", "02/09/2026;02/09/2026;20,00"],
    ])("fica de fora com %s: o valor sairia da coluna seguinte", (_, linha) => {
      expect(ler(`data;historico;valor;saldo\n01/09/2026;PIX;1,00;501,00\n${linha}`)).toEqual({
        valores: ["1.00"],
        descricoes: ["PIX"],
        problemas: [{ linha: 3, motivo: faltaColuna(3, 4) }],
      });
    });

    it("entra quando só faltam as colunas vazias do fim", () => {
      expect(ler("data;historico;valor;obs\n01/09/2026;PIX;1,00;ok\n02/09/2026;TED;20,00")).toEqual({
        valores: ["1.00", "20.00"],
        descricoes: ["PIX", "TED"],
        problemas: [],
      });
    });

    it("não esconde a coluna de débito/crédito das outras linhas", () => {
      const { valores, problemas } = ler("data;historico;dc;valor\n01/09/2026;PIX;D;1,00\n02/09/2026;C;20,00");
      expect(valores).toEqual(["-1.00"]);
      expect(problemas.map((p) => p.linha)).toEqual([3]);
    });

    it("uma coluna de situação com C e P não vira débito/crédito quando a coluna final foi cortada", () => {
      const csv = "data;historico;valor;status;obs\n01/09/2026;PIX;1,00;C\n02/09/2026;TED;20,00;P";
      expect(ler(csv)).toMatchObject({ valores: ["1.00", "20.00"], problemas: [] });
    });

    it("não muda a sugestão do sinal do débito", () => {
      const csv = "data;historico;debito;credito\n01/09/2026;-900,00;-1.000,00\n02/09/2026;Boleto;50,00;";
      expect(ler(csv).valores).toEqual(["-50.00"]);
    });

    describe("quando nenhuma linha traz a última coluna do cabeçalho", () => {
      it("o histórico só com o número do documento entra", () => {
        const csv = "data;historico;valor;\n01/09/2026;000123;1,00\n02/09/2026;4471;20,00";
        expect(ler(csv)).toEqual({ valores: ["1.00", "20.00"], descricoes: ["000123", "4471"], problemas: [] });
      });

      it("uma coluna de situação com D e 1 não vira débito/crédito", () => {
        const csv = "data;historico;valor;status;obs\n01/09/2026;PIX;1,00;D\n02/09/2026;TED;20,00;1\n03/09/2026;DOC;30,00;D";
        expect(ler(csv)).toMatchObject({ valores: ["1.00", "20.00", "30.00"], problemas: [] });
      });

      it("um valor com centavos no lugar do histórico continua de fora", () => {
        const { valores, problemas } = ler("data;historico;valor;saldo\n02/09/2026;20,00;521,00");
        expect(valores).toEqual([]);
        expect(problemas.map((p) => p.linha)).toEqual([2]);
      });
    });

    it("um número sem centavos no lugar do histórico fica de fora mesmo se só a linha curta traz o saldo", () => {
      const { valores, problemas } = ler("data;historico;valor;saldo\n01/09/2026;PIX;1;\n02/09/2026;20;521");
      expect(valores).toEqual(["1"]);
      expect(problemas.map((p) => p.linha)).toEqual([3]);
    });

    // o segundo bloco só tem a linha curta: a maior linha é a do arquivo inteiro
    it.each([
      ["fica de fora se outra linha é mais comprida", "saldo", "01/09/2026;PIX;1,00;501,00", "02/09/2026;20;521", [502]],
      ["entra se nenhuma é", "", "01/09/2026;PIX;1,00", "02/09/2026;4471;20,00", []],
    ])("um número sem centavos no lugar do histórico %s, também em blocos", async (_, ultima, completa, curta, esperado) => {
      const linhas = Array.from({ length: 500 }, () => completa).join("\n");
      const analise = analisarCsv(utf8(`data;historico;valor;${ultima}\n${linhas}\n${curta}`));
      if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
      const opcoes = { inverterDebito: false };
      const { problemas } = montarLancamentos(analise.tabela, analise.mapa, opcoes);
      expect(problemas.map((p) => p.linha)).toEqual(esperado);
      const emBlocos = await montarEmBlocos(analise.tabela, analise.mapa, opcoes, new AbortController().signal);
      expect(emBlocos?.problemas).toEqual(problemas);
    });
  });

  // "TED,-12,50" num arquivo separado por vírgula: o -12 fica no valor e o 50 na coluna seguinte
  describe("a vírgula dos centavos é a que separa as colunas", () => {
    it.each([
      ["o saldo veio vazio", "data,historico,valor,saldo\n01/09/2026,TED,-12,50\n02/09/2026,PIX,100,"],
      ["uma casa só", "data,historico,valor,saldo\n01/09/2026,TED,-12,5\n02/09/2026,PIX,100,"],
      ["sinal no fim", "data,historico,valor,saldo\n01/09/2026,TED,12,50-\n02/09/2026,PIX,100,"],
      ["débito e crédito", "data,historico,debito,credito\n01/09/2026,TED,12,50\n02/09/2026,PIX,,100"],
      ["espaço ou moeda no fim", "data,historico,valor,saldo\n01/09/2026,TED,-12,50 BRL \n02/09/2026,PIX,100,"],
      ["número entre aspas em outra coluna", 'data,historico,doc,valor,saldo\n01/09/2026,TED,"4471",-12,50\n02/09/2026,PIX,"4472",100,'],
      ["cabeçalho entre aspas", '"data","historico","valor","saldo"\n01/09/2026,"TED",-12,50\n02/09/2026,"PIX",100,'],
      ["linha curta", "data,historico,valor,saldo,obs\n01/09/2026,TED,-12,50\n02/09/2026,PIX,100,,"],
      ["nos nomes do backend", "data,descricao,valor,saldo\n2026-09-01,TED,-12,50\n2026-09-02,PIX,100,"],
    ])("a linha fica de fora, com o número e o que fazer: %s", async (_, csv) => {
      const analise = analisarCsv(utf8(csv));
      if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
      const mapa = analise.mapa.map((papel, i) => (/^(debito|credito)$/.test(analise.tabela.colunas[i]) ? "valor" : papel));
      const opcoes = { inverterDebito: true };
      const { lancamentos, problemas } = montarLancamentos(analise.tabela, mapa, opcoes);
      expect(lancamentos.map((l) => l.valor)).toEqual(["100"]);
      expect(problemas).toEqual([{ linha: 2, motivo: expect.stringMatching(/centavos.*aspas/) }]);
      const emBlocos = await montarEmBlocos(analise.tabela, mapa, opcoes, new AbortController().signal);
      expect(emBlocos?.problemas).toEqual(problemas);
    });

    it.each(["SALDO EM,30.09.26,", ",Total 88.50,"])("um texto na coluna de valor não prova que o arquivo traz centavos: %s", (resto) => {
      const { valores, problemas } = ler(`data,historico,valor,saldo\n01/09/2026,TED,-12,50\n02/09/2026,PIX,100,\n03/09/2026,${resto}`);
      expect(valores).toEqual(["100"]);
      expect(problemas.map((p) => p.linha)).toEqual([2, 4]);
    });

    it("a linha que não entra não muda a sugestão de sinal", () => {
      const csv = "data,historico,debito,credito\n01/09/2026,A,100-,\n02/09/2026,B,12,50-\n03/09/2026,C,13,50-\n04/09/2026,D,,300";
      expect(ler(csv).valores).toEqual(["-100", "300"]);
    });

    it.each([
      ["centavos com ponto", "data,historico,valor,saldo\n01/09/2026,TED,-12,50\n02/09/2026,PIX,100.00,150.00", ["-12", "100.00"]],
      ["centavos entre aspas", 'data,historico,valor,saldo\n01/09/2026,TED,-12,50\n02/09/2026,PIX,"100,00","150,00"', ["-12", "100.00"]],
      ["uma casa com ponto", "data,historico,valor,categoria\n01/09/2026,TED,-150.5,3\n02/09/2026,PIX,100,12", ["-150.5", "100"]],
      ["centavos com ponto no saldo", "data,historico,valor,parcela,saldo\n01/09/2026,TED,-150,1,1500.75", ["-150"]],
      ["o valor entre aspas", 'data,historico,valor,banco\n01/09/2026,TED,"-150","33"', ["-150"]],
      ["zero na coluna seguinte", "data,historico,debito,credito\n01/09/2026,TED,150,0\n02/09/2026,PIX,0,1200", ["-150", "1200"]],
      ["saldo que não é centavo", "data,historico,valor,saldo\n01/09/2026,TED,-12,500", ["-12"]],
      ["ponto e vírgula separando", "data;historico;valor;saldo\n01/09/2026;TED;-12;50", ["-12"]],
    ])("o arquivo que não parte os centavos entra: %s", (_, csv, esperado) => {
      const { valores, problemas } = ler(csv);
      expect(problemas).toEqual([]);
      expect(valores).toEqual(esperado);
    });
  });

  describe("débito e crédito em colunas separadas", () => {
    const comDebitos = (...debitos: string[]) =>
      `data;historico;debito;credito\n${debitos.map((d) => `01/09/2026;Boleto;${d};`).join("\n")}\n02/09/2026;Pix;;80,00`;

    it.each([
      ["débito que já vem negativo continua negativo", ["-50,00", "-3,00"], ["-50.00", "-3.00", "80.00"]],
      ["débito positivo vira negativo", ["50,00", "3,00"], ["-50.00", "-3.00", "80.00"]],
      ["estorno entre débitos positivos", ["50,00", "-3,00", "-2,00"], ["-50.00", "3.00", "2.00", "80.00"]],
      ["estorno entre débitos negativos", ["-50,00", "-20,00", "3,00"], ["-50.00", "-20.00", "3.00", "80.00"]],
      ["estorno maior que os débitos", ["50,00", "20,00", "-200,00"], ["-50.00", "-20.00", "200.00", "80.00"]],
    ])("%s, com a opção que o Ledgr sugere", (_, debitos, esperado) => {
      expect(ler(comDebitos(...debitos)).valores).toEqual(esperado);
    });

    it("a linha que não entra não muda a sugestão", () => {
      const csv = "data;historico;debito;credito\n;Saldo anterior;-1.000,00;\n;Bloqueado;-5,00;\n02/09/2026;Boleto;50,00;";
      expect(ler(csv).valores).toEqual(["-50.00"]);
    });

    it("monta com a opção recebida, seja qual for o sinal do arquivo", () => {
      expect(ler(comDebitos("-50,00"), true).valores).toEqual(["50.00", "80.00"]);
      expect(ler(comDebitos("50,00"), false).valores).toEqual(["50.00", "80.00"]);
    });
  });
});

describe("a linha que não dá para ler conta como não lida no backend", () => {
  const ABRE = "data;valor;descricao\n";
  const ler = (csv: string) => {
    const analise = analisarCsv(utf8(csv));
    if (analise.pronto || analise.motivo === "ilegivel") throw new Error("devia ter a tabela");
    const mapa = analise.mapa.map((papel) => papel ?? "valor");
    const { lancamentos, problemas } = montarLancamentos(analise.tabela, mapa, { inverterDebito: true });
    return { tabela: analise.tabela, mapa, lancamentos, problemas, csv: gerarCsv(lancamentos, problemas) };
  };

  it("vai depois dos lançamentos, com o número dela e o motivo no lugar do valor, sem o texto do arquivo", () => {
    const { csv } = ler(
      "data;historico;valor\n31/02/2026;FULANO DE TAL;1,00\n01/09/2026;PIX;2,00\n02/09/2026;TED;FULANO DE TAL\n03/09/2026;;3,00",
    );
    expect(csv).toBe(
      `${ABRE}2026-09-01;2.00;PIX\n;Linha 2: Data que não dá para ler.;\n;Linha 4: Valor que não dá para ler.;\n;Linha 5: Linha sem histórico.;\n`,
    );
  });

  it("o motivo com o nome de uma coluna continua num campo só", () => {
    const { csv } = ler('data;historico;valor;"D;C"\n01/09/2026;PIX;1,00;C\n02/09/2026;TED;2,00;');
    expect(csv).toBe(`${ABRE}2026-09-01;1.00;PIX\n;"Linha 3: Falta indicar débito ou crédito na coluna “D;C”.";\n`);
  });

  it.each([
    ["total no rodapé", "data;historico;valor", "Total;;1.234,56"],
    ["total numa coluna antes da data", "conta;data;historico;valor", "Total geral;;;1.234,56"],
    ["subtotal", "data;historico;valor", "Sub-total;;1.234,56"],
    ["saldo com a data no texto", "data;historico;valor", "Saldo em 30/09/2026;;1.234,56"],
    ["saldo sem data", "data;historico;valor", ";SALDO ANTERIOR;1.000,00"],
    ["saldo com a data zerada", "data;historico;valor", "00/00/0000;Saldo do dia;1.000,00"],
    ["saldo sem valor na coluna do valor", "data;historico;valor;saldo", "02/09/2026;S A L D O;;1.000,00"],
    ["saldo sem débito nem crédito", "data;historico;valor;dc", "02/09/2026;SALDO DO DIA;1.000,00;"],
    ["saldo zerado", "data;historico;valor", "02/09/2026;SALDO ANTERIOR;0,00"],
  ])("a de saldo ou total não é lançamento perdido, e não vai: %s", (_, cabecalho, linha) => {
    const boa = { data: "01/09/2026", historico: "PIX", valor: "1,00", conta: "CC", saldo: "2,00", dc: "C" };
    const certa = cabecalho.split(";").map((nome) => boa[nome as keyof typeof boa]).join(";");
    const { csv, problemas } = ler(`${cabecalho}\n${certa}\n${linha}`);
    expect(problemas).toEqual([{ linha: 3, motivo: "Linha de saldo ou total, não é lançamento." }]);
    expect(csv).toBe(`${ABRE}2026-09-01;1.00;PIX\n`);
  });

  it.each([
    ["data que não existe", "31/02/2026;TOTAL PASS;-99,90"],
    ["valor com três casas", "02/09/2026;TOTAL EXPRESS;-1.234"],
    ["outra palavra que começa igual", ";TOTALENERGIES;-99,90"],
    ["a palavra no meio", ";PGTO TOTAL PASS;-99,90"],
  ])("um pagamento a quem se chama Total continua contando: %s", (_, linha) => {
    const { csv, problemas } = ler(`data;historico;valor\n01/09/2026;PIX;1,00\n${linha}`);
    expect(problemas).toEqual([{ linha: 3, motivo: expect.stringMatching(/^(Data|Valor)/) }]);
    expect(csv).toContain("\n;Linha 3: ");
  });

  // com data e valor, o backend a recusa pela primeira palavra do histórico: aqui ela já sai com o número certo
  it.each(["SALDO DO DIA", "Saldo30/09", "S A L D O", "TOTAL PASS", "Total_geral"])(
    "a de saldo ou total com data e valor fica de fora e conta, com o número e o motivo dela: %s",
    (historico) => {
      const { csv, lancamentos, problemas } = ler(`data;historico;valor\n01/09/2026;PIX;1,00\n02/09/2026;${historico};5,00`);
      const motivo =
        "O histórico começa com “saldo” ou “total”, e a linha não entra. Se for um lançamento, mude o histórico no arquivo e envie de novo.";
      expect(lancamentos).toHaveLength(1);
      expect(problemas).toEqual([{ linha: 3, motivo }]);
      expect(csv).toBe(`${ABRE}2026-09-01;1.00;PIX\n;Linha 3: ${motivo};\n`);
    },
  );

  it.each(["SALDOS E CIA LTDA", "TOTALENERGIES", "SUBTOTAL", "PGTO TOTAL PASS", "(SALDO) DO DIA"])(
    "a que o backend aceita com data e valor continua entrando: %s",
    (historico) => {
      const { csv, problemas } = ler(`data;historico;valor\n02/09/2026;${historico};5,00`);
      expect(problemas).toEqual([]);
      expect(csv).toBe(`${ABRE}2026-09-02;5.00;${historico}\n`);
    },
  );

  it("não passa das 1.000 linhas com erro que o backend aceita, contando as de saldo com data e valor", () => {
    const linhas = [
      ...Array.from({ length: 3 }, () => "01/09/2026;SALDO DO DIA;5,00"),
      ...Array.from({ length: 1200 }, () => "31/02/2026;PIX;1,00"),
      "02/09/2026;TED;2,00",
    ];
    const { csv, problemas } = ler(`data;historico;valor\n${linhas.join("\n")}`);
    expect(problemas).toHaveLength(1203);
    expect(csv.match(/;Linha \d+: /g)).toHaveLength(1000);
    expect(csv).not.toContain("SALDO DO DIA");
  });

  it("em blocos sai o mesmo arquivo, com o número da linha no arquivo inteiro", async () => {
    const linhas = Array.from({ length: 1300 }, (_, i) =>
      i % 100 === 99 ? "31/02/2026;PIX;1,00" : i % 100 === 50 ? "01/09/2026;SALDO DO DIA;5,00" : "01/09/2026;PIX;1,00");
    const { tabela, mapa, problemas, csv } = ler(`data;historico;valor\n${linhas.join("\n")}`);
    const emBlocos = await montarEmBlocos(tabela, mapa, { inverterDebito: true }, new AbortController().signal);
    expect(emBlocos?.partes.join("")).toBe(csv);
    expect(emBlocos?.problemas).toEqual(problemas);
    expect(csv).toContain(";Linha 1301: Data que não dá para ler.;\n");
  });
});

describe("linhaDoArquivo", () => {
  it("volta ao número da linha e ao motivo que a pessoa viu ao apontar as colunas", () => {
    expect(linhaDoArquivo({ identificador: "9", motivo: "Valor inválido no CSV: 'Linha 14: Data que não dá para ler.'" })).toEqual({
      identificador: "14",
      motivo: "Data que não dá para ler.",
    });
    // com aspas simples no texto, o backend escreve o motivo entre aspas duplas
    expect(linhaDoArquivo({ identificador: "9", motivo: `Valor inválido no CSV: "Linha 3: Falta indicar débito ou crédito na coluna “D'C”."` })).toEqual({
      identificador: "3",
      motivo: "Falta indicar débito ou crédito na coluna “D'C”.",
    });
  });

  it.each(["Valor inválido no CSV: 'abc'", "linha de saldo ou total, não é lançamento"])("não mexe no motivo do próprio backend: %s", (motivo) => {
    expect(linhaDoArquivo({ identificador: "9", motivo })).toEqual({ identificador: "9", motivo });
  });
});
