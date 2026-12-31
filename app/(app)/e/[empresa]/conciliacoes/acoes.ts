"use server";

import { cache } from "react";
import {
  adaptarConciliacao,
  adaptarLinha,
  adaptarDecisao,
  adaptarExecucao,
  adaptarFechamento,
  adaptarResumoDoFechamento,
  adaptarSaldo,
  extratosDasExecucoes,
  pareceUuid,
  type ArquivoConciliado,
  type CamposDeSaldoAPI,
  type DecisaoAPI,
  type SaldoDoExtrato,
  type Execucao,
  type Fechamento,
  type FechamentoAPI,
  type ItemExtratoAPI,
  type ResumoDoFechamento,
  type ListaConciliacaoAPI,
  type ListaExecucoesAPI,
  type ListaExtratosAPI,
} from "@/lib/adaptadores";
import { chamarBackend, ehContaInativa, emailDaSessao, ErroBackend, sessaoAusente } from "@/lib/backend";
import { RECUSA_DEMONSTRACAO, ehContaDeDemonstracao } from "@/lib/demo";
import { caminhoDaConciliacao } from "@/lib/caminhos";
import { empresaDaRequisicao } from "@/lib/rotas-servidor";
import { criarFila } from "@/lib/em-paralelo";
import { linhaDoArquivo } from "@/lib/csv-extrato";
import { compararRodadas, execucoesVigentes, rodadasDoBanco, type Mudancas } from "@/lib/rodadas";
import type { Conciliacao, Decisao, LinhaComparacao, TipoEvento } from "@/lib/mock-data";
import { conciliados, paraRevisar, porConciliacao, taxaDeMatch } from "../historico/execucoes";
import { ordemDeTrabalho, pedemDecisao, tomDasPendencias, type ConciliacaoNaLista } from "../dashboard/lista";
import { estaResolvida, pedeDecisao } from "../dashboard/resumo";
import { avisosDoMes, type Aviso } from "../avisos";
import { montarContexto, type Contexto } from "../assistente/respostas";
import { decisoesLigadas, situacaoDaLinha } from "./[id]/situacao";
import { competencia } from "../fechamentos/fechamento";
import { execucoesDoArquivo } from "../historico/busca";
import type { ConciliacaoDoPar } from "../fechamentos/relatorio";
import type { DadosDoRoteiro } from "../visao-geral/roteiro";
import { contaDaSessao } from "../../../../(auth)/acoes";
import { SO_O_GESTOR_APROVA, SO_O_GESTOR_FECHA, SO_QUEM_APROVOU } from "@/lib/gestor";
import { podeFecharMes, recusaPorPapel } from "@/lib/papel";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { TAMANHO_MAXIMO_UPLOAD_BYTES, extratoGrandeDemais } from "@/lib/limite-de-upload";

/**
 * O fluxo real de conciliação, ponta a ponta, contra a API do backend:
 * sobe os dois extratos → acompanha o processamento → manda conciliar → lê o
 * resultado.
 *
 * São Server Actions porque o `Authorization: Bearer` precisa ser montado no
 * servidor (ver `lib/backend.ts`). O componente de tela chama estas funções
 * como chamaria qualquer outra.
 */

export type Falha = { ok: false; erro: string; status: number };
export type Resultado<T> = { ok: true; dados: T } | Falha;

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

/** Só o 401 e o 429 precisam de texto nosso; o resto o FastAPI já explica bem. */
function traduzir(erro: unknown): Falha {
  if (erro instanceof ErroBackend) {
    if (erro.status === 401) {
      return { ok: false, status: 401, erro: "Sua sessão expirou. Entre de novo para continuar." };
    }
    if (erro.status === 429) {
      // limite de 10 req/min por IP no upload — mensagem específica, não "erro
      // inesperado", porque a ação certa é simplesmente esperar
      return {
        ok: false,
        status: 429,
        erro: "Muitos envios seguidos. Espere um minuto e tente de novo.",
      };
    }
    return { ok: false, status: erro.status, erro: erro.detalhe };
  }
  // o prazo do lib/backend estourou: o servidor aceitou a conexão e não respondeu a tempo
  if (erro instanceof DOMException && erro.name === "TimeoutError") {
    return { ok: false, status: 504, erro: "O servidor demorou para responder. Tente de novo em instantes." };
  }
  // fetch que nem chegou a sair (backend fora do ar, DNS, CORS de rede)
  return { ok: false, status: 0, erro: SEM_SERVIDOR };
}

/**
 * Fechar ou reabrir o mês é do admin e do gestor (#168, #133); o analista concilia e justifica. A
 * Server Action é endpoint público, então recusa aqui também, e não só esconde o botão; a trava que
 * vale é a do backend, que responde 403. Sem o `/me`, responde 503 (`recusaPorPapel`).
 */
async function recusaSeNaoPodeFechar(erro: string): Promise<Falha | null> {
  return recusaPorPapel(await contaDaSessao(), podeFecharMes, erro);
}

/** O 403 do backend para quem não pode fechar o mês chega com o mesmo texto da tela; o da conta inativa, com o dele. */
function traduzirDoFechamento(erro: unknown, texto: string): Falha {
  return erro instanceof ErroBackend && erro.status === 403 && !ehContaInativa(erro)
    ? { ok: false, status: 403, erro: texto }
    : traduzir(erro);
}

/** O 404 de uma linha que a tela ainda mostra: o par foi conciliado de novo depois que ela abriu. */
const LINHA_MUDOU = "Esta linha mudou: a conciliação foi refeita depois que a tela abriu.";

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
    return traduzir(erro);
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

/** Teto do backend por requisição. */
const POR_REQUISICAO = 1000;
// Teto por leitura automática. Só a tela de comparação e o detalhe permitem
// pedir outro bloco, sem multiplicar chamadas do painel ou de relatórios.
const MAXIMO_DE_PAGINAS = 10;

type ListaPaginada = ListaConciliacaoAPI | ListaExecucoesAPI | ListaExtratosAPI;

// Um envio entre páginas desloca os offsets. Nunca some a mesma linha duas vezes nem
// misture o cabeçalho (saldos, aprovações) da primeira leitura com as linhas da segunda.
async function todasAsPaginas<T extends ListaPaginada>(
  caminho: (numero: number) => string,
  maximo = MAXIMO_DE_PAGINAS,
  relendo = false,
): Promise<T> {
  // Sem opções, chamarBackend reaproveita a página no mesmo render. Na única repetição
  // precisamos buscar inclusive o offset zero de novo, mantendo a sessão e a empresa.
  const ler = (numero: number) => relendo ? chamarBackend<T>(caminho(numero), {}) : chamarBackend<T>(caminho(numero));
  const inicial = await ler(0);
  if (inicial.itens.length >= inicial.total) return inicial;

  const itens = [...inicial.itens];
  let total = inicial.total;
  for (let numero = 1; itens.length < total && numero < maximo; numero += 1) {
    const proxima = await ler(numero);
    if (proxima.total > total) total = proxima.total;
    if (proxima.itens.length === 0) break;
    itens.push(...proxima.itens);
  }

  const vistos = new Set<string>();
  const unicos = itens.filter((item) => {
    const id = "id" in item ? item.id : item.extrato_id;
    if (vistos.has(id)) return false;
    vistos.add(id);
    return true;
  });
  if (!relendo && (unicos.length !== itens.length || total !== inicial.total)) {
    return todasAsPaginas<T>(caminho, maximo, true);
  }
  // Se o deslocamento persistir, a diferença entre itens e total aciona os avisos
  // de lista parcial e as proteções de fechamento e reenvio dos consumidores.
  return { ...inicial, itens: unicos, total };
}

/**
 * As linhas de uma conciliação. Com `extratoSistemaId`, só as do par; sem ele,
 * as de todos os pares em que o extrato do banco entrou — que é o que um link
 * antigo, de antes do par ir para a URL, ainda pede.
 */
export async function carregarConciliacao(
  extratoBancoId: string,
  extratoSistemaId?: string,
): Promise<Resultado<{ conciliacao: Conciliacao; truncada: boolean; totalLinhas?: number }>> {
  // os dois vêm da URL e vão para o caminho e a query do backend: não entram lá
  // sem ter formato de id
  if (!pareceUuid(extratoBancoId) || (extratoSistemaId !== undefined && !pareceUuid(extratoSistemaId))) {
    return { ok: false, status: 404, erro: "Conciliação não encontrada." };
  }
  const par = extratoSistemaId ? `&extrato_sistema_id=${extratoSistemaId}` : "";
  const pagina = (numero: number) =>
    `/conciliacoes/${extratoBancoId}?limit=${POR_REQUISICAO}&offset=${numero * POR_REQUISICAO}${par}`;

  try {
    const lista = await todasAsPaginas<ListaConciliacaoAPI>(pagina);

    return {
      ok: true,
      dados: {
        conciliacao: adaptarConciliacao(lista, extratoSistemaId),
        truncada: lista.itens.length < lista.total,
        // Uma leitura inconsistente também é parcial, mas não tem offset seguro para continuar.
        ...(lista.itens.length === POR_REQUISICAO * MAXIMO_DE_PAGINAS && lista.total > lista.itens.length
          ? { totalLinhas: lista.total }
          : {}),
      },
    };
  } catch (erro) {
    return traduzir(erro);
  }
}

export type TrechoDaConciliacao = {
  anterior: string;
  linhas: LinhaComparacao[];
  aguardandoAprovacao?: number;
};

/** Só a pedido da pessoa na comparação. Releia uma linha da borda para detectar deslocamentos. */
export async function carregarMaisLinhas(
  banco: string,
  sistema: string | undefined,
  carregadas: number,
  total: number,
): Promise<Resultado<TrechoDaConciliacao>> {
  if (
    !pareceUuid(banco) || (sistema !== undefined && !pareceUuid(sistema)) ||
    !Number.isSafeInteger(carregadas) || carregadas < POR_REQUISICAO * MAXIMO_DE_PAGINAS ||
    !Number.isSafeInteger(total) || total <= carregadas
  ) {
    return { ok: false, status: 400, erro: "Página inválida." };
  }
  const par = sistema ? `&extrato_sistema_id=${sistema}` : "";
  const linhas: LinhaComparacao[] = [];
  let anterior = "";
  let aguardandoAprovacao: number | undefined;
  try {
    for (let pagina = 0; pagina < 5 && carregadas + linhas.length < total; pagina++) {
      const offset = carregadas + linhas.length - (pagina === 0 ? 1 : 0);
      const lista = await chamarBackend<ListaConciliacaoAPI>(
        `/conciliacoes/${banco}?limit=${POR_REQUISICAO}&offset=${offset}${par}`,
      );
      if (
        lista.extrato_id !== banco || lista.offset !== offset || lista.total !== total ||
        lista.itens.length !== Math.min(POR_REQUISICAO, total - offset)
      ) {
        return { ok: false, status: 409, erro: "A lista mudou. Recarregue a conciliação." };
      }
      if (pagina === 0) anterior = lista.itens[0].id;
      aguardandoAprovacao = lista.aguardando_aprovacao;
      for (const item of pagina === 0 ? lista.itens.slice(1) : lista.itens) linhas.push(adaptarLinha(item));
    }
    return { ok: true, dados: { anterior, linhas, aguardandoAprovacao } };
  } catch (erro) {
    return traduzir(erro);
  }
}

/** A rodada que a tela mostra, e quantas o extrato do banco tem. */
export type RodadaVista = {
  numero: number;
  total: number;
  extratoSistemaId: string;
  arquivoSistema: string;
  executadaEm: string;
  /** O início do período do extrato do banco, o mesmo em todas as rodadas: dá o mês dela. */
  periodoInicio: string | null;
};

export type ConciliacaoEmRodadas = {
  conciliacao: Conciliacao;
  truncada: boolean;
  totalLinhas?: number;
  /** Null quando o extrato não aparece nas execuções lidas: a tela abre como antes. */
  rodada: RodadaVista | null;
  /** Todas as rodadas do extrato do banco, da primeira à mais recente; vazia sem rodada. */
  rodadas: RodadaVista[];
  /** O que mudou desde a rodada anterior; só na mais recente, a partir da segunda. */
  mudancas: Mudancas | null;
  /**
   * O fechamento ativo do mês da conciliação (o do extrato do banco): com ele, o backend recusa
   * conciliar e decidir (409) até reabrir. Null com o mês aberto, sem período ou sem resposta.
   */
  fechamento: Fechamento | null;
  /** True só quando GET /fechamentos?competencia= falhou; uma lista vazia é mês aberto. */
  fechamentoIndisponivel: boolean;
};

// O teto do backend por página de /execucoes. Um extrato do banco com mais de 100 rodadas
// vira outra página, até o mesmo teto de páginas das linhas.
const RODADAS_POR_PAGINA = 100;

/** Todas as execuções de um extrato do banco, pelo filtro `?extrato_banco_id=` (backend #82). */
async function execucoesDoBanco(extratoBancoId: string, exigirHistoricoCompleto = false): Promise<Resultado<Execucao[]>> {
  const pagina = (numero: number) =>
    `/execucoes?extrato_banco_id=${extratoBancoId}&limit=${RODADAS_POR_PAGINA}&offset=${numero * RODADAS_POR_PAGINA}`;
  try {
    const { itens, total } = await todasAsPaginas<ListaExecucoesAPI>(pagina);
    if (exigirHistoricoCompleto && itens.length < total) {
      return { ok: false, status: 503, erro: "Não foi possível verificar todas as rodadas. Tente de novo em instantes." };
    }
    return { ok: true, dados: itens.map(adaptarExecucao) };
  } catch (erro) {
    return traduzir(erro);
  }
}

/**
 * Todas as execuções de um mês, pelo filtro `?competencia=` (backend #186): as do extrato do banco com
 * `periodo_inicio` nesse mês, todas as rodadas dele juntas. `completas` é false além do teto de páginas.
 */
async function execucoesDaCompetencia(mes: string): Promise<Resultado<{ execucoes: Execucao[]; completas: boolean }>> {
  const pagina = (numero: number) =>
    `/execucoes?competencia=${encodeURIComponent(mes)}&limit=${RODADAS_POR_PAGINA}&offset=${numero * RODADAS_POR_PAGINA}`;
  try {
    const { itens, total } = await todasAsPaginas<ListaExecucoesAPI>(pagina);
    return { ok: true, dados: { execucoes: itens.map(adaptarExecucao), completas: itens.length >= total } };
  } catch (erro) {
    return traduzir(erro);
  }
}

/**
 * A conciliação de um extrato do banco numa rodada: a pedida em `extratoSistemaId`,
 * ou a mais recente. Na mais recente, a partir da segunda, também o que mudou desde
 * a anterior (spec 2026-10-02-conciliacao-em-rodadas). Um extrato sem nenhuma execução
 * cai na carga de antes, sem rodada, em vez de dizer que a conciliação não existe.
 */
export async function carregarConciliacaoEmRodadas(
  extratoBancoId: string,
  extratoSistemaId?: string,
): Promise<Resultado<ConciliacaoEmRodadas>> {
  if (!pareceUuid(extratoBancoId) || (extratoSistemaId !== undefined && !pareceUuid(extratoSistemaId))) {
    return { ok: false, status: 404, erro: "Conciliação não encontrada." };
  }

  const execucoes = await execucoesDoBanco(extratoBancoId);
  // sem a lista, as linhas de todas as rodadas viriam somadas, e o mês fechado pareceria aberto
  if (!execucoes.ok) return execucoes;
  // `rodadasDoBanco` filtra de novo: um backend de antes da #82 ignora o filtro e manda todas
  const rodadas = rodadasDoBanco(execucoes.dados, extratoBancoId);
  const alvo = extratoSistemaId
    ? rodadas.find((rodada) => rodada.extratoSistemaId === extratoSistemaId)
    : rodadas.at(-1);

  if (!alvo) {
    const simples = await carregarConciliacao(extratoBancoId, extratoSistemaId);
    return simples.ok
      ? {
          ok: true,
          dados: {
            ...simples.dados,
            rodada: null,
            rodadas: [],
            mudancas: null,
            fechamento: null,
            fechamentoIndisponivel: false,
          },
        }
      : simples;
  }

  const [atual, estadoDoFechamento] = await Promise.all([
    carregarConciliacao(extratoBancoId, alvo.extratoSistemaId),
    fechamentoAtivo(alvo.execucao.periodoInicio),
  ]);
  if (!atual.ok) return atual;

  const vistas: RodadaVista[] = rodadas.map((item) => ({
    numero: item.numero,
    total: rodadas.length,
    extratoSistemaId: item.extratoSistemaId,
    arquivoSistema: item.arquivoSistema,
    executadaEm: item.execucao.executadaEm,
    periodoInicio: item.execucao.periodoInicio,
  }));
  const rodada = vistas[alvo.numero - 1];

  // a comparação é um extra: se a anterior não vier inteira, a tela abre sem ela
  let mudancas: Mudancas | null = null;
  if (alvo.numero === rodadas.length && alvo.numero > 1 && !atual.dados.truncada) {
    const anterior = await carregarConciliacao(extratoBancoId, rodadas[alvo.numero - 2].extratoSistemaId);
    if (anterior.ok && !anterior.dados.truncada) {
      mudancas = compararRodadas(anterior.dados.conciliacao.linhas, atual.dados.conciliacao.linhas);
    }
  }

  return {
    ok: true,
    dados: {
      ...atual.dados,
      conciliacao: { ...atual.dados.conciliacao, rodada: alvo.numero },
      rodada,
      rodadas: vistas,
      mudancas,
      fechamento: estadoDoFechamento.fechamento,
      fechamentoIndisponivel: estadoDoFechamento.indisponivel,
    },
  };
}

/**
 * O fechamento em vigor no mês que começa em `periodoInicio`: o mais recente da competência, se
 * ainda está fechado. Sem período não há competência. Sem resposta, `indisponivel` deixa a tela só
 * leitura, em vez de supor o mês aberto.
 */
async function fechamentoAtivo(
  periodoInicio: string | null,
): Promise<{ fechamento: Fechamento | null; indisponivel: boolean }> {
  try {
    return {
      fechamento: await lerFechamentoAtivo(periodoInicio),
      indisponivel: false,
    };
  } catch {
    return {
      fechamento: null,
      indisponivel: periodoInicio !== null && COMPETENCIA.test(periodoInicio.slice(0, 7)),
    };
  }
}

async function lerFechamentoAtivo(periodoInicio: string | null): Promise<Fechamento | null> {
  const mes = periodoInicio?.slice(0, 7);
  if (!mes || !COMPETENCIA.test(mes)) return null;
  const lista = await chamarBackend<{ itens: FechamentoAPI[] }>(`/fechamentos?competencia=${mes}`);
  const [maisRecente] = lista.itens;
  return maisRecente?.estado === "fechado" ? adaptarFechamento(maisRecente) : null;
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

// 50 por página (o backend aceita até 100). A visão geral e Conciliações abrem só com a primeira;
// o histórico pagina, e Conciliações carrega os meses anteriores a pedido (#730).
const EXECUCOES_POR_PAGINA = 50;

export type ListaExecucoes = {
  execucoes: Execucao[];
  total: number;
  /** Quantas vêm por página, para a tela saber quantas páginas há. */
  porPagina: number;
};

/** AAAA-MM com mês de 01 a 12, o formato que o backend aceita. Vai no caminho do DELETE. */
const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;

const COMPETENCIA_INVALIDA: Falha = {
  ok: false,
  status: 422,
  erro: "A competência deve estar no formato AAAA-MM, com mês de 01 a 12.",
};

function competenciaPedida(valor: unknown): string | undefined | null {
  if (valor === undefined || valor === null || valor === "") return undefined;
  if (typeof valor !== "string" || !COMPETENCIA.test(valor)) return null;
  return valor;
}

/** Mais recente primeiro, incluindo as rodadas que foram refeitas depois. */
export async function listarExecucoes(pagina = 0, competencia?: string): Promise<Resultado<ListaExecucoes>> {
  // Server Action é endpoint público: a página vira offset na URL do backend,
  // então só entra inteiro não negativo
  const offset = Number.isSafeInteger(pagina) && pagina > 0 ? pagina * EXECUCOES_POR_PAGINA : 0;
  const mes = competenciaPedida(competencia);
  if (mes === null) return COMPETENCIA_INVALIDA;
  const filtro = mes ? `&competencia=${encodeURIComponent(mes)}` : "";
  try {
    const lista = await chamarBackend<ListaExecucoesAPI>(
      `/execucoes?limit=${EXECUCOES_POR_PAGINA}&offset=${offset}${filtro}`,
    );
    return {
      ok: true,
      dados: {
        execucoes: lista.itens.map(adaptarExecucao),
        total: lista.total,
        porPagina: EXECUCOES_POR_PAGINA,
      },
    };
  } catch (erro) {
    return traduzir(erro);
  }
}

export type MesesDoHistorico = {
  meses: string[];
  incompleto: boolean;
};

/**
 * Os meses (AAAA-MM) que o Histórico pode escolher, do mais recente ao mais antigo. Lê as páginas de
 * `/execucoes` (até o teto). O filtro do backend exclui extratos sem período, mesmo que a tela
 * sem filtro os agrupe pelo mês da execução.
 */
export async function listarMesesDoHistorico(): Promise<Resultado<MesesDoHistorico>> {
  const porPagina = 100;
  const pagina = (numero: number) => `/execucoes?limit=${porPagina}&offset=${numero * porPagina}`;
  try {
    const { itens, total } = await todasAsPaginas<ListaExecucoesAPI>(pagina);
    const meses = [
      ...new Set(itens.flatMap(({ periodo_inicio }) => (periodo_inicio ? [periodo_inicio.slice(0, 7)] : []))),
    ].sort((a, b) => b.localeCompare(a));
    return { ok: true, dados: { meses, incompleto: itens.length < total } };
  } catch (erro) {
    return traduzir(erro);
  }
}

export type BuscaDoHistorico = {
  execucoes: Execucao[];
  incompleto: boolean;
};

const BUSCA_ATE = 100;

/**
 * Busca do Histórico pelo nome do arquivo. O backend não filtra por arquivo: a action lê as páginas
 * de `/execucoes` (e `?competencia=` quando há mês) e devolve as execuções das conciliações cujo
 * arquivo do banco ou do sistema contém o termo. O termo não vai ao endereço.
 */
export async function buscarNoHistorico(termo: unknown, competencia?: unknown): Promise<Resultado<BuscaDoHistorico>> {
  if (typeof termo !== "string") return { ok: false, status: 422, erro: "Não foi possível buscar no histórico." };
  const busca = termo.trim().slice(0, BUSCA_ATE);
  const mes = competenciaPedida(competencia);
  if (mes === null) return COMPETENCIA_INVALIDA;
  if (!busca) return { ok: true, dados: { execucoes: [], incompleto: false } };

  const porPagina = 100;
  const filtro = mes ? `&competencia=${encodeURIComponent(mes)}` : "";
  const pagina = (numero: number) => `/execucoes?limit=${porPagina}&offset=${numero * porPagina}${filtro}`;
  try {
    const { itens, total } = await todasAsPaginas<ListaExecucoesAPI>(pagina);
    const execucoes = itens.map(adaptarExecucao);
    return { ok: true, dados: { execucoes: execucoesDoArquivo(execucoes, busca), incompleto: itens.length < total } };
  } catch (erro) {
    return traduzir(erro);
  }
}

export type ListaDeConciliacoes = {
  /** Cada extrato do banco uma vez, na rodada que vale, na ordem da página. */
  conciliacoes: ConciliacaoNaLista[];
  /** Os fechamentos da empresa, para a lista dizer que meses estão fechados; null se não vieram. */
  fechamentos: Fechamento[] | null;
  /**
   * A primeira da fila que ainda pede decisão, contada pelas linhas dela: batem, pedem decisão,
   * justificadas e conferidas (null quando o backend não guarda decisões). Null sem nenhuma aberta.
   */
  emAndamento: {
    extratoBancoId: string;
    batem: number;
    pedemDecisao: number;
    justificadas: number;
    conferidas: number | null;
  } | null;
  corte: Corte | null;
};

/** Onde a leitura das execuções parou antes do fim (#730). Null, nas telas, quando vieram todas. */
export type Corte = {
  /** AAAA-MM do mês mais antigo que veio inteiro: os anteriores ainda não foram carregados. Null se nenhum mês é certo. */
  mesInteiro: string | null;
  /** Quando foi feita a execução mais antiga das que vieram (ISO). */
  lidoAte: string;
};

/**
 * As execuções dos meses que vieram inteiros. `/execucoes` vem da mais recente para a mais antiga, então quem corta
 * a lista é a data da execução, não o mês do extrato. Nenhum extrato é conciliado antes de o mês dele começar: só os
 * meses depois daquele em que a última execução lida foi feita vieram inteiros com certeza. Do próprio mês dela, e dos
 * anteriores, pode haver execução por ler, mesmo que nada do que veio diga isso.
 */
function mesesInteiros({ execucoes, total }: ExecucoesLidas): { inteiras: Execucao[]; corte: Corte | null } {
  const ultima = execucoes.at(-1);
  if (!ultima || execucoes.length >= total) return { inteiras: execucoes, corte: null };
  const mes = ({ periodoInicio, executadaEm }: Execucao) => competencia(periodoInicio, executadaEm);
  const parouEm = competencia(null, ultima.executadaEm);
  const inteiras = execucoes.filter((execucao) => mes(execucao) > parouEm);
  return { inteiras, corte: { mesInteiro: inteiras.map(mes).sort()[0] ?? null, lidoAte: ultima.executadaEm } };
}

/**
 * A tela Conciliações como lista de trabalho (spec 2026-10-02-conciliacao-em-rodadas): cada
 * extrato do banco na rodada que vale, com o mês do extrato, e as linhas da primeira da fila que
 * ainda pede decisão, que `/execucoes` não conta (ele não sabe das conferidas).
 *
 * Abre só com a primeira página de `/execucoes`; os meses anteriores vêm por `carregarConciliacoesAnteriores`.
 */
export async function carregarConciliacoes(): Promise<Resultado<ListaDeConciliacoes>> {
  const [lista, fechamentos] = await Promise.all([listarExecucoes(), listarFechamentos()]);
  if (!lista.ok) return lista;
  const { conciliacoes, corte } = conciliacoesDaLista(lista.dados);

  const [primeira] = ordemDeTrabalho(conciliacoes);
  if (!primeira || pedemDecisao(primeira) === 0) {
    return { ok: true, dados: { conciliacoes, fechamentos, emAndamento: null, corte } };
  }
  const aberta = await carregarConciliacao(primeira.extratoBancoId, primeira.extratoSistemaId);
  // sem as linhas, ou só com parte delas, o cartão conta pelo que `/execucoes` sabe
  const emAndamento = aberta.ok && !aberta.dados.truncada
    ? contarDecisoes(primeira, aberta.dados.conciliacao)
    : {
        extratoBancoId: primeira.extratoBancoId,
        batem: conciliados(primeira.execucao),
        pedemDecisao: pedemDecisao(primeira),
        justificadas: primeira.execucao.justificadas,
        conferidas: null,
      };
  return { ok: true, dados: { conciliacoes, fechamentos, emAndamento, corte } };
}

function conciliacoesDaLista(lidas: ExecucoesLidas): Pick<ListaDeConciliacoes, "conciliacoes" | "corte"> {
  const { inteiras, corte } = mesesInteiros(lidas);
  // sem nenhum mês certo, a fila com o que veio (e o aviso de que falta) serve mais que uma tela vazia
  const conciliacoes = porConciliacao(inteiras.length > 0 ? inteiras : lidas.execucoes)
    .filter(({ principal }) => principal.situacao === "vale")
    .map(({ extratoBancoId, arquivoBanco, competencia: mes, rodadas, principal: { execucao, rodada } }) => ({
      extratoBancoId,
      extratoSistemaId: execucao.extratoSistemaId,
      arquivoBanco,
      arquivoSistema: execucao.arquivoSistema,
      competencia: mes,
      rodada,
      rodadas,
      execucao,
    }));
  return { conciliacoes, corte };
}

/**
 * "Carregar meses anteriores" (#730): a mesma lista relida do começo, com até mil execuções por `alcance`. Reler, em
 * vez de somar a página seguinte, é o que não deixa um mês ou uma conciliação cortados entre páginas repetir.
 */
export async function carregarConciliacoesAnteriores(
  alcance: number,
): Promise<Resultado<Pick<ListaDeConciliacoes, "conciliacoes" | "corte">>> {
  const lidas = await todasAsExecucoes(alcancePedido(alcance));
  return lidas.ok ? { ok: true, dados: conciliacoesDaLista(lidas.dados) } : lidas;
}

/** Server Action é endpoint público: o alcance vira número de páginas, então só entra inteiro positivo. */
function alcancePedido(alcance: number): number {
  return Number.isSafeInteger(alcance) && alcance > 0 ? alcance : 1;
}

/** O que já foi decidido na conciliação aberta, contado pelas linhas dela. */
function contarDecisoes(
  conciliacao: ConciliacaoNaLista,
  aberta: Conciliacao,
): NonNullable<ListaDeConciliacoes["emAndamento"]> {
  const { linhas } = aberta;
  return {
    extratoBancoId: conciliacao.extratoBancoId,
    batem: linhas.filter((linha) => estaResolvida(linha.status)).length,
    pedemDecisao: linhas.filter(pedeDecisao).length,
    justificadas: linhas.filter((linha) => linha.decisao?.tipo === "justificada").length,
    // sem o campo `decisao` nas linhas, o backend não guarda conferência: não há o que contar
    conferidas: decisoesLigadas(aberta, true)
      ? linhas.filter((linha) => situacaoDaLinha(linha, conciliacao.rodada) === "conferida").length
      : null,
  };
}

/**
 * A tolerância de data da conciliação mais recente, em dias: é a configuração
 * que o motor usou por último. Null sem conciliação ou sem resposta. A janela de
 * configurações só a usa com o backend sem `GET /empresa/configuracoes`
 * (`carregarRegras` responde 404), para mostrar a regra como estava.
 */
export async function toleranciaDaUltimaConciliacao(): Promise<number | null> {
  try {
    const lista = await chamarBackend<ListaExecucoesAPI>("/execucoes?limit=1&offset=0");
    return lista.itens[0]?.tolerancia_dias ?? null;
  } catch {
    return null;
  }
}

/**
 * As regras do motor que a empresa ajusta (backend #85). Só a tolerância em dias: a de valor e a
 * semelhança mínima ficaram fora (ADR-006 e ADR-008), e o backend recusa mandá-las.
 */
export type RegrasDaEmpresa = {
  /** A tolerância que a próxima conciliação vai usar, em dias corridos. */
  toleranciaDias: number;
  /** O maior valor que o backend aceita; a tela não fixa o limite. */
  toleranciaDiasMaximo: number;
  /** Quem mudou por último e quando (ISO em UTC); null antes da primeira mudança. */
  atualizadoPor: string | null;
  atualizadoEm: string | null;
};

type ConfiguracoesAPI = {
  tolerancia_dias: number;
  tolerancia_dias_maximo: number;
  atualizado_por: string | null;
  atualizado_em: string | null;
};

function adaptarRegras(configuracoes: ConfiguracoesAPI): RegrasDaEmpresa {
  return {
    toleranciaDias: configuracoes.tolerancia_dias,
    toleranciaDiasMaximo: configuracoes.tolerancia_dias_maximo,
    atualizadoPor: configuracoes.atualizado_por,
    atualizadoEm: configuracoes.atualizado_em,
  };
}

/** `GET /empresa/configuracoes`. O 404 é o backend sem a rota: a janela mostra a regra como estava. */
export async function carregarRegras(): Promise<Resultado<RegrasDaEmpresa>> {
  try {
    return { ok: true, dados: adaptarRegras(await chamarBackend<ConfiguracoesAPI>("/empresa/configuracoes")) };
  } catch (erro) {
    return traduzir(erro);
  }
}

/**
 * `PUT /empresa/configuracoes`, só com a tolerância em dias. Vale a partir da próxima conciliação:
 * as que já rodaram ficam com a de quando rodaram (`tolerancia_dias` de cada execução). Acima do
 * máximo, o backend responde 422.
 */
export async function salvarToleranciaDias(dias: number): Promise<Resultado<RegrasDaEmpresa>> {
  // Server Action é endpoint público: só dia inteiro, não negativo, chega ao backend
  if (!Number.isSafeInteger(dias) || dias < 0) {
    return { ok: false, status: 422, erro: "A tolerância é um número inteiro de dias." };
  }
  const email = await emailDaSessao();
  if (!email) return traduzir(sessaoAusente());
  // a regra vale para todo visitante da demo, que divide a mesma empresa
  if (ehContaDeDemonstracao(email)) return { ok: false, status: 403, erro: RECUSA_DEMONSTRACAO };
  try {
    const configuracoes = await chamarBackend<ConfiguracoesAPI>("/empresa/configuracoes", {
      method: "PUT",
      corpo: { tolerancia_dias: dias },
    });
    return { ok: true, dados: adaptarRegras(configuracoes) };
  } catch (erro) {
    return traduzir(erro);
  }
}

export type ArquivoExtrato = Partial<Pick<ArquivoConciliado, "conciliadoEm" | "resultado" | "rodada">> & {
  id: string;
  nome: string;
  origem: "banco" | "sistema";
  situacao: SituacaoExtrato["status"];
  lancamentos: number | null;
  /** Quantas linhas o parser não conseguiu ler. O motivo de cada uma, o painel lê ao abrir (`situacaoDoExtrato`). */
  naoLidas: number;
  /**
   * O mês (AAAA-MM) do extrato, a regra do fechamento: o da conciliação em que entrou (o início
   * do extrato do banco) e, fora de conciliação, o início do próprio período. A galeria agrupa
   * o maço pelo do extrato do banco. Null enquanto ele não tem período (processando, ou sem lançamento válido).
   */
  competencia: string | null;
  enviadoEm: string;
  /** Já entrou em alguma conciliação. Onde ela abre (`resultado`) só se sabe quando aparece em `/execucoes`. */
  conciliado: boolean;
  /** O saldo que o arquivo informa (backend #118); ausente quando o backend não manda. */
  saldo?: SaldoDoExtrato | null;
  /** A primeira e a última data dos lançamentos (AAAA-MM-DD); null enquanto não há período. */
  periodo?: { inicio: string; fim: string } | null;
  /** A rodada em que o arquivo conta hoje, para o painel: só quando ela está em `/execucoes`. */
  ultimaRodada?: ResumoDaRodada;
  /** O original guardado no plano avançado (backend #139), que o admin e o gestor baixam. */
  arquivoOriginal?: boolean;
  /**
   * Os outros arquivos da mesma conciliação, pelos ids: o extrato do banco e os do sistema de todas as rodadas
   * dele. A galeria destaca o par de quem está escolhido. Vazio fora de conciliação ou sem `/execucoes`.
   */
  ligados?: string[];
  /**
   * Só do extrato do sistema conciliado com mais de um banco: a rodada dele com cada um, pelo id do extrato do
   * banco. Os campos do próprio arquivo são os da mais recente, que pode ser a de outro banco (#681).
   */
  porBanco?: Record<string, Pick<ArquivoConciliado, "conciliadoEm" | "resultado" | "rodada"> & { ultimaRodada: ResumoDaRodada }>;
};

/** O que a rodada de um arquivo deu, das contagens de `/execucoes`, sem abrir a conciliação. */
export type ResumoDaRodada = {
  /** O arquivo do outro lado da conciliação. */
  com: string;
  /** Percentual de 0 a 100 do que bateu (exato e na tolerância); null sem lançamento. */
  acerto: number | null;
  divergencias: number;
  /** Tom do selo do maço se ainda houver pendências, calculado antes de somar as categorias. */
  tomPendencias: ReturnType<typeof tomDasPendencias>;
  justificadas: number;
  /** Linhas com o valor do banco aceito e valendo (backend #217): saem das pendências, como as justificadas. */
  valoresAceitos?: number;
  toleranciaDias: number;
};

/**
 * A rodada que vale para o arquivo: a do extrato do banco é a vigente dele; a do sistema, a mais
 * recente em que ele entrou (a lista chega da mais nova para a mais antiga).
 */
function rodadaDoArquivo(execucoes: Execucao[], id: string, origem: "banco" | "sistema"): ResumoDaRodada | undefined {
  const execucao =
    origem === "banco"
      ? rodadasDoBanco(execucoes, id).at(-1)?.execucao
      : execucoes.find((cada) => cada.extratoSistemaId === id);
  return execucao && resumoDaRodada(execucao, origem);
}

function resumoDaRodada(execucao: Execucao, origem: "banco" | "sistema"): ResumoDaRodada {
  return {
    com: origem === "banco" ? execucao.arquivoSistema : execucao.arquivoBanco,
    acerto: taxaDeMatch(execucao),
    divergencias: Object.values(execucao.divergencias).reduce((soma, n) => soma + (n ?? 0), 0),
    tomPendencias: tomDasPendencias(execucao),
    justificadas: execucao.justificadas,
    valoresAceitos: execucao.valoresAceitos ?? 0,
    toleranciaDias: execucao.toleranciaDias,
  };
}

/** O `porBanco` de um extrato do sistema: a rodada dele com cada extrato do banco. */
function rodadasPorBanco(execucoes: Execucao[], sistemaId: string, bancos: Set<string>): ArquivoExtrato["porBanco"] {
  return Object.fromEntries(
    [...bancos].map((banco) => {
      const rodadas = rodadasDoBanco(execucoes, banco);
      const { numero, execucao } = rodadas.find((rodada) => rodada.extratoSistemaId === sistemaId)!;
      return [
        banco,
        {
          conciliadoEm: execucao.executadaEm,
          resultado: caminhoDaConciliacao(banco, sistemaId),
          rodada: { numero, total: rodadas.length },
          ultimaRodada: resumoDaRodada(execucao, "sistema"),
        },
      ];
    }),
  );
}

export type ListaDeExtratos = {
  arquivos: ArquivoExtrato[];
  /** Quantos o backend tem; mais que `arquivos` quando a lista passou do teto de páginas. */
  total: number;
  /**
   * `/execucoes` não respondeu, ou uma das duas listas passou do teto de páginas: o par de alguns arquivos pode faltar, e a tela não
   * pode dizer "Falta o banco" de um arquivo que só não teve o par lido (#457).
   */
  paresIncompletos?: true;
};

const EXTRATOS_POR_PAGINA = 100;

const paginaDeExtratos = (numero: number) =>
  `/extratos?limit=${EXTRATOS_POR_PAGINA}&offset=${numero * EXTRATOS_POR_PAGINA}`;

async function listarExtratosDoBackend(alcance = 1): Promise<ListaExtratosAPI> {
  return todasAsPaginas<ListaExtratosAPI>(paginaDeExtratos, alcance * MAXIMO_DE_PAGINAS);
}

/**
 * Os arquivos enviados, para a tela de extratos, de `GET /extratos` (backend #70): todos, do envio
 * mais recente ao mais antigo, inclusive os que ainda não entraram em conciliação.
 *
 * Onde o arquivo abre, em que rodada entrou e com quem forma a conciliação (`ligados`, os maços da tela) a
 * lista não diz: vem de todas as páginas de `/execucoes` (o extrato do banco abre pelo próprio id, esteja ou
 * não nelas). O motivo de cada linha não lida fica fora daqui: seria uma leitura por arquivo a cada abertura
 * da tela, e o painel mostra um de cada vez.
 */
export async function listarExtratos(): Promise<Resultado<ListaDeExtratos>> {
  let lista: ListaExtratosAPI;
  let execucoes: Resultado<ExecucoesLidas>;
  try {
    [lista, execucoes] = await Promise.all([listarExtratosDoBackend(), todasAsExecucoes()]);
  } catch (erro) {
    return traduzir(erro);
  }

  // sem as execuções a lista ainda serve: o extrato do sistema fica sem saber onde abre, e a tela avisa que os
  // pares podem faltar (paresIncompletos), em vez de mostrar meio maço como se faltasse um lado
  const doBackend = execucoes.ok ? execucoes.dados.execucoes : [];
  const paresIncompletos = !execucoes.ok || doBackend.length < execucoes.dados.total || lista.itens.length < lista.total;
  const conciliacoes = new Map(extratosDasExecucoes(doBackend).map((arquivo) => [arquivo.id, arquivo]));
  // o mês de um extrato do sistema conciliado é o da conciliação, que é o do extrato do banco (o
  // período do sistema pode começar antes, numa linha que o banco não tem); vale a mais recente
  const inicioDaConciliacao = new Map<string, string | null>();
  for (const execucao of doBackend) {
    if (!inicioDaConciliacao.has(execucao.extratoSistemaId)) {
      inicioDaConciliacao.set(execucao.extratoSistemaId, execucao.periodoInicio);
    }
  }
  // cada conciliação junta o extrato do banco e os do sistema de todas as rodadas dele
  const conciliacaoDe = new Map<string, Set<string>>();
  const bancosDe = new Map<string, Set<string>>();
  for (const execucao of doBackend) {
    const grupo = conciliacaoDe.get(execucao.extratoBancoId) ?? new Set([execucao.extratoBancoId]);
    grupo.add(execucao.extratoSistemaId);
    conciliacaoDe.set(execucao.extratoBancoId, grupo);
    conciliacaoDe.set(execucao.extratoSistemaId, grupo);
    bancosDe.set(execucao.extratoSistemaId, (bancosDe.get(execucao.extratoSistemaId) ?? new Set()).add(execucao.extratoBancoId));
  }

  return {
    ok: true,
    dados: {
      total: lista.total,
      ...(paresIncompletos && { paresIncompletos: true as const }),
      arquivos: lista.itens.map((item) => {
        const saldo = adaptarSaldo(item);
        const ultimaRodada = item.conciliado ? rodadaDoArquivo(doBackend, item.extrato_id, item.origem) : undefined;
        const bancos = bancosDe.get(item.extrato_id);
        const ligados = [...(conciliacaoDe.get(item.extrato_id) ?? [])].filter((id) => id !== item.extrato_id);
        return {
          ...(saldo !== undefined && { saldo }),
          ...(ultimaRodada && { ultimaRodada }),
          ...(ligados.length > 0 && { ligados }),
          ...(bancos && bancos.size > 1 && { porBanco: rodadasPorBanco(doBackend, item.extrato_id, bancos) }),
          ...ondeAbre(item, conciliacoes.get(item.extrato_id)),
          periodo: item.periodo_inicio && item.periodo_fim ? { inicio: item.periodo_inicio, fim: item.periodo_fim } : null,
          id: item.extrato_id,
          nome: item.nome_arquivo,
          origem: item.origem,
          situacao: item.status,
          lancamentos: item.quantidade_lancamentos,
          naoLidas: item.linhas_nao_lidas,
          competencia: (inicioDaConciliacao.get(item.extrato_id) ?? item.periodo_inicio)?.slice(0, 7) ?? null,
          enviadoEm: item.enviado_em,
          conciliado: item.conciliado,
          arquivoOriginal: item.arquivo_original === true,
        };
      }),
    },
  };
}

/** Onde um extrato conciliado abre: pelas execuções, e o do banco, sem elas, pelo próprio id. */
function ondeAbre(
  item: ItemExtratoAPI,
  conciliacao: ArquivoConciliado | undefined,
): Partial<Pick<ArquivoConciliado, "conciliadoEm" | "resultado" | "rodada">> {
  if (conciliacao) {
    const { conciliadoEm, resultado, rodada } = conciliacao;
    return rodada ? { conciliadoEm, resultado, rodada } : { conciliadoEm, resultado };
  }
  return item.conciliado && item.origem === "banco" ? { resultado: caminhoDaConciliacao(item.extrato_id) } : {};
}

export type VisaoGeral = {
  /** Mais recente primeiro, incluindo as rodadas refeitas depois. */
  execucoes: Execucao[];
  total: number;
  /** A execução mais recente e as linhas dela; null sem execução nenhuma. */
  recente: { execucao: Execucao; conciliacao: Conciliacao } | null;
  /** Os arquivos do mês com linhas que o parser não conseguiu ler. */
  arquivosComLinhasNaoLidas: { nome: string; linhas: number }[];
  /** De algum arquivo do mês não deu para saber se há linhas não lidas (nem pela lista, nem em /extratos/{id}). */
  leituraIncompleta?: true;
  /** listarFechamentos não conseguiu carregar o estado dos meses. */
  fechamentosIndisponiveis?: true;
  /**
   * O mês em foco (revisão de 15/10): o aberto mais recente, ou o mais recente se todos estão
   * fechados, com as linhas de todas as conciliações dele. O número do topo, "Pede sua atenção" e
   * o atalho de Fechamentos olham o mês inteiro, não só a última conciliação. `conciliacoes` é null
   * quando as linhas do mês não vieram inteiras (um par não carregou, passou do teto de páginas de
   * `carregarConciliacao`, ou o mês não veio inteiro de `/execucoes?competencia=`): a home não
   * soma um mês pela metade.
   */
  mes?: { competencia: string; fechado: boolean; conciliacoes: Conciliacao[] | null };
  /** Os outros meses abertos (AAAA-MM), do mais recente ao mais antigo. Ausente quando não há, ou sem a lista de fechamentos. */
  outrosMesesAbertos?: string[];
};

type MesEmFoco = {
  execucoes: Execucao[];
  total: number;
  fechamentosIndisponiveis: boolean;
  outrosMesesAbertos?: string[];
  /** Null sem conciliação nenhuma. `doMes`: a rodada que vale de cada par, da mais recente à mais antiga. */
  mes: {
    competencia: string;
    fechado: boolean;
    inteiro: boolean;
    doMes: Execucao[];
    leituras: ReturnType<typeof iniciarLeituras>;
  } | null;
};

/**
 * A barra e a Visão geral dividem as leituras e a fila dentro do mesmo render. O cache do React
 * termina no pedido. Uma Server Action posterior começa de novo, inclusive depois de uma decisão.
 * Se a página de execuções vier cortada, lê o mês inteiro pelo filtro por competência (backend #186).
 */
const mesEmFoco = cache(async (): Promise<Resultado<MesEmFoco>> => {
  const [lista, fechamentos] = await Promise.all([listarExecucoes(), listarFechamentos()]);
  if (!lista.ok) return lista;
  const { execucoes, total } = lista.dados;
  const fechamentosIndisponiveis = fechamentos === null;

  // a rodada que vale de cada extrato do banco: a v1 reconciliada depois da v2 é a execução mais
  // nova, mas não a rodada de agora
  const vigentes = execucoesVigentes(execucoes);
  if (vigentes.length === 0) return { ok: true, dados: { execucoes, total, fechamentosIndisponiveis, mes: null } };

  // o mês em foco: o aberto mais recente (é onde está o trabalho); todos fechados, o mais recente
  const mesDe = (execucao: Execucao) => competencia(execucao.periodoInicio, execucao.executadaEm);
  const fechados = new Set<string>();
  const vistos = new Set<string>();
  for (const fechamento of fechamentos ?? []) {
    if (vistos.has(fechamento.competencia)) continue;
    vistos.add(fechamento.competencia);
    if (fechamento.estado === "fechado") fechados.add(fechamento.competencia);
  }
  const meses = [...new Set(vigentes.map(mesDe))].sort((a, b) => b.localeCompare(a));
  const foco = meses.find((mes) => !fechados.has(mes)) ?? meses[0];
  // shortcut: só os meses da última página de execuções (50); ler as outras se um mês esquecido mais antigo fizer falta
  const outrosAbertos = fechamentosIndisponiveis ? [] : meses.filter((mes) => mes !== foco && !fechados.has(mes));
  const doMesNaPagina = vigentes.filter((execucao) => mesDe(execucao) === foco);
  // Com a página cortada, o mês pode seguir na próxima e a rodada que vale pode ter ficado fora dela:
  // o mês vem inteiro do filtro por competência, com todas as rodadas de cada extrato do banco.
  // Se ele falha ou não vem inteiro (teto de páginas), a home segue com a página, sem somar o mês.
  let doMes = doMesNaPagina;
  let mesInteiro = true;
  if (total > execucoes.length) {
    const doMesTodo = await execucoesDaCompetencia(foco);
    // o filtro deixa fora o extrato do banco sem `periodo_inicio`; filtrar pelo período e pelo mês de
    // novo também cobre um backend de antes da #186, que ignora o parâmetro e manda todos os meses
    const doFiltro = doMesTodo.ok
      ? execucoesVigentes(doMesTodo.dados.execucoes.filter((execucao) => execucao.periodoInicio !== null && mesDe(execucao) === foco))
      : [];
    // As sem período, que `competencia()` ainda põe no mês em que rodaram, o filtro não traz: vêm só
    // da página. Se a página tem alguma e a mais antiga dela ainda rodou no mês, outras podem seguir na
    // próxima, e o mês não é inteiro (a regra de antes da #186, só para quem tem execução sem período).
    // ponytail: a sem período que só aparece depois da página fica de fora. Alinhar `competencia()` à
    // regra do backend muda Histórico e Fechamentos, e é decisão à parte
    const semPeriodo = doMesNaPagina.filter((execucao) => execucao.periodoInicio === null);
    const ultima = execucoes[execucoes.length - 1];
    // na página crua: uma rodada antiga sem período, que não vale mais, também diz que a empresa as tem
    const temSemPeriodo = execucoes.some((execucao) => execucao.periodoInicio === null && mesDe(execucao) === foco);
    const semPeriodoPodeSeguir = temSemPeriodo && competencia(null, ultima.executadaEm) >= foco;
    // um filtro vazio com execuções datadas do mês na página não é o mês inteiro
    mesInteiro =
      doMesTodo.ok &&
      doMesTodo.dados.completas &&
      !semPeriodoPodeSeguir &&
      (doFiltro.length > 0 || semPeriodo.length === doMesNaPagina.length);
    if (mesInteiro) doMes = [...doFiltro, ...semPeriodo].sort((a, b) => b.executadaEm.localeCompare(a.executadaEm));
  }
  return {
    ok: true,
    dados: {
      execucoes,
      total,
      fechamentosIndisponiveis,
      ...(outrosAbertos.length > 0 && { outrosMesesAbertos: outrosAbertos }),
      mes: { competencia: foco, fechado: fechados.has(foco), inteiro: mesInteiro, doMes, leituras: iniciarLeituras(doMes) },
    },
  };
});

/**
 * Leituras ao mesmo tempo por carga. O backend atende todos os clientes com 20 conexões ao banco: um mês de
 * 100 pares pedia 300 de uma vez, e o que não acha vaga em 10 s volta com erro.
 */
const LEITURAS_AO_MESMO_TEMPO = 8;

function iniciarLeituras(doMes: Execucao[]) {
  const fila = criarFila(LEITURAS_AO_MESMO_TEMPO);
  const lerPar = (execucao: Execucao) => carregarConciliacao(execucao.extratoBancoId, execucao.extratoSistemaId);
  return {
    recente: fila.executar(() => lerPar(doMes[0])),
    naoLidas: linhasNaoLidas(doMes, fila),
    // Somente a Visão geral pede as linhas das outras conciliações.
    outras: () => fila.mapear(doMes.slice(1), lerPar),
  };
}

/**
 * Os arquivos destes pares com linhas que o parser não leu: uma linha não lida em qualquer um segura o
 * fechamento. A contagem vem da lista (`linhas_nao_lidas`, o mesmo número de `erros` em `/extratos/{id}`), uma
 * chamada para cem arquivos; só o que ela não trouxer é lido um a um.
 */
async function linhasNaoLidas(
  doMes: Execucao[],
  fila: ReturnType<typeof criarFila>,
): Promise<{ arquivos: VisaoGeral["arquivosComLinhasNaoLidas"]; incompleta: boolean }> {
  const nomes = new Map<string, string>();
  for (const execucao of doMes) {
    // o mesmo arquivo em dois pares fica com o nome do par mais recente, o primeiro da lista
    if (!nomes.has(execucao.extratoBancoId)) nomes.set(execucao.extratoBancoId, execucao.arquivoBanco);
    if (!nomes.has(execucao.extratoSistemaId)) nomes.set(execucao.extratoSistemaId, execucao.arquivoSistema);
  }

  const contagens = new Map<string, number>();
  const lerPagina = async (numero: number): Promise<number> => {
    try {
      const { itens, total } = await chamarBackend<ListaExtratosAPI>(paginaDeExtratos(numero));
      for (const item of itens) {
        if (Number.isInteger(item.linhas_nao_lidas) && item.linhas_nao_lidas >= 0) {
          contagens.set(item.extrato_id, item.linhas_nao_lidas);
        }
      }
      return total;
    } catch {
      return 0; // sem a lista, cada arquivo é lido pelo id, abaixo
    }
  };
  const faltam = () => [...nomes.keys()].filter((id) => contagens.get(id) === undefined);
  const total = await fila.executar(() => lerPagina(0));
  // as outras páginas, só se forem menos chamadas do que ler um a um os arquivos que faltam
  const restantes = Math.ceil(total / EXTRATOS_POR_PAGINA) - 1;
  if (restantes > 0 && restantes < faltam().length) {
    await fila.mapear(Array.from({ length: restantes }, (_, i) => i + 1), lerPagina);
  }

  let incompleta = false;
  await fila.mapear(faltam(), async (id) => {
    const situacao = await situacaoDoExtrato(id);
    if (situacao.ok) contagens.set(id, situacao.dados.erros.length);
    else incompleta = true;
  });
  return {
    arquivos: [...nomes].flatMap(([id, nome]) => {
      const linhas = contagens.get(id) ?? 0;
      return linhas > 0 ? [{ nome, linhas }] : [];
    }),
    incompleta,
  };
}

/**
 * O que a visão geral precisa: a lista de execuções (tendência e atividade), as linhas de todos os pares do
 * mês em foco (o estado do mês e o que está em aberto) e os arquivos dele com linhas não lidas.
 */
export async function carregarVisaoGeral(): Promise<Resultado<VisaoGeral>> {
  const base = await mesEmFoco();
  if (!base.ok) return base;
  const { execucoes, total, fechamentosIndisponiveis, outrosMesesAbertos, mes } = base.dados;
  if (!mes) {
    return {
      ok: true,
      dados: {
        execucoes,
        total,
        recente: null,
        arquivosComLinhasNaoLidas: [],
        ...(fechamentosIndisponiveis && { fechamentosIndisponiveis: true }),
      },
    };
  }

  const [conciliacao, naoLidas, outras] = await Promise.all([
    mes.leituras.recente,
    mes.leituras.naoLidas,
    mes.leituras.outras(),
  ]);
  if (!conciliacao.ok) return conciliacao;
  const conciliacoes = [conciliacao, ...outras];

  // os números do mês saem das linhas: com um par cortado no teto de páginas, a home mostraria um
  // mês pela metade como inteiro (100% conciliado com divergência na linha 10.001)
  const inteiras = conciliacoes.flatMap((resultado) =>
    resultado.ok && !resultado.dados.truncada ? [resultado.dados.conciliacao] : [],
  );

  return {
    ok: true,
    dados: {
      execucoes,
      total,
      recente: { execucao: mes.doMes[0], conciliacao: conciliacao.dados.conciliacao },
      arquivosComLinhasNaoLidas: naoLidas.arquivos,
      // aviso a mais, não o dado principal: se não carregar, a home abre sem ele
      ...(naoLidas.incompleta && { leituraIncompleta: true }),
      ...(fechamentosIndisponiveis && { fechamentosIndisponiveis: true }),
      mes: {
        competencia: mes.competencia,
        fechado: mes.fechado,
        conciliacoes: mes.inteiro && inteiras.length === conciliacoes.length ? inteiras : null,
      },
      ...(outrosMesesAbertos && { outrosMesesAbertos }),
    },
  };
}

export type ConciliacaoRecente = Pick<VisaoGeral, "recente" | "arquivosComLinhasNaoLidas"> & {
  mes?: { competencia: string; fechado: boolean };
  /** Ausente com um par só. Zero indica que há outras conciliações e nenhuma pede revisão. */
  pendenciasEmOutras?: number;
  aguardandoAprovacao?: number;
  limitacao?: string;
};

/** O pedaço da visão geral que os avisos e o assistente usam: as linhas só do par mais recente do mês em foco. */
async function conciliacaoRecente(): Promise<Resultado<ConciliacaoRecente>> {
  const base = await mesEmFoco();
  if (!base.ok) return base;
  const { mes } = base.dados;
  if (!mes) return { ok: true, dados: { recente: null, arquivosComLinhasNaoLidas: [] } };

  const [execucao, ...outras] = mes.doMes;
  const [conciliacao, naoLidas] = await Promise.all([mes.leituras.recente, mes.leituras.naoLidas]);
  if (!conciliacao.ok) return conciliacao;
  // As outras execuções já trazem a contagem da tela Conciliações. Não há valores ou categorias
  // por pendência sem buscar as linhas, e a falta de dados não equivale a um mês sem pendências.
  const limitacao =
    (base.dados.fechamentosIndisponiveis && "Não foi possível confirmar quais meses estão fechados.") ||
    (!mes.inteiro && "Não foi possível consultar todas as conciliações do mês.") ||
    (conciliacao.dados.truncada && "A conciliação mais recente foi carregada apenas em parte.") ||
    (paraRevisar(execucao) > 0 && !conciliacao.dados.conciliacao.linhas.some(pedeDecisao) &&
      "As contagens de pendências da conciliação mais recente não coincidem. Atualize a página.") ||
    (naoLidas.incompleta && "Não foi possível verificar as linhas não lidas de todos os extratos.") ||
    undefined;
  return {
    ok: true,
    dados: {
      recente: { execucao, conciliacao: conciliacao.dados.conciliacao },
      arquivosComLinhasNaoLidas: naoLidas.arquivos,
      mes: { competencia: mes.competencia, fechado: mes.fechado },
      limitacao,
      pendenciasEmOutras: outras.length ? outras.reduce((soma, par) => soma + paraRevisar(par), 0) : undefined,
      aguardandoAprovacao: mes.doMes.reduce((soma, par) => soma + (par.aguardandoAprovacao ?? 0), 0),
    },
  };
}

/** Os avisos da barra de cima, já prontos: as linhas da conciliação ficam no servidor. */
export async function carregarAvisos(): Promise<Resultado<Aviso[]>> {
  const recente = await conciliacaoRecente();
  return recente.ok ? { ok: true, dados: avisosDoMes(recente.dados) } : recente;
}

/** O que o "Fale com o Ledgr" sabe do mês, já resumido; null sem conciliação. */
export async function carregarContextoDoAssistente(): Promise<Resultado<Contexto | null>> {
  const recente = await conciliacaoRecente();
  return recente.ok ? { ok: true, dados: montarContexto(recente.dados) } : recente;
}

export type ParDoFechamento = {
  /** O mês do par vem do período do extrato do banco, em `execucao.periodoInicio`. */
  execucao: Execucao;
  /** Os arquivos do par com linhas que o parser não conseguiu ler. */
  naoLidas: { nome: string; linhas: number }[];
  /** O saldo do extrato do banco (backend #118); ausente sem o item na lista ou sem os campos da #118. */
  saldo?: SaldoDoExtrato | null;
};

export type DadosDoFechamento = {
  pares: ParDoFechamento[];
  corte: Corte | null;
  naoLidasIndisponivel?: boolean;
  /**
   * Os fechamentos da empresa (`GET /fechamentos`), do mais recente para o mais antigo, os
   * reabertos inclusive. Null quando a rota não respondeu: a mesa mostra os meses sem fechar nada.
   */
  fechamentos: Fechamento[] | null;
};

/** As execuções lidas, da mais recente para a mais antiga, e quantas o backend tem. */
type ExecucoesLidas = { execucoes: Execucao[]; total: number };

/** As execuções desde a mais recente, até mil por `alcance`. */
async function todasAsExecucoes(alcance = 1): Promise<Resultado<ExecucoesLidas>> {
  const porPagina = 100;
  const pagina = (numero: number) => `/execucoes?limit=${porPagina}&offset=${numero * porPagina}`;
  try {
    const { itens, total } = await todasAsPaginas<ListaExecucoesAPI>(pagina, alcance * MAXIMO_DE_PAGINAS);
    return { ok: true, dados: { execucoes: itens.map(adaptarExecucao), total } };
  } catch (erro) {
    return traduzir(erro);
  }
}

/**
 * Cada par de extratos conciliado, com as linhas não lidas dos dois arquivos: é o
 * que a mesa de fechamento agrupa por mês (o do período do extrato do banco, que
 * vem na execução). Só as rodadas atuais: a refeita depois substitui a anterior.
 * E os fechamentos, que dizem quais meses já estão fechados.
 *
 * A lista de extratos traz a contagem de linhas não lidas e o saldo em lote.
 */
export async function carregarFechamentos(): Promise<Resultado<DadosDoFechamento>> {
  const [pares, fechamentos] = await Promise.all([paresDosFechamentos(1), listarFechamentos()]);
  if (!pares.ok) return pares;
  const { naoLidasIndisponivel, ...dados } = pares.dados;
  return { ok: true, dados: { ...dados, fechamentos, ...(naoLidasIndisponivel && { naoLidasIndisponivel }) } };
}

/** "Carregar meses anteriores" (#730): os pares relidos do começo, como em `carregarConciliacoesAnteriores`. */
export async function carregarFechamentosAnteriores(alcance: number): Promise<Resultado<Omit<DadosDoFechamento, "fechamentos">>> {
  return paresDosFechamentos(alcancePedido(alcance));
}

async function paresDosFechamentos(alcance: number): Promise<Resultado<Omit<DadosDoFechamento, "fechamentos">>> {
  const [lista, extratos] = await Promise.all([
    todasAsExecucoes(alcance),
    // cada par tem dois arquivos; na abertura a lista continua com o teto de sempre
    listarExtratosDoBackend(alcance > 1 ? alcance * 2 : 1).catch(() => null),
  ]);
  if (!lista.ok) return lista;

  const porId = new Map(extratos?.itens.map((item) => [item.extrato_id, item]));
  // um mês pela metade poderia parecer pronto para fechar: aqui ele nunca aparece, nem quando é o único
  const { inteiras, corte } = mesesInteiros(lista.dados);
  // a versão nova do extrato do sistema substitui a antiga: um par por extrato do banco
  const vigentes = execucoesVigentes(inteiras);
  const naoLidasIndisponivel = extratos === null || (
    extratos.itens.length < extratos.total &&
    vigentes.some(({ extratoBancoId, extratoSistemaId }) => !porId.has(extratoBancoId) || !porId.has(extratoSistemaId))
  );
  const pares = vigentes.map((execucao) => {
    const banco = porId.get(execucao.extratoBancoId);
    const sistema = porId.get(execucao.extratoSistemaId);
    const naoLidas = [banco, sistema].flatMap((arquivo) =>
      arquivo && arquivo.linhas_nao_lidas > 0
        ? [{ nome: arquivo.nome_arquivo, linhas: arquivo.linhas_nao_lidas }]
        : [],
    );
    const saldo = banco ? adaptarSaldo(banco) : undefined;
    return { execucao, naoLidas, ...(saldo !== undefined && { saldo }) };
  });
  return { ok: true, dados: { pares, corte, naoLidasIndisponivel } };
}

/**
 * Os meses (AAAA-MM) fechados agora: o registro mais recente de cada mês em `/fechamentos` (a lista vem do mais
 * recente) é o estado dele. Null quando a lista não carregou: quem usa não supõe o mês aberto (#457).
 */
export async function listarMesesFechados(): Promise<string[] | null> {
  const fechamentos = await listarFechamentos();
  if (!fechamentos) return null;
  const vigente = new Map<string, Fechamento>();
  for (const fechamento of fechamentos) if (!vigente.has(fechamento.competencia)) vigente.set(fechamento.competencia, fechamento);
  return [...vigente.values()].filter((f) => f.estado === "fechado").map((f) => f.competencia);
}

async function listarFechamentos(): Promise<Fechamento[] | null> {
  try {
    const lista = await chamarBackend<{ itens: FechamentoAPI[] }>("/fechamentos");
    return lista.itens.map(adaptarFechamento);
  } catch {
    return null;
  }
}

/**
 * Fecha o mês (`POST /fechamentos`). Com pendências e sem ressalva, o backend responde 409 com o
 * que falta, em texto para a tela; com a ressalva, fecha mesmo assim. O mês fechado trava conciliar
 * e decidir nele até reabrir.
 */
export async function fecharMes(competencia: string, ressalva?: string): Promise<Resultado<Fechamento>> {
  if (!COMPETENCIA.test(competencia)) return COMPETENCIA_INVALIDA;
  const recusa = await recusaSeNaoPodeFechar(SO_O_GESTOR_FECHA);
  if (recusa) return recusa;
  const texto = ressalva?.trim();
  try {
    const fechamento = await chamarBackend<FechamentoAPI>("/fechamentos", {
      method: "POST",
      corpo: texto ? { competencia, ressalva: texto } : { competencia },
    });
    return { ok: true, dados: adaptarFechamento(fechamento) };
  } catch (erro) {
    // o 409 traz o que falta em texto, inclusive o valor do banco aceito aguardando aprovação (backend #217).
    // Um texto nosso aqui casaria com o /aguardando aprovação/ da mesa e tiraria a ressalva de todo 409 sem texto.
    return traduzirDoFechamento(erro, SO_O_GESTOR_FECHA);
  }
}

/** Reabre o mês (`DELETE /fechamentos/{competencia}`). Nada se apaga: o fechamento fica como reaberto. */
export async function reabrirMes(competencia: string): Promise<Resultado<Fechamento>> {
  if (!COMPETENCIA.test(competencia)) return COMPETENCIA_INVALIDA;
  const recusa = await recusaSeNaoPodeFechar(SO_O_GESTOR_FECHA);
  if (recusa) return recusa;
  try {
    const fechamento = await chamarBackend<FechamentoAPI>(`/fechamentos/${competencia}`, { method: "DELETE" });
    return { ok: true, dados: adaptarFechamento(fechamento) };
  } catch (erro) {
    return traduzirDoFechamento(erro, SO_O_GESTOR_FECHA);
  }
}

/** Por que o texto é o fixo do motor, e não o da IA; null quando veio da IA. */
export type Indisponibilidade = "desabilitado" | "erro_provedor" | "limite_diario";

/** Uma linha dos fatos da divergência, já formatada em pt-BR pelo backend (backend #196): a tela só mostra. */
export type DetalheDaDivergencia = { rotulo: string; valor: string };

export type Explicacao = {
  /** Texto puro, sem markdown. Vem de descrição de extrato de terceiro: nunca vira HTML. */
  texto: string;
  /** Só com `true` a tela rotula como gerada por IA. */
  geradaPorIa: boolean;
  indisponibilidade: Indisponibilidade | null;
  /** Ausente ou vazio num backend anterior ao #196. */
  detalhes?: DetalheDaDivergencia[];
};

type ExplicacaoAPI = {
  conciliacao_id: string;
  status: string;
  explicacao: string;
  gerada_por_ia: boolean;
  em_cache: boolean;
  indisponibilidade: Indisponibilidade | null;
  detalhes?: DetalheDaDivergencia[];
};

/** A lista é aberta: rótulos novos podem aparecer, e uma linha malformada não derruba a tela. */
function lerDetalhes(brutos: unknown): DetalheDaDivergencia[] {
  if (!Array.isArray(brutos)) return [];
  return brutos.filter(
    (d): d is DetalheDaDivergencia => typeof d?.rotulo === "string" && typeof d?.valor === "string",
  );
}

export type DetalhesDaDivergencia = { texto: string; detalhes: DetalheDaDivergencia[] };

/**
 * Os fatos de uma divergência (`GET /explicacoes/{id}/detalhes`, backend #196): valores, datas, diferença e
 * tolerância, calculados pelo backend. Só leitura: não chama a IA, não conta no limite diário e não grava, por
 * isso pode rodar ao abrir a linha. Um backend anterior ao #196 responde 404 e a tela segue sem eles.
 */
export async function carregarDetalhesDaDivergencia(conciliacaoId: string): Promise<Resultado<DetalhesDaDivergencia>> {
  if (!pareceUuid(conciliacaoId)) return { ok: false, status: 404, erro: "Linha não encontrada." };
  try {
    const resposta = await chamarBackend<{ texto?: string; detalhes?: unknown }>(`/explicacoes/${conciliacaoId}/detalhes`);
    return { ok: true, dados: { texto: typeof resposta.texto === "string" ? resposta.texto : "", detalhes: lerDetalhes(resposta.detalhes) } };
  } catch (erro) {
    return traduzir(erro);
  }
}

// O backend espera até 20 s pelo provedor de IA antes de cair no texto fixo;
// numa chamada real de teste levou 6,6 s. 30 s dá folga sem prender a tela.
const PRAZO_DA_EXPLICACAO_MS = 30_000;

// Limite por minuto da explicação (backend #319): 30 por usuário, e o cache também conta.
// O texto do 429 do upload ("Muitos envios seguidos") não serve aqui.
function limiteDaExplicacao(segundos: number | undefined): string {
  if (segundos === undefined) return "Muitas explicações em pouco tempo. Espere um minuto e tente de novo.";
  if (segundos < 60) return `Muitas explicações em pouco tempo. Tente de novo em ${segundos} ${segundos === 1 ? "segundo" : "segundos"}.`;
  const minutos = Math.ceil(segundos / 60);
  return `Muitas explicações em pouco tempo. Tente de novo em ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
}

/**
 * Por que uma linha é divergência, em linguagem natural (`POST /explicacoes`).
 * Só as cinco categorias de divergência são elegíveis; a tela nem oferece o
 * botão nas linhas casadas. É POST porque pode disparar uma geração paga, por
 * isso só roda no clique — nunca ao abrir a tela.
 *
 * Falha do provedor e limite diário não são erro: chegam como 200 com o texto
 * fixo do motor e o motivo em `indisponibilidade`.
 */
export async function explicarDivergencia(conciliacaoId: string): Promise<Resultado<Explicacao>> {
  // cada explicação custa: id que nem tem formato de linha não chega ao backend
  if (!pareceUuid(conciliacaoId)) return { ok: false, status: 404, erro: "Linha não encontrada." };
  // a demonstração é de qualquer visitante: um curioso esgotaria o limite diário de IA dos clientes (D5).
  // Ela recebe o texto fixo do motor, que não chama a IA, como o backend responde com a IA desligada
  if (ehContaDeDemonstracao(await emailDaSessao())) {
    const fatos = await carregarDetalhesDaDivergencia(conciliacaoId);
    return fatos.ok ? { ok: true, dados: { ...fatos.dados, geradaPorIa: false, indisponibilidade: "desabilitado" } } : fatos;
  }
  try {
    const resposta = await chamarBackend<ExplicacaoAPI>("/explicacoes", {
      method: "POST",
      corpo: { conciliacao_id: conciliacaoId },
      signal: AbortSignal.timeout(PRAZO_DA_EXPLICACAO_MS),
    });
    return {
      ok: true,
      dados: {
        texto: resposta.explicacao,
        geradaPorIa: resposta.gerada_por_ia,
        indisponibilidade: resposta.indisponibilidade,
        detalhes: lerDetalhes(resposta.detalhes),
      },
    };
  } catch (erro) {
    // O id da linha muda quando o par é conciliado de novo (as linhas são
    // reescritas), e o id que a tela tem passa a responder 404.
    if (erro instanceof ErroBackend && erro.status === 404) {
      return { ok: false, status: 404, erro: LINHA_MUDOU };
    }
    if (erro instanceof ErroBackend && erro.status === 429) return { ok: false, status: 429, erro: limiteDaExplicacao(erro.segundosParaTentar) };
    if (erro instanceof DOMException && erro.name === "TimeoutError") {
      return {
        ok: false,
        status: 504,
        erro: "A explicação demorou mais que o normal. Tente de novo em instantes.",
      };
    }
    return traduzir(erro);
  }
}

/**
 * Aprovar e rejeitar uma justificativa (backend #132), e desfazer a aprovação (#164): do admin e do
 * gestor, como fechar o mês.
 */
const TIPOS_DA_APROVACAO: readonly TipoEvento[] = ["justificativa_aprovada", "justificativa_rejeitada", "aprovacao_desfeita"];
// o `satisfies` com o Record obriga a lista a acompanhar o tipo: um TipoEvento novo não compila sem entrar aqui
const TIPOS_DE_EVENTO = Object.keys({
  conferida: 1,
  conferencia_desfeita: 1,
  justificada: 1,
  justificativa_desfeita: 1,
  justificativa_aprovada: 1,
  justificativa_rejeitada: 1,
  aprovacao_desfeita: 1,
  valor_do_banco_aceito: 1,
  valor_do_banco_desfeito: 1,
} satisfies Record<TipoEvento, 1>);

const TIPOS_DO_VALOR_ACEITO: readonly TipoEvento[] = ["valor_do_banco_aceito", "valor_do_banco_desfeito"];

/** O texto que o `lib/backend` monta quando o FastAPI não manda `detail` em texto (o 422 de validação, por exemplo). */
const DETALHE_GENERICO = /^O servidor respondeu \d+\.$/;

/**
 * Os erros de aceitar e desfazer o valor do banco (backend #217) com texto nosso quando o backend não explica:
 * o 422 de validação do FastAPI chega como lista e vira "O servidor respondeu 422.".
 */
function traduzirDoValorAceito(erro: unknown): Falha {
  const falha = traduzir(erro);
  if (!(erro instanceof ErroBackend) || ehContaInativa(erro) || !DETALHE_GENERICO.test(erro.detalhe)) return falha;
  const texto: Record<number, string> = {
    403: "Seu papel não permite mudar esta decisão.",
    409: "Este mês está fechado. Reabra o mês para mudar as decisões.",
    422: "Só dá para aceitar o valor do banco em “Valor diverge” ainda não conciliado, juntando uma linha do banco e uma do sistema no mesmo sentido.",
  };
  return texto[erro.status] ? { ...falha, erro: texto[erro.status] } : falha;
}

/**
 * Conferir, justificar ou desfazer numa linha (spec 2026-10-02-conciliacao-em-rodadas), e aprovar,
 * rejeitar ou desfazer a aprovação de uma justificativa (`texto` é o motivo da rejeição, opcional). A rota é a proposta ao
 * backend; a tela só chega aqui quando os itens trazem o campo `decisao`, sinal de que ela existe.
 * Devolve a decisão em vigor, ou null depois de desfazer ou rejeitar: a linha volta a divergente.
 *
 * Aceitar o valor do banco (backend #217) vai com a ponta do banco em `chave` e, com o par à vista, a do sistema em
 * `outraChave`: o backend grava as duas juntas, no mesmo lote. Desfazer é uma chamada por ponta.
 */
export async function registrarDecisao(
  extratoBancoId: string,
  chave: string,
  tipo: TipoEvento,
  texto?: string,
  outraChave?: string,
): Promise<Resultado<Decisao | null>> {
  if (!pareceUuid(extratoBancoId)) return { ok: false, status: 404, erro: "Conciliação não encontrada." };
  // Server Action é endpoint público: um `tipo` em lista daria falso no includes abaixo e pularia a
  // recusa do analista (S1-04)
  const formatoValido =
    typeof chave === "string" &&
    typeof tipo === "string" &&
    TIPOS_DE_EVENTO.includes(tipo) &&
    (texto === undefined || typeof texto === "string") &&
    // a outra ponta só existe ao aceitar, e no formato da chave
    (outraChave === undefined ||
      (tipo === "valor_do_banco_aceito" &&
        typeof outraChave === "string" &&
        outraChave.length >= 1 &&
        outraChave.length <= 64 &&
        outraChave !== chave));
  if (!formatoValido) return { ok: false, status: 422, erro: "Ação inválida." };
  const valorAceito = TIPOS_DO_VALOR_ACEITO.includes(tipo);
  const textoEnviado = valorAceito ? texto?.trim() || undefined : texto;
  if (textoEnviado && textoEnviado.length > TAMANHO_MAXIMO_DO_MOTIVO) {
    const nome = valorAceito ? "A observação" : tipo === "justificativa_rejeitada" ? "O motivo" : "A justificativa";
    return { ok: false, status: 422, erro: `${nome} pode ter até 1.000 caracteres.` };
  }
  // conferir e justificar são de todos os papéis (decisão de 21/10); aprovar e rejeitar, do admin e do gestor
  const aprovacao = TIPOS_DA_APROVACAO.includes(tipo);
  if (aprovacao) {
    const recusa = await recusaSeNaoPodeFechar(SO_O_GESTOR_APROVA);
    if (recusa) return recusa;
  }
  try {
    const decisao = await chamarBackend<DecisaoAPI | null>(`/conciliacoes/${extratoBancoId}/decisoes`, {
      method: "POST",
      corpo: valorAceito
        ? { chave, tipo, texto: textoEnviado, ...(outraChave !== undefined && { outra_chave: outraChave }) }
        : { chave, tipo, texto: textoEnviado },
    });
    return { ok: true, dados: decisao ? adaptarDecisao(decisao) : null };
  } catch (erro) {
    // a chave some quando outra rodada entra no meio: a linha da tela não existe mais
    if (erro instanceof ErroBackend && erro.status === 404) {
      return { ok: false, status: 404, erro: LINHA_MUDOU };
    }
    if (valorAceito) return traduzirDoValorAceito(erro);
    // o analista já parou acima: o 403 de desfazer a aprovação é o de quem não aprovou
    if (tipo === "aprovacao_desfeita") return traduzirDoFechamento(erro, SO_QUEM_APROVOU);
    return aprovacao ? traduzirDoFechamento(erro, SO_O_GESTOR_APROVA) : traduzir(erro);
  }
}

/**
 * Aprova de uma vez as justificativas que esperam aprovação num mês (`POST /justificativas/lote`,
 * backend #132): é o que a mesa de fechamento faz antes de fechar. Devolve quantas foram aprovadas e
 * quantas o backend ignorou por já não estarem pendentes.
 */
export async function aprovarPendentes(competenciaDoMes: string): Promise<Resultado<DecididasEmLote>> {
  if (!COMPETENCIA.test(competenciaDoMes)) return COMPETENCIA_INVALIDA;
  return decidirEmLote({ acao: "aprovar", competencia: competenciaDoMes });
}

/** Rejeita de uma vez as justificativas que esperam aprovação num mês; o motivo é opcional, como na linha. */
export async function rejeitarPendentes(competenciaDoMes: string, motivo?: string): Promise<Resultado<DecididasEmLote>> {
  if (!COMPETENCIA.test(competenciaDoMes)) return COMPETENCIA_INVALIDA;
  const texto = lerMotivo(motivo);
  if (texto === false) return MOTIVO_INVALIDO;
  return decidirEmLote({ acao: "rejeitar", competencia: competenciaDoMes, motivo: texto });
}

/**
 * Aprova ou rejeita as linhas marcadas na comparação (`itens` do lote). As que já não esperam
 * aprovação o backend ignora e conta em `ignoradas`, sem erro.
 */
export async function decidirLinhas(
  extratoBancoId: string,
  chaves: string[],
  acao: "aprovar" | "rejeitar",
  motivo?: string,
): Promise<Resultado<DecididasEmLote>> {
  if (!pareceUuid(extratoBancoId)) return { ok: false, status: 404, erro: "Conciliação não encontrada." };
  // Server Action é endpoint público: o mesmo formato que o backend aceita, até 500 itens
  const chavesValidas =
    Array.isArray(chaves) &&
    chaves.length >= 1 &&
    chaves.length <= MAXIMO_ITENS_DO_LOTE &&
    chaves.every((chave) => typeof chave === "string" && chave.length >= 1 && chave.length <= 64);
  if (!chavesValidas) return { ok: false, status: 422, erro: "Marque de 1 a 500 linhas." };
  if (acao !== "aprovar" && acao !== "rejeitar") return { ok: false, status: 422, erro: "Ação inválida." };
  const texto = acao === "rejeitar" ? lerMotivo(motivo) : undefined;
  if (texto === false) return MOTIVO_INVALIDO;
  return decidirEmLote({
    acao,
    motivo: texto,
    itens: chaves.map((chave) => ({ extrato_banco_id: extratoBancoId, chave })),
  });
}

type DecididasEmLote = { processadas: number; ignoradas: number };

const MAXIMO_ITENS_DO_LOTE = 500;
/** O tamanho máximo da justificativa no backend, que vale também para o motivo da rejeição. */
const TAMANHO_MAXIMO_DO_MOTIVO = 1000;
const MOTIVO_INVALIDO: Falha = { ok: false, status: 422, erro: "O motivo pode ter até 1.000 caracteres." };

/** O motivo aparado, undefined quando vazio, ou false quando não é texto ou passa do tamanho. */
function lerMotivo(motivo: unknown): string | undefined | false {
  if (motivo === undefined || motivo === null) return undefined;
  if (typeof motivo !== "string") return false;
  const texto = motivo.trim();
  if (texto.length > TAMANHO_MAXIMO_DO_MOTIVO) return false;
  return texto || undefined;
}

/** `POST /justificativas/lote` (backend #132): do admin e do gestor, pela empresa ativa. */
async function decidirEmLote(corpo: Record<string, unknown>): Promise<Resultado<DecididasEmLote>> {
  const recusa = await recusaSeNaoPodeFechar(SO_O_GESTOR_APROVA);
  if (recusa) return recusa;
  try {
    const resposta = await chamarBackend<DecididasEmLote>("/justificativas/lote", { method: "POST", corpo });
    return { ok: true, dados: { processadas: resposta.processadas, ignoradas: resposta.ignoradas } };
  } catch (erro) {
    return traduzirDoFechamento(erro, SO_O_GESTOR_APROVA);
  }
}

/** O backend antes do #237 responde o 404 genérico do FastAPI ("Not Found") à rota do lote. */
// não exportada: um arquivo "use server" só exporta funções async (o teste repete o texto)
const LOTE_INDISPONIVEL = "Justificar várias linhas de uma vez ainda não está disponível.";

export type JustificadasEmLote = {
  processadas: number;
  ignoradas: number;
  porMotivo: { naoEncontrada: number; naoDiverge: number; repetida: number; aprovada: number };
  loteId: string | null;
};

type JustificadasEmLoteAPI = {
  processadas: number;
  ignoradas: number;
  ignoradas_por_motivo?: { nao_encontrada?: number; nao_diverge?: number; repetida?: number; aprovada?: number };
  lote_id: string | null;
};

/**
 * Justifica de uma vez as linhas marcadas na comparação, com um texto só (`POST
 * /conciliacoes/{id}/decisoes/lote`, backend #237). Todos os papéis justificam (decisão de 21/10). As
 * linhas que não servem o backend conta em `ignoradas`, por motivo, e responde 200 mesmo sem nenhuma válida.
 */
export async function justificarLinhas(
  extratoBancoId: string,
  chaves: string[],
  texto: string,
): Promise<Resultado<JustificadasEmLote> | (Falha & { indisponivel: true })> {
  if (!pareceUuid(extratoBancoId)) return { ok: false, status: 404, erro: "Conciliação não encontrada." };
  // Server Action é endpoint público: o mesmo formato que o backend aceita
  const chavesValidas =
    Array.isArray(chaves) &&
    chaves.length >= 1 &&
    chaves.length <= MAXIMO_ITENS_DO_LOTE &&
    chaves.every((chave) => typeof chave === "string" && chave.length >= 1 && chave.length <= 64);
  if (!chavesValidas) return { ok: false, status: 422, erro: "Marque de 1 a 500 linhas." };
  const motivo = typeof texto === "string" ? texto.trim() : "";
  if (!motivo) return { ok: false, status: 422, erro: "Escreva o motivo da justificativa." };
  if (motivo.length > TAMANHO_MAXIMO_DO_MOTIVO) {
    return { ok: false, status: 422, erro: "A justificativa pode ter até 1.000 caracteres." };
  }
  try {
    const resposta = await chamarBackend<JustificadasEmLoteAPI>(`/conciliacoes/${extratoBancoId}/decisoes/lote`, {
      method: "POST",
      corpo: { tipo: "justificada", texto: motivo, chaves },
    });
    const motivos = resposta.ignoradas_por_motivo ?? {};
    return {
      ok: true,
      dados: {
        processadas: resposta.processadas,
        ignoradas: resposta.ignoradas,
        porMotivo: {
          naoEncontrada: motivos.nao_encontrada ?? 0,
          naoDiverge: motivos.nao_diverge ?? 0,
          repetida: motivos.repetida ?? 0,
          aprovada: motivos.aprovada ?? 0,
        },
        loteId: resposta.lote_id ?? null,
      },
    };
  } catch (erro) {
    if (erro instanceof ErroBackend && erro.status === 404) {
      return erro.detalhe === "Not Found"
        ? { ok: false, status: 404, erro: LOTE_INDISPONIVEL, indisponivel: true }
        : { ok: false, status: 404, erro: LINHA_MUDOU };
    }
    return traduzir(erro);
  }
}

/**
 * Aprova todas as justificativas de um lote que ainda esperam aprovação, mesmo as de outras páginas
 * (`POST /justificativas/lote` com `lote_id` e `extrato_banco_id`, backend #237).
 */
export async function aprovarLote(extratoBancoId: string, loteId: string): Promise<Resultado<DecididasEmLote>> {
  if (!pareceUuid(extratoBancoId) || !pareceUuid(loteId)) return { ok: false, status: 404, erro: "Conciliação não encontrada." };
  return decidirEmLote({ acao: "aprovar", lote_id: loteId, extrato_banco_id: extratoBancoId });
}

/**
 * Rejeita todas as justificativas de um lote que ainda esperam aprovação, mesmo as de outras páginas
 * (`POST /justificativas/lote` com `acao: "rejeitar"`, `lote_id`, `extrato_banco_id` e `motivo` opcional,
 * backend #237).
 */
export async function rejeitarLote(
  extratoBancoId: string,
  loteId: string,
  motivo?: string,
): Promise<Resultado<DecididasEmLote>> {
  if (!pareceUuid(extratoBancoId) || !pareceUuid(loteId)) return { ok: false, status: 404, erro: "Conciliação não encontrada." };
  const texto = lerMotivo(motivo);
  if (texto === false) return MOTIVO_INVALIDO;
  return decidirEmLote({ acao: "rejeitar", lote_id: loteId, extrato_banco_id: extratoBancoId, motivo: texto });
}

export type DadosDoRelatorio =
  /** O mês não está fechado agora: nunca foi, ou foi reaberto. */
  | { fechamento: null }
  | {
      fechamento: Fechamento;
      resumo: ResumoDoFechamento;
      /** De `GET /me`; vazios quando ele falhou, para o relatório não mostrar o nome de outra. */
      empresa: { razaoSocial: string; cnpj: string };
      /** A conciliação de cada par do resumo, na mesma ordem; null no par que não carregou. */
      conciliacoes: ConciliacaoDoPar[];
    };

/**
 * O que o relatório do fechamento (#117) precisa: o fechamento em vigor da competência, com o
 * resumo congelado, a empresa e as linhas de cada par do resumo (justificativas e pendências).
 * Sem rota nova no backend. Só o fechamento é obrigatório: sem a empresa ou sem um par, o
 * relatório sai com o que tem e diz o que faltou.
 */
export async function carregarRelatorioDoFechamento(competencia: string): Promise<Resultado<DadosDoRelatorio>> {
  // vem da URL e vai para a query do backend
  if (!COMPETENCIA.test(competencia)) return { ok: false, status: 404, erro: "Competência não encontrada." };

  let maisRecente: FechamentoAPI | undefined;
  try {
    const lista = await chamarBackend<{ itens: FechamentoAPI[] }>(`/fechamentos?competencia=${competencia}`);
    // do mais recente para o mais antigo: o primeiro da competência é o que vale
    maisRecente = lista.itens.find((item) => item.competencia === competencia);
  } catch (erro) {
    return traduzir(erro);
  }
  if (maisRecente?.estado !== "fechado" || !maisRecente.resumo) return { ok: true, dados: { fechamento: null } };

  const resumo = adaptarResumoDoFechamento(maisRecente.resumo);
  const [empresa, conciliacoes] = await Promise.all([
    // `/me` é da conta e ignora o X-Ledgr-Empresa: a raiz é o escritório, a cliente está em `empresas`
    Promise.all([
      chamarBackend<{ razao_social?: string; cnpj?: string; empresas?: { id?: string; razao_social?: string; cnpj?: string }[] }>("/me"),
      empresaDaRequisicao(),
    ]).then(
      ([eu, ativa]) => {
        // sem a lista, ou com ela vazia (backend anterior ao #133), a conta tem uma empresa só, e é a da
        // raiz: a mesma regra do layout de e/[empresa]
        const empresa = eu.empresas?.length ? eu.empresas.find((item) => item.id === ativa) : eu;
        return { razaoSocial: empresa?.razao_social?.trim() ?? "", cnpj: empresa?.cnpj ?? "" };
      },
      () => ({ razaoSocial: "", cnpj: "" }),
    ),
    Promise.all(
      resumo.pares.map(async (par) => {
        const lida = await carregarConciliacao(par.extratoBancoId, par.extratoSistemaId);
        return lida.ok ? lida.dados : null;
      }),
    ),
  ]);

  return { ok: true, dados: { fechamento: adaptarFechamento(maisRecente), resumo, empresa, conciliacoes } };
}

/**
 * O que o roteiro de primeiros passos da Visão geral precisa saber (spec 2026-10-15-primeiro-uso,
 * parte 4). Null quando alguma leitura falhou: sem certeza, a Visão geral fica sem roteiro em vez
 * de marcar um passo errado.
 */
export async function carregarRoteiro(): Promise<DadosDoRoteiro | null> {
  try {
    const [configuracoes, extratos, lista, fechamentos] = await Promise.all([
      chamarBackend<ConfiguracoesAPI>("/empresa/configuracoes"),
      chamarBackend<ListaExtratosAPI>("/extratos?limit=100&offset=0"),
      listarExecucoes(),
      listarFechamentos(),
    ]);
    if (!lista.ok || fechamentos === null) return null;
    // a rodada que vale de cada extrato do banco, como na lista de Conciliações
    const pendencias = porConciliacao(lista.dados.execucoes)
      .filter(({ principal }) => principal.situacao === "vale")
      .map(({ extratoBancoId, principal }) => ({ extratoBancoId, pedem: paraRevisar(principal.execucao) }));
    const maisPendente = [...pendencias].sort((a, b) => b.pedem - a.pedem)[0];
    return {
      // null antes da primeira mudança (backend #85)
      toleranciaRevisada: configuracoes.atualizado_em !== null,
      regras: adaptarRegras(configuracoes),
      temExtratoDoBanco: extratos.itens.some((item) => item.origem === "banco"),
      conciliou: lista.dados.execucoes.length > 0,
      resolveuAlguma: pendencias.some(({ pedem }) => pedem === 0),
      fechouAlgum: fechamentos.some((fechamento) => fechamento.estado === "fechado"),
      conciliacaoComPendencia:
        maisPendente && maisPendente.pedem > 0 ? caminhoDaConciliacao(maisPendente.extratoBancoId) : null,
    };
  } catch {
    return null;
  }
}
