import type { Divergencia } from "@/lib/adaptadores";
import { formatarMoeda, type LinhaComparacao } from "@/lib/mock-data";
import { statusDaLinha } from "../../dashboard/resumo";
import { situacaoDaLinha } from "./situacao";

export type Coluna = "data" | "descricao" | "valorBanco" | "valorSistema" | "status";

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
  return coluna === "valorBanco" ? linha.valorBanco : linha.valorSistema;
}

/**
 * Ordena por uma coluna sem mutar a lista recebida.
 *
 * Linha sem valor no lado escolhido vai para o fim nas duas direções: inverter a
 * ordem não deveria encher a primeira página de travessões.
 */
export function ordenarLinhas(
  linhas: LinhaComparacao[],
  { coluna, crescente }: Ordem,
): LinhaComparacao[] {
  const sinal = crescente ? 1 : -1;
  return [...linhas].sort((a, b) => {
    const x = valorDe(a, coluna);
    const y = valorDe(b, coluna);

    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;

    if (typeof x === "string" && typeof y === "string") {
      return x.localeCompare(y, "pt-BR") * sinal;
    }
    return ((x as number) - (y as number)) * sinal;
  });
}

/**
 * Todas; só as que pedem revisão (o "só revisão" do design), que é o que ainda
 * impede o fechamento; as justificadas; ou uma categoria do relatório.
 */
export type Filtro = "todos" | "revisao" | "justificadas" | "aguardando" | Divergencia;

export type Direcao = "todas" | "entradas" | "saidas";

function valorDaDirecao(linha: LinhaComparacao): number | null {
  return linha.valorBanco ?? linha.valorSistema;
}

function valorCombinaComDirecao(valor: number | null, direcao: Exclude<Direcao, "todas">): boolean {
  if (valor === null) return false;
  return direcao === "entradas" ? valor > 0 : valor < 0;
}

function ehPontaUnica(linha: LinhaComparacao): boolean {
  if (!linha.grupo) return false;
  const quantidadeDoLado = linha.valorBanco !== null ? linha.grupo.quantidadeBanco : linha.grupo.quantidadeSistema;
  return quantidadeDoLado === 1;
}

/** Filtra créditos e débitos pelo valor do banco, ou do sistema quando só ele existe. */
export function filtrarDirecao(linhas: LinhaComparacao[], direcao: Direcao): LinhaComparacao[] {
  if (direcao === "todas") return linhas;

  // Um lote conciliado por soma acompanha o sinal da ponta única, não o de cada membro.
  const lotesNaDirecao = new Set(
    linhas
      .filter(
        (linha) =>
          linha.grupoId &&
          ehPontaUnica(linha) &&
          valorCombinaComDirecao(valorDaDirecao(linha), direcao),
      )
      .map((linha) => linha.grupoId),
  );
  const lotesComPonta = new Set(linhas.filter((linha) => linha.grupoId && ehPontaUnica(linha)).map((linha) => linha.grupoId));

  return linhas.filter((linha) => {
    if (linha.grupoId && lotesComPonta.has(linha.grupoId)) return lotesNaDirecao.has(linha.grupoId);
    return valorCombinaComDirecao(valorDaDirecao(linha), direcao);
  });
}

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
