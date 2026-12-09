import type { Divergencia } from "@/lib/adaptadores";
import { formatarMoeda, type LinhaComparacao } from "@/lib/mock-data";
import { divergenciaEmCentavos, statusDaLinha } from "../../dashboard/resumo";
import { situacaoDaLinha } from "./situacao";

/** `valorEmAberto` não é coluna da tabela: é o quanto a linha pesa no fechamento, maior primeiro (#558). */
export type Coluna = "data" | "descricao" | "valorBanco" | "valorSistema" | "status" | "valorEmAberto";

export type Ordem = { coluna: Coluna; crescente: boolean };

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
  // pelo tamanho, sem sinal; a resolvida e a que só diverge na data dão 0 e vão para o fim, como a sem valor
  if (coluna === "valorEmAberto") return divergenciaEmCentavos(linha) || null;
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
 * impede o fechamento; as justificadas; ou uma categoria do relatório.
 */
export type Filtro = "todos" | "revisao" | "justificadas" | "aguardando" | Divergencia;

export function filtrarLinhas(linhas: LinhaComparacao[], filtro: Filtro, rodada = 1): LinhaComparacao[] {
  if (filtro === "todos") return linhas;
  return linhas.filter((linha) => {
    const situacao = situacaoDaLinha(linha, rodada);
    // a que espera aprovação continua em revisão: o mês não fecha com ela
    if (filtro === "revisao") return situacao === "a_conferir" || situacao === "conferida" || situacao === "aguardando";
    if (filtro === "justificadas") return situacao === "justificada";
    if (filtro === "aguardando") return situacao === "aguardando";
    // a justificada continua na categoria do motor, mas sai dela aqui: tem o filtro dela. A do valor do banco
    // aceito (backend #217) também: já está resolvida
    return linha.status === filtro && situacao !== "justificada" && situacao !== "aceita";
  });
}

/** Entradas, saídas ou as duas: o recorte por direção da comparação. */
export type Direcao = "todas" | "entradas" | "saidas";

/**
 * A direção de uma linha, pelo sinal de `valorBanco ?? valorSistema`. O lote conciliado por soma segue o
 * lançamento único (`grupo.valorUnico`, com sinal): o lote inteiro entra ou sai junto, mesmo que a ponta
 * não esteja na lista. Sem valor, ou com valor zero, a linha só aparece em "todas".
 */
function direcaoDaLinha(linha: LinhaComparacao): Direcao {
  const valor = linha.grupo ? linha.grupo.valorUnico : (linha.valorBanco ?? linha.valorSistema);
  if (valor === null || valor === 0) return "todas";
  return valor > 0 ? "entradas" : "saidas";
}

/**
 * Recorta por direção sem mutar a lista recebida. Em "todas" devolve a lista como veio.
 */
export function filtrarDirecao(linhas: LinhaComparacao[], direcao: Direcao): LinhaComparacao[] {
  if (direcao === "todas") return linhas;
  return linhas.filter((linha) => direcaoDaLinha(linha) === direcao);
}

function normalizarTexto(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function valorCasa(valor: number | null, termoEspacos: string, termoValor: string): boolean {
  if (valor === null) return false;
  const formatado = formatarMoeda(valor).replace(/\u00a0/g, " ").replace(/\u2212/g, "-").toLowerCase();
  if (formatado.includes(termoEspacos)) return true;
  if (!termoValor) return false;
  const semMoeda = formatado.replace(/r\$\s*/g, "").replace(/\s+/g, "");
  return semMoeda.includes(termoValor);
}

/**
 * Busca em memória sobre as linhas já carregadas: descrição (sem diferença de
 * acento ou caixa), data como a tabela mostra ("13/10") e valor do banco ou do
 * sistema escrito como a tela mostra ("1.183,90"), com ou sem "R$".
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
