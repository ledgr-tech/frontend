import { caminhoDaConciliacao } from "./caminhos";
import { ehPapel, lerPapel, type Papel } from "./papel";
import { aguardaAprovacao } from "./aprovacao";
import { rodadasDoBanco } from "./rodadas";
import { formatarMoeda } from "./mock-data";
import type {
  CampoLancamento,
  Conciliacao,
  Decisao,
  EventoDecisao,
  LinhaComparacao,
  StatusLinha,
} from "./mock-data";

/**
 * Traduz o que `GET /conciliacoes/{extrato_id}` devolve para a forma que as
 * telas já usam. É adaptador, não modelo novo: a tabela, a ordenação, os filtros
 * e o detalhe continuam trabalhando em cima de `LinhaComparacao`.
 *
 * Função pura, sem `fetch` e sem `window` — é o pedaço que dá pra testar com o
 * JSON de exemplo do backend na mão.
 */

export type LancamentoAPI = {
  id: string;
  /** AAAA-MM-DD */
  data: string;
  /** Decimal em string, de propósito: dinheiro não viaja como float. */
  valor: string;
  descricao: string;
  tipo: string;
};

export type ItemConciliacaoAPI = {
  id: string;
  /** A chave estável da linha, se o backend mandar; senão o adaptador monta a sua. */
  chave?: string;
  extrato_sistema_id: string;
  status: StatusLinha;
  regra_aplicada: string | null;
  score_confianca: string | null;
  lancamento_banco: LancamentoAPI | null;
  lancamento_sistema: LancamentoAPI | null;
  /**
   * ponytail: o porquê de cada linha, que o backend vai gerar junto com a conciliação
   * (backend#28). Ainda sem contrato: os nomes são os do `POST /explicacoes`
   * (`explicarDivergencia` em conciliacoes/acoes.ts). Se o backend chamar diferente, a
   * troca é aqui e em `adaptarLinha`. Texto puro: vem de descrição de extrato de
   * terceiro e nunca vira HTML.
   */
  explicacao?: string | null;
  gerada_por_ia?: boolean;
  /**
   * ponytail: decisões por linha, propostas ao backend na spec 2026-10-02 (mesmos
   * nomes de lá). A chave ausente quer dizer que o backend ainda não as guarda.
   */
  decisao?: DecisaoAPI | null;
  eventos?: EventoDecisao[];
  /** O grupo do `match_agrupado` (backend #131); null nas outras linhas, ausente antes dele. */
  grupo_id?: string | null;
  grupo?: GrupoAPI | null;
};

/** O resumo do grupo inteiro (backend #131); `valor_unico` é o do lançamento único, com sinal. */
export type GrupoAPI = {
  quantidade_banco: number;
  quantidade_sistema: number;
  valor_unico: string;
  maior_desvio_dias: number;
};

/**
 * A decisão como o backend manda: igual a `Decisao`, menos os campos da aprovação (backend #132 e #174),
 * que vêm em snake_case. `situacao` é `pendente` ou `aprovada`; a rejeitada não existe aqui.
 */
export type DecisaoAPI = Omit<Decisao, "aprovadaPor" | "aprovadaEm" | "podeDesfazerAprovacao" | "loteId" | "loteTamanho" | "valorAceito"> & {
  aprovada_por?: string | null;
  lote_id?: string | null;
  lote_tamanho?: number | null;
  aprovada_em?: string | null;
  pode_desfazer_aprovacao?: boolean;
  /** Backend #217, só no valor do banco aceito: decimal (em texto) do banco da linha; null na ponta só do sistema. */
  valor_aceito?: string | number | null;
};

export function adaptarDecisao(api: DecisaoAPI): Decisao {
  const { aprovada_por, aprovada_em, pode_desfazer_aprovacao, lote_id, lote_tamanho, valor_aceito, ...decisao } = api;
  const valorAceito = valor_aceito === null || valor_aceito === undefined ? valor_aceito : Number(valor_aceito);
  return {
    ...decisao,
    ...(aprovada_por ? { aprovadaPor: aprovada_por } : {}),
    ...(aprovada_em ? { aprovadaEm: aprovada_em } : {}),
    ...(typeof pode_desfazer_aprovacao === "boolean" ? { podeDesfazerAprovacao: pode_desfazer_aprovacao } : {}),
    ...(lote_id ? { loteId: lote_id } : {}),
    ...(typeof lote_tamanho === "number" ? { loteTamanho: lote_tamanho } : {}),
    ...(valorAceito === null || (typeof valorAceito === "number" && Number.isFinite(valorAceito)) ? { valorAceito } : {}),
  };
}

/**
 * O saldo do extrato (backend #118), em `GET /extratos`, `GET /extratos/{id}` e na raiz de
 * `GET /conciliacoes/{id}` (o do extrato do banco). Opcionais porque o backend de antes da #118 não
 * os manda: sem a chave, a tela não fala de saldo nenhum.
 */
export type CamposDeSaldoAPI = {
  /** Decimal em string; null sem saldo ou com linhas não lidas (a soma sairia incompleta). */
  saldo_inicial?: string | null;
  /** Decimal em string: o saldo que o arquivo informa. */
  saldo_final?: string | null;
  /** AAAA-MM-DD, a data desse saldo. */
  saldo_data?: string | null;
};

/** O saldo que o arquivo do banco informa. */
export type SaldoDoExtrato = {
  /** Em reais. Null quando o extrato tem linhas não lidas: o backend não calcula, e o front também não. */
  inicial: number | null;
  final: number;
  /** AAAA-MM-DD. */
  data: string;
};

/**
 * `undefined` quando o backend ainda não manda saldo (a tela não mostra nada); `null` quando o
 * arquivo não trouxe saldo, é antigo ou ainda processa (a tela diz que não foi informado).
 */
export function adaptarSaldo(api: CamposDeSaldoAPI): SaldoDoExtrato | null | undefined {
  if (!("saldo_final" in api)) return undefined;
  const final = paraNumero(api.saldo_final);
  if (final === null || !api.saldo_data) return null;
  return { inicial: paraNumero(api.saldo_inicial), final, data: api.saldo_data };
}

/** Por que não há diferença entre os saldos finais (backend #238); null quando há. */
export type MotivoSemDiferenca = "sem_saldo_banco" | "sem_saldo_sistema" | "datas_diferentes";

/** Saldo final do banco menos o do sistema. O valor vem pronto do backend; o front não recalcula. */
export type DiferencaDoSaldo = { valor: number | null; motivo: MotivoSemDiferenca | null };

const MOTIVOS_SEM_DIFERENCA: readonly string[] = ["sem_saldo_banco", "sem_saldo_sistema", "datas_diferentes"];

export type ListaConciliacaoAPI = CamposDeSaldoAPI & {
  extrato_id: string;
  /** O saldo do extrato do sistema do par (backend #238); ausente antes dele. */
  saldo_sistema?: CamposDeSaldoAPI | null;
  /** Decimal em texto: saldo final do banco menos o do sistema, ou null (backend #238). */
  diferenca_saldo_final?: string | null;
  diferenca_saldo_motivo?: string | null;
  /** Justificativas esperando aprovação nesta conciliação (backend #132); ausente antes dele. */
  aguardando_aprovacao?: number;
  total: number;
  limit: number;
  offset: number;
  itens: ItemConciliacaoAPI[];
};

/** "2026-09-04" → "04/09", que é o formato da coluna no design. */
export function paraDiaMes(iso: string): string {
  const [, mes, dia] = iso.split("-");
  return dia && mes ? `${dia}/${mes}` : iso;
}

/**
 * String decimal → número.
 *
 * Converter é inevitável (a tela formata e compara números), mas só o valor de
 * uma linha passa por aqui. Soma de muitas linhas acontece em centavos, em
 * `resumo.ts`, que é onde o resíduo de float apareceria.
 */
function paraNumero(valor: string | null | undefined): number | null {
  if (valor === null || valor === undefined) return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

const TIPOS: Record<string, string> = { credito: "Crédito", debito: "Débito" };

function campos(lancamento: LancamentoAPI): CampoLancamento[] {
  // o id do lançamento é do banco de dados do Ledgr e não diz nada a quem concilia: saiu na
  // revisão de 15/10 (o suporte acha a linha pela data, valor e descrição)
  return [
    { rotulo: "Data do lançamento", valor: lancamento.data.split("-").reverse().join("/") },
    { rotulo: "Tipo", valor: TIPOS[lancamento.tipo] ?? lancamento.tipo },
  ];
}

/**
 * A frase do porquê, montada do que o backend conta sobre o match.
 *
 * `regra_aplicada` e `score_confianca` só existem quando houve match; nas
 * outras cinco categorias o motor não pareia nada, e aí não há o que explicar
 * além do próprio rótulo do status.
 */
function explicar(item: ItemConciliacaoAPI): string | null {
  // o motor só pareia nos matches; as divergências esperam a explicação do backend
  if (item.status === "match_agrupado" && item.grupo) return explicarGrupo(item.grupo, item.lancamento_banco ? "banco" : "sistema");
  if (item.status === "match_exato") return "Bateu: mesmo valor e mesma data nos dois extratos.";
  if (item.status !== "match_tolerancia" || !item.lancamento_banco || !item.lancamento_sistema) return null;
  const banco = item.lancamento_banco.data;
  const sistema = item.lancamento_sistema.data;
  const dias = Math.round(Math.abs(Date.parse(banco) - Date.parse(sistema)) / 86_400_000);
  return `Bateu com ${dias} ${dias === 1 ? "dia" : "dias"} de diferença (${paraDiaMes(banco)} no banco, ${paraDiaMes(sistema)} no sistema), dentro da tolerância da empresa.`;
}

/** A frase do lote (backend #131): a ponta única é o total; cada membro entra nele com os outros. */
function explicarGrupo(grupo: GrupoAPI, lado: "banco" | "sistema"): string {
  const outro = lado === "banco" ? "sistema" : "banco";
  const doLado = lado === "banco" ? grupo.quantidade_banco : grupo.quantidade_sistema;
  const doOutro = lado === "banco" ? grupo.quantidade_sistema : grupo.quantidade_banco;
  const total = formatarMoeda(Math.abs(Number(grupo.valor_unico)));
  const frase =
    doLado === 1
      ? `Conciliado por soma: este lançamento do ${lado} é o total de ${doOutro} lançamentos do ${outro}.`
      : `Conciliado por soma: este lançamento do ${lado} entra num total de ${total} do ${outro}, junto com outros ${doLado - 1}.`;
  const dias = grupo.maior_desvio_dias;
  return dias > 0 ? `${frase} Datas até ${dias} ${dias === 1 ? "dia distante" : "dias distantes"}, dentro da tolerância.` : frase;
}

/**
 * A linha em qualquer rodada: o extrato do banco é o mesmo em todas, então o
 * lançamento do banco a identifica. Sem ele, o lançamento do sistema é outro a cada
 * envio, e o que sobra é o conteúdo: data, valor e descrição, normalizados.
 */
function chaveBase(item: ItemConciliacaoAPI): string {
  if (item.lancamento_banco) return `b:${item.lancamento_banco.id}`;
  const sistema = item.lancamento_sistema;
  if (!sistema) return `i:${item.id}`;
  const valor = Number(sistema.valor);
  // sem descrição (o mesmo caso do "Sem descrição"), a chave fica com data e valor
  const descricao = (sistema.descricao ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return `s:${sistema.data}|${Number.isFinite(valor) ? valor.toFixed(2) : sistema.valor}|${descricao}`;
}

/** A descrição do extrato, ou "Sem descrição" quando ele não trouxe nenhuma. */
function semVazio(descricao: string | null | undefined): string {
  return descricao?.trim() || "Sem descrição";
}

export function adaptarLinha(item: ItemConciliacaoAPI): LinhaComparacao {
  // Banco é a fonte da verdade (a "regra de ouro" da tela de nova conciliação):
  // quando existe, é dele a descrição e a data mostradas.
  const referencia = item.lancamento_banco ?? item.lancamento_sistema;
  // a explicação que o backend gerou vale mais que a frase da regra; em branco é nenhuma
  const doBackend = item.explicacao?.trim() || null;
  return {
    id: item.id,
    chave: item.chave ?? chaveBase(item),
    // OFX sem MEMO chega com a descrição vazia: sem texto, a linha ficava sem ter onde clicar
    descricao: semVazio(referencia?.descricao),
    data: referencia ? paraDiaMes(referencia.data) : "",
    dataISO: referencia?.data,
    dataSistemaISO: item.lancamento_sistema?.data,
    dataSistema: item.lancamento_sistema ? paraDiaMes(item.lancamento_sistema.data) : undefined,
    descricaoSistema: item.lancamento_sistema ? semVazio(item.lancamento_sistema.descricao) : undefined,
    valorBanco: paraNumero(item.lancamento_banco?.valor),
    valorSistema: paraNumero(item.lancamento_sistema?.valor),
    status: item.status,
    explicacao: doBackend ?? explicar(item),
    // só com `true` a tela marca como gerada por IA, como no POST /explicacoes
    explicacaoPorIa: doBackend !== null && item.gerada_por_ia === true,
    // só com a chave no item: sem ela, o backend não guarda decisões e a tela não oferece
    ...("decisao" in item ? { decisao: item.decisao ? adaptarDecisao(item.decisao) : null } : {}),
    ...(item.eventos ? { eventos: item.eventos } : {}),
    // O backend não guarda linha do tempo por lançamento; o histórico do detalhe
    // fica vazio até existir (nada de inventar evento que ninguém registrou).
    historico: [],
    camposBanco: item.lancamento_banco ? campos(item.lancamento_banco) : undefined,
    camposSistema: item.lancamento_sistema ? campos(item.lancamento_sistema) : undefined,
    ...(item.grupo_id ? { grupoId: item.grupo_id } : {}),
    ...(item.grupo
      ? {
          grupo: {
            quantidadeBanco: item.grupo.quantidade_banco,
            quantidadeSistema: item.grupo.quantidade_sistema,
            valorUnico: paraNumero(item.grupo.valor_unico) ?? 0,
            maiorDesvioDias: item.grupo.maior_desvio_dias,
          },
        }
      : {}),
  };
}

/**
 * `extratoSistemaId` é o filtro que foi pedido ao backend, quando houve: a
 * resposta não o repete, e a tela precisa dele para os links das linhas.
 */
export function adaptarConciliacao(
  lista: ListaConciliacaoAPI,
  extratoSistemaId?: string,
): Conciliacao {
  // duas linhas só do sistema iguais teriam a mesma chave e dividiriam a decisão de
  // uma: a segunda vira "#2", a terceira "#3", na ordem em que o backend manda
  const vistas = new Map<string, number>();
  const linhas = lista.itens.map(adaptarLinha).map((linha) => {
    const chave = linha.chave ?? linha.id;
    const vezes = (vistas.get(chave) ?? 0) + 1;
    vistas.set(chave, vezes);
    return vezes === 1 ? linha : { ...linha, chave: `${chave}#${vezes}` };
  });
  // A competência é o mês em que o extrato do BANCO começa, a regra com que o backend fecha o
  // mês (`periodo_inicio`, backend #82): a menor data dele, que está nas linhas, porque todo
  // lançamento do banco entra numa. Uma linha só do sistema mais antiga não muda o mês.
  const inicioDoBanco = lista.itens.reduce<string | null>((menor, item) => {
    const data = item.lancamento_banco?.data;
    return data && (menor === null || data < menor) ? data : menor;
  }, null);
  const saldo = adaptarSaldo(lista);
  // o objeto vem sempre com o backend #238; null por garantia vira "não informado"
  const saldoSistema =
    "saldo_sistema" in lista ? (lista.saldo_sistema ? adaptarSaldo(lista.saldo_sistema) ?? null : null) : undefined;
  const diferencaSaldo: DiferencaDoSaldo | undefined =
    "diferenca_saldo_final" in lista
      ? {
          valor: paraNumero(lista.diferenca_saldo_final),
          motivo: MOTIVOS_SEM_DIFERENCA.includes(lista.diferenca_saldo_motivo ?? "")
            ? (lista.diferenca_saldo_motivo as MotivoSemDiferenca)
            : null,
        }
      : undefined;
  return {
    id: lista.extrato_id,
    extratoSistemaId,
    mes: inicioDoBanco ? mesPorExtenso(inicioDoBanco) : "Conciliação",
    status: "em_andamento",
    linhas,
    ...(saldo !== undefined && { saldo }),
    ...(saldoSistema !== undefined && { saldoSistema }),
    ...(diferencaSaldo !== undefined && { diferencaSaldo }),
    // a contagem do backend vale mais que as linhas da tela: ela conta a conciliação inteira
    aguardandoAprovacao: lista.aguardando_aprovacao ?? linhas.filter((linha) => aguardaAprovacao(linha.decisao)).length,
  };
}

export const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
] as const;

export function mesPorExtenso(iso: string): string {
  const [ano, mes] = iso.split("-");
  const nome = MESES[Number(mes) - 1];
  return nome ? `${nome}/${ano}` : iso;
}

/** Confere formato `AAAA-MM-DD` e data real no calendário (rejeita 2026-02-30, mês 13 etc.). */
export function ehDataIso(valor: unknown): valor is string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [ano, mes, dia] = valor.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
}

/** Uma rodada de `POST /conciliacoes`, como `GET /execucoes` devolve. */
export type ExecucaoAPI = {
  id: string;
  extrato_banco_id: string;
  extrato_sistema_id: string;
  nome_arquivo_banco: string;
  nome_arquivo_sistema: string;
  /** ISO 8601 em UTC, com o sufixo explícito. */
  executada_em: string;
  tolerancia_dias: number;
  contagens: {
    total: number;
    match_exato: number;
    match_tolerancia: number;
    duplicado: number;
    sem_correspondencia: number;
    tarifa_bancaria: number;
    divergente_valor: number;
    divergente_data: number;
    /** Linhas agrupadas e quantos grupos (backend #131): 0 nas execuções de antes, ausentes antes dele. */
    match_agrupado?: number;
    agrupamentos?: number;
    /**
     * Das divergências, quantas estão justificadas (spec 2026-10-02-conciliacao-em-rodadas).
     * Proposta ao backend: ausente enquanto ele não guarda decisões.
     */
    justificadas?: number;
    /** Justificativas esperando aprovação (backend #132); `justificadas` passa a contar só as aprovadas. */
    aguardando_aprovacao?: number;
    /** Backend #217: linhas com o valor do banco aceito e quantos pares elas formam. Ausentes antes dele. */
    valores_aceitos?: number;
    valores_aceitos_pares?: number;
  };
  /** Decimal (0 a 100, duas casas) — o Pydantic manda como string. Null sem lançamentos. */
  percentual_acerto: string | number | null;
  /** Falso quando o mesmo par de extratos foi conciliado de novo depois. */
  atual: boolean;
  /**
   * A primeira e a última data do extrato do BANCO, nunca do par (backend #82): AAAA-MM-DD, ou
   * null enquanto ele é processado ou quando não sobrou lançamento válido. Opcionais porque o
   * backend de antes da #82 não os manda.
   */
  periodo_inicio?: string | null;
  periodo_fim?: string | null;
  /** O BANKID do OFX do banco, só números (backend #321); null em CSV e em extrato antigo, ausente antes dele. */
  banco_codigo?: string | null;
};

export type ListaExecucoesAPI = {
  total: number;
  limit: number;
  offset: number;
  itens: ExecucaoAPI[];
};

export type Execucao = {
  id: string;
  /** Por onde se abre o resultado: `/conciliacoes/{extratoBancoId}`. */
  extratoBancoId: string;
  extratoSistemaId: string;
  arquivoBanco: string;
  arquivoSistema: string;
  executadaEm: string;
  lancamentos: number;
  /** Percentual de 0 a 100 — match exato mais match por tolerância. */
  acerto: number | null;
  /** Quantas linhas de cada divergência a rodada deixou, só as que têm alguma. */
  divergencias: Partial<Record<StatusLinha, number>>;
  /** A tolerância de data daquela rodada, em dias — não a configuração de hoje. */
  toleranciaDias: number;
  atual: boolean;
  /** Das divergências, quantas estão justificadas: liberam o fechamento sem contar como batidas. */
  justificadas: number;
  /** Justificativas esperando o admin ou o gestor aprovar; seguram o fechamento do mês. Ausente = 0. */
  aguardandoAprovacao?: number;
  /** Lotes conciliados por soma (backend #131): grupos, não linhas. 0 quando ausente. */
  agrupamentos?: number;
  /**
   * Backend #217: linhas com o valor do banco aceito e os pares que formam. Um boleto aceito nas duas pontas é
   * 2 linhas e 1 par: "Conciliadas" soma os pares, nunca as linhas. Ausente = 0.
   */
  valoresAceitos?: number;
  valoresAceitosPares?: number;
  /**
   * A primeira data do extrato do banco (AAAA-MM-DD), a mesma em todas as rodadas dele: o mês
   * dela é o mês da conciliação, no fechamento do backend e em todas as telas. Null sem período.
   */
  periodoInicio: string | null;
  /** O código do banco lido do OFX (`lib/marcas.ts` o reconhece); ausente quando não se sabe. */
  bancoCodigo?: string;
};

/**
 * As cinco categorias de divergência do motor, na régua das cores de status: o
 * que custa dinheiro primeiro, o que já tem explicação por último. É a ordem
 * do relatório da conciliação.
 */
export const DIVERGENCIAS = [
  "divergente_valor",
  "duplicado",
  "divergente_data",
  "sem_correspondencia",
  "tarifa_bancaria",
] as const satisfies readonly StatusLinha[];

export type Divergencia = (typeof DIVERGENCIAS)[number];

/** Confere um texto de fora (a URL) antes de usá-lo como filtro. */
export function ehDivergencia(valor: string | null | undefined): valor is Divergencia {
  return (DIVERGENCIAS as readonly string[]).includes(valor ?? "");
}

export function adaptarExecucao(item: ExecucaoAPI): Execucao {
  return {
    id: item.id,
    extratoBancoId: item.extrato_banco_id,
    extratoSistemaId: item.extrato_sistema_id,
    arquivoBanco: item.nome_arquivo_banco,
    arquivoSistema: item.nome_arquivo_sistema,
    executadaEm: item.executada_em,
    lancamentos: item.contagens.total,
    acerto: item.percentual_acerto === null ? null : paraNumero(String(item.percentual_acerto)),
    divergencias: Object.fromEntries(
      DIVERGENCIAS.filter((status) => item.contagens[status] > 0).map((status) => [
        status,
        item.contagens[status],
      ]),
    ),
    toleranciaDias: item.tolerancia_dias,
    atual: item.atual,
    justificadas: item.contagens.justificadas ?? 0,
    aguardandoAprovacao: item.contagens.aguardando_aprovacao ?? 0,
    agrupamentos: item.contagens.agrupamentos ?? 0,
    valoresAceitos: item.contagens.valores_aceitos ?? 0,
    valoresAceitosPares: item.contagens.valores_aceitos_pares ?? 0,
    periodoInicio: item.periodo_inicio ?? null,
    ...(item.banco_codigo && { bancoCodigo: item.banco_codigo }),
  };
}

/**
 * O resumo do mês gravado no momento do fechamento (backend #86): não muda depois, mesmo que o mês
 * seja reaberto. `contagens` traz as sete categorias e o `total`; `valor_em_aberto` é decimal em texto.
 */
export type ResumoFechamentoAPI = {
  pares: {
    extrato_banco_id: string;
    extrato_sistema_id: string;
    execucao_id: string;
    rodada: number;
    nome_arquivo_banco: string;
    nome_arquivo_sistema: string;
  }[];
  /** `match_agrupado` e `agrupamentos` (backend #131) faltam no resumo gravado antes dele. */
  contagens: Record<Exclude<StatusLinha, "match_agrupado"> | "total", number> & { match_agrupado?: number; agrupamentos?: number };
  justificadas: number;
  /** Ausente no resumo gravado antes do backend #132. */
  aguardando_aprovacao?: number;
  /** Backend #217; ausentes no resumo gravado antes dele. */
  valores_aceitos?: number;
  valores_aceitos_pares?: number;
  pendentes: number;
  linhas_nao_lidas: number;
  valor_em_aberto: string;
};

export type ResumoDoFechamento = {
  pares: {
    extratoBancoId: string;
    extratoSistemaId: string;
    rodada: number;
    arquivoBanco: string;
    arquivoSistema: string;
  }[];
  contagens: Record<StatusLinha | "total", number>;
  /** Lotes conciliados por soma (backend #131); ausente = 0. */
  agrupamentos?: number;
  justificadas: number;
  /** Ausente = 0. */
  aguardandoAprovacao?: number;
  /** Backend #217: linhas com o valor do banco aceito e os pares que formam. Ausente = 0. */
  valoresAceitos?: number;
  valoresAceitosPares?: number;
  pendentes: number;
  linhasNaoLidas: number;
  /** Em reais. */
  valorEmAberto: number;
};

export function adaptarResumoDoFechamento(resumo: ResumoFechamentoAPI): ResumoDoFechamento {
  const valor = Number(resumo.valor_em_aberto);
  return {
    pares: resumo.pares.map((par) => ({
      extratoBancoId: par.extrato_banco_id,
      extratoSistemaId: par.extrato_sistema_id,
      rodada: par.rodada,
      arquivoBanco: par.nome_arquivo_banco,
      arquivoSistema: par.nome_arquivo_sistema,
    })),
    contagens: { ...resumo.contagens, match_agrupado: resumo.contagens.match_agrupado ?? 0 },
    agrupamentos: resumo.contagens.agrupamentos ?? 0,
    justificadas: resumo.justificadas,
    aguardandoAprovacao: resumo.aguardando_aprovacao ?? 0,
    valoresAceitos: resumo.valores_aceitos ?? 0,
    valoresAceitosPares: resumo.valores_aceitos_pares ?? 0,
    pendentes: resumo.pendentes,
    linhasNaoLidas: resumo.linhas_nao_lidas,
    valorEmAberto: Number.isFinite(valor) ? valor : 0,
  };
}

/**
 * Um fechamento de competência, como `/fechamentos` devolve (backend #86). Nada é apagado: reabrir
 * marca o registro como `reaberto`, e fechar de novo cria outro. O `resumo` congelado no fechamento
 * só o relatório do mês lê (`adaptarResumoDoFechamento`); a mesa mostra o mês como está agora.
 */
export type FechamentoAPI = {
  id: string;
  competencia: string;
  estado: "fechado" | "reaberto";
  ressalva: string | null;
  /** O nome de quem fechou, gravado no momento. */
  fechado_por: string;
  /** ISO 8601 em UTC. */
  fechado_em: string;
  reaberto_por: string | null;
  reaberto_em: string | null;
  resumo?: ResumoFechamentoAPI;
};

export type Fechamento = {
  /** AAAA-MM. */
  competencia: string;
  estado: "fechado" | "reaberto";
  ressalva: string | null;
  fechadoPor: string;
  fechadoEm: string;
  reabertoPor: string | null;
  reabertoEm: string | null;
};

export function adaptarFechamento(item: FechamentoAPI): Fechamento {
  return {
    competencia: item.competencia,
    estado: item.estado,
    ressalva: item.ressalva,
    fechadoPor: item.fechado_por,
    fechadoEm: item.fechado_em,
    reabertoPor: item.reaberto_por,
    reabertoEm: item.reaberto_em,
  };
}

/** Um extrato enviado, como `GET /extratos` lista (backend #70): do envio mais recente ao mais antigo. */
export type ItemExtratoAPI = CamposDeSaldoAPI & {
  extrato_id: string;
  nome_arquivo: string;
  origem: "banco" | "sistema";
  formato: string;
  status: "pendente" | "processando" | "concluido" | "concluido_com_erros" | "erro";
  /** Lançamentos válidos; null enquanto não processou. */
  quantidade_lancamentos: number | null;
  /** As linhas que o parser não leu; o motivo de cada uma só vem em `GET /extratos/{id}`. */
  linhas_nao_lidas: number;
  /** A primeira e a última data dos lançamentos (AAAA-MM-DD); null enquanto processa ou sem lançamento válido. */
  periodo_inicio: string | null;
  periodo_fim: string | null;
  /** ISO 8601 em UTC. */
  enviado_em: string;
  /** Já entrou em alguma conciliação, como extrato do banco ou do sistema. */
  conciliado: boolean;
  /** O original está guardado e pode ser baixado (backend #139, plano avançado); false com a flag desligada. */
  arquivo_original?: boolean;
  /** O BANKID do OFX, só números (backend #321); null em CSV, JSON e extrato antigo, ausente antes dele. */
  banco_codigo?: string | null;
};

export type ListaExtratosAPI = {
  total: number;
  limit: number;
  offset: number;
  itens: ItemExtratoAPI[];
};

/** Um arquivo enviado, visto pelas conciliações em que ele entrou. */
export type ArquivoConciliado = {
  id: string;
  nome: string;
  origem: "banco" | "sistema";
  /** ISO da rodada mais recente que usou o arquivo. */
  conciliadoEm: string;
  /**
   * Onde o arquivo abre: o extrato do banco, pelo endereço só dele (a rodada que vale); o do
   * sistema, na rodada em que entrou.
   */
  resultado: string;
  /** Só do extrato do sistema: a rodada da conciliação em que ele entrou, e quantas ela tem. */
  rodada?: { numero: number; total: number };
  /** Só do extrato do banco, como em `Execucao`. */
  bancoCodigo?: string;
};

/**
 * Os arquivos que aparecem nas execuções, cada um uma vez: onde cada um abre e em que rodada
 * entrou, que `GET /extratos` não diz. A tela de extratos usa para ligar o arquivo à conciliação.
 */
export function extratosDasExecucoes(execucoes: Execucao[]): ArquivoConciliado[] {
  const vistos = new Map<string, ArquivoConciliado>();
  // a lista chega da mais recente para a mais antiga: o primeiro uso é o último
  for (const execucao of execucoes) {
    const { extratoBancoId: banco, extratoSistemaId: sistema, executadaEm: conciliadoEm } = execucao;
    if (!vistos.has(banco)) {
      vistos.set(banco, {
        id: banco,
        nome: execucao.arquivoBanco,
        origem: "banco",
        conciliadoEm,
        resultado: caminhoDaConciliacao(banco),
        ...(execucao.bancoCodigo && { bancoCodigo: execucao.bancoCodigo }),
      });
    }
    if (!vistos.has(sistema)) {
      const rodadas = rodadasDoBanco(execucoes, banco);
      const numero = rodadas.find((rodada) => rodada.extratoSistemaId === sistema)?.numero ?? rodadas.length;
      vistos.set(sistema, {
        id: sistema,
        nome: execucao.arquivoSistema,
        origem: "sistema",
        conciliadoEm,
        resultado: caminhoDaConciliacao(banco, sistema),
        rodada: { numero, total: rodadas.length },
      });
    }
  }
  return [...vistos.values()];
}

/**
 * Id vindo do backend (UUID do extrato) ou do mock ("conc-1")?
 *
 * É o que decide de onde a tela carrega os dados. Some junto com o mock.
 */
export function pareceUuid(valor: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
}

let diaEmBrasilia: Intl.DateTimeFormat | undefined;

/** `dd/mm/aaaa` no fuso de Brasília: o backend manda as datas em UTC. */
export function formatarDia(iso: string): string {
  diaEmBrasilia ??= new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Sao_Paulo",
  });
  return diaEmBrasilia.format(new Date(iso));
}

/** Uma pessoa da empresa (`GET /empresa/usuarios`, backend #69; o `papel` veio com o #133). */
export type PessoaAPI = {
  acesso_restrito?: boolean | null;
  acessos_ativos?: number | null;
  acesso_vence_em?: string | null;
  aviso?: string | null;
  id: string; nome: string; email: string; papel?: string; administrador?: boolean; criado_em: string };
export type Pessoa = {
  acessoRestrito?: boolean;
  acessosAtivos?: number;
  acessoVenceEm?: string | null;
  aviso?: string;
  id: string; nome: string; email: string; papel: Papel };

export function adaptarPessoa(api: PessoaAPI): Pessoa {
  return {
    id: api.id, nome: api.nome, email: api.email, papel: lerPapel(api),
    ...(typeof api.acesso_restrito === "boolean" && {
      acessoRestrito: api.acesso_restrito,
      acessosAtivos: api.acessos_ativos ?? 0,
      acessoVenceEm: api.acesso_vence_em ?? null,
    }),
    ...(api.aviso && { aviso: api.aviso }),
  };
}

/** Uma empresa cliente da conta (`GET`/`POST /empresas`, backend #133); `cnpj_verificado_em` é a data da consulta à Receita, nula sem ela. */
/** A situação do mês mais recente da empresa (backend #157): fechado, em aberto ou nunca conciliou. */
export type SituacaoDaEmpresa = "em_aberto" | "fechado" | "sem_conciliacao";
const SITUACOES_DA_EMPRESA: readonly string[] = ["em_aberto", "fechado", "sem_conciliacao"];

export type EmpresaClienteAPI = {
  id: string;
  razao_social: string;
  nome_exibicao?: string | null;
  sistema_gestao?: string | null;
  cnpj: string;
  cnpj_verificado_em: string | null;
  criado_em: string;
  favorita?: boolean;
  status?: string;
};
/** `favorita` e `situacao` só existem com o backend #157; antes dele, a lista não os traz. */
export type EmpresaCliente = {
  id: string;
  razaoSocial: string;
  /** O nome mostrado nas telas: o de exibição (backend #236), senão a razão social. */
  nome: string;
  /** Só com o backend #236: o nome de exibição, ou null quando a empresa mostra a razão social. Ausente, a tela não oferece editar. */
  nomeExibicao?: string | null;
  /** Só com o backend #321: o sistema de gestão em texto livre, ou null sem ele. Ausente, a tela não o mostra nem oferece editar. */
  sistemaGestao?: string | null;
  cnpj: string;
  cnpjVerificado: boolean;
  criadaEm: string;
  favorita?: boolean;
  situacao?: SituacaoDaEmpresa;
};

/**
 * O nome que a tela mostra e o de exibição (backend #236). Sem a chave (backend antigo), `nomeExibicao` fica
 * ausente e o nome é a razão social; um nome só de espaços conta como null, como o backend o grava.
 */
export function nomeDaEmpresa(razaoSocial: unknown, nomeExibicao: unknown): { nome: string; nomeExibicao?: string | null } {
  const razao = typeof razaoSocial === "string" ? razaoSocial.trim() : "";
  if (nomeExibicao === undefined) return { nome: razao };
  const proprio = typeof nomeExibicao === "string" && nomeExibicao.trim() ? nomeExibicao.trim() : null;
  return { nome: proprio ?? razao, nomeExibicao: proprio };
}

/** O sistema de gestão da empresa (backend #321), do `GET /me` e das rotas de empresa. Sem a chave (backend antigo), fica ausente. */
export function sistemaDaEmpresa(texto: unknown): { sistemaGestao?: string | null } {
  if (texto === undefined) return {};
  return { sistemaGestao: (typeof texto === "string" && texto.trim()) || null };
}

export function adaptarEmpresaCliente(api: EmpresaClienteAPI): EmpresaCliente {
  return {
    id: api.id,
    razaoSocial: api.razao_social.trim(),
    ...nomeDaEmpresa(api.razao_social, api.nome_exibicao),
    ...sistemaDaEmpresa(api.sistema_gestao),
    cnpj: api.cnpj,
    cnpjVerificado: Boolean(api.cnpj_verificado_em),
    criadaEm: api.criado_em,
    ...(typeof api.favorita === "boolean" && { favorita: api.favorita }),
    ...(api.status !== undefined && SITUACOES_DA_EMPRESA.includes(api.status) && { situacao: api.status as SituacaoDaEmpresa }),
  };
}

/** Um convite pendente (`GET`/`POST /empresa/convites`); o `papel` é o dado no convite (#133), ausente antes dele. */
export type ConviteAPI = { acesso?: import("./acesso-empresa").AcessoConvite | null; id: string; email: string; papel?: string; criado_em: string; expira_em: string };
export type Convite = { acesso?: import("./acesso-empresa").AcessoConvite | null; id: string; email: string; papel: Papel | null; enviadoEm: string; valeAte: string };

export function adaptarConvite(api: ConviteAPI): Convite {
  return {
    id: api.id,
    email: api.email,
    papel: ehPapel(api.papel) ? api.papel : null,
    ...(api.acesso && { acesso: api.acesso }),
    enviadoEm: formatarDia(api.criado_em),
    valeAte: formatarDia(api.expira_em),
  };
}

/** O que a página do convite mostra antes de pedir qualquer coisa (`POST /convites/consultar`). */
export type ConsultaConviteAPI = { email: string; razao_social: string; expira_em: string };
export type ConsultaConvite = { email: string; razaoSocial: string; valeAte: string };

export function adaptarConsultaConvite(api: ConsultaConviteAPI): ConsultaConvite {
  return { email: api.email, razaoSocial: api.razao_social, valeAte: formatarDia(api.expira_em) };
}

/**
 * Integração com o sistema de gestão da empresa ativa (backend #253, ADR-029).
 * Só `true` liga a flag ou marca a empresa como configurada: ausente (backend antigo) ou outro valor é falso.
 */
export function integracaoSistemaLigada(bruto: { integracao_sistema_habilitada?: unknown }): boolean {
  return bruto.integracao_sistema_habilitada === true;
}

export function integracaoSistemaConfigurada(bruto: { integracao_sistema_configurada?: unknown }): boolean {
  return bruto.integracao_sistema_configurada === true;
}

export type IntegracaoSistemaAPI = {
  configurada: boolean;
  adaptador: string | null;
  url: string | null;
  chave_prefixo: string | null;
  atualizada_em: string | null;
  atualizada_por: string | null;
};

/** Estado da integração da empresa ativa (`GET`/`PUT /empresa/integracao-sistema`). Nunca carrega a chave. */
export type IntegracaoSistema = {
  configurada: boolean;
  adaptador: string | null;
  url: string | null;
  chavePrefixo: string | null;
  atualizadaEm: string | null;
  atualizadaPor: string | null;
};

export function adaptarIntegracaoSistema(api: IntegracaoSistemaAPI): IntegracaoSistema {
  return {
    configurada: api.configurada === true,
    adaptador: typeof api.adaptador === "string" ? api.adaptador : null,
    url: typeof api.url === "string" ? api.url : null,
    chavePrefixo: typeof api.chave_prefixo === "string" ? api.chave_prefixo : null,
    atualizadaEm: typeof api.atualizada_em === "string" ? api.atualizada_em : null,
    atualizadaPor: typeof api.atualizada_por === "string" ? api.atualizada_por : null,
  };
}
