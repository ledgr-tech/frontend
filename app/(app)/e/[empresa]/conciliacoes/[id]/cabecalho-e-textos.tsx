"use client";

import { ehDivergencia } from "@/lib/adaptadores";
import { type Mudancas } from "@/lib/rodadas";
import { formatarInteiro, seloDoStatus } from "../../dashboard/resumo";
import { type Coluna, type Direcao, type Filtro, type Ordem } from "./ordenar";
import { type Origem } from "../../icone-origem";

/**
 * "Desde a rodada 1: 4 deixaram de divergir · 2 continuam divergindo · 1 nova divergência".
 * As três partes sempre: num relatório, o zero também informa. A que deixou de divergir pode ter saído do
 * extrato do sistema, e aí ninguém a conciliou (#734).
 */
export function textoDasMudancas(anterior: number, { passaramABater, continuamDivergindo, novas }: Mudancas): string {
  const parte = (quantidade: number, um: string, varios: string) =>
    `${formatarInteiro(quantidade)} ${quantidade === 1 ? um : varios}`;
  const partes = [
    parte(passaramABater, "deixou de divergir", "deixaram de divergir"),
    parte(continuamDivergindo, "continua divergindo", "continuam divergindo"),
    parte(novas, "nova divergência", "novas divergências"),
  ];
  return `Desde a rodada ${anterior}: ${partes.join(" · ")}`;
}

/** Por que a tabela ficou vazia no filtro, na busca ou ao ocultar as conferidas. */
export function textoDoVazio(
  filtro: Filtro,
  justificadas: number,
  termo: string,
  ocultouTodas: boolean,
  direcao: Direcao,
  vazioPorDirecao: boolean,
): string {
  if (ocultouTodas) return "Todas as linhas à vista já foram conferidas.";
  if (vazioPorDirecao) return direcao === "saidas" ? "Nenhuma saída nesta visão." : "Nenhuma entrada nesta visão.";
  if (termo) return `Nenhuma linha bate com “${termo}” nesta conciliação.`;
  if (ehDivergencia(filtro)) return `Nenhuma linha em “${seloDoStatus(filtro).rotulo}” nesta conciliação.`;
  if (filtro === "justificadas") return "Nenhuma linha justificada nesta conciliação.";
  if (filtro === "aceitas") return "Nenhuma linha com valor do banco aceito nesta conciliação.";
  if (filtro === "aguardando") return "Nenhuma justificativa aguardando aprovação nesta conciliação.";
  // nem tudo foi conciliado: o que sobrou foi justificado
  if (justificadas > 0) return "Nada em revisão nesta competência: o que não foi conciliado está justificado.";
  return "Nada em revisão nesta competência: todos os lançamentos foram conciliados.";
}

// aqui e não em ../acoes: um arquivo "use server" só exporta funções async, e o build recusa o resto
export const FECHAMENTO_NAO_CARREGOU =
  "Não deu para saber se este mês está fechado. Conferir, justificar e enviar nova versão voltam quando carregar.";

/** Por que o texto que ficou numa rodada substituída não grava dali. */
export const SO_A_MAIS_RECENTE = "Só a rodada mais recente pode ser alterada. Copie o texto e abra a mais recente.";

/** Do ponteiro sair da linha ao cartão fechar: o tempo de atravessar o vão até ele. */
export const ESPERA_PARA_FECHAR_MS = 150;

/** Do ponteiro descer ao foco chegar: dentro disso, o foco veio do toque ou do clique, não do teclado. */
export const FOCO_DO_PONTEIRO_MS = 1000;

/** Toque não tem hover: lá o toque na descrição já abre o diálogo da linha. */
export function temHover(): boolean {
  return window.matchMedia?.("(hover: hover)").matches ?? false;
}

/**
 * A linha virou cartão (o modo cartão do CSS, até 680px, quem decide é o @container). O cartão já mostra
 * as duas folhas inteiras, e o balão aberto pelo mouse subia do selo por cima da caixa de seleção (#475),
 * da descrição e do Visto do próprio cartão, e o clique ia para ele: com o mouse, o balão não abre ali.
 */
export function emCartao(linha: Element): boolean {
  return getComputedStyle(linha).display !== "table-row";
}

/**
 * Cabeçalho ordenável. Vive no escopo do módulo de propósito: definido dentro do
 * componente da página, cada render criava um tipo novo e o <thead> inteiro
 * remontava — perdendo foco de teclado no meio de uma ordenação.
 */
export function CabecalhoOrdenavel({
  coluna,
  ordem,
  onOrdenar,
  children,
  direita = false,
  centro = false,
  folha,
}: {
  coluna: Coluna;
  ordem: Ordem;
  onOrdenar: (coluna: Coluna) => void;
  children: React.ReactNode;
  direita?: boolean;
  centro?: boolean;
  /** Em qual das duas folhas a coluna mora; sem folha, fica no fundo da página. */
  folha?: Origem;
}) {
  const ativa = ordem.coluna === coluna;
  const classes = [direita && "th-direita", centro && "th-centro", folha && `folha-${folha}`]
    .filter(Boolean)
    .join(" ");
  return (
    <th
      className={classes || undefined}
      style={direita ? { textAlign: "right" } : undefined}
      aria-sort={ativa ? (ordem.crescente ? "ascending" : "descending") : "none"}
    >
      <button type="button" className="th-ordena" onClick={() => onOrdenar(coluna)}>
        <span>{children}</span>
        <span className="th-ordena-seta" aria-hidden="true">
          {ativa ? (ordem.crescente ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

/**
 * "Descrição" no cabeçalho, que vira "Desc." na tabela estreita (@container tabela-comparacao): lá a coluna
 * guarda 4,5rem e a palavra inteira, em caixa alta e com a seta, pede mais (#608). O leitor de tela ouve a
 * palavra inteira nos dois casos.
 */
export function RotuloDaDescricao() {
  return (
    <>
      <span className="th-rotulo-longo">Descrição</span>
      <span className="th-rotulo-curto" aria-hidden="true">
        Desc.
      </span>
    </>
  );
}
