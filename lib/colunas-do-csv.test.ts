import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analisarCsv, type Analise, type Mapa } from "./csv-extrato";
import { colunasLembradas, lembrarColunas } from "./colunas-do-csv";

const ANA = "ana@telhacerta.com.br";
const EMPRESA = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const OUTRA_EMPRESA = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

const CABECALHO = "DT_LANC;HISTORICO;DOC;DEB;CRED";
const SETEMBRO = `${CABECALHO}\n04/09/2026;Boleto Aço Norte;00071;12.604,00;0,00`;
const OUTUBRO = `${CABECALHO}\n02/10/2026;Aluguel;00093;4.200,00;0,00\n05/10/2026;Repasse;4471;0,00;7.912,40`;
const MAPA: Mapa = ["data", "historico", "ignorar", "valor", "valor"];
const ESCOLHA = { mapa: MAPA, inverterDebito: null };

function analise(csv: string): Extract<Analise, { motivo: "colunas" | "formato" }> {
  const resultado = analisarCsv(new TextEncoder().encode(csv));
  if (resultado.pronto || resultado.motivo === "ilegivel") throw new Error("o arquivo do teste devia parar");
  return resultado;
}

const guardado = () => JSON.stringify(Object.entries(window.localStorage));

describe("as colunas do CSV lembradas (#730)", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("traz a escolha de volta no próximo arquivo com o mesmo cabeçalho", async () => {
    await lembrarColunas(ANA, EMPRESA, analise(SETEMBRO), { mapa: MAPA, inverterDebito: false });
    expect(await colunasLembradas(ANA, EMPRESA, analise(OUTUBRO))).toEqual({ mapa: MAPA, inverterDebito: false });
  });

  it("não preenche nada quando o cabeçalho não bate exatamente", async () => {
    await lembrarColunas(ANA, EMPRESA, analise(SETEMBRO), ESCOLHA);
    for (const cabecalho of [
      "DT_LANC;HISTORICO;DOC;CRED;DEB",
      "DT_LANC;HISTORICO;DOC;DEB;CREDITO",
      "dt_lanc;HISTORICO;DOC;DEB;CRED",
      "DT_LANC;HISTORICO;DOC;DEB;CRED;SALDO",
      "DT_LANC|HISTORICO|DOC|DEB|CRED",
    ]) {
      const linha = "04/09/2026;Boleto;00071;12.604,00;0,00".replaceAll(";", cabecalho.includes("|") ? "|" : ";");
      expect(await colunasLembradas(ANA, EMPRESA, analise(`${cabecalho}\n${linha}`)), cabecalho).toBeNull();
    }
  });

  it("separa por pessoa e por empresa", async () => {
    await lembrarColunas(ANA, EMPRESA, analise(SETEMBRO), ESCOLHA);
    expect(await colunasLembradas("bia@telhacerta.com.br", EMPRESA, analise(OUTUBRO))).toBeNull();
    expect(await colunasLembradas(ANA, OUTRA_EMPRESA, analise(OUTUBRO))).toBeNull();
    // o e-mail é o mesmo, digitado de outro jeito
    expect(await colunasLembradas("Ana@TelhaCerta.com.br", EMPRESA, analise(OUTUBRO))).toEqual(ESCOLHA);
  });

  it("não guarda o texto do cabeçalho nem célula do arquivo", async () => {
    await lembrarColunas(ANA, EMPRESA, analise(SETEMBRO), ESCOLHA);
    expect(guardado()).toContain('\\"mapa\\"');
    for (const texto of ["DT_LANC", "HISTORICO", "DOC", "DEB", "CRED", "Boleto", "00071", "12.604", "04/09"]) {
      expect(guardado()).not.toContain(texto);
    }
  });

  it("guarda só os 20 formatos mais recentes de cada empresa, e o confirmado de novo volta à frente", async () => {
    const formato = (n: number) => analise(`DT;HIST;VALOR ${n}\n04/09/2026;Pix;1.500,75`);
    const mapa: Mapa = ["data", "historico", "valor"];
    for (let n = 1; n <= 20; n++) await lembrarColunas(ANA, EMPRESA, formato(n), { mapa, inverterDebito: null });
    await lembrarColunas(ANA, EMPRESA, formato(1), { mapa, inverterDebito: null });
    await lembrarColunas(ANA, EMPRESA, formato(21), { mapa, inverterDebito: null });

    expect(await colunasLembradas(ANA, EMPRESA, formato(1))).not.toBeNull();
    expect(await colunasLembradas(ANA, EMPRESA, formato(2))).toBeNull();
    expect(await colunasLembradas(ANA, EMPRESA, formato(21))).not.toBeNull();
    const [[, lista]] = Object.entries(window.localStorage) as [string, string][];
    expect(JSON.parse(lista)).toHaveLength(20);
  });

  it("a escolha nova do mesmo cabeçalho toma o lugar da anterior", async () => {
    await lembrarColunas(ANA, EMPRESA, analise(SETEMBRO), ESCOLHA);
    const corrigida: Mapa = ["data", "historico", "ignorar", "ignorar", "valor"];
    await lembrarColunas(ANA, EMPRESA, analise(OUTUBRO), { mapa: corrigida, inverterDebito: null });
    expect((await colunasLembradas(ANA, EMPRESA, analise(SETEMBRO)))?.mapa).toEqual(corrigida);
  });

  it("não preenche quando a coluna de débito/crédito que o arquivo mostra não é a mesma", async () => {
    // o mesmo cabeçalho: num mês "tipo" traz D e C, no outro traz outra coisa. Preencher trocaria o sinal em silêncio
    const comSentido = analise("data;historico;valor;tipo\n01/09/2026;PIX;100,00;D\n02/09/2026;TED;20,00;C");
    const semSentido = analise("data;historico;valor;tipo\n01/09/2026;PIX;100,00;loja\n02/09/2026;TED;20,00;site");
    expect(comSentido.mapa).toEqual(["data", "historico", "valor", "sentido"]);
    await lembrarColunas(ANA, EMPRESA, comSentido, { mapa: comSentido.mapa, inverterDebito: null });

    expect(await colunasLembradas(ANA, EMPRESA, comSentido)).not.toBeNull();
    expect(await colunasLembradas(ANA, EMPRESA, semSentido)).toBeNull();
  });

  it("sem pessoa ou sem empresa, não guarda nem lê", async () => {
    await lembrarColunas("", EMPRESA, analise(SETEMBRO), ESCOLHA);
    await lembrarColunas(ANA, "", analise(SETEMBRO), ESCOLHA);
    expect(window.localStorage).toHaveLength(0);
    expect(await colunasLembradas("", EMPRESA, analise(SETEMBRO))).toBeNull();
  });

  it("com o guardado estragado, não preenche, e a próxima escolha volta a valer", async () => {
    await lembrarColunas(ANA, EMPRESA, analise(SETEMBRO), ESCOLHA);
    const [[chave, valor]] = Object.entries(window.localStorage) as [string, string][];
    const [item] = JSON.parse(valor);
    for (const estragado of [
      "{quebrado",
      "null",
      '"texto"',
      "[null, 3]",
      JSON.stringify([{ ...item, inverterDebito: "false" }]),
      JSON.stringify([{ ...item, inverterDebito: 1 }]),
      JSON.stringify([{ ...item, inverterDebito: undefined }]),
      JSON.stringify([{ ...item, mapa: undefined }]),
      JSON.stringify([{ ...item, mapa: ["data", "historico"] }]),
      JSON.stringify([{ ...item, mapa: ["data", "historico", "ignorar", "valor", "apagar"] }]),
      JSON.stringify([{ ...item, mapa: ["data", "historico", "ignorar", "ignorar", "ignorar"] }]),
    ]) {
      window.localStorage.setItem(chave, estragado);
      expect(await colunasLembradas(ANA, EMPRESA, analise(SETEMBRO)), estragado).toBeNull();
    }
    await lembrarColunas(ANA, EMPRESA, analise(SETEMBRO), ESCOLHA);
    expect(await colunasLembradas(ANA, EMPRESA, analise(SETEMBRO))).toEqual(ESCOLHA);
  });

  it("armazenamento bloqueado ou cheio não derruba a tela", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("cheio");
    });
    await expect(lembrarColunas(ANA, EMPRESA, analise(SETEMBRO), ESCOLHA)).resolves.toBeUndefined();
    await expect(colunasLembradas(ANA, EMPRESA, analise(SETEMBRO))).resolves.toBeNull();
  });

  it("sem a criptografia do navegador (endereço sem https), só não lembra", async () => {
    vi.stubGlobal("crypto", {});
    await expect(lembrarColunas(ANA, EMPRESA, analise(SETEMBRO), ESCOLHA)).resolves.toBeUndefined();
    await expect(colunasLembradas(ANA, EMPRESA, analise(SETEMBRO))).resolves.toBeNull();
    expect(window.localStorage).toHaveLength(0);
  });
});
