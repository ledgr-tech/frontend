import { mesPorExtenso } from "@/lib/adaptadores";
import { caminhoDaConciliacao, EXTRATOS_COM_PROBLEMA } from "@/lib/caminhos";
import type { ConciliacaoRecente } from "../conciliacoes/acoes";
import {
  formatarInteiro,
  formatarMoedaCurta,
  formatarPercentual,
  pedeDecisao,
  plural,
  resumir,
  statusDaLinha,
  valorEmAberto,
} from "../dashboard/resumo";
import { pendencias, type Pendencia } from "../visao-geral/pendencias";

/**
 * Roteiro de reserva: a conciliação mais recente, lida do backend. Responde quando
 * o assistente não cobre a pergunta ou está indisponível, inclusive na demonstração.
 * O pedido de explicação continua neste roteiro, pela IA de `POST /explicacoes`.
 */

export type Contexto = {
  /** "setembro", para o meio da frase; "Setembro", para abrir. */
  mes: string;
  Mes: string;
  processados: number;
  /** O que o motor casou sozinho, sem os pares com o valor do banco aceito: o "conciliados automaticamente". */
  batidos: number;
  /** O "% conciliado", com os pares aceitos (o anel da Visão geral e a mesa de Fechamentos). */
  taxa: number;
  /** A taxa só do motor, a do "conciliados automaticamente"; sem ela, a `taxa`. */
  taxaDoMotor?: number;
  divergentes: number;
  fechado?: boolean;
  pendenciasEmOutras?: number;
  aguardandoAprovacao?: number;
  limitacao?: string;
  valorAberto: number;
  grupos: Pendencia[];
  naoLidas: { nome: string; linhas: number }[];
  /** A conciliação inteira, para "abrir a lista". */
  caminho: string;
  /** A divergência que mais deixa dinheiro em aberto: a que "explique" explica. */
  maior: { id: string; descricao: string; rotulo: string; valor: number; href: string } | null;
};

export function montarContexto(visao: ConciliacaoRecente): Contexto | null {
  if (!visao.recente) return null;
  const { conciliacao } = visao.recente;
  const resumo = resumir([conciliacao]);
  const Mes = (visao.mes ? mesPorExtenso(visao.mes.competencia) : conciliacao.mes).split("/")[0];

  // a justificada já tem o porquê: não é "a maior divergência" a explicar
  const emAberto = conciliacao.linhas.filter(pedeDecisao);
  const maior = emAberto.reduce<(typeof emAberto)[number] | null>(
    (atual, linha) => (atual === null || valorEmAberto([linha]) > valorEmAberto([atual]) ? linha : atual),
    null,
  );

  return {
    mes: Mes.toLowerCase(),
    Mes,
    processados: resumo.processados,
    // "conciliados automaticamente": só o motor; o par aceito à mão não casou sozinho (backend #217)
    batidos: resumo.casadosPeloMotor,
    taxa: resumo.taxaMatch,
    taxaDoMotor: resumo.taxaDoMotor,
    divergentes: resumo.divergentes,
    fechado: visao.mes?.fechado,
    pendenciasEmOutras: visao.pendenciasEmOutras,
    aguardandoAprovacao: visao.aguardandoAprovacao,
    limitacao: visao.limitacao,
    valorAberto: resumo.valorDivergente,
    grupos: pendencias(conciliacao),
    naoLidas: visao.arquivosComLinhasNaoLidas,
    caminho: caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId),
    maior: maior && {
      id: maior.id,
      descricao: maior.descricao,
      rotulo: statusDaLinha(maior).rotulo,
      valor: valorEmAberto([maior]),
      href: caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId, maior.id),
    },
  };
}

export type Resposta = {
  texto: string;
  link?: { href: string; rotulo: string };
  /** Pede a explicação da maior divergência à IA, em vez de responder daqui. */
  explicar?: true;
  /** Diz que não sabe: o mascote fica em dúvida. */
  naoSabe?: true;
};

function sobraSemDinheiro(linhas: number): string {
  return `${linhas === 1 ? "Sobrou" : "Sobraram"} ${plural(linhas, "linha", "linhas")}, sem dinheiro em aberto`;
}

/** "a; b e c": os itens já têm vírgula dentro, no valor em reais. */
function lista(itens: string[]): string {
  return itens.length <= 1 ? (itens[0] ?? "") : `${itens.slice(0, -1).join("; ")} e ${itens.at(-1)}`;
}

function naoLidas(contexto: Contexto): string {
  return contexto.naoLidas
    .map((arquivo) => {
      const resto = arquivo.linhas === 1 ? "não foi lida e ficou" : "não foram lidas e ficaram";
      return ` Atenção: ${plural(arquivo.linhas, "linha", "linhas")} de ${arquivo.nome} ${resto} fora da conta.`;
    })
    .join("");
}

function grupo(contexto: Contexto, rotulo: string): Pendencia | undefined {
  return contexto.grupos.find((item) => item.rotulo === rotulo);
}

/** Sem acento e em minúsculas: "divergência" e "divergencia" são a mesma pergunta. */
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function pedePassosParaFechar(pergunta: string): boolean {
  return /^(?:como|onde)\b.*\b(?:fech[oa]r?|encerr[oa]r?)\b.*\bmes\b/.test(normalizar(pergunta));
}

export function assuntoDoMes(pergunta: string, mes?: string) {
  const texto = normalizar(pergunta);
  if (/\b(explic|maior)/.test(texto)) return "explicar";
  if (/\btarifa/.test(texto)) return "tarifas";
  if (/\bduplic/.test(texto)) return "duplicidades";
  if (/\b(falta|fech)/.test(texto)) return "fechamento";
  // No começo da palavra: "previsão" não é pergunta sobre revisão.
  if (/\b(sobr|abert|diverg|pendenc|revis)/.test(texto)) return "pendencias";
  if (/\b(resum|como esta|mes\b)/.test(texto) || (mes && semMarcoPessoa(pergunta).includes(normalizar(mes)))) return "resumo";
  // "e agosto?": só o nome de um mês também é pergunta sobre os números, quando há um mês para conferir
  if (mes && perguntaSoDoMes(pergunta)) return "resumo";
  return null;
}

const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// "o Marco", "do Marco": com artigo é gente, não o mês, que vem sem ("em março", "e março?").
// ponytail: sem artigo ("Marco pode fechar?") ainda vira março; conferir os nomes da equipe resolveria
function semMarcoPessoa(pergunta: string): string {
  return normalizar(pergunta).replace(/\b(?:o|do|ao|pelo|pro)\s+marco\b/g, " ");
}

function mesCitado(pergunta: string): string | undefined {
  const texto = semMarcoPessoa(pergunta);
  return MESES.find((mes) => new RegExp(`\\b${mes}\\b`).test(texto));
}

/**
 * "setembro", "e agosto?": o nome de um mês com no máximo duas palavras em volta. Uma pergunta de uso
 * que cita um mês ("como envio o extrato de agosto?") ou uma pessoa ("convidar o Marco", "e o Marco?")
 * vai à Central.
 */
export function perguntaSoDoMes(pergunta: string): boolean {
  const citado = mesCitado(pergunta);
  if (!citado) return false;
  const resto = normalizar(pergunta).replace(new RegExp(`\\b${citado}\\b`), " ").match(/[a-z0-9]+/g) ?? [];
  return resto.length <= 2;
}

/**
 * A pergunta sobre os números cita um mês que não é o da conciliação lida: o roteiro só tem a mais
 * recente, então diz isso e aponta onde procurar, em vez de responder sobre o mês errado.
 * Esta proteção continua necessária quando o backend não responde à consulta de outro mês.
 */
function respostaDeOutroMes(pergunta: string, contexto: Contexto): Resposta | null {
  const citado = mesCitado(pergunta);
  if (!citado || citado === normalizar(contexto.mes)) return null;
  const nome = citado === "marco" ? "março" : citado;
  return {
    texto: `Por enquanto eu leio só a conciliação mais recente, a de ${contexto.mes}. Se ${nome} foi conciliado, ele está no Histórico.`,
    link: { href: "/historico", rotulo: "Abrir o Histórico" },
    naoSabe: true,
  };
}

const FECHAMENTOS = { href: "/fechamentos", rotulo: "Ir aos fechamentos" };

/** Só a conciliação mais recente tem as linhas para calcular valores e percentuais. */
function pendenciasDoMes(contexto: Contexto): string {
  const recentes = plural(contexto.divergentes, "pendência", "pendências");
  const outras = contexto.pendenciasEmOutras;
  const ultima = contexto.divergentes ? `tem ${recentes}` : "está sem pendências";
  const demais = outras ? `Há ${plural(outras, "pendência", "pendências")} nas demais.` : "As demais estão sem pendências.";
  return `A conciliação mais recente de ${contexto.mes} ${ultima}. ${demais}`;
}

const temPendencia = (contexto: Contexto) => contexto.divergentes > 0 || (contexto.pendenciasEmOutras ?? 0) > 0;

function aprovacoes(mes: string, quantidade: number): string {
  return `Em ${mes}, ${plural(quantidade, "decisão aguarda", "decisões aguardam")} aprovação.`;
}

export function saudacao(contexto: Contexto): string {
  if (contexto.limitacao) return `${contexto.limitacao} Confira o mês em Fechamentos.`;
  if (contexto.aguardandoAprovacao) {
    const espera = aprovacoes(contexto.mes, contexto.aguardandoAprovacao);
    return temPendencia(contexto) ? `${saudacao({ ...contexto, aguardandoAprovacao: 0 })} ${espera}` : espera;
  }
  if (contexto.pendenciasEmOutras !== undefined) return pendenciasDoMes(contexto);
  if (contexto.divergentes === 0 && contexto.naoLidas.length) return naoLidas(contexto).trim();
  if (contexto.divergentes === 0) {
    return `${contexto.Mes} está ${formatarPercentual(contexto.taxa)} conciliado. Nenhuma pendência.`;
  }
  const maisComum = [...contexto.grupos].sort((a, b) => b.quantidade - a.quantidade)[0];
  const sobra =
    contexto.divergentes === 1
      ? `Sobrou 1 pendência, em “${maisComum.rotulo}”`
      : `Sobraram ${plural(contexto.divergentes, "pendência", "pendências")}, a maior parte em “${maisComum.rotulo}”`;
  return `${contexto.Mes} está ${formatarPercentual(contexto.taxa)} conciliado. ${sobra}.`;
}

/** Os atalhos embaixo da conversa, os do design com os números de agora. */
export function sugestoes(contexto: Contexto): string[] {
  if (contexto.limitacao) return ["O que falta para fechar?"];
  return [
    contexto.valorAberto > 0 ? `Por que sobrou ${formatarMoedaCurta(contexto.valorAberto)}?` : null,
    `Resumo de ${contexto.mes}`,
    "O que falta para fechar?",
    contexto.maior ? "Explique a maior divergência" : null,
  ].filter((item): item is string => item !== null);
}

/**
 * A resposta do roteiro sobre o mês, ou null quando a pergunta não é dele (vai ao assistente da Central).
 * Sobre um mês que não é o do contexto, diz que só lê a conciliação mais recente.
 */
export function responder(pergunta: string, contexto: Contexto, assunto = assuntoDoMes(pergunta, contexto.mes)): Resposta | null {
  if (assunto === null) return null;
  const outroMes = respostaDeOutroMes(pergunta, contexto);
  if (outroMes) return outroMes;
  if (contexto.limitacao) {
    return { texto: `${contexto.limitacao} Confira o mês em Fechamentos antes de fechar.`, link: FECHAMENTOS };
  }
  const { Mes, mes } = contexto;
  const varias = contexto.pendenciasEmOutras !== undefined;
  const onde = varias ? `na conciliação mais recente de ${mes}` : `em ${mes}`;

  if (assunto === "explicar") {
    if (!contexto.maior) return { texto: `Nenhuma divergência em aberto ${onde}: não há o que explicar.` };
    return { texto: "", explicar: true };
  }

  if (assunto === "tarifas") {
    const tarifas = grupo(contexto, "Tarifa bancária");
    if (!tarifas) return { texto: `Nenhuma tarifa bancária sobrou ${onde}.` };
    return {
      texto: `${plural(tarifas.quantidade, "tarifa bancária", "tarifas bancárias")} ${onde}, somando ${formatarMoedaCurta(tarifas.valor)}. ${tarifas.quantidade === 1 ? "Está" : "Estão"} no extrato do banco e não no extrato do sistema. É a sobra que o Ledgr já sabe explicar, por isso tem categoria própria.`,
      link: { href: tarifas.href, rotulo: "Ver as tarifas" },
    };
  }

  if (assunto === "duplicidades") {
    const duplicadas = grupo(contexto, "Possível duplicidade");
    if (!duplicadas) return { texto: `Nenhuma possível duplicidade ${onde}.` };
    return {
      texto: `${plural(duplicadas.quantidade, "possível duplicidade", "possíveis duplicidades")} ${onde}. É o lançamento que sobrou de um grupo que já formou par: pagamento repetido custa caro, vale conferir primeiro.`,
      link: { href: duplicadas.href, rotulo: "Ver as duplicidades" },
    };
  }

  if (assunto === "fechamento") {
    if (contexto.fechado) return { texto: "Mês fechado.", link: FECHAMENTOS };
    if (contexto.aguardandoAprovacao) {
      const espera = aprovacoes(mes, contexto.aguardandoAprovacao);
      const falta = temPendencia(contexto) ? responder(pergunta, { ...contexto, aguardandoAprovacao: 0 }, assunto) : null;
      return falta ? { ...falta, texto: `${falta.texto} ${espera}` } : { texto: espera + naoLidas(contexto), link: FECHAMENTOS };
    }
    if (contexto.pendenciasEmOutras !== undefined) {
      const total = contexto.divergentes + contexto.pendenciasEmOutras;
      const orientacao = total > 0
        ? `Revise ${plural(total, "pendência", "pendências")} de ${mes} antes de fechar.`
        : `As conciliações de ${mes} estão sem pendências.`;
      return { texto: `${orientacao}${naoLidas(contexto)} Confira o mês em Fechamentos.`, link: FECHAMENTOS };
    }
    if (contexto.divergentes === 0 && contexto.naoLidas.length === 0) {
      return { texto: `Nada: ${mes} está pronto para fechar.`, link: FECHAMENTOS };
    }
    if (contexto.divergentes === 0) {
      return { texto: `Nenhuma pendência.${naoLidas(contexto)}`, link: { href: EXTRATOS_COM_PROBLEMA, rotulo: "Ver os extratos" } };
    }
    const maisCaro = [...contexto.grupos].sort((a, b) => b.valor - a.valor || b.quantidade - a.quantidade)[0];
    const peso =
      maisCaro.valor > 0 && contexto.valorAberto > 0
        ? `: ${plural(maisCaro.quantidade, "linha", "linhas")}, ${formatarMoedaCurta(maisCaro.valor)} dos ${formatarMoedaCurta(contexto.valorAberto)} em aberto`
        : `: ${plural(maisCaro.quantidade, "linha", "linhas")}`;
    return {
      texto: `${contexto.divergentes === 1 ? "Falta" : "Faltam"} ${plural(contexto.divergentes, "decisão sua", "decisões suas")}. Comece por “${maisCaro.rotulo}”${peso}.${naoLidas(contexto)}`,
      link: { href: maisCaro.href, rotulo: "Revisar" },
    };
  }

  if (assunto === "pendencias") {
    if (varias && contexto.divergentes === 0) {
      return { texto: pendenciasDoMes(contexto), link: { href: "/dashboard", rotulo: "Ver conciliações" } };
    }
    if (contexto.divergentes === 0) return { texto: "Nenhuma pendência." };
    const partes = contexto.grupos.map(
      (item) =>
        `${item.rotulo}: ${formatarInteiro(item.quantidade)}${item.valor > 0 ? ` (${formatarMoedaCurta(item.valor)})` : ""}`,
    );
    const inicio =
      contexto.valorAberto > 0
        ? `Os ${formatarMoedaCurta(contexto.valorAberto)} em aberto saem de ${plural(contexto.divergentes, "linha", "linhas")}`
        : sobraSemDinheiro(contexto.divergentes);
    const escopo = varias ? `${pendenciasDoMes(contexto)} Detalhes da mais recente. ` : "";
    return { texto: `${escopo}${inicio}. ${lista(partes)}.`, link: { href: contexto.caminho, rotulo: "Abrir a lista" } };
  }

  if (assunto === "resumo") {
    const aberto =
      contexto.valorAberto > 0
        ? ` Ficaram ${formatarMoedaCurta(contexto.valorAberto)} em aberto, em ${plural(contexto.divergentes, "linha", "linhas")}.`
        : contexto.divergentes > 0
          ? ` ${sobraSemDinheiro(contexto.divergentes)}.`
          : varias ? "" : " Nada ficou em aberto.";
    const escopo = varias ? `${pendenciasDoMes(contexto)} Na mais recente` : Mes;
    return {
      texto: `${escopo}: ${plural(contexto.processados, "lançamento", "lançamentos")}. ${plural(contexto.batidos, "conciliado automaticamente", "conciliados automaticamente")} (${formatarPercentual(contexto.taxaDoMotor ?? contexto.taxa)}).${aberto}${naoLidas(contexto)}`,
      link: { href: contexto.caminho, rotulo: "Abrir a conciliação" },
    };
  }

  return null;
}

/** Quando o assistente da Central está fora do ar: o que o roteiro sabe responder. */
export function foraDoRoteiro(contexto: Contexto): string {
  return `Por enquanto eu respondo sobre ${contexto.mes}: o resumo, o que sobrou, o que falta para fechar, tarifas e duplicidades. Para entender uma linha, peça para eu explicar a maior divergência. Para o passo a passo de cada tela, veja a Central de ajuda.`;
}
