"use server";

import {
  type Fechamento,
  type FechamentoAPI,
  adaptarFechamento,
  pareceUuid,
  type DecisaoAPI,
  adaptarDecisao,
} from "@/lib/adaptadores";
import {
  ErroBackend,
  ehContaInativa,
  emailDaSessao,
  sessaoAusente,
  chamarBackend,
  SEM_EXPLICACAO,
} from "@/lib/backend";
import { ehContaDeDemonstracao, RECUSA_DEMONSTRACAO } from "@/lib/demo";
import type { TipoEvento, Decisao } from "@/lib/mock-data";
import { contaDaSessao } from "../../../../(auth)/acoes";
import { SO_O_GESTOR_FECHA, SO_O_GESTOR_APROVA, SO_QUEM_APROVOU } from "@/lib/gestor";
import { recusaPorPapel, podeFecharMes } from "@/lib/papel";
import {
  type Falha,
  traduzir,
  type Resultado,
  type RegrasDaEmpresa,
  type ConfiguracoesAPI,
  adaptarRegras,
  COMPETENCIA,
  COMPETENCIA_INVALIDA,
  LINHA_MUDOU,
} from "./acoes-comum";

/** Conferir, justificar, aprovar e desfazer, uma linha ou em lote; fechar e reabrir o mês; a tolerância da empresa. */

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

/**
 * Os erros de aceitar e desfazer o valor do banco (backend #217) com texto nosso quando o backend não explica:
 * o 422 de validação do FastAPI chega como lista e vira o `SEM_EXPLICACAO`.
 */
function traduzirDoValorAceito(erro: unknown): Falha {
  const falha = traduzir(erro);
  if (!(erro instanceof ErroBackend) || ehContaInativa(erro) || erro.detalhe !== SEM_EXPLICACAO) return falha;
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
