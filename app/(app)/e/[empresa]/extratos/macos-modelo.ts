import type { Tom } from "@/lib/mock-data";
import type { ArquivoExtrato } from "../conciliacoes/acoes";
import { normalizarTexto } from "../conciliacoes/[id]/ordenar";
import { formatarInteiro, plural } from "../dashboard/resumo";
import { tituloDaCompetencia } from "../fechamentos/fechamento";

/**
 * O modelo da tela de Extratos em maços (desenho em docs/superpowers/specs/2026-12-22-extratos-em-macos-design.md):
 * cada conciliação é um maço com o extrato do banco e os do sistema de todas as rodadas dele (`ligados`), e os
 * maços se agrupam por mês e por ano. Só regras: a tela está em macos.tsx, o painel do arquivo em galeria.tsx.
 */

export type Conciliacao = {
  /** O id do extrato do banco; o do sistema quando o maço não tem banco. */
  chave: string;
  banco: ArquivoExtrato | null;
  /** A versão em uso. Pode não ter vindo na página, mesmo quando há versões anteriores. */
  sistema: ArquivoExtrato | null;
  /** As versões substituídas do sistema, da mais antiga para a mais nova. */
  anteriores: ArquivoExtrato[];
};

export type Mes = { chave: string; titulo: string; conciliacoes: Conciliacao[] };

export const SEM_PERIODO = "sem-periodo";

export function temProblema(arquivo: ArquivoExtrato): boolean {
  return arquivo.situacao === "erro" || arquivo.situacao === "concluido_com_erros" || arquivo.naoLidas > 0;
}

/** A versão do extrato do sistema que uma mais nova substituiu na mesma conciliação. */
export function versaoAnterior(arquivo: ArquivoExtrato): number | null {
  return arquivo.rodada && arquivo.rodada.numero < arquivo.rodada.total ? arquivo.rodada.numero : null;
}

/** O número da versão do extrato do sistema: a rodada em que entrou (a que vale é a última). */
export const numeroDaVersao = (arquivo: ArquivoExtrato) => arquivo.rodada?.numero ?? versaoAnterior(arquivo) ?? 1;

export function situacao(arquivo: ArquivoExtrato): { rotulo: string; curto?: string; tom: Tom } {
  switch (arquivo.situacao) {
    case "concluido": {
      // lido, e ainda fora de qualquer conciliação
      if (!arquivo.conciliado) return { rotulo: "Não conciliado", tom: "neutro" };
      // entrou numa rodada que já não vale: foi conciliado, mas não é ele que conta
      const anterior = versaoAnterior(arquivo);
      return anterior === null
        ? { rotulo: "Conciliado", tom: "ok" }
        : { rotulo: `Versão anterior · rodada ${anterior}`, curto: `Anterior · R${anterior}`, tom: "neutro" };
    }
    case "concluido_com_erros":
      return { rotulo: "Com linhas não lidas", tom: "atencao" };
    case "erro":
      return { rotulo: "Rejeitado", tom: "risco" };
    case "pendente":
    case "processando":
      return { rotulo: "Processando", tom: "neutro" };
  }
}

export function conteudo(arquivo: ArquivoExtrato): string {
  if (arquivo.lancamentos === null) return "Conteúdo indisponível";
  return `${formatarInteiro(arquivo.lancamentos)} ${arquivo.lancamentos === 1 ? "lançamento" : "lançamentos"}`;
}

/**
 * Os maços: cada extrato do banco com os do sistema ligados a ele (o que vale é o que não foi substituído; os
 * outros, do mais antigo ao mais novo), e cada extrato do sistema sem banco num maço só dele. O extrato do sistema
 * usado com mais de um banco entra no maço de cada um, com a rodada daquele banco (#681).
 */
export function conciliacoesDe(arquivos: ArquivoExtrato[]): Conciliacao[] {
  const usados = new Set<string>();
  const lista: Conciliacao[] = [];
  for (const banco of arquivos.filter((a) => a.origem === "banco")) {
    const sistemas = arquivos
      .filter((a) => a.origem === "sistema" && banco.ligados?.includes(a.id))
      .map((a) => (a.porBanco?.[banco.id] ? { ...a, ...a.porBanco[banco.id] } : a));
    // A página pode terminar antes da versão em uso. Uma substituída continua no histórico.
    const vigente = sistemas.find((a) => versaoAnterior(a) === null) ?? null;
    sistemas.forEach((a) => usados.add(a.id));
    const anteriores = sistemas.filter((a) => a !== vigente).sort((a, b) => numeroDaVersao(a) - numeroDaVersao(b));
    lista.push({ chave: banco.id, banco, sistema: vigente, anteriores });
  }
  for (const sistema of arquivos.filter((a) => a.origem === "sistema" && !usados.has(a.id))) {
    const anterior = versaoAnterior(sistema) !== null;
    lista.push({ chave: sistema.id, banco: null, sistema: anterior ? null : sistema, anteriores: anterior ? [sistema] : [] });
  }
  return lista;
}

/** Se a lista veio cortada, até o banco pode não ter vindo com a versão substituída. */
export const arquivoDeReferencia = (c: Conciliacao) => c.banco ?? c.sistema ?? c.anteriores[0];

/** Os maços por mês (o do extrato do banco, a regra do fechamento), do mais recente; sem período, no fim. */
export function porMes(arquivos: ArquivoExtrato[]): Mes[] {
  const grupos = new Map<string, Conciliacao[]>();
  for (const c of conciliacoesDe(arquivos)) {
    const chave = arquivoDeReferencia(c)?.competencia ?? SEM_PERIODO;
    grupos.set(chave, [...(grupos.get(chave) ?? []), c]);
  }
  return [...grupos]
    .sort(([a], [b]) => (a === SEM_PERIODO ? 1 : b === SEM_PERIODO ? -1 : b.localeCompare(a)))
    .map(([chave, conciliacoes]) => ({ chave, titulo: chave === SEM_PERIODO ? "Sem período" : tituloDaCompetencia(chave), conciliacoes }));
}

/** Todos os arquivos do maço: o banco, o sistema em uso e as versões substituídas. */
export const arquivosDoMaco = (c: Conciliacao) => [c.banco, c.sistema, ...c.anteriores].filter((a): a is ArquivoExtrato => a !== null);

/** Os extratos do sistema do maço, da primeira versão à que está em uso. */
export const versoesDoSistema = (c: Conciliacao) => [...c.anteriores, ...(c.sistema ? [c.sistema] : [])];

const rodadaEmUso = (c: Conciliacao) => c.sistema?.ultimaRodada ?? c.banco?.ultimaRodada;

/** O que ainda pede decisão na rodada em uso, a mesma conta do painel do arquivo e da mesa de fechamentos. */
export function pendencias(c: Conciliacao): number {
  const rodada = rodadaEmUso(c);
  return rodada ? Math.max(rodada.divergencias - rodada.justificadas - (rodada.valoresAceitos ?? 0), 0) : 0;
}

/** Uma rodada anterior comprova que existe um par, mesmo se a versão atual não veio na página. */
export function incompleto(c: Conciliacao): boolean {
  if (!c.sistema && c.anteriores.length > 0) return false;
  return !c.banco?.conciliado || !c.sistema;
}

/** Sem as conciliações, `/extratos` ainda diz se o arquivo entrou em alguma: só esse tem um par que não carregou. */
export const parNaoLido = (c: Conciliacao) => arquivoDeReferencia(c)?.conciliado === true;

/** O problema de leitura que conta: o do banco ou o do sistema em uso (o de uma versão substituída, não). */
export const problemaQueConta = (c: Conciliacao) => [c.banco, c.sistema].find((a): a is ArquivoExtrato => a !== null && temProblema(a)) ?? null;

/**
 * O selo do maço. "Conciliado" com pendência em aberto fazia a pessoa achar o mês resolvido e não abrir; um
 * problema numa versão substituída acendia o maço sem que ele contasse. Mês fechado é assunto resolvido, menos para o que ficou fora da
 * conciliação (rejeitado, ou enviado sem par): o fechamento não o contou.
 */
export function selo(c: Conciliacao, fechado: boolean | null, semPares = false): { rotulo: string; tom: Tom } {
  // o mês é o do banco: sem ele, o do sistema pode começar no anterior
  if (fechado && parNaoLido(c) && (c.banco || !semPares)) return { rotulo: "Mês fechado", tom: "neutro" };
  const problema = problemaQueConta(c);
  if (problema) return situacao(problema);
  // sem as conciliações lidas, um lado sozinho pode ser só o par que não veio: a tela não afirma que falta (#457)
  if (semPares && (!c.banco || !c.sistema)) return { rotulo: parNaoLido(c) ? "Par não carregado" : "Não conciliado", tom: "neutro" };
  if (!c.banco) return { rotulo: "Falta o banco", tom: "neutro" };
  if (!c.sistema) return { rotulo: "Falta o sistema", tom: "neutro" };
  if (!c.banco.conciliado) return { rotulo: "Não conciliado", tom: "neutro" };
  const rodada = rodadaEmUso(c);
  const n = pendencias(c);
  if (rodada && n > 0) return { rotulo: plural(n, "pendência", "pendências"), tom: rodada.tomPendencias };
  return { rotulo: "Conciliado", tom: "ok" };
}

export type Filtro = "todos" | "pendencia" | "problema" | "incompletos";

export const FILTROS: { id: Filtro; rotulo: string; vazio: string; dica?: string }[] = [
  { id: "todos", rotulo: "Todos", vazio: "Nenhum extrato." },
  { id: "pendencia", rotulo: "Com pendência", vazio: "Nenhuma conciliação com pendência em mês aberto.", dica: "Nos meses abertos, todos os lançamentos foram conciliados ou já têm decisão." },
  { id: "problema", rotulo: "Com problema", vazio: "Nenhum arquivo com problema na leitura.", dica: "Se o Ledgr não conseguir ler um arquivo ou uma linha dele, ele aparece aqui." },
  { id: "incompletos", rotulo: "Incompletos", vazio: "Todo extrato já tem o seu par.", dica: "Quando faltar o extrato do banco ou o do sistema, a conciliação aparece aqui." },
];

/** Os filtros contam maços. Com pendência só em mês aberto: no fechado, a pendência foi ressalvada. */
export function passaNoFiltro(c: Conciliacao, filtro: Filtro, fechado: boolean | null): boolean {
  if (filtro === "pendencia") return fechado !== true && !incompleto(c) && pendencias(c) > 0;
  // o banco e o sistema em uso; uma versão substituída não conta (um rejeitado nunca entra em rodada, então ele é
  // sempre o banco ou o sistema do próprio maço)
  if (filtro === "problema") return problemaQueConta(c) !== null;
  if (filtro === "incompletos") return incompleto(c);
  return true;
}

/** Busca em memória pelo nome de qualquer arquivo do maço, até de uma versão substituída, ou pelo mês, sem diferença de acento ou caixa. */
export function buscarMacos<T extends { mes: Mes; c: Conciliacao }>(macos: T[], termo: string): T[] {
  const busca = normalizarTexto(termo.trim());
  if (!busca) return macos;
  return macos.filter(({ mes, c }) => [mes.titulo, ...arquivosDoMaco(c).map((a) => a.nome)].some((texto) => normalizarTexto(texto).includes(busca)));
}
