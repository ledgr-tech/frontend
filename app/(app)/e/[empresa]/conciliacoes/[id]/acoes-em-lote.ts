import type { Conciliacao, LinhaComparacao } from "@/lib/mock-data";
import { chaveDaLinha } from "@/lib/rodadas";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { aceitarValorNoBackend, podeAceitarValor, pontasDoAceite } from "./aceite-do-valor";
import { decidir } from "./decidir";
import { situacaoDaLinha } from "./situacao";

export const LIMITE_DO_LOTE = 500;

export type ResultadoDoLoteSequencial = {
  feitas: number;
  falhas: number;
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
    saida.push(linha);
    vistas.add(chave);
    const par = pontasDoAceite(linha, todas).linhaDoPar;
    if (par) vistas.add(chaveDaLinha(par));
  }
  return saida;
}

function textoDoLoteSequencial(feitas: number, falhas: number, um: string, varios: string, erro: string | null): string {
  const feitasTexto = `${feitas.toLocaleString("pt-BR")} ${feitas === 1 ? um : varios}`;
  if (falhas === 0) return `${feitasTexto}.`;
  const falhasTexto = falhas === 1 ? "1 não gravou" : `${falhas.toLocaleString("pt-BR")} não gravaram`;
  return erro ? `${feitasTexto}. ${falhasTexto}: ${erro}` : `${feitasTexto}. ${falhasTexto}.`;
}

export function textoDoVistoEmLote(resultado: ResultadoDoLoteSequencial): string {
  return textoDoLoteSequencial(resultado.feitas, resultado.falhas, "linha marcada como vista", "linhas marcadas como vistas", resultado.erro);
}

export function textoDoAceiteEmLote(resultado: ResultadoDoLoteSequencial): string {
  return textoDoLoteSequencial(resultado.feitas, resultado.falhas, "valor do banco aceito", "valores do banco aceitos", resultado.erro);
}

/** Sessão vencida, linha que mudou, mês fechado ou servidor fora: as próximas chamadas repetiriam a mesma recusa. */
function pararOLote(status: number | null): boolean {
  return status === 401 || status === 404 || status === 409 || status === 0;
}

/**
 * Marca Visto nas linhas, uma de cada vez, pela mesma ação da linha. Sem rota de lote no backend
 * para `conferida`: cada chamada é a individual. Para no 401; o resto segue e o parcial volta no resultado.
 */
export async function marcarVistoEmLote({
  conciliacao,
  real,
  linhas,
  onProgresso,
}: {
  conciliacao: Conciliacao;
  real: boolean;
  linhas: LinhaComparacao[];
  onProgresso?: (feitas: number, total: number) => void;
}): Promise<ResultadoDoLoteSequencial> {
  let feitas = 0;
  let falhas = 0;
  let erro: string | null = null;
  let status: number | null = null;
  const total = linhas.length;
  for (const linha of linhas) {
    onProgresso?.(feitas + falhas + 1, total);
    let resposta: Awaited<ReturnType<typeof decidir>>;
    try {
      resposta = await decidir({ conciliacao, real, linha, tipo: "conferida" });
    } catch {
      falhas++;
      erro ??= SEM_SERVIDOR;
      status = 0;
      break;
    }
    if (resposta.ok) {
      feitas++;
      conciliacao = resposta.conciliacao;
    } else {
      falhas++;
      erro ??= resposta.erro;
      status = resposta.status;
      if (pararOLote(resposta.status)) break;
    }
  }
  return { feitas, falhas, erro, status };
}

/**
 * Aceita o valor do banco nas linhas, uma de cada vez, pela mesma ação da janela e do painel.
 * Sem rota de lote: cada aceite é o `POST /decisoes` individual, com o par quando ele está à vista.
 */
export async function aceitarValorEmLote({
  extratoBancoId,
  linhas,
  todas,
  onProgresso,
}: {
  extratoBancoId: string;
  linhas: LinhaComparacao[];
  todas: LinhaComparacao[];
  onProgresso?: (feitas: number, total: number) => void;
}): Promise<ResultadoDoLoteSequencial> {
  let feitas = 0;
  let falhas = 0;
  let erro: string | null = null;
  let status: number | null = null;
  const total = linhas.length;
  for (const linha of linhas) {
    onProgresso?.(feitas + falhas + 1, total);
    let resposta: Awaited<ReturnType<typeof aceitarValorNoBackend>>;
    try {
      resposta = await aceitarValorNoBackend(extratoBancoId, linha, todas, "");
    } catch {
      falhas++;
      erro ??= SEM_SERVIDOR;
      status = 0;
      break;
    }
    if (resposta.ok) feitas++;
    else {
      falhas++;
      erro ??= resposta.erro;
      status = resposta.status;
      if (pararOLote(resposta.status)) break;
    }
  }
  return { feitas, falhas, erro, status };
}

type Motivos = { naoEncontrada: number; naoDiverge: number; repetida: number; aprovada: number };

/**
 * O aviso depois de justificar em lote: quantas foram e, das que ficaram de fora, por quê. A repetida não
 * aparece: a tela manda cada chave uma vez, e o backend só a contaria por um pedido malformado.
 */
export function textoDoLote(processadas: number, motivos: Motivos): string {
  const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
  const porque = [
    motivos.aprovada > 0 && plural(motivos.aprovada, "já aprovada", "já aprovadas"),
    motivos.naoDiverge > 0 && plural(motivos.naoDiverge, "não diverge mais", "não divergem mais"),
    motivos.naoEncontrada > 0 && plural(motivos.naoEncontrada, "não existe mais nesta rodada", "não existem mais nesta rodada"),
  ].filter(Boolean);
  const fora = motivos.aprovada + motivos.naoDiverge + motivos.naoEncontrada;
  if (processadas === 0) return `Nenhuma linha foi justificada${porque.length ? `: ${porque.join(", ")}.` : "."}`;
  const feitas = `${plural(processadas, "linha justificada", "linhas justificadas")}.`;
  return fora > 0 ? `${feitas} ${fora.toLocaleString("pt-BR")} ${fora === 1 ? "ficou" : "ficaram"} de fora: ${porque.join(", ")}.` : feitas;
}
