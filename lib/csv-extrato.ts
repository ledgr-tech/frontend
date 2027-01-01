/**
 * Leitura e reescrita de CSV de extrato no navegador, antes do upload.
 *
 * O parser do backend (`app/parsers/csv.py`) exige colunas chamadas `data`,
 * `valor` e `descricao` (sem acento), valor com ponto decimal e sem milhar, e
 * não aceita dizer qual coluna é qual. Um arquivo fora disso falha inteiro, e o
 * motivo fica só no log do servidor. Então a checagem acontece aqui: o que já
 * está no formato sobe como está; o resto passa pela "Importação interrompida",
 * a pessoa aponta as colunas, e este módulo reescreve o arquivo no formato que
 * o backend lê.
 *
 * Funções puras, sem `window` nem `fetch`: é o pedaço que dá para testar com
 * arquivos de exemplo na mão.
 */

export type Tabela = {
  colunas: string[];
  linhas: string[][];
  /** Quantas colunas tem a maior linha do arquivo, sem as que passam do cabeçalho. Sem ela, vale o cabeçalho. */
  maiorLinha?: number;
  /** O que cada coluna recebe no arquivo, quando há linha curta ou com o fim vazio. Sem ele, vale só o nome da coluna. */
  conteudo?: ConteudoDaColuna[];
  /** No arquivo separado por vírgula que não mostra centavos, as colunas onde ela pode tê-los partido (`centavosPartidos`). */
  semCentavos?: boolean[];
  /** A linha do editor onde cada linha começa, quando não é a posição (linha em branco, quebra dentro de aspas). */
  numeros?: number[];
};

/** `dinheiro`: alguma célula tem centavos (ou o nome diz); `deDinheiro`: a maioria tem; `centavos`: o separador deles, se o arquivo os mostra nela. */
type ConteudoDaColuna = { dinheiro: boolean; deDinheiro: boolean; numero: boolean; sentido: boolean; centavos?: string };

export type Papel = "data" | "historico" | "valor" | "sentido" | "ignorar";

/** O papel de cada coluna, pela posição (nome de coluna pode repetir). Null é "sem papel". */
export type Mapa = (Papel | null)[];

export type Lancamento = { linha: number; data: string; valor: string; descricao: string };

export type Problema = { linha: number; motivo: string };

export type Analise =
  | { pronto: true }
  | { pronto: false; motivo: "ilegivel"; mensagem: string }
  | {
      pronto: false;
      /** "colunas": falta coluna que o backend exige; "formato": as colunas estão lá, os valores não. */
      motivo: "colunas" | "formato";
      tabela: Tabela;
      delimitador: string;
      mapa: Mapa;
      faltando: Exclude<Papel, "ignorar" | "sentido">[];
      /** A coluna que aparece mais de uma vez: o backend recusa o arquivo, e a pessoa aponta qual vale. */
      repetida?: string;
    };

/** As que o backend não aceita repetidas, comparando sem acento e sem caixa (#344). */
const SEM_REPETIR = ["data", "valor", "descricao", "saldo"];

const DELIMITADORES = [";", ",", "\t", "|"];

/** Nenhum extrato chega perto: acima disso não é um, e a leitura coluna a coluna travaria a tela. */
const MAXIMO_DE_COLUNAS = 256;

/** O teto do backend (#344) para o arquivo que sobe como está: acima dele, sobe só com as colunas apontadas. */
export const COLUNAS_DO_BACKEND = 100;

export const NOME_DO_DELIMITADOR: Record<string, string> = {
  ";": "ponto e vírgula",
  ",": "vírgula",
  "\t": "tabulação",
  "|": "barra vertical",
};

/** UTF-8 primeiro; bytes que não formam UTF-8 válido são o Latin-1 dos ERPs. */
export function decodificar(bytes: Uint8Array): string {
  let texto: string;
  try {
    texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    texto = new TextDecoder("windows-1252").decode(bytes);
  }
  // o Excel põe BOM no começo do CSV em UTF-8
  return texto.replace(/^﻿/, "");
}

// Campo inteiro entre aspas, entre dois separadores quaisquer: aqui ainda não se sabe qual é o do arquivo.
const CAMPO_ENTRE_ASPAS = /(^|[;,\t|]) *"(?:[^"]|"")*(?:"(?= *(?:$|[;,\t|]))|$)/g;

/**
 * O separador que aparece no cabeçalho e se repete igual nas linhas seguintes.
 * Vírgula decimal ("12,00") não engana: ela varia de linha para linha.
 */
export function detectarDelimitador(texto: string): string | null {
  const linhas = texto
    .split(/\r?\n/)
    .filter((linha) => /[^\s;,|"]/.test(linha))
    .slice(0, 10)
    .map((linha) => linha.replace(CAMPO_ENTRE_ASPAS, "$1"));
  if (linhas.length === 0) return null;

  let melhor: { delimitador: string; iguais: number; colunas: number } | null = null;
  for (const delimitador of DELIMITADORES) {
    const contagens = linhas.map((linha) => linha.split(delimitador).length - 1);
    if (contagens[0] === 0) continue;
    const iguais = contagens.filter((contagem) => contagem === contagens[0]).length;
    if (
      !melhor ||
      iguais > melhor.iguais ||
      (iguais === melhor.iguais && contagens[0] > melhor.colunas)
    ) {
      melhor = { delimitador, iguais, colunas: contagens[0] };
    }
  }
  return melhor?.delimitador ?? null;
}

/**
 * Um registro como está no arquivo, e a linha do editor onde ele começa (a 1 é a primeira).
 * `aspasSoltas`: as aspas dele não fecharam no lugar certo e juntaram colunas ou lançamentos.
 */
type Registro = { celulas: string[]; linha: number; aspasSoltas: boolean };

/**
 * O campo entre aspas que termina antes de `fim` juntou o que não devia? Sim se tem separador ou quebra de
 * linha e, depois das aspas, vem texto; ou se uma linha dentro dele tem cara de lançamento (separador e data).
 */
function juntouDemais(campo: string, texto: string, fim: number, delimitador: string): boolean {
  if (!campo.includes(delimitador) && !campo.includes("\n")) return false;
  while (texto[fim] === " ") fim += 1;
  if (fim < texto.length && texto[fim] !== delimitador && !/[\r\n]/.test(texto[fim])) return true;
  return campo
    .split("\n")
    .slice(1)
    .some((linha) => linha.includes(delimitador) && linha.split(delimitador).some((celula) => normalizarData(celula)));
}

/**
 * CSV com aspas: separador, aspas dobradas e quebra de linha dentro do campo. Só
 * abrem no começo do campo; no meio são texto (`1/2" ACO`, #683).
 * Registro em branco (vazio ou só espaços) não conta; o curto fica curto.
 * `comAspas` recebe as colunas que têm campo entre aspas fora do cabeçalho.
 */
function lerRegistros(texto: string, delimitador: string, comAspas = new Set<number>()): Registro[] {
  const registros: Registro[] = [];
  let registro: string[] = [];
  let campo = "";
  let aspas = false;
  let aspasSoltas = false;
  let linha = 1;
  let inicio = 1;

  for (let i = 0; i < texto.length; i++) {
    const caractere = texto[i];
    if (aspas) {
      if (caractere === '"' && texto[i + 1] === '"') {
        campo += '"';
        i += 1;
      } else if (caractere === '"') {
        aspas = false;
        aspasSoltas ||= juntouDemais(campo, texto, i + 1, delimitador);
      } else {
        campo += caractere;
      }
    } else if (caractere === '"' && campo.trim() === "") {
      aspas = true;
      campo = "";
      if (registros.length > 0) comAspas.add(registro.length);
    } else if (caractere === delimitador) {
      registro.push(campo);
      campo = "";
    } else if (caractere === "\n") {
      registro.push(campo);
      registros.push({ celulas: registro, linha: inicio, aspasSoltas });
      registro = [];
      aspasSoltas = false;
      campo = "";
      inicio = linha + 1;
    } else if (caractere !== "\r") {
      campo += caractere;
    }
    if (caractere === "\n") linha += 1;
  }
  if (campo !== "" || registro.length > 0 || aspas) {
    registro.push(campo);
    registros.push({ celulas: registro, linha: inicio, aspasSoltas: aspasSoltas || aspas });
  }

  return registros.filter(({ celulas, aspasSoltas }) => aspasSoltas || celulas.some((cell) => cell.trim() !== ""));
}

/** CSV com aspas: separador, aspas dobradas e quebra de linha dentro do campo. */
export function lerTabela(texto: string, delimitador: string): Tabela {
  const comAspas = new Set<number>();
  const registros = lerRegistros(texto, delimitador, comAspas);
  return tabelaDe(registros, delimitador, comAspas);
}

/**
 * A primeira linha é o cabeçalho; linha curta fica curta (`perdeuColuna`). Separador sobrando no fim da
 * maioria das linhas é o jeito de o sistema exportar, e sai (o rodapé de uma célula não conta). A linha com
 * mais sobra que as outras pode estar deslocada, e fica com a coluna a mais.
 */
function tabelaDe(registros: Registro[], delimitador: string, comAspas: Set<number>): Tabela {
  const [cabecalho = [], ...lidas] = registros.map(({ celulas }) => celulas);
  const numeros = registros.slice(1).map(({ linha }) => linha);
  const colunas = cabecalho.map((nome) => nome.trim());
  const sobras = lidas
    .filter((linha) => linha.length > colunas.length && linha.at(-1)!.trim() === "")
    .map((linha) => linha.length - colunas.length)
    .sort((a, b) => a - b);
  const separadorNoFim = sobras.length > lidas.filter((linha) => linha.length > 1).length / 2;
  const sobra = separadorNoFim ? sobras[sobras.length >> 1] : 0; // a do meio: a mais comum
  const linhas = sobra ? lidas.map((linha) => semVaziasNoFim(linha, sobra)) : lidas;
  const maiorLinha = linhas.reduce((maior, { length }) => (length > colunas.length ? maior : Math.max(maior, length)), 0);
  return {
    colunas,
    linhas,
    maiorLinha,
    ...(linhas.some((linha) => linha.length < colunas.length || terminaVazia(linha)) && { conteudo: conteudoDasColunas(colunas, linhas, maiorLinha) }),
    ...(delimitador === "," && { semCentavos: colunasSemCentavos(colunas, linhas, comAspas) }),
    ...(numeros.some((numero, posicao) => numero !== posicao + 2) && { numeros }),
  };
}

const TEM_CENTAVOS = /[.,]\d{2}\D*$/;
const separadorDeCentavos = (celula = ""): string | undefined => TEM_CENTAVOS.exec(celula)?.[0][0];

/** Pelas linhas mais compridas, que não perderam coluna. A coluna que nenhuma delas preenche só tem o nome. */
function conteudoDasColunas(colunas: string[], linhas: string[][], maiorLinha: number): ConteudoDaColuna[] {
  const contas = colunas.map((nome) => ({ ...conteudoPeloNome(nome), preenchidas: 0, comCentavos: 0 }));
  // havendo linha preenchida até o fim, a que termina vazia pode ser a deslocada: ela não faz maioria
  const temFimCheio = linhas.some((linha) => linha.length === maiorLinha && !terminaVazia(linha));
  for (const linha of linhas) {
    if (linha.length < maiorLinha) continue;
    const suspeita = temFimCheio && terminaVazia(linha);
    // a que passa do cabeçalho pode estar deslocada: conta para a maioria, e não prova que a coluna recebe dinheiro
    const aMais = linha.length > colunas.length;
    contas.forEach((coluna, indice) => {
      const celula = linha[indice]?.trim();
      if (!celula) return;
      if (!suspeita) coluna.preenchidas += 1;
      const numero = normalizarValor(celula) !== null;
      const centavos = numero && TEM_CENTAVOS.test(celula);
      if (centavos && !suspeita) {
        coluna.comCentavos += 1;
        coluna.centavos ??= separadorDeCentavos(celula);
      }
      if (aMais) return;
      coluna.dinheiro ||= centavos;
      coluna.numero ||= numero;
      coluna.sentido ||= sentido(celula) !== null;
    });
  }
  return contas.map(({ preenchidas, comCentavos, ...coluna }) => ({
    ...coluna,
    deDinheiro: coluna.deDinheiro || comCentavos * 2 > preenchidas,
  }));
}

/** Tira do fim da linha o separador que o sistema põe em todas. Uma linha deslocada volta a ficar curta (#687). */
function semVaziasNoFim(linha: string[], sobra: number): string[] {
  let fim = linha.length;
  while (fim > linha.length - sobra && linha[fim - 1].trim() === "") fim -= 1;
  return linha.slice(0, fim);
}

function terminaVazia(linha: string[]): boolean {
  return linha.length > 0 && linha[linha.length - 1].trim() === "";
}

/**
 * A coluna que mostra um valor com casas (com ponto ou entre aspas), ou que vem entre aspas, não foi partida pela
 * vírgula. Se é uma coluna de dinheiro pelo nome, o sistema escreve assim os outros valores também: undefined.
 */
function colunasSemCentavos(colunas: string[], linhas: string[][], comAspas: Set<number>): boolean[] | undefined {
  const sem = colunas.map((_, indice) => !comAspas.has(indice));
  for (const linha of linhas) {
    if (linha.length > colunas.length) continue;
    linha.forEach((celula, indice) => {
      if (sem[indice] && /[.,]\d{1,2}\D*$/.test(celula) && normalizarValor(celula) !== null) sem[indice] = false;
    });
  }
  return colunas.some((nome, indice) => !sem[indice] && nomeDeDinheiro(nome)) ? undefined : sem;
}

/**
 * Num arquivo separado por vírgula, o "-12" do valor e o "50" da coluna seguinte são -12,50? Pode ser, quando o
 * arquivo não mostra centavos em lugar nenhum. Com zero na seguinte, o valor é o mesmo dos dois jeitos.
 * shortcut: o arquivo só com valores inteiros e um código de até dois dígitos ao lado também fica de fora, com aviso;
 * o milhar americano sem aspas ("1,234") não é reconhecido. Rever se um deles chegar de um cliente.
 */
function centavosPartidos(tabela: Tabela, linha: string[], { iValores }: IndicesDeValor): boolean {
  if (!iValores.every((indice) => tabela.semCentavos?.[indice])) return false;
  return iValores.some((indice) => normalizarValor(linha[indice] ?? "") !== null && /^(?!0+\s*$)\d{1,2}\s*[-a-z]*\s*$/i.test(linha[indice + 1] ?? ""));
}

/** Com célula a mais, não dá para saber de qual coluna é cada uma: o valor lido pela posição seria outro (#683). */
function temColunaAMais(tabela: Tabela, linha: string[]): boolean {
  return linha.length > tabela.colunas.length;
}

/**
 * Na linha curta, o número desta célula é da coluna seguinte? Com centavos, é dinheiro fora do lugar. Sem centavos,
 * pode ser um documento ou um código, e só conta se outra linha é mais comprida: quando nenhuma é, quem tem
 * coluna a mais é o cabeçalho.
 */
function numeroDaColunaSeguinte(tabela: Tabela, linha: string[], celula: string): boolean {
  if (linha.length >= tabela.colunas.length || normalizarValor(celula) === null) return false;
  return TEM_CENTAVOS.test(celula) || linha.length < (tabela.maiorLinha ?? tabela.colunas.length);
}

/**
 * As células a partir de `inicio` cabem todas, na mesma ordem, uma ou mais colunas adiante? Então a coluna que
 * falta pode estar antes delas, e o que foi lido em `inicio` pode ser de outra coluna.
 */
function cabeAdiante(tabela: Tabela, linha: string[], inicio: number): boolean {
  if (!linha[inicio]?.trim()) return false;
  let coluna = inicio;
  return linha.slice(inicio).every((celula) => {
    do coluna += 1;
    while (coluna < tabela.colunas.length && !aceita(tabela, coluna, celula));
    return coluna < tabela.colunas.length;
  });
}

/** A coluna recebe uma célula destas? Texto cabe em qualquer uma; dinheiro, número e D/C, só onde o arquivo os traz. */
function aceita(tabela: Tabela, indice: number, celula: string): boolean {
  const { dinheiro, numero, sentido: deSentido } = conteudoDa(tabela, indice);
  if (normalizarValor(celula) !== null) return TEM_CENTAVOS.test(celula) ? dinheiro : numero;
  return sentido(celula) === null || deSentido;
}

function conteudoDa(tabela: Tabela, indice: number): ConteudoDaColuna {
  return tabela.conteudo?.[indice] ?? conteudoPeloNome(tabela.colunas[indice]);
}

function conteudoPeloNome(nome: string): ConteudoDaColuna {
  const dinheiro = nomeDeDinheiro(nome);
  return { dinheiro, deDinheiro: dinheiro, numero: dinheiro, sentido: false };
}

/**
 * Linha curta costuma ser só a coluna vazia do fim que o sistema cortou, e entra. Quando a coluna que falta pode
 * estar antes do valor, ele sairia da seguinte (o saldo, por exemplo), e a linha fica de fora com aviso (#687):
 * - um valor ou uma data está no lugar do histórico;
 * - um valor com centavos está, antes da coluna de valor, numa coluna que não recebe dinheiro;
 * - o valor (ou o D/C) lido também cabe numa coluna adiante. Vale até quando só o saldo foi cortado: as duas linhas
 *   são iguais, e o Ledgr não escolhe.
 * A linha do tamanho do cabeçalho com a última coluna vazia pode ser uma dessas com um separador no fim: fica de
 * fora com os dois últimos sinais juntos, porque um saldo vazio, sozinho, é comum; com o segundo e um valor sem os
 * centavos que a coluna mostra; ou com débito e crédito preenchidos, porque um deles pode ser o saldo.
 * shortcut: a quantidade ou a alíquota com casas ao lado de um valor inteiro ("1,50;20;") também fica de fora, com
 * aviso; valor deslocado sem centavos, ou para uma coluna de texto que nunca recebeu número, não é reconhecido;
 * trocar por um aviso em toda linha curta se isso chegar de um cliente.
 */
function perdeuColuna(tabela: Tabela, linha: string[], { iValores, iSentido, iHistorico }: IndicesDeValor): boolean {
  const curta = linha.length < tabela.colunas.length;
  if (temColunaAMais(tabela, linha) || (!curta && !terminaVazia(linha))) return false;
  // sem nenhuma linha completa, o que está nas colunas também pode estar deslocado: só o nome conta
  const temCompleta = tabela.maiorLinha === tabela.colunas.length;
  // com o valor em vírgula, "3.01" é conta contábil, não dinheiro
  const separadores = iValores.flatMap((indice) => separadorDeCentavos(linha[indice]) ?? conteudoDa(tabela, indice).centavos ?? []);
  const dinheiroForaDoLugar = linha
    .slice(0, Math.max(...iValores))
    .some(
      (celula, indice) =>
        !iValores.includes(indice) &&
        normalizarValor(celula) !== null &&
        TEM_CENTAVOS.test(celula) &&
        (separadores.length === 0 || separadores.includes(separadorDeCentavos(celula)!)) &&
        !(temCompleta ? conteudoDa(tabela, indice).deDinheiro : nomeDeDinheiro(tabela.colunas[indice])),
    );
  if (!curta && iValores.length === 2 && iValores.every((indice) => Number(normalizarValor(linha[indice]) ?? 0) !== 0)) return true;
  if (!curta && !dinheiroForaDoLugar) return false;
  // o dinheiro ficou na coluna de antes, e no lugar dele veio um número sem os centavos que a coluna mostra
  const perdeuCentavos = (indice: number) => conteudoDa(tabela, indice).centavos !== undefined && /^-?\d+$/.test(normalizarValor(linha[indice] ?? "") ?? "");
  if (!curta && iValores.every(perdeuCentavos)) return true;
  let fim = linha.length;
  while (fim > 0 && linha[fim - 1].trim() === "") fim -= 1;
  const preenchida = linha.slice(0, fim);
  const cabeEmOutra = [...iValores, iSentido].some((indice) => cabeAdiante(tabela, preenchida, indice));
  if (!curta) return cabeEmOutra;
  const historico = linha[iHistorico] ?? "";
  return (
    dinheiroForaDoLugar ||
    cabeEmOutra ||
    normalizarData(historico) !== null ||
    numeroDaColunaSeguinte(tabela, linha, historico)
  );
}

/**
 * O formato da coluna `valor` no contrato do backend (#255): ponto decimal, sem
 * milhar, sem `+`, sem ponto solto no começo ou no fim, sem notação científica,
 * até 12 dígitos antes do ponto e 2 casas.
 */
const VALOR_DO_CONTRATO = /^-?\d{1,12}(\.\d{1,2})?$/;

function valorQueOBackendLe(bruto: string): boolean {
  return VALOR_DO_CONTRATO.test(bruto.trim());
}

/**
 * Valor como o ERP exporta → decimal com ponto: "1.500,75", "(980,00)",
 * "980,00-" e "-R$ 7.912,40" viram "1500.75", "-980.00", "-980.00" e "-7912.40".
 * Com um separador só, ele é o decimal — "1.500" vira 1,5, como no backend.
 */
export function normalizarValor(bruto: string): string | null {
  let texto = bruto.replace(/\s/g, "").replace(/^([-+(]?)R\$/i, "$1");
  let negativo = false;
  const entreParenteses = texto.match(/^\((.*)\)$/);
  if (entreParenteses) {
    negativo = true;
    texto = entreParenteses[1];
  } else if (texto.endsWith("-")) {
    negativo = true;
    texto = texto.slice(0, -1);
  } else if (texto.startsWith("-") || texto.startsWith("+")) {
    negativo = texto.startsWith("-");
    texto = texto.slice(1);
  }
  if (!/^[\d.,]+$/.test(texto) || !/\d/.test(texto)) return null;

  const ultimoPonto = texto.lastIndexOf(".");
  const ultimaVirgula = texto.lastIndexOf(",");
  let inteiro: string;
  let decimal = "";
  if (ultimoPonto >= 0 && ultimaVirgula >= 0) {
    const separador = ultimoPonto > ultimaVirgula ? "." : ",";
    const milhar = separador === "." ? "," : ".";
    [inteiro, decimal] = [texto.slice(0, texto.lastIndexOf(separador)), texto.slice(texto.lastIndexOf(separador) + 1)];
    const agrupado = new RegExp(`^\\d{1,3}(\\${milhar}\\d{3})*$`);
    if (!agrupado.test(inteiro) || !/^\d+$/.test(decimal)) return null;
    inteiro = inteiro.split(milhar).join("");
  } else if (ultimoPonto >= 0 || ultimaVirgula >= 0) {
    const separador = ultimoPonto >= 0 ? "." : ",";
    const partes = texto.split(separador);
    if (partes.length === 2) {
      [inteiro, decimal] = partes;
    } else if (separador === "." && /^\d{1,3}(\.\d{3})+$/.test(texto)) {
      inteiro = partes.join(""); // "1.500.000": só milhar
    } else {
      return null;
    }
  } else {
    inteiro = texto;
  }
  if (inteiro === "") inteiro = "0";
  if (!/^\d+$/.test(inteiro) || (decimal !== "" && !/^\d+$/.test(decimal))) return null;

  const numero = decimal ? `${inteiro}.${decimal}` : inteiro;
  return negativo ? `-${numero}` : numero;
}

/** ISO, DD/MM/AAAA, DD-MM-AAAA, DD.MM.AAAA e DD/MM/AA (com ou sem hora) → AAAA-MM-DD. */
export function normalizarData(bruto: string): string | null {
  const texto = bruto.trim().replace(/[ T]\d{1,2}:\d{2}(:\d{2})?$/, "");
  let ano: number;
  let mes: number;
  let dia: number;
  const iso = texto.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const brasileira = texto.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (iso) {
    [ano, mes, dia] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (brasileira) {
    [dia, mes, ano] = [Number(brasileira[1]), Number(brasileira[2]), Number(brasileira[3])];
    if (brasileira[3].length === 2) ano += 2000;
  } else {
    return null;
  }
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (data.getUTCFullYear() !== ano || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) {
    return null; // 31/02 ou mês 13
  }
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function nomeSimples(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

const PARECE_DATA = /^(data|dt|date)(_|$)|^data/;
// "Valor Débito" só com o nome inteiro: "Valor débito/crédito" é uma coluna de valor só
const PARECE_DEBITO = /^(deb|debito|debitos|saida|saidas)(_|$)|^(valor|vlr|vl)_((a|de|do)_)?(deb|debitos?|saidas?)(_(r|rs|brl))?$/;
const PARECE_CREDITO = /^(cred|credito|creditos|entrada|entradas)(_|$)|^(valor|vlr|vl)_((a|de|do)_)?(cred|creditos?|entradas?)(_(r|rs|brl))?$/;
const PARECE_VALOR = /^(valor|vlr|vl|amount|montante|quantia)(_|$)/;
const PARECE_DINHEIRO =
  /^(saldo|sld|total|tarifa|taxa|encargos?|juros|multa|iof|acrescimo|desconto|abatimento)(_|$)/;
const PARECE_HISTORICO =
  /^(historico|hist|descricao|descr|desc|memo|complemento|detalhe|detalhes|lancamento|observacao|obs|favorecido|nome)(_|$)/;
// do texto da linha, não do nome da coluna: a regra do backend (#302), mais o subtotal e os plurais
const PARECE_SALDO = /^(saldos?|s_a_l_d_o|(sub_?)?tota(l|is))(_|$)/;

function nomeDeDinheiro(nome: string): boolean {
  const simples = nomeSimples(nome);
  return [PARECE_VALOR, PARECE_DEBITO, PARECE_CREDITO, PARECE_DINHEIRO].some((padrao) => padrao.test(simples));
}

/**
 * O papel que o nome da coluna sugere. Débito e crédito ficam "ambigua": o
 * design deixa a pessoa decidir se viram uma coluna de valor só.
 */
export function reconhecerColuna(nome: string): Papel | "ambigua" {
  const simples = nomeSimples(nome);
  if (PARECE_DATA.test(simples)) return "data";
  if (PARECE_DEBITO.test(simples) || PARECE_CREDITO.test(simples)) return "ambigua";
  if (PARECE_VALOR.test(simples)) return "valor";
  if (PARECE_HISTORICO.test(simples)) return "historico";
  return "ignorar";
}

function sentido(celula: string): "D" | "C" | null {
  const texto = celula.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (["d", "deb", "debito"].includes(texto)) return "D";
  if (["c", "cred", "credito"].includes(texto)) return "C";
  return null;
}

// O nome inteiro precisa indicar o sentido do lançamento. "D/C saldo" se refere a outro valor.
const NOME_DE_SENTIDO =
  /^((tipo|natureza|indicador|sinal)_)?(dc|d_c|c_d|deb(ito)?_(ou_)?cred(ito)?|cred(ito)?_(ou_)?deb(ito)?)(_(do_)?(lancamento|movimento))?$/;
/**
 * Com D/C explícito e ao menos um sentido válido, aplicarSentido aponta os erros linha a linha (#687).
 * Nos demais casos vale o conteúdo, como em _coluna_de_sentido do backend (#315). Desconsideramos
 * células deslocadas para que uma só linha não tire o sinal das outras. Os indícios são um número com
 * centavos, o conteúdo da coluna seguinte fora de lugar ou o D/C na coluna anterior.
 * Em Status, Situação ou Saldo, um valor contrário sem sinal de deslocamento impede inferir D/C. Para nomes
 * genéricos como Tipo, aceita-se a exceção se há D e C e mais de dez linhas completas por linha duvidosa.
 * shortcut: num arquivo pequeno, ou só com débitos ou só com créditos, um texto deslocado em Tipo ainda
 * tira o sinal de todas as linhas. Pedir confirmação da coluna se isso chegar de um cliente.
 */
function colunaDeSentido(tabela: Tabela, indice: number, inteiras: string[][]): boolean {
  const texto = (linha: string[], coluna: number) => (linha[coluna] ?? "").trim();
  const nome = nomeSimples(tabela.colunas[indice]);
  if (NOME_DE_SENTIDO.test(nome)) {
    return tabela.linhas.some((linha) => !temColunaAMais(tabela, linha) && sentido(texto(linha, indice)) !== null);
  }
  const sentidos = inteiras.map((linha) => texto(linha, indice)).filter(Boolean).map(sentido);
  if (sentidos.includes(null)) return false;
  const provada = sentidos.length > 0;
  const statusOuSaldo = /status|situacao|saldo|(^|_)sld(_|$)/.test(nome);
  const anteriorTraz = inteiras.some((linha) => sentido(texto(linha, indice - 1)));
  let preenchida = provada;
  let duvida = false;
  let contra = 0;
  for (const linha of tabela.linhas) {
    if (temColunaAMais(tabela, linha)) continue;
    const valor = texto(linha, indice);
    if (!valor) continue;
    if (sentido(valor)) {
      preenchida = true;
      continue;
    }
    const curta = linha.length < tabela.colunas.length;
    const centavos = TEM_CENTAVOS.test(valor);
    const seguinte = texto(linha, indice + 1);
    // só a linha inteira chega aqui sem coluna seguinte, e ela já negou acima
    const daSeguinte = conteudoDa(tabela, indice + 1);
    const deslocada =
      normalizarValor(valor) !== null
        ? centavos || (curta ? daSeguinte.numero && normalizarValor(seguinte) === null : !seguinte && daSeguinte.deDinheiro && !daSeguinte.centavos)
        : !anteriorTraz && sentido(texto(linha, indice - 1)) !== null;
    if (!deslocada) {
      if (statusOuSaldo) return false;
      // com o dinheiro da coluna seguinte no lugar dele, a linha não se deslocou
      if (daSeguinte.deDinheiro && normalizarValor(seguinte) !== null) return false;
      contra += 1;
    }
    // o valor da coluna seguinte não decide por esta
    if (!numeroDaColunaSeguinte(tabela, linha, valor) && !(terminaVazia(linha) && centavos)) duvida = true;
  }
  if (contra > 0 && !(sentidos.includes("D") && sentidos.includes("C") && sentidos.length > contra * 10)) return false;
  return preenchida && (provada || !duvida);
}

/** Data e valor têm preferência pelo nome exato. Sem ele, vale a primeira coluna que sugere o papel. */
export function sugerirMapa(tabela: Tabela): Mapa {
  const usados = new Set<Papel>();
  const nomes = tabela.colunas.map((nome) => nome.toLowerCase());
  const temData = nomes.includes("data");
  const temValor = nomes.includes("valor");
  const temDescricao = nomes.includes("descricao");
  const inteiras = tabela.linhas.filter((linha) => linha.length === tabela.colunas.length && !terminaVazia(linha));
  return tabela.colunas.map((nome, indice) => {
    const papel = reconhecerColuna(nome);
    if (
      !["data", "valor", "descricao", "saldo"].includes(nomes[indice]) &&
      (papel !== "historico" || temDescricao || usados.has(papel)) &&
      colunaDeSentido(tabela, indice, inteiras)
    ) return "sentido";
    if (papel === "ambigua") return null;
    if (papel === "ignorar") return "ignorar";
    if (usados.has(papel)) return "ignorar";
    if (papel === "data" && temData && nomes[indice] !== "data") return "ignorar";
    if (papel === "valor" && temValor && nomes[indice] !== "valor") return "ignorar";
    // "historico" pode vir antes de "descricao" quando ela é só um complemento.
    if (papel === "historico" && temDescricao && nomes[indice] !== "descricao" && !nomes[indice].startsWith("hist")) return "ignorar";
    usados.add(papel);
    return papel;
  });
}

function contar(mapa: Mapa, papel: Papel): number {
  return mapa.filter((item) => item === papel).length;
}

/** Uma data, um histórico e uma ou duas colunas de valor (débito e crédito separados). */
export function mapaCompleto(mapa: Mapa): boolean {
  const valores = contar(mapa, "valor");
  return contar(mapa, "data") === 1 && contar(mapa, "historico") === 1 && valores >= 1 && valores <= 2;
}

// Soma de decimais em inteiro, na escala da maior parte decimal: somar
// "12604.00" e "0.00" em float daria resíduo, e aqui é dinheiro.
function casasDecimais(valor: string): number {
  return (valor.split(".")[1] ?? "").length;
}

function paraInteiro(valor: string, casas: number): bigint {
  const negativo = valor.startsWith("-");
  const [inteiro, decimal = ""] = valor.replace(/^-/, "").split(".");
  const numero = BigInt(inteiro + decimal.padEnd(casas, "0"));
  return negativo ? -numero : numero;
}

function deInteiro(numero: bigint, casas: number): string {
  const negativo = numero < BigInt(0);
  const digitos = (negativo ? -numero : numero).toString().padStart(casas + 1, "0");
  const texto = casas ? `${digitos.slice(0, -casas)}.${digitos.slice(-casas)}` : digitos;
  return negativo ? `-${texto}` : texto;
}

/** Nas duas colunas de valor, qual é a de débito: pelo nome, ou a primeira. */
function indiceDoDebito(tabela: Tabela, indices: number[]): number {
  const nomes = indices.map((indice) => nomeSimples(tabela.colunas[indice]));
  const debito = nomes.findIndex((nome) => PARECE_DEBITO.test(nome));
  if (debito >= 0) return indices[debito];
  const credito = nomes.findIndex((nome) => PARECE_CREDITO.test(nome));
  if (credito >= 0) return indices[1 - credito];
  return indices[0];
}

/**
 * O arquivo já traz o débito com sinal? Só se a maioria e a soma da coluna são negativas: um estorno grande ou
 * vários pequenos não bastam. É a sugestão de `inverterDebito`; quem decide é a pessoa, vendo a prévia (#683).
 */
export function debitoJaNegativo(tabela: Tabela, mapa: Mapa): boolean {
  const indices = indicesDeValor(tabela, mapa);
  const { iDebito } = indices;
  if (iDebito < 0) return false;
  const iData = mapa.indexOf("data");
  let soma = 0;
  let maioria = 0;
  for (const linha of tabela.linhas) {
    if (temColunaAMais(tabela, linha) || centavosPartidos(tabela, linha, indices) || perdeuColuna(tabela, linha, indices) || !normalizarData(linha[iData] ?? "")) continue;
    const valor = Number(normalizarValor(linha[iDebito] ?? ""));
    soma += valor;
    maioria += Math.sign(valor);
  }
  return soma < 0 && maioria < 0;
}

export type OpcoesValor = { inverterDebito: boolean };

/**
 * O valor de uma linha pelas colunas apontadas como valor. Com duas (débito e
 * crédito separados), elas viram uma só — o débito com o sinal invertido
 * quando `inverterDebito`.
 */
export function valorDaLinha(
  tabela: Tabela,
  mapa: Mapa,
  celulas: string[],
  opcoes: OpcoesValor,
): { valor: string } | { motivo: string } {
  return lerValor(tabela, indicesDeValor(tabela, mapa), celulas, opcoes);
}

type IndicesDeValor = ReturnType<typeof indicesDeValor>;

function indicesDeValor(tabela: Tabela, mapa: Mapa) {
  const iValores = mapa.flatMap((papel, indice) => (papel === "valor" ? [indice] : []));
  const iDebito = iValores.length === 2 ? indiceDoDebito(tabela, iValores) : -1;
  return { iValores, iDebito, iSentido: mapa.indexOf("sentido"), iHistorico: mapa.indexOf("historico") };
}

function lerValor(
  tabela: Tabela,
  indices: IndicesDeValor,
  celulas: string[],
  { inverterDebito }: OpcoesValor,
): { valor: string } | { motivo: string } {
  const { iValores, iDebito, iSentido } = indices;
  if (temColunaAMais(tabela, celulas)) {
    return {
      motivo: `A linha tem ${celulas.length} colunas e o cabeçalho tem ${tabela.colunas.length}. Confira se há separador sobrando.`,
    };
  }
  if (centavosPartidos(tabela, celulas, indices)) {
    return {
      motivo:
        "Os centavos podem ter ficado na coluna seguinte, porque a vírgula também separa as colunas. Exporte com ponto e vírgula, ou com os valores entre aspas, e envie de novo.",
    };
  }
  if (perdeuColuna(tabela, celulas, indices)) {
    return {
      motivo:
        celulas.length < tabela.colunas.length
          ? `A linha tem ${celulas.length} colunas e o cabeçalho tem ${tabela.colunas.length}: não dá para saber qual falta. No arquivo, ponha uma coluna vazia no lugar da que falta e envie de novo.`
          : "A linha tem um valor fora do lugar e termina com a coluna vazia: parece faltar uma coluna no meio. Corrija no arquivo e envie de novo.",
    };
  }
  const brutos = iValores.map((indice) => (celulas[indice] ?? "").trim());
  if (brutos.every((bruto) => bruto === "")) return { motivo: "Linha sem valor." };
  const valores: string[] = [];
  for (const bruto of brutos) {
    const normalizado = bruto === "" ? "0" : normalizarValor(bruto);
    if (normalizado === null) return { motivo: `Valor que não dá para ler: "${bruto}".` };
    valores.push(normalizado);
  }
  let valor = valores[0];
  if (valores.length === 2) {
    const casas = Math.max(...valores.map(casasDecimais));
    const soma = iValores.reduce((total, indice, i) => {
      const parcela = paraInteiro(valores[i], casas);
      return total + (inverterDebito && indice === iDebito ? -parcela : parcela);
    }, BigInt(0));
    valor = deInteiro(soma, casas);
  }
  // "1.234" é 1,234 para o normalizarValor, e o backend recusa a terceira casa
  if (!VALOR_DO_CONTRATO.test(valor)) {
    const lidos = brutos.filter((bruto) => bruto !== "").join(" e ");
    return { motivo: `Valor com mais de 2 casas decimais ou mais de 12 dígitos: "${lidos}".` };
  }
  return aplicarSentido(valor, tabela, iSentido, celulas);
}

function aplicarSentido(valor: string, tabela: Tabela, indice: number, celulas: string[]) {
  if (indice < 0) return { valor };
  const tipo = sentido(celulas[indice] ?? "");
  const coluna = tabela.colunas[indice];
  if (!tipo) return { motivo: `Falta indicar débito ou crédito na coluna “${coluna}”.` };
  if (tipo === "C" && Number(valor) < 0) {
    return { motivo: `Valor negativo, mas a coluna “${coluna}” indica crédito.` };
  }
  if (tipo === "D" && Number(valor) > 0) valor = "-" + valor;
  return { valor };
}

const SALDO_OU_TOTAL = "Linha de saldo ou total, não é lançamento.";
const COMECA_COM_SALDO =
  "O histórico começa com “saldo” ou “total”, e a linha não entra. Se for um lançamento, mude o histórico no arquivo e envie de novo.";

/** A regra do backend (#302) para a linha com data e valor. Dita aqui, ela sai com o número da linha no arquivo da pessoa. */
function backendRecusaComoSaldo(descricao: string): boolean {
  const texto = descricao.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return /^((saldo|total)(?!\p{L})|s\s+a\s+l\s+d\s+o\b)/u.test(texto);
}

/**
 * A linha de saldo ou total não é um lançamento perdido. Só vale quando falta nela a data, o valor ou o D/C: com os
 * três preenchidos e um ilegível, "TOTAL PASS" pode ser um pagamento.
 */
function linhaDeSaldo(celulas: string[], iData: number, { iValores, iSentido, iHistorico }: IndicesDeValor): boolean {
  const dizSaldo = (indice: number) => PARECE_SALDO.test(nomeSimples(celulas[indice] ?? ""));
  const semNumero = (indice: number) => !/[1-9]/.test(celulas[indice] ?? "");
  const falta = semNumero(iData) || dizSaldo(iData) || iValores.every(semNumero) || (iSentido >= 0 && !celulas[iSentido]?.trim());
  return falta && [0, iData, iHistorico].some(dizSaldo);
}

/**
 * As linhas no formato do backend. A que não dá para ler fica de fora, com o
 * número que a pessoa vê abrindo o arquivo (a linha 1 é o cabeçalho).
 */
export function montarLancamentos(
  tabela: Tabela,
  mapa: Mapa,
  opcoes: OpcoesValor,
): { lancamentos: Lancamento[]; problemas: Problema[] } {
  const iData = mapa.indexOf("data");
  const iHistorico = mapa.indexOf("historico");
  const indices = indicesDeValor(tabela, mapa);

  const lancamentos: Lancamento[] = [];
  const problemas: Problema[] = [];
  tabela.linhas.forEach((celulas, posicao) => {
    const linha = tabela.numeros?.[posicao] ?? posicao + 2;
    const deixarDeFora = (motivo: string) =>
      problemas.push({ linha, motivo: linhaDeSaldo(celulas, iData, indices) ? SALDO_OU_TOTAL : motivo });
    const data = normalizarData(celulas[iData] ?? "");
    if (!data) {
      deixarDeFora(`Data que não dá para ler: "${(celulas[iData] ?? "").trim()}".`);
      return;
    }
    const valor = lerValor(tabela, indices, celulas, opcoes);
    if ("motivo" in valor) {
      deixarDeFora(valor.motivo);
      return;
    }
    const descricao = (celulas[iHistorico] ?? "").trim();
    if (!descricao) {
      deixarDeFora("Linha sem histórico.");
      return;
    }
    if (backendRecusaComoSaldo(descricao)) {
      deixarDeFora(COMECA_COM_SALDO);
      return;
    }
    lancamentos.push({ linha, data, valor: valor.valor, descricao });
  });
  return { lancamentos, problemas };
}

/** Cede o navegador entre blocos. A troca de mapa cancela o trabalho anterior. */
export async function montarEmBlocos(tabela: Tabela, mapa: Mapa, opcoes: OpcoesValor, sinal: AbortSignal) {
  const partes = [CABECALHO_CSV];
  let quantidade = 0;
  const problemas: Problema[] = [];
  const tamanho = 500;
  for (let i = 0; i < tabela.linhas.length; i += tamanho) {
    await new Promise<void>((resolver) => setTimeout(resolver, 0));
    if (sinal.aborted) return null;
    const bloco = montarLancamentos(
      { ...tabela, linhas: tabela.linhas.slice(i, i + tamanho), numeros: tabela.numeros?.slice(i, i + tamanho) },
      mapa,
      opcoes,
    );
    // A confirmação só junta as partes. Não retemos uma segunda tabela inteira na memória.
    partes.push(linhasCsv(bloco.lancamentos));
    quantidade += bloco.lancamentos.length;
    for (const problema of bloco.problemas) {
      if (!tabela.numeros) problema.linha += i;
      problemas.push(problema);
    }
  }
  partes.push(naoLidasCsv(problemas));
  return { quantidade, problemas, partes };
}

const CABECALHO_CSV = "data;valor;descricao\n";
/** Acima disto o backend recusa o arquivo inteiro (backend #347). */
const ERROS_ACEITOS = 1000;

function campoCsv(texto: string): string {
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** O CSV que o backend lê: `data;valor;descricao`, data ISO, ponto decimal, UTF-8, com as linhas não lidas no fim. */
export function gerarCsv(lancamentos: Lancamento[], problemas: Problema[]): string {
  return CABECALHO_CSV + linhasCsv(lancamentos) + naoLidasCsv(problemas);
}

/**
 * As linhas que não deu para ler, para o backend contar e o fechamento cobrar a ressalva: sem elas, o mês fecharia
 * como se o arquivo tivesse entrado inteiro. No lugar do valor vai um texto, que o backend nunca aceita. O texto do
 * arquivo sai do motivo, que fica guardado lá (uma coluna trocada poria nele o nome de alguém).
 * shortcut: acima de 1.000 a contagem para em 1.000, para o arquivo não ser recusado; a tela já disse o número certo.
 */
function naoLidasCsv(problemas: Problema[]): string {
  return problemas
    .filter(({ motivo }) => motivo !== SALDO_OU_TOTAL)
    .slice(0, ERROS_ACEITOS)
    .map(({ linha, motivo }) => `;${campoCsv(`Linha ${linha}: ${motivo.replace(/: "[^]*/, ".")}`)};\n`)
    .join("");
}

/**
 * A linha de `naoLidasCsv` como o backend a devolve, de volta ao número e ao motivo que a pessoa viu.
 * shortcut: depende de o backend repetir o valor recusado na mensagem; se ele cortar o valor (backend #375), trazer o
 * número de outro jeito.
 */
export function linhaDoArquivo(erro: { identificador: string; motivo: string }): { identificador: string; motivo: string } {
  const [, identificador, motivo] = /^Valor inválido no CSV: .Linha (\d+): (.+).$/.exec(erro.motivo) ?? [];
  return motivo ? { identificador, motivo } : erro;
}

function linhasCsv(lancamentos: Lancamento[]): string {
  const linhas = lancamentos.map(
    (lancamento) => `${lancamento.data};${lancamento.valor};${campoCsv(lancamento.descricao)}\n`,
  );
  return linhas.join("");
}

function ilegivel(mensagem: string): Analise {
  return { pronto: false, motivo: "ilegivel", mensagem };
}

/**
 * Passa pelas mesmas regras do backend. Pronto é o arquivo que ele lê sem
 * perder linha; o resto volta com a tabela e o mapa sugerido.
 */
export function analisarCsv(bytes: Uint8Array): Analise {
  const texto = decodificar(bytes);
  if (!texto.trim()) return ilegivel("O arquivo está vazio.");

  const delimitador = detectarDelimitador(texto);
  if (!delimitador) {
    return ilegivel(
      "Não encontramos o separador das colunas. O CSV precisa ter as colunas separadas por ponto e vírgula, vírgula ou tabulação.",
    );
  }

  const comAspas = new Set<number>();
  const registros = lerRegistros(texto, delimitador, comAspas);
  const solto = registros.find(({ aspasSoltas }) => aspasSoltas);
  if (solto) {
    return ilegivel(
      `A linha ${solto.linha} tem aspas que não fecham no lugar certo. Corrija a linha ou baixe o arquivo de novo e envie outra vez.`,
    );
  }
  // as vazias que sobram no fim do lançamento são do jeito de exportar, e tabelaDe cuida delas; no cabeçalho, cada uma é uma coluna
  const largura = (celulas: string[], i: number) => (i === 0 ? celulas.length : celulas.findLastIndex((celula) => celula.trim() !== "") + 1);
  const iLarga = registros.findIndex(({ celulas }, i) => largura(celulas, i) > MAXIMO_DE_COLUNAS);
  if (iLarga >= 0) {
    const { linha, celulas } = registros[iLarga];
    return ilegivel(
      `A linha ${linha} tem ${largura(celulas, iLarga).toLocaleString("pt-BR")} colunas, mais do que um extrato costuma ter. Apague as colunas vazias que sobraram na planilha ou confira se o arquivo é o certo, e envie outra vez.`,
    );
  }
  const tabela = tabelaDe(registros, delimitador, comAspas);
  if (tabela.linhas.length === 0) {
    return ilegivel("O arquivo tem só o cabeçalho, sem nenhum lançamento.");
  }

  const nomes = tabela.colunas.map((nome) => nome.toLowerCase());
  const [iData, iValor, iDescricao] = ["data", "valor", "descricao"].map((nome) => nomes.indexOf(nome));
  const colunasCertas = iData >= 0 && iValor >= 0 && iDescricao >= 0;
  const repetida = tabela.colunas.find((nome, i) => {
    const simples = nomeSimples(nome);
    return SEM_REPETIR.includes(simples) && tabela.colunas.findIndex((outra) => nomeSimples(outra) === simples) !== i;
  });
  const mapa = sugerirMapa(tabela);
  if (contar(mapa, "sentido") > 1) {
    return ilegivel("Há mais de uma coluna de débito/crédito. Deixe apenas uma e envie o arquivo novamente.");
  }
  const iSentido = mapa.indexOf("sentido");
  if (colunasCertas) {
    // O backend recusa o registro com menos campos que o cabeçalho ("linha incompleta"). No fim do
    // arquivo é o download cortado: o que vinha depois se perdeu, e apontar colunas não traz de volta.
    const curto = registros.find(({ celulas }, i) => i > 0 && celulas.length < tabela.colunas.length);
    if (curto) {
      return ilegivel(
        `A linha ${curto.linha} tem menos colunas que o cabeçalho (${curto.celulas.length} de ${tabela.colunas.length}). O arquivo pode ter sido cortado no download: baixe de novo e envie outra vez.`,
      );
    }
    const indices = indicesDeValor(tabela, mapa);
    // com campo a mais, até vazio, o backend recusa o arquivo inteiro: vai para a reescrita
    if (
      !repetida &&
      tabela.colunas.length <= COLUNAS_DO_BACKEND &&
      registros.every(({ celulas }) => celulas.length === tabela.colunas.length) &&
      tabela.linhas.every(
        (linha) =>
          normalizarData(linha[iData]) !== null &&
          valorQueOBackendLe(linha[iValor]) &&
          linha[iDescricao].trim() !== "" &&
          !perdeuColuna(tabela, linha, indices) &&
          !centavosPartidos(tabela, linha, indices) &&
          "valor" in aplicarSentido(linha[iValor].trim(), tabela, iSentido, linha),
      )
    ) {
      return { pronto: true };
    }
  }

  const faltando = (["data", "historico", "valor"] as const).filter((papel) => !mapa.includes(papel));
  return {
    pronto: false,
    motivo: colunasCertas ? "formato" : "colunas",
    tabela,
    delimitador,
    mapa,
    faltando,
    repetida,
  };
}
