import { describe, expect, it } from "vitest";
import {
  analisarCsv,
  decodificar,
  detectarDelimitador,
  gerarCsv,
  lerTabela,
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
  expect(resultado?.partes.join("")).toBe(gerarCsv(referencia.lancamentos));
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
    });
  });

  it("ignora linha em branco e completa linha curta", () => {
    expect(lerTabela("a;b;c\r\n1;2\r\n\r\n", ";").linhas).toEqual([["1", "2", ""]]);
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
    ]);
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
    expect(analisarCsv(utf8(gerarCsv(lancamentos)))).toEqual({ pronto: true });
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
    expect(gerarCsv(resultado.lancamentos)).toContain("2026-09-02;-12.50;TARIFA");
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

  it("preserva o envio direto, ignora PIX/TED e recusa dois sentidos", () => {
    expect(analisarCsv(utf8("data;valor;descricao;tipo\n2026-09-01;5;A;D"))).toEqual({ pronto: true });
    const tabela = lerTabela("Data;Valor;Histórico;Tipo\n01/09/2026;5,00;A;PIX\n01/09/2026;6,00;B;TED", ";");
    expect(sugerirMapa(tabela)).toEqual(["data", "valor", "historico", "ignorar"]);
    expect(analisarCsv(utf8("Data;Valor;Histórico;Tipo;DC\n01/09/2026;5,00;A;D;C")))
      .toMatchObject({ pronto: false, motivo: "ilegivel" });
  });
});
