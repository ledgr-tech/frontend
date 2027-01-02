import type { Conciliacao, LinhaComparacao } from "@/lib/mock-data";
import { chaveDaLinha } from "@/lib/rodadas";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { centavos } from "../../dashboard/resumo";
import { aceitarValorNoBackend, podeAceitarValor, pontasDoAceite } from "./aceite-do-valor";
import { decidir } from "./decidir";
import { situacaoDaLinha } from "./situacao";

export const LIMITE_DO_LOTE = 500;

export type ResultadoDoLoteSequencial = {
  feitas: number;
  falhas: number;
  /** Ficaram como estavam: a pessoa decidiu a linha enquanto o lote andava. */
  puladas: number;
  /** As que o lote nem tentou, porque parou antes. */
  faltaram: number;
  /** As chaves do que não gravou, as recusadas e as que faltaram: continuam selecionadas, para tentar de novo. */
  semGravar: string[];
  /** Parou porque a pessoa saiu da tela. */
  saiu?: true;
  erro: string | null;
  status: number | null;
};

/** As selecionadas que ainda estão a conferir nesta rodada: o Visto em lote só marca essas. */
export function linhasParaVisto(linhas: LinhaComparacao[], rodada: number): LinhaComparacao[] {
  return linhas.filter((linha) => situacaoDaLinha(linha, rodada) === "a_conferir");
}

/**
 * As selecionadas em que "Aceitar valor do banco" vale. O par do outro lado entra uma vez só:
 * a primeira ponta grava as duas.
 */
export function linhasParaAceite(linhas: LinhaComparacao[], todas: LinhaComparacao[], podeMexer: boolean): LinhaComparacao[] {
  const vistas = new Set<string>();
  const saida: LinhaComparacao[] = [];
  for (const linha of linhas) {
    if (!podeAceitarValor(linha, podeMexer)) continue;
    const chave = chaveDaLinha(linha);
    if (vistas.has(chave)) continue;
    const par = pontasDoAceite(linha, todas).linhaDoPar;
    // duas linhas podem ter o mesmo par mais próximo: ele vai com a primeira, e a outra fica para depois da releitura
    if (par && vistas.has(chaveDaLinha(par))) continue;
    saida.push(linha);
    vistas.add(chave);
    if (par) vistas.add(chaveDaLinha(par));
  }
  return saida;
}

/** O que o aceite em lote muda, para a confirmação: a soma das diferenças e quantas vão sem o par do outro lado. */
export function resumoDoAceiteEmLote(linhas: LinhaComparacao[], todas: LinhaComparacao[]): { diferenca: number; semPar: number } {
  let emCentavos = 0;
  let semPar = 0;
  for (const linha of linhas) {
    const par = pontasDoAceite(linha, todas).linhaDoPar;
    const banco = linha.valorBanco ?? par?.valorBanco ?? null;
    const sistema = linha.valorSistema ?? par?.valorSistema ?? null;
    if (banco === null || sistema === null) semPar++;
    else emCentavos += Math.abs(centavos(banco) - centavos(sistema));
  }
  return { diferenca: emCentavos / 100, semPar };
}

const contar = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

function textoDoLoteSequencial({ feitas, falhas, puladas, faltaram, saiu, erro }: ResultadoDoLoteSequencial, um: string, varios: string): string {
  const partes = [`${contar(feitas, um, varios)}.`];
  if (falhas > 0) {
    partes.push(`${contar(falhas, "não gravou", "não gravaram")}${erro ? `: ${erro}` : "."}`);
  }
  if (faltaram > 0) partes.push(`O lote parou${saiu ? " quando você saiu da tela" : ""}: ${faltaram === 1 ? "faltou 1" : `faltaram ${faltaram.toLocaleString("pt-BR")}`}.`);
  if (puladas > 0) partes.push(`${contar(puladas, "recebeu outra decisão no meio do lote e ficou com ela", "receberam outra decisão no meio do lote e ficaram com ela")}.`);
  return partes.join(" ");
}

export function textoDoVistoEmLote(resultado: ResultadoDoLoteSequencial): string {
  return textoDoLoteSequencial(resultado, "linha marcada como vista", "linhas marcadas como vistas");
}

export function textoDoAceiteEmLote(resultado: ResultadoDoLoteSequencial): string {
  return textoDoLoteSequencial(resultado, "valor do banco aceito", "valores do banco aceitos");
}

/**
 * Sessão vencida, sem permissão, linha que mudou, mês fechado, pedidos demais ou servidor fora: as próximas
 * chamadas repetiriam a mesma recusa, cada uma com a sua espera. Só a recusa da própria linha (422) deixa seguir.
 */
function pararOLote(status: number): boolean {
  return [0, 401, 403, 404, 409, 429].includes(status) || status >= 500;
}

type AndamentoDoLote = {
  /** A linha recebeu outra decisão depois do clique que começou o lote: ela fica como a pessoa deixou. */
  mudou?: (linha: LinhaComparacao) => boolean;
  /** Conferido antes de cada linha: a pessoa saiu da tela, e o resto não grava sem ninguém ver. */
  parar?: () => boolean;
  onProgresso?: (feitas: number, total: number) => void;
};

/** Sem rota de lote no backend, as chamadas individuais andam em sequência; o parcial volta no resultado. */
async function umaPorUma(
  linhas: LinhaComparacao[],
  { mudou, parar, onProgresso }: AndamentoDoLote,
  gravar: (linha: LinhaComparacao) => Promise<{ ok: true } | { ok: false; status: number; erro: string }>,
): Promise<ResultadoDoLoteSequencial> {
  const resultado: ResultadoDoLoteSequencial = { feitas: 0, falhas: 0, puladas: 0, faltaram: 0, semGravar: [], erro: null, status: null };
  const pararEm = (indice: number) => {
    const resto = linhas.slice(indice);
    resultado.faltaram = resto.length;
    resultado.semGravar.push(...resto.map(chaveDaLinha));
  };
  for (const [indice, linha] of linhas.entries()) {
    if (parar?.()) {
      resultado.saiu = true;
      pararEm(indice);
      break;
    }
    onProgresso?.(indice + 1, linhas.length);
    if (mudou?.(linha)) {
      resultado.puladas++;
      continue;
    }
    // a Server Action que lança (rede caída, deploy novo no meio) conta como servidor fora
    const resposta = await gravar(linha).catch(() => ({ ok: false, status: 0, erro: SEM_SERVIDOR }) as const);
    if (resposta.ok) {
      resultado.feitas++;
      continue;
    }
    resultado.falhas++;
    resultado.semGravar.push(chaveDaLinha(linha));
    resultado.erro ??= resposta.erro;
    resultado.status = resposta.status;
    if (pararOLote(resposta.status)) {
      pararEm(indice + 1);
      break;
    }
  }
  return resultado;
}

/** Marca Visto nas linhas, pela mesma ação da linha. */
export function marcarVistoEmLote({
  conciliacao,
  real,
  linhas,
  ...andamento
}: { conciliacao: Conciliacao; real: boolean; linhas: LinhaComparacao[] } & AndamentoDoLote): Promise<ResultadoDoLoteSequencial> {
  return umaPorUma(linhas, andamento, (linha) => decidir({ conciliacao, real, linha, tipo: "conferida" }));
}

/** Aceita o valor do banco nas linhas, pela mesma ação da janela e do painel, com o par quando ele está à vista. */
export function aceitarValorEmLote({
  extratoBancoId,
  linhas,
  todas,
  mudou,
  ...andamento
}: { extratoBancoId: string; linhas: LinhaComparacao[]; todas: LinhaComparacao[] } & AndamentoDoLote): Promise<ResultadoDoLoteSequencial> {
  const mudouOPar = (linha: LinhaComparacao) => {
    const par = pontasDoAceite(linha, todas).linhaDoPar;
    return Boolean(mudou?.(linha) || (par && mudou?.(par)));
  };
  return umaPorUma(linhas, { ...andamento, mudou: mudouOPar }, (linha) => aceitarValorNoBackend(extratoBancoId, linha, todas, ""));
}

type Motivos = { naoEncontrada: number; naoDiverge: number; repetida: number; aprovada: number };

/**
 * O aviso depois de justificar em lote: quantas foram e, das que ficaram de fora, por quê. A repetida não
 * aparece: a tela manda cada chave uma vez, e o backend só a contaria por um pedido malformado.
 */
export function textoDoLote(processadas: number, motivos: Motivos): string {
  const porque = [
    motivos.aprovada > 0 && contar(motivos.aprovada, "já aprovada", "já aprovadas"),
    motivos.naoDiverge > 0 && contar(motivos.naoDiverge, "não diverge mais", "não divergem mais"),
    motivos.naoEncontrada > 0 && contar(motivos.naoEncontrada, "não existe mais nesta rodada", "não existem mais nesta rodada"),
  ].filter(Boolean);
  const fora = motivos.aprovada + motivos.naoDiverge + motivos.naoEncontrada;
  if (processadas === 0) return `Nenhuma linha foi justificada${porque.length ? `: ${porque.join(", ")}.` : "."}`;
  const feitas = `${contar(processadas, "linha justificada", "linhas justificadas")}.`;
  return fora > 0 ? `${feitas} ${fora.toLocaleString("pt-BR")} ${fora === 1 ? "ficou" : "ficaram"} de fora: ${porque.join(", ")}.` : feitas;
}
