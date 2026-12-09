import type { Conciliacao, EventoDecisao, EventoHistorico, LinhaComparacao, Tom, TipoEvento } from "@/lib/mock-data";
import { aguardaAprovacao, valorDoBancoAceito } from "@/lib/aprovacao";
import { estaResolvida, formatarDataHora, rotuloCurto, statusDaLinha } from "../../dashboard/resumo";

/**
 * Onde cada linha está, do ponto de vista de quem concilia (spec
 * 2026-10-02-conciliacao-em-rodadas, decisão 3): o que o motor casou bate; o que
 * diverge está a conferir, conferido nesta rodada ou justificado. A justificada que espera o admin ou
 * o gestor aprovar (backend #132) é "aguardando": ainda segura o fechamento do mês. Com o valor do banco aceito
 * (backend #217) é "aceita": resolvida por decisão, não pelo motor; pendente de aprovação, também "aguardando".
 */
export type Situacao = "bate" | "a_conferir" | "conferida" | "aguardando" | "justificada" | "aceita";

export function situacaoDaLinha(linha: LinhaComparacao, rodada: number): Situacao {
  if (estaResolvida(linha.status)) return "bate";
  if (aguardaAprovacao(linha.decisao)) return "aguardando";
  if (valorDoBancoAceito(linha.decisao)) return "aceita";
  if (linha.decisao?.tipo === "justificada") return "justificada";
  // a conferência é a promessa de corrigir no sistema: se a rodada nova não resolveu,
  // a linha volta a chamar atenção
  if (linha.decisao?.tipo === "conferida" && linha.decisao.rodada === rodada) return "conferida";
  return "a_conferir";
}

/** "Valor diverge · justificada": o status do motor não muda com a decisão, ela vem junto, não no lugar dele. */
export function rotuloComDecisao(rotulo: string, situacao: Situacao): string {
  if (situacao === "justificada") return `${rotulo} · justificada`;
  if (situacao === "aceita") return `${rotulo} · valor do banco aceito`;
  return situacao === "aguardando" ? `${rotulo} · aguardando aprovação` : rotulo;
}

/** Conferida numa rodada anterior, e a versão nova do sistema não resolveu. */
export function continuaDivergindo(linha: LinhaComparacao, rodada: number): boolean {
  return !estaResolvida(linha.status) && linha.decisao?.tipo === "conferida" && linha.decisao.rodada < rodada;
}

/**
 * A tela não finge que salva: no mock as decisões ficam em memória; com dado do
 * backend, só quando os itens trazem o campo `decisao` (mesmo null).
 */
export function decisoesLigadas(conciliacao: Conciliacao, real: boolean): boolean {
  return !real || conciliacao.linhas.some((linha) => linha.decisao !== undefined);
}

const ACAO: Record<TipoEvento | "aprovacao_desfeita", string> = {
  conferida: "Conferida",
  conferencia_desfeita: "Conferência desfeita",
  justificada: "Justificada",
  justificativa_desfeita: "Justificativa desfeita",
  justificativa_aprovada: "Justificativa aprovada",
  justificativa_rejeitada: "Justificativa rejeitada",
  aprovacao_desfeita: "Aprovação desfeita",
  valor_do_banco_aceito: "Valor do banco aceito",
  valor_do_banco_desfeito: "Aceite do valor do banco desfeito",
};

/** "Justificada por Eduardo (rodada 2): juros de atraso." A rodada só aparece a partir da segunda. */
function textoDoEvento({ tipo, autor, texto, rodada }: EventoDecisao): string {
  // um tipo que o backend passou a mandar antes da tela conhecê-lo não pode virar "undefined"
  const acao = ACAO[tipo as keyof typeof ACAO] ?? "Decisão registrada";
  const quem = `${acao} por ${autor}${rodada > 1 ? ` (rodada ${rodada})` : ""}`;
  // o texto da justificada é o motivo; o da rejeitada é o motivo de ter rejeitado
  // e o do valor aceito, a observação de quem aceitou
  const comTexto = tipo === "justificada" || tipo === "justificativa_rejeitada" || tipo === "valor_do_banco_aceito";
  return comTexto && texto ? `${quem}: ${texto}` : quem;
}

function doLedgr(evento: EventoDecisao): EventoHistorico {
  return { quando: formatarDataHora(evento.em), evento: textoDoEvento(evento), origem: "Ledgr" };
}

/**
 * O histórico do lançamento no detalhe: o que veio dos extratos e, depois, as decisões
 * na ordem em que foram feitas. Se a última decisão das rodadas passadas era uma
 * conferência e a linha ainda diverge, a rodada de agora entra como "Continua
 * divergindo", na hora em que foi conciliada (`executadaEm`), antes das decisões dela.
 */
export function historicoDaLinha(linha: LinhaComparacao, rodada: number, executadaEm?: string): EventoHistorico[] {
  // a lista pode vir só no detalhe; sem ela, a decisão em vigor é o que se sabe
  const eventos = linha.eventos ?? (linha.decisao ? [linha.decisao] : []);
  const anteriores = eventos.filter((evento) => evento.rodada < rodada);
  const daRodada = eventos.filter((evento) => evento.rodada >= rodada);
  const continua = !estaResolvida(linha.status) && anteriores.at(-1)?.tipo === "conferida";
  return [
    ...linha.historico,
    ...anteriores.map(doLedgr),
    ...(continua
      ? [
          {
            quando: executadaEm ? formatarDataHora(executadaEm) : "—",
            evento: `Continua divergindo (rodada ${rodada})`,
            origem: "Ledgr" as const,
          },
        ]
      : []),
    ...daRodada.map(doLedgr),
  ];
}

/**
 * A cor do veredito da linha: a da categoria do motor, menos quando alguém já cuidou dela. A que espera
 * aprovação é atenção (o mês não fecha com ela); a justificada e a conferida nesta rodada saem da cor da
 * categoria. Uma regra só para a tabela e para o painel da comparação.
 */
export function tomDaLinha(linha: LinhaComparacao, rodada: number): Tom {
  const situacao = situacaoDaLinha(linha, rodada);
  if (situacao === "aguardando") return "atencao";
  // o valor do banco aceito resolve a linha: verde, como a que o motor casou
  if (situacao === "aceita") return "ok";
  if (situacao === "conferida" || situacao === "justificada") return "neutro";
  return statusDaLinha(linha).tom;
}

/** O selo do status da linha: o tom acima e o rótulo curto, ou "Justificada" / "Aguardando" quando alguém decidiu. */
export function seloDaLinha(linha: LinhaComparacao, rodada: number): { tom: Tom; rotulo: string } {
  const situacao = situacaoDaLinha(linha, rodada);
  const rotulo =
    situacao === "justificada"
      ? "Justificada"
      : situacao === "aguardando"
        ? "Aguardando"
        : situacao === "aceita"
          ? "Aceito"
          : rotuloCurto(linha);
  return { tom: tomDaLinha(linha, rodada), rotulo };
}
