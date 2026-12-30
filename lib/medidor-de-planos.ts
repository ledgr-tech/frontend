import { planosDoTeste, type PlanoId } from "./assinatura";

/**
 * A escolha guiada do plano: a pessoa diz quantas conciliações faz por mês e a tela indica o plano. A
 * conta é a do Cap. V da landing, e o plano escolhido lá abre a Assinatura da conta que ainda não tem um.
 *
 * Os tetos (TETO, e o `volume` de lib/planos.ts) espelham as variáveis LIMITE_CONCILIACOES_* do
 * backend, que são as que valem: quem mudar uma precisa mudar a outra.
 *
 * shortcut: acima de 125 por mês é o Volume, combinado com a equipe, e a régua para em 200 ("ou mais").
 * Se um plano com preço voltar acima do Avançado, ele ganha a sua faixa aqui.
 */

/** Os passos do medidor, em conciliações por mês; o último quer dizer "ou mais". */
export const PASSOS = [1, 3, 5, 8, 10, 15, 20, 30, 40, 50, 70, 90, 110, 125, 150, 200];
export const ULTIMO_PASSO = PASSOS.length - 1;
/** Começa em 30: no Padrão, o plano em destaque. */
export const PASSO_INICIAL = PASSOS.indexOf(30);

/** As marcas da régua: o teto de cada plano e o fim. */
export const MARCAS: [passo: number, rotulo: string][] = [
  [PASSOS.indexOf(10), "10"],
  [PASSOS.indexOf(50), "50"],
  [PASSOS.indexOf(125), "125"],
  [PASSOS.indexOf(200), "200+"],
];

export type Indicado = PlanoId | "volume";

/** O evento com que um perfil de "Para quem é" põe a régua da landing no plano dele (o `detail` é o plano). */
export const ESCOLHER_PLANO = "ledgr:escolher-plano";

const TETO: Record<Indicado, number> = { essencial: 10, padrao: 50, avancado: 125, volume: 200 };

export function planoDoVolume(conciliacoes: number): Indicado {
  if (conciliacoes <= TETO.essencial) return "essencial";
  if (conciliacoes <= TETO.padrao) return "padrao";
  if (conciliacoes <= TETO.avancado) return "avancado";
  return "volume";
}

/** O passo do medidor no teto do plano, que é também a marca que acende: o "ou escolha outro" leva até ele. */
export function passoDoPlano(plano: Indicado): number {
  return PASSOS.indexOf(TETO[plano]);
}

/** O volume num ponto qualquer do medidor (que desliza entre os passos), arredondado de 1 em 1. */
export function volumeDoPasso(passo: number): number {
  const i = Math.min(Math.floor(passo), ULTIMO_PASSO - 1);
  return Math.round(PASSOS[i] + (PASSOS[i + 1] - PASSOS[i]) * (passo - i));
}

/** A unidade do medidor: "conciliação" só quando é uma. */
export const unidade = (volume: number) => (volume === 1 ? "conciliação" : "conciliações");

export function rotuloDoVolume(passo: number): string {
  return volumeDoPasso(passo).toLocaleString("pt-BR") + (passo === ULTIMO_PASSO ? "+" : "");
}

/** O que cada plano é e inclui. A conexão segue PLANOS_COM_MCP do backend. O assistente é um recurso separado. */
export const DETALHES: Record<Indicado, { para: string; itens: [texto: string, emBreve?: true][]; tag?: string }> = {
  essencial: {
    para: "Para a empresa que concilia o próprio banco.",
    itens: [["Conciliação banco × sistema, com o motivo de cada diferença"], ["Fechamento do mês com relatório em PDF"], ["Histórico das conciliações"], ["Convites para a equipe"]],
  },
  padrao: {
    para: "Para o escritório que concilia os clientes.",
    itens: [["Tudo do Essencial"], ["Empresas clientes, cada uma com os seus extratos"], ["Conexão com o ChatGPT e o Claude"]],
    tag: "Para escritórios",
  },
  avancado: {
    para: "Para o escritório com equipe.",
    itens: [["Tudo do Padrão"], ["Assistente de IA no Ledgr", true], ["Conexão com o ChatGPT e o Claude"]],
  },
  volume: {
    para: "Acima de 125 conciliações por mês, para a indústria e quem concilia muitos bancos, o plano e o preço são combinados com a gente.",
    itens: [["Tudo do Avançado"], ["Conexão com o ChatGPT e o Claude"], ["Assistente de IA no Ledgr", true]],
  },
};

export const CONTATO = "ledgrtech@gmail.com";

// o plano escolhido na landing, guardado no navegador até a Assinatura: o endereço não passa pelo cadastro
const CHAVE = "ledgr:plano-escolhido";

export function lembrarPlano(plano: PlanoId) {
  try {
    sessionStorage.setItem(CHAVE, plano);
  } catch {
    // sem armazenamento (aba privada), a Assinatura abre no Padrão
  }
}

/** O plano que a pessoa escolheu na landing, se for um dos planos do teste. */
export function planoLembrado(): PlanoId | null {
  try {
    const plano = sessionStorage.getItem(CHAVE);
    return planosDoTeste().some((p) => p.id === plano) ? (plano as PlanoId) : null;
  } catch {
    return null;
  }
}
