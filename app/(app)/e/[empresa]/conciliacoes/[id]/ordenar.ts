import { DIVERGENCIAS } from "@/lib/adaptadores";
import { formatarMoeda, type LinhaComparacao } from "@/lib/mock-data";
import { divergenciaEmCentavos, pedeDecisao, statusDaLinha } from "../../dashboard/resumo";
import { juntarGrupos } from "./grupos";
import { situacaoDaLinha } from "./situacao";

/** `valorEmAberto` não é coluna da tabela: é o quanto a linha pesa no fechamento, maior primeiro (#558). */
const COLUNAS = ["data", "descricao", "valorBanco", "valorSistema", "status", "valorEmAberto"] as const;
export type Coluna = (typeof COLUNAS)[number];

export type Ordem = { coluna: Coluna; crescente: boolean };

/** A ordem como vai no endereço (`?ordem=`): a coluna, com "-" na frente quando é decrescente. */
export const ORDENS = COLUNAS.flatMap((coluna) => [coluna, `-${coluna}`] as const);

export function lerOrdem(ordem: (typeof ORDENS)[number]): Ordem {
  const crescente = !ordem.startsWith("-");
  return { coluna: (crescente ? ordem : ordem.slice(1)) as Coluna, crescente };
}

/**
 * Chave de ordenação por data.
 *
 * Do backend vem a data completa, e aí a chave é AAAAMMDD — um extrato que
 * cruza dezembro/janeiro ordena certo. O mock só tem "DD/MM" (uma conciliação é
 * de uma competência só) e cai em MMDD. As duas escalas nunca se misturam numa
 * mesma lista: ou as linhas vieram todas do backend, ou todas do mock.
 */
function dataComparavel(linha: LinhaComparacao): number {
  if (linha.dataISO) return Number(linha.dataISO.replaceAll("-", ""));
  const [dia, mes] = linha.data.split("/").map((parte) => Number.parseInt(parte, 10));
  if (Number.isNaN(dia) || Number.isNaN(mes)) return 0;
  return mes * 100 + dia;
}

function valorDe(linha: LinhaComparacao, coluna: Coluna): number | string | null {
  if (coluna === "data") return dataComparavel(linha);
  if (coluna === "descricao") return linha.descricao.toLowerCase();
  if (coluna === "status") return statusDaLinha(linha).rotulo.toLowerCase();
  // pelo tamanho, sem sinal; a resolvida, a que só diverge na data e a já decidida (justificada ou com valor
  // aceito, que o valor em aberto do resumo não conta) vão para o fim, como a sem valor
  if (coluna === "valorEmAberto") return pedeDecisao(linha) ? divergenciaEmCentavos(linha) || null : null;
  return coluna === "valorBanco" ? linha.valorBanco : linha.valorSistema;
}

/**
 * Ordena por uma coluna sem mutar a lista recebida.
 *
 * Linha sem valor no lado escolhido vai para o fim nas duas direções: inverter a
 * ordem não deveria encher a primeira página de travessões. No valor em aberto, o
 * empate vai pela data, da mais antiga para a mais nova.
 */
export function ordenarLinhas(
  linhas: LinhaComparacao[],
  { coluna, crescente }: Ordem,
): LinhaComparacao[] {
  const sinal = crescente ? 1 : -1;
  const comparar = (a: LinhaComparacao, b: LinhaComparacao): number => {
    const x = valorDe(a, coluna);
    const y = valorDe(b, coluna);

    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;

    if (typeof x === "string" && typeof y === "string") {
      return x.localeCompare(y, "pt-BR") * sinal;
    }
    return ((x as number) - (y as number)) * sinal;
  };
  return [...linhas].sort((a, b) =>
    coluna === "valorEmAberto" ? comparar(a, b) || dataComparavel(a) - dataComparavel(b) : comparar(a, b),
  );
}

/**
 * Todas; só as que pedem revisão (o "só revisão" do design), que é o que ainda
 * impede o fechamento; as justificadas; as com o valor do banco aceito; ou uma categoria do relatório.
 */
export const FILTROS = ["todos", "revisao", "justificadas", "aceitas", "aguardando", ...DIVERGENCIAS] as const;
export type Filtro = (typeof FILTROS)[number];

export const DIRECOES = ["todas", "entradas", "saidas"] as const;
export type Direcao = (typeof DIRECOES)[number];

/**
 * O sinal que decide a direção: o valor do banco, ou do sistema quando só ele existe. Num lote conciliado por soma
 * (backend #131), o do lançamento único (`grupo.valorUnico`, com sinal), que todo membro traz: o lote entra ou sai
 * inteiro, mesmo quando a busca deixou à vista só um membro.
 */
function valorDaDirecao(linha: LinhaComparacao): number | null {
  return linha.grupo ? linha.grupo.valorUnico : (linha.valorBanco ?? linha.valorSistema);
}

/** Créditos ("entradas") ou débitos ("saidas"); o zero só aparece em "todas". */
export function filtrarDirecao(linhas: LinhaComparacao[], direcao: Direcao): LinhaComparacao[] {
  if (direcao === "todas") return linhas;
  return linhas.filter((linha) => {
    const valor = valorDaDirecao(linha);
    return valor !== null && (direcao === "entradas" ? valor > 0 : valor < 0);
  });
}

export function filtrarLinhas(linhas: LinhaComparacao[], filtro: Filtro, rodada = 1): LinhaComparacao[] {
  if (filtro === "todos") return linhas;
  return linhas.filter((linha) => {
    const situacao = situacaoDaLinha(linha, rodada);
    // a que espera aprovação continua em revisão: o mês não fecha com ela
    if (filtro === "revisao") return situacao === "a_conferir" || situacao === "conferida" || situacao === "aguardando";
    if (filtro === "justificadas") return situacao === "justificada";
    if (filtro === "aceitas") return situacao === "aceita";
    if (filtro === "aguardando") return situacao === "aguardando";
    // a justificada continua na categoria do motor, mas sai dela aqui: tem o filtro dela. A do valor do banco
    // aceito (backend #217) também: já está resolvida
    return linha.status === filtro && situacao !== "justificada" && situacao !== "aceita";
  });
}

export function normalizarTexto(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function valorCasa(valor: number | null, termoEspacos: string, termoValor: string): boolean {
  if (valor === null) return false;
  const formatado = formatarMoeda(valor).replace(/\u00a0/g, " ").replace(/\u2212/g, "-").toLowerCase();
  if (formatado.includes(termoEspacos)) return true;
  if (!termoValor) return false;
  const semMoeda = formatado.replace(/r\$\s*/g, "").replace(/\s+/g, "");
  // sem o ponto de milhar também, como a busca do topo: "1183,90" acha R$ 1.183,90
  return semMoeda.includes(termoValor) || semMoeda.replaceAll(".", "").includes(termoValor);
}

/**
 * A lista da comparação no recorte do endereço (`?status=`, `?direcao=`, `?ordem=`): o mesmo filtro,
 * a mesma direção e a mesma ordem da tabela, com os lotes juntos. A busca e o "Ocultar conferidas"
 * não entram: a busca leva descrição e valor, que não vão ao endereço.
 */
export function linhasNaOrdemDaComparacao(
  linhas: LinhaComparacao[],
  recorte: { filtro: Filtro; direcao: Direcao; ordem: Ordem },
  rodada = 1,
): LinhaComparacao[] {
  const visiveis = filtrarDirecao(filtrarLinhas(linhas, recorte.filtro, rodada), recorte.direcao);
  return juntarGrupos(ordenarLinhas(visiveis, recorte.ordem));
}

/** Lê o recorte da comparação a partir da busca do endereço; valor estranho cai no padrão da tela. */
export function recorteDaComparacao(busca: { get(nome: string): string | null }): {
  filtro: Filtro;
  direcao: Direcao;
  ordem: Ordem;
} {
  const status = busca.get("status");
  const direcao = busca.get("direcao");
  const ordem = busca.get("ordem");
  return {
    filtro: FILTROS.find((opcao) => opcao === status) ?? "todos",
    direcao: DIRECOES.find((opcao) => opcao === direcao) ?? "todas",
    ordem: lerOrdem(ORDENS.find((opcao) => opcao === ordem) ?? "data"),
  };
}

/**
 * Busca em memória sobre as linhas já carregadas: descrição (sem diferença de
 * acento ou caixa), data como a tabela mostra ("13/10") e valor do banco ou do
 * sistema escrito como a tela mostra ("1.183,90"), com ou sem "R$" e o ponto de milhar.
 */
export function buscarLinhas(linhas: LinhaComparacao[], termo: string): LinhaComparacao[] {
  const limpo = termo.trim();
  if (!limpo) return linhas;
  const termoNorm = normalizarTexto(limpo).replace(/\u2212/g, "-");
  const termoEspacos = termoNorm.replace(/\s+/g, " ");
  const termoValor = termoEspacos.replace(/r\$\s*/g, "").replace(/\s+/g, "");
  const casa = (linha: LinhaComparacao) => {
    if (normalizarTexto(linha.descricao).includes(termoNorm)) return true;
    if (linha.descricaoSistema && normalizarTexto(linha.descricaoSistema).includes(termoNorm)) return true;
    if (normalizarTexto(linha.data).includes(termoNorm)) return true;
    if (linha.dataSistema && normalizarTexto(linha.dataSistema).includes(termoNorm)) return true;
    return (
      valorCasa(linha.valorBanco, termoEspacos, termoValor) ||
      valorCasa(linha.valorSistema, termoEspacos, termoValor)
    );
  };
  // um lote conciliado por soma (backend #131) vem inteiro quando qualquer lançamento dele casa: partido, o
  // resumo contaria só os membros à vista, e a ponta sem eles apareceria "sem lançamento" do outro lado
  const lotes = new Set(linhas.filter((linha) => linha.grupoId && casa(linha)).map((linha) => linha.grupoId));
  return linhas.filter((linha) => (linha.grupoId ? lotes.has(linha.grupoId) : casa(linha)));
}
