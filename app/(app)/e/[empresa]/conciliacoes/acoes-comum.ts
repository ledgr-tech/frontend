import {
  type ListaConciliacaoAPI,
  type ListaExecucoesAPI,
  type ListaExtratosAPI,
  type Execucao,
  adaptarExecucao,
  type Fechamento,
  type FechamentoAPI,
  adaptarFechamento,
} from "@/lib/adaptadores";
import { ErroBackend, chamarBackend } from "@/lib/backend";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";

/**
 * O que as Server Actions da conciliação têm em comum: o formato da resposta, a tradução dos erros do backend e as
 * leituras que mais de uma usa. Sem "use server": nele, toda função exportada vira um endereço público.
 */

export type Falha = { ok: false; erro: string; status: number };

export type Resultado<T> = { ok: true; dados: T } | Falha;

/** O 429, com o tempo do `Retry-After` quando ele vem. */
function limite(motivo: string, segundos: number | undefined): string {
  if (segundos === undefined) return `${motivo}. Espere um minuto e tente de novo.`;
  if (segundos < 60) return `${motivo}. Tente de novo em ${segundos} ${segundos === 1 ? "segundo" : "segundos"}.`;
  const minutos = Math.ceil(segundos / 60);
  return `${motivo}. Tente de novo em ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`;
}

/** Só o 401 e o 429 precisam de texto nosso; o resto o FastAPI já explica bem. `noLimite` é o começo do texto do 429. */
export function traduzir(erro: unknown, noLimite = "Muitas tentativas seguidas"): Falha {
  if (erro instanceof ErroBackend) {
    if (erro.status === 401) {
      return { ok: false, status: 401, erro: "Sua sessão expirou. Entre de novo para continuar." };
    }
    if (erro.status === 429) return { ok: false, status: 429, erro: limite(noLimite, erro.segundosParaTentar) };
    return { ok: false, status: erro.status, erro: erro.detalhe };
  }
  // o prazo do lib/backend estourou: o servidor aceitou a conexão e não respondeu a tempo
  if (erro instanceof DOMException && erro.name === "TimeoutError") {
    return { ok: false, status: 504, erro: "O servidor demorou para responder. Tente de novo em instantes." };
  }
  // fetch que nem chegou a sair (backend fora do ar, DNS, CORS de rede)
  return { ok: false, status: 0, erro: SEM_SERVIDOR };
}

/** O 404 de uma linha que a tela ainda mostra: o par foi conciliado de novo depois que ela abriu. */
export const LINHA_MUDOU = "Esta linha mudou: a conciliação foi refeita depois que a tela abriu.";

// Teto por leitura automática. Só a tela de comparação e o detalhe permitem
// pedir outro bloco, sem multiplicar chamadas do painel ou de relatórios.
export const MAXIMO_DE_PAGINAS = 10;

type ListaPaginada = ListaConciliacaoAPI | ListaExecucoesAPI | ListaExtratosAPI;

// Um envio entre páginas desloca os offsets. Nunca some a mesma linha duas vezes nem
// misture o cabeçalho (saldos, aprovações) da primeira leitura com as linhas da segunda.
export async function todasAsPaginas<T extends ListaPaginada>(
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

// O teto do backend por página de /execucoes. Um extrato do banco com mais de 100 rodadas
// vira outra página, até o mesmo teto de páginas das linhas.
export const RODADAS_POR_PAGINA = 100;

/** Todas as execuções de um extrato do banco, pelo filtro `?extrato_banco_id=` (backend #82). */
export async function execucoesDoBanco(extratoBancoId: string, exigirHistoricoCompleto = false): Promise<Resultado<Execucao[]>> {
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

export async function lerFechamentoAtivo(periodoInicio: string | null): Promise<Fechamento | null> {
  const mes = periodoInicio?.slice(0, 7);
  if (!mes || !COMPETENCIA.test(mes)) return null;
  const lista = await chamarBackend<{ itens: FechamentoAPI[] }>(`/fechamentos?competencia=${mes}`);
  const [maisRecente] = lista.itens;
  return maisRecente?.estado === "fechado" ? adaptarFechamento(maisRecente) : null;
}

/** AAAA-MM com mês de 01 a 12, o formato que o backend aceita. Vai no caminho do DELETE. */
export const COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;

export const COMPETENCIA_INVALIDA: Falha = {
  ok: false,
  status: 422,
  erro: "A competência deve estar no formato AAAA-MM, com mês de 01 a 12.",
};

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

export type ConfiguracoesAPI = {
  tolerancia_dias: number;
  tolerancia_dias_maximo: number;
  atualizado_por: string | null;
  atualizado_em: string | null;
};

export function adaptarRegras(configuracoes: ConfiguracoesAPI): RegrasDaEmpresa {
  return {
    toleranciaDias: configuracoes.tolerancia_dias,
    toleranciaDiasMaximo: configuracoes.tolerancia_dias_maximo,
    atualizadoPor: configuracoes.atualizado_por,
    atualizadoEm: configuracoes.atualizado_em,
  };
}
