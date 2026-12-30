import { estaJustificada, valorDoBancoAceito } from "@/lib/aprovacao";
import type { Conciliacao, LinhaComparacao, StatusLinha, Tom } from "@/lib/mock-data";

// Rótulos e tons das 8 categorias que o motor do backend produz
// (`StatusConciliacao` em `app/api/conciliacoes.py`). O tom segue a regra que o
// trabalho de cores fechou: verde o que está resolvido, terracota o que custa
// dinheiro, ouro o que está incompleto, neutro o que já tem explicação.
//
// O nome curto é o que cabe no eixo entre as duas folhas da comparação; o inteiro
// segue nos cartões de categoria, no cartão do hover e para o leitor de tela.
// "Conciliado" (era o "Bate" do design): a palavra de quem concilia. O inteiro diz também como conciliou (#734).
const STATUS: Record<StatusLinha, { rotulo: string; curto: string; tom: Tom }> = {
  match_exato: { rotulo: "Conciliado por valor e data", curto: "Conciliado", tom: "ok" },
  // casou dentro da tolerância de dias da empresa (ADR-008): resolvido, com a
  // ressalva no próprio rótulo em vez de num tom mais fraco
  match_tolerancia: { rotulo: "Conciliado por tolerância de data", curto: "Conciliado", tom: "ok" },
  // um lançamento de um lado é a soma exata de vários do outro (backend #131): resolvido, sem conferência
  match_agrupado: { rotulo: "Conciliado por agrupamento", curto: "Conciliado", tom: "ok" },
  // achou lançamento do outro lado na mesma data e o valor não bate: dinheiro
  divergente_valor: { rotulo: "Valor diverge na mesma data", curto: "Valor diverge", tom: "risco" },
  // achou o mesmo valor em outra data: está tudo lá, no dia errado
  divergente_data: { rotulo: "Mesmo valor em outra data", curto: "Data diverge", tom: "atencao" },
  // sobra de um grupo que já formou par (ADR-006): pagamento repetido custa caro
  duplicado: { rotulo: "Possível duplicidade", curto: "Duplicidade", tom: "risco" },
  // ponytail: neutro de propósito. Tarifa ganhou categoria própria na issue #24
  // justamente por ser a sobra que o sistema já sabe explicar — deixar em ouro
  // junto com o que ninguém identificou desperdiçaria a classificação.
  tarifa_bancaria: { rotulo: "Tarifa bancária", curto: "Tarifa", tom: "neutro" },
  sem_correspondencia: { rotulo: "Sem correspondência", curto: "Falta", tom: "atencao" },
};

/** Os três matches (exato, tolerância e agrupamento); o resto ainda pede decisão de alguém. */
export function estaResolvida(status: StatusLinha): boolean {
  return status === "match_exato" || status === "match_tolerancia" || status === "match_agrupado";
}

/**
 * Diverge e ninguém justificou: é o que ainda segura o fechamento. A justificada não
 * bateu, mas já tem o motivo no registro (spec 2026-10-02-conciliacao-em-rodadas); a
 * conferida continua aqui, porque conferir é a promessa de corrigir no sistema, e a
 * justificada que espera aprovação também, porque o mês não fecha com ela. O valor do banco aceito e valendo
 * (backend #217) resolve a linha; o que espera aprovação continua aqui, como a justificada.
 */
export function pedeDecisao(linha: LinhaComparacao): boolean {
  return !estaResolvida(linha.status) && !estaJustificada(linha.decisao) && !valorDoBancoAceito(linha.decisao);
}

/** Rótulo e tom de um código do motor, sem a linha (as contagens de `/execucoes`). */
export function seloDoStatus(status: StatusLinha): { rotulo: string; tom: Tom } {
  const { rotulo, tom } = STATUS[status];
  return { rotulo, tom };
}

/** O mínimo para dizer o lado que falta: serve à linha do app e à da demonstração da landing. */
type ComLado = { status: StatusLinha; valorBanco: number | string | null; data?: string; dataSistema?: string; dataISO?: string; dataSistemaISO?: string };

/** Dias entre duas datas "dd/mm", pelo caminho mais curto (31/12 e 02/01 dão 2); null sem as duas. */
function diasEntre(a?: string, b?: string): number | null {
  const dia = (texto?: string) => {
    const [d, m] = (texto ?? "").split("/").map(Number);
    return d && m ? Date.UTC(2000, m - 1, d) / 86_400_000 : null;
  };
  const x = dia(a);
  const y = dia(b);
  if (x === null || y === null) return null;
  const distancia = Math.abs(x - y);
  return Math.min(distancia, 366 - distancia);
}

/** O backend tem um status só para a linha sem par; quem diz algo útil é o lado que falta. */
function ladoQueFalta(linha: ComLado): "banco" | "sistema" {
  return linha.valorBanco === null ? "banco" : "sistema";
}

export function statusDaLinha(linha: LinhaComparacao): { rotulo: string; tom: Tom } {
  const base = seloDoStatus(linha.status);
  if (linha.status !== "sem_correspondencia") return base;
  return { ...base, rotulo: `Sem correspondência no ${ladoQueFalta(linha)}` };
}

/** O status em poucas palavras ("Valor diverge", "Falta no banco"), para o eixo da comparação. */
export function rotuloCurto(linha: ComLado): string {
  const { curto } = STATUS[linha.status];
  if (linha.status === "sem_correspondencia") return `${curto} no ${ladoQueFalta(linha)}`;
  // na tolerância, os dias de diferença no lugar do "na tolerância", que não cabia no eixo
  if (linha.status !== "match_tolerancia") return curto;
  const dias = linha.dataISO && linha.dataSistemaISO
    ? Math.abs(Date.parse(linha.dataISO) - Date.parse(linha.dataSistemaISO)) / 86_400_000
    : diasEntre(linha.data, linha.dataSistema);
  return dias ? `${curto} ±${dias}d` : curto;
}

/** O extrato do banco é a fonte da verdade; sem ele, cai para o valor do sistema. */
export function valorDaLinha(linha: LinhaComparacao): number {
  return linha.valorBanco ?? linha.valorSistema ?? 0;
}

export function origemDaLinha(linha: LinhaComparacao): "Banco" | "Sistema" {
  return linha.valorBanco === null ? "Sistema" : "Banco";
}

// Dinheiro some em centavos, não em reais: somar 1234.56 algumas centenas de
// vezes em float acumula resíduo (o backend manda valor como string pelo mesmo
// motivo). Inteiro de centavos não tem esse problema até a casa dos trilhões.
export function centavos(reais: number): number {
  return Math.round(reais * 100);
}

/**
 * Quanto a linha deixa em aberto: a diferença quando os dois lados existem, o
 * valor inteiro quando só um existe. Sempre pelo tamanho: o backend guarda
 * débito negativo, e somar com sinal fazia um débito órfão descontar da
 * divergência em vez de somar.
 */
export function divergenciaEmCentavos(linha: LinhaComparacao): number {
  if (estaResolvida(linha.status)) return 0;
  if (linha.valorBanco !== null && linha.valorSistema !== null) {
    return Math.abs(centavos(linha.valorBanco) - centavos(linha.valorSistema));
  }
  return Math.abs(centavos(valorDaLinha(linha)));
}

export type Resumo = {
  processados: number;
  /** Conciliadas: o que o motor casou mais os pares com o valor do banco aceito (backend #217). */
  batidos: number;
  /** Só o que o motor casou sozinho, sem os pares aceitos: o "conciliados automaticamente" do assistente. */
  casadosPeloMotor: number;
  /**
   * O "% conciliado", de 0 a 100: as conciliadas (com os pares aceitos) sobre as linhas, o mesmo número da `taxa` da
   * mesa de Fechamentos. Um par aceito pela pessoa está conciliado.
   */
  taxaMatch: number;
  /** De 0 a 100, só o que o motor casou: a taxa do "conciliados automaticamente". */
  taxaDoMotor: number;
  divergentes: number;
  valorDivergente: number;
  semCorrespondente: number;
  valorSemCorrespondente: number;
};

/** Quanto as linhas deixam em aberto, em reais; as já resolvidas contam zero. */
export function valorEmAberto(linhas: LinhaComparacao[]): number {
  return linhas.reduce((total, linha) => total + divergenciaEmCentavos(linha), 0) / 100;
}

/**
 * Pares com o valor do banco aceito e valendo (backend #217), como `pares_de_valor_aceito` do backend:
 * as linhas do mesmo lote (as duas pontas de um boleto) contam 1, e a linha aceita sozinha também.
 */
function paresAceitos(linhas: LinhaComparacao[]): number {
  const lotes = new Set<string>();
  let sozinhas = 0;
  for (const linha of linhas) {
    if (!valorDoBancoAceito(linha.decisao)) continue;
    if (linha.decisao?.loteId) lotes.add(linha.decisao.loteId);
    else sozinhas += 1;
  }
  return lotes.size + sozinhas;
}

export function resumir(conciliacoes: Conciliacao[]): Resumo {
  const linhas = conciliacoes.flatMap((conciliacao) => conciliacao.linhas);
  // conciliadas = os matches do motor + os pares aceitos (nunca as linhas aceitas: contaria dobrado)
  const peloMotor = linhas.filter((linha) => estaResolvida(linha.status)).length;
  const conciliadas = peloMotor + paresAceitos(linhas);
  // as justificadas ficam à parte: nem batidas, nem em aberto
  const emAberto = linhas.filter(pedeDecisao);
  const orfas = emAberto.filter((linha) => linha.status === "sem_correspondencia");

  return {
    processados: linhas.length,
    batidos: conciliadas,
    casadosPeloMotor: peloMotor,
    taxaMatch: linhas.length === 0 ? 0 : (conciliadas / linhas.length) * 100,
    taxaDoMotor: linhas.length === 0 ? 0 : (peloMotor / linhas.length) * 100,
    divergentes: emAberto.length,
    valorDivergente: valorEmAberto(emAberto),
    semCorrespondente: orfas.length,
    valorSemCorrespondente: valorEmAberto(orfas),
  };
}

export function formatarInteiro(valor: number): string {
  return valor.toLocaleString("pt-BR");
}

/** "1 linha", "2 linhas": o número em pt-BR, com o singular só quando é 1. */
export function plural(quantidade: number, um: string, varios: string): string {
  return `${formatarInteiro(quantidade)} ${quantidade === 1 ? um : varios}`;
}

/** Valores de destaque no design aparecem sem centavos ("R$ 214.380"). */
export function formatarMoedaCurta(valor: number): string {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

/** "100,0%" só quando é tudo: 4.998 de 5.000 arredondaria para 100,0 ao lado de "2 pendências". */
export function formatarPercentual(valor: number): string {
  const naTela = valor < 100 ? Math.min(valor, 99.9) : valor;
  return `${naTela.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

// O servidor da Vercel roda em UTC; data sem fuso explícito sairia 3h adiantada.
const FUSO = "America/Sao_Paulo";

// Criados no primeiro uso: a landing importa este arquivo sem formatar data nenhuma, e montar os dois ao carregar
// custava ~50 ms da hidratação dela com a CPU 4× mais lenta (rodada 14)
let formatoData: Intl.DateTimeFormat | undefined;
let formatoDataHora: Intl.DateTimeFormat | undefined;

/** Só a data do instante em Brasília, sem separar as partes da hora a cada linha do relatório. */
export function formatarDataBrasilia(iso: string): string {
  formatoData ??= new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  return formatoData.format(new Date(iso));
}

function partes(iso: string): Record<string, string> {
  formatoDataHora ??= new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return Object.fromEntries(formatoDataHora.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
}

/** "2026-09-24T17:02:11Z" → "24/09/2026 14:02", no horário de Brasília. */
export function formatarDataHora(iso: string): string {
  const { day, month, year, hour, minute } = partes(iso);
  return `${day}/${month}/${year} ${hour}:${minute}`;
}

/** "2026-10-01T02:30:00Z" → "30/09", no dia de Brasília. */
export function formatarDiaMes(iso: string): string {
  const { day, month } = partes(iso);
  return `${day}/${month}`;
}

const MESES_MINUSCULOS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/**
 * O período que o extrato cobre, pelas datas das próprias linhas: "01–30 de
 * setembro" como no design, ou "28/08 a 03/09" quando atravessa o mês.
 */
export function periodoDasLinhas(linhas: LinhaComparacao[]): string | null {
  // AAAA-MM-DD ordena como texto
  const datas = linhas.flatMap((linha) => (linha.dataISO ? [linha.dataISO] : [])).sort();
  if (datas.length === 0) return null;
  const [, mesInicio, diaInicio] = datas[0].split("-");
  const [, mesFim, diaFim] = datas[datas.length - 1].split("-");
  if (mesInicio === mesFim) {
    return `${diaInicio}–${diaFim} de ${MESES_MINUSCULOS[Number(mesFim) - 1]}`;
  }
  return `${diaInicio}/${mesInicio} a ${diaFim}/${mesFim}`;
}
