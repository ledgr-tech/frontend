import { formatarMoeda, type LinhaComparacao } from "@/lib/mock-data";

type Grupo = NonNullable<LinhaComparacao["grupo"]>;

/** A ponta única do lote: o lançamento cujo lado tem 1 no grupo (backend #131). */
function ehPontaUnica(linha: LinhaComparacao): boolean {
  if (!linha.grupo) return false;
  const doLado = linha.valorBanco !== null ? linha.grupo.quantidadeBanco : linha.grupo.quantidadeSistema;
  return doLado === 1;
}

function adicionar(membros: Map<string, LinhaComparacao[]>, id: string, linha: LinhaComparacao) {
  const grupo = membros.get(id);
  if (grupo) grupo.push(linha);
  else membros.set(id, [linha]);
}

/**
 * Os membros de cada grupo juntos, na posição do primeiro deles na ordem recebida, com a ponta
 * única primeiro. As linhas sem grupo ficam onde estavam.
 * shortcut: membros do grupo só das linhas carregadas; com truncada, buscar ?grupo_id= no backend
 */
export function juntarGrupos(linhas: LinhaComparacao[]): LinhaComparacao[] {
  const membros = new Map<string, LinhaComparacao[]>();
  for (const linha of linhas) {
    if (linha.grupoId) adicionar(membros, linha.grupoId, linha);
  }
  if (membros.size === 0) return linhas;
  const resultado: LinhaComparacao[] = [];
  for (const linha of linhas) {
    if (!linha.grupoId) {
      resultado.push(linha);
      continue;
    }
    const grupo = membros.get(linha.grupoId);
    if (!grupo) continue; // já entrou junto com o primeiro membro
    membros.delete(linha.grupoId);
    for (const membro of grupo) if (ehPontaUnica(membro)) resultado.push(membro);
    for (const membro of grupo) if (!ehPontaUnica(membro)) resultado.push(membro);
  }
  return resultado;
}

/**
 * Cada lote com a ponta única e os membros que a somam, só dos que estão na lista. Sem a ponta ou sem
 * membros (um filtro escondeu um lado) o lote não entra e as linhas saem soltas, como as outras.
 */
export function montarLotes(linhas: LinhaComparacao[]): Map<string, { ponta: LinhaComparacao; membros: LinhaComparacao[] }> {
  const lotes = new Map<string, { ponta: LinhaComparacao; membros: LinhaComparacao[] }>();
  const pontas = new Map<string, LinhaComparacao>();
  const membros = new Map<string, LinhaComparacao[]>();
  for (const linha of linhas) {
    if (!linha.grupoId) continue;
    if (ehPontaUnica(linha)) pontas.set(linha.grupoId, linha);
    else adicionar(membros, linha.grupoId, linha);
  }
  for (const [id, ponta] of pontas) {
    const deles = membros.get(id);
    if (deles) lotes.set(id, { ponta, membros: deles });
  }
  return lotes;
}

/** "1 lançamento do banco de R$ 150.000,00 = 10 do sistema", com os dias de diferença quando há. */
export function cabecalhoDoGrupo(grupo: Grupo): string {
  const doBanco = grupo.quantidadeBanco === 1;
  const lado = doBanco ? "banco" : "sistema";
  const outro = doBanco ? "sistema" : "banco";
  const quantos = doBanco ? grupo.quantidadeSistema : grupo.quantidadeBanco;
  const texto = `1 lançamento do ${lado} de ${formatarMoeda(Math.abs(grupo.valorUnico))} = ${quantos} do ${outro}`;
  const dias = grupo.maiorDesvioDias;
  return dias > 0 ? `${texto} · até ${dias} ${dias === 1 ? "dia" : "dias"} de diferença` : texto;
}

/** Quantos lotes distintos há nas linhas (backend #131): grupos, não lançamentos. */
export function contarGrupos(linhas: LinhaComparacao[]): number {
  return new Set(linhas.flatMap((linha) => (linha.grupoId ? [linha.grupoId] : []))).size;
}

/** "1 lote conciliado por soma", nos dois relatórios; null sem nenhum, para a linha nem aparecer. */
export function textoDosLotes(agrupamentos: number | undefined): string | null {
  if (!agrupamentos) return null;
  return agrupamentos === 1 ? "1 lote conciliado por soma" : `${agrupamentos.toLocaleString("pt-BR")} lotes conciliados por soma`;
}
