"use server";

import { type CamposDeSaldoAPI, pareceUuid } from "@/lib/adaptadores";
import { chamarBackend } from "@/lib/backend";
import { linhaDoArquivo } from "@/lib/csv-extrato";
import { rodadasDoBanco } from "@/lib/rodadas";
import { competencia } from "../fechamentos/fechamento";
import { TAMANHO_MAXIMO_UPLOAD_BYTES, extratoGrandeDemais } from "@/lib/limite-de-upload";
import { type Resultado, traduzir, execucoesDoBanco, lerFechamentoAtivo } from "./acoes-comum";

/** Enviar e descartar extratos, conciliar e reenviar uma versão. */

/** Status do processamento assíncrono do extrato (`normalizar_extrato`). */
export type SituacaoExtrato = CamposDeSaldoAPI & {
  extrato_id: string;
  status: "pendente" | "processando" | "concluido" | "concluido_com_erros" | "erro";
  origem: "banco" | "sistema";
  quantidade_lancamentos: number | null;
  /** A menor e a maior data dos lançamentos, AAAA-MM-DD (backend #82); null sem lançamento lido. */
  periodo_inicio?: string | null;
  periodo_fim?: string | null;
  erros: { identificador: string; motivo: string }[];
};

/** O `total` é a soma das oito categorias; `agrupamentos` conta grupos e fica fora dela. */
export type ContagensConciliacao = {
  extrato_banco_id: string;
  extrato_sistema_id: string;
  total: number;
  match_exato: number;
  match_tolerancia: number;
  /** Backend #131: ausentes antes dele, 0 com a flag desligada. */
  match_agrupado?: number;
  agrupamentos?: number;
  duplicado: number;
  sem_correspondencia: number;
  tarifa_bancaria: number;
  divergente_valor: number;
  divergente_data: number;
};

// O upload sobe o arquivo inteiro e a conciliação roda o motor sobre milhares de linhas: os
// dois passam dos 30 s do padrão do lib/backend num extrato grande ou numa rede lenta.
const PRAZO_DO_PROCESSAMENTO_MS = 120_000;

export async function enviarExtrato(dados: FormData): Promise<Resultado<{ extratoId: string }>> {
  // Server Action é endpoint público: ao backend vão só os dois campos que a tela manda
  const arquivo = dados.get("arquivo");
  const origem = dados.get("origem");
  if (!(arquivo instanceof File) || (origem !== "banco" && origem !== "sistema")) {
    return { ok: false, status: 422, erro: "Envie o arquivo do extrato do banco ou do sistema." };
  }
  if (arquivo.size > TAMANHO_MAXIMO_UPLOAD_BYTES) return { ok: false, status: 413, erro: extratoGrandeDemais(arquivo.name) };
  const corpo = new FormData();
  corpo.append("arquivo", arquivo);
  corpo.append("origem", origem);
  try {
    const resposta = await chamarBackend<{ extrato_id: string; status: string }>(
      "/extratos/upload",
      { method: "POST", corpo, signal: AbortSignal.timeout(PRAZO_DO_PROCESSAMENTO_MS) },
    );
    return { ok: true, dados: { extratoId: resposta.extrato_id } };
  } catch (erro) {
    return traduzir(erro, "Muitos envios seguidos");
  }
}

/**
 * Descarta um extrato que nunca entrou em conciliação (`DELETE /extratos/{id}`, backend #185): 204;
 * 409 com o texto do backend se já foi conciliado ou ainda está sendo importado; 404 se não é da empresa.
 */
export async function descartarExtrato(extratoId: string): Promise<Resultado<null>> {
  if (!pareceUuid(extratoId)) return { ok: false, status: 404, erro: "Extrato não encontrado." };
  try {
    await chamarBackend<null>(`/extratos/${extratoId}`, { method: "DELETE" });
    return { ok: true, dados: null };
  } catch (erro) {
    return traduzir(erro);
  }
}

export async function situacaoDoExtrato(
  extratoId: string,
): Promise<Resultado<SituacaoExtrato>> {
  // Server Action é endpoint público: o id vai no caminho da chamada ao backend,
  // com o token da sessão, e não entra lá sem ter formato de id
  if (!pareceUuid(extratoId)) return { ok: false, status: 404, erro: "Extrato não encontrado." };
  try {
    const dados = await chamarBackend<SituacaoExtrato>(`/extratos/${extratoId}`);
    return { ok: true, dados: { ...dados, erros: dados.erros.map(linhaDoArquivo) } };
  } catch (erro) {
    return traduzir(erro);
  }
}

export async function conciliar(
  extratoBancoId: string,
  extratoSistemaId: string,
): Promise<Resultado<ContagensConciliacao>> {
  if (!pareceUuid(extratoBancoId) || !pareceUuid(extratoSistemaId)) {
    return { ok: false, status: 404, erro: "Extrato não encontrado." };
  }
  try {
    const dados = await chamarBackend<ContagensConciliacao>("/conciliacoes", {
      method: "POST",
      corpo: { extrato_banco_id: extratoBancoId, extrato_sistema_id: extratoSistemaId },
      signal: AbortSignal.timeout(PRAZO_DO_PROCESSAMENTO_MS),
    });
    return { ok: true, dados };
  } catch (erro) {
    return traduzir(erro);
  }
}

// o reenvio só substitui a rodada vigente: a mesma frase no contexto e na hora do envio
const RODADA_VENCIDA = "A comparação já tem uma rodada mais recente. Volte à comparação para continuar.";

export async function verificarNovaVersao(
  banco: string,
  sistemaAnterior?: string,
  sistemaNovo?: string,
): Promise<Resultado<{ arquivoBanco: string; jaConciliada: boolean }>> {
  if (![banco, sistemaAnterior, sistemaNovo].every((id) => id === undefined || pareceUuid(id))) {
    return { ok: false, status: 404, erro: "A comparação de origem não foi encontrada." };
  }
  const execucoes = await execucoesDoBanco(banco, true);
  if (!execucoes.ok) return execucoes;
  const rodadas = rodadasDoBanco(execucoes.dados, banco);
  const vigente = rodadas.at(-1);
  if (!vigente) return { ok: false, status: 404, erro: "A comparação de origem não foi encontrada." };
  const { arquivoBanco, periodoInicio } = vigente.execucao;
  if (sistemaNovo && rodadas.some((rodada) => rodada.extratoSistemaId === sistemaNovo)) {
    return { ok: true, dados: { arquivoBanco, jaConciliada: true } };
  }
  if (sistemaAnterior && sistemaAnterior !== vigente.extratoSistemaId) {
    return { ok: false, status: 409, erro: RODADA_VENCIDA };
  }
  try {
    if (await lerFechamentoAtivo(periodoInicio)) {
      return { ok: false, status: 409, erro: "O mês está fechado. Reabra o mês para enviar uma nova versão." };
    }
  } catch (erro) {
    return traduzir(erro);
  }
  return { ok: true, dados: { arquivoBanco, jaConciliada: false } };
}

/** O que a tela de reenvio mostra da conciliação de origem, lido pelos ids (nada de nome de arquivo na URL). */
export type ContextoDoReenvio = {
  arquivoBanco: string;
  /** O mês da conciliação (AAAA-MM), do período do extrato do banco. */
  competencia: string;
  /** A rodada que o arquivo novo vai abrir. */
  rodada: number;
  arquivoAnterior: string;
};

/**
 * Só lê. A rodada vigente e o mês fechado a tela confere com `verificarNovaVersao` antes de subir o
 * arquivo (CSV ou JSON): o backend não confere a rodada numa nova versão.
 */
export async function carregarContextoDoReenvio(
  banco: string,
  sistemaAnterior: string,
): Promise<Resultado<ContextoDoReenvio>> {
  const naoAchou = { ok: false as const, status: 404, erro: "A comparação de origem não foi encontrada." };
  if (!pareceUuid(banco) || !pareceUuid(sistemaAnterior)) return naoAchou;
  const execucoes = await execucoesDoBanco(banco, true);
  if (!execucoes.ok) return execucoes;
  const rodadas = rodadasDoBanco(execucoes.dados, banco);
  const anterior = rodadas.find((rodada) => rodada.extratoSistemaId === sistemaAnterior);
  const vigente = rodadas.at(-1);
  if (!anterior || !vigente) return naoAchou;
  if (anterior.extratoSistemaId !== vigente.extratoSistemaId) {
    return { ok: false, status: 409, erro: RODADA_VENCIDA };
  }
  const { arquivoBanco, periodoInicio, executadaEm } = vigente.execucao;
  return {
    ok: true,
    dados: {
      arquivoBanco,
      competencia: competencia(periodoInicio, executadaEm),
      rodada: rodadas.length + 1,
      arquivoAnterior: anterior.arquivoSistema,
    },
  };
}
