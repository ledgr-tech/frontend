import { analisarCsv, type Analise } from "@/lib/csv-extrato";
import { enviarExtrato, situacaoDoExtrato, type Falha, type Resultado, type SituacaoExtrato } from "./acoes";
import { lerBytes } from "./nova/ler-arquivo";
import { periodo } from "../saldo";

/**
 * O envio de um extrato, do arquivo escolhido até ele lido pelo backend. Mora fora
 * das telas porque duas o fazem: a de nova conciliação (os dois extratos) e a
 * janela de nova versão da comparação (só o do sistema). Não é Server Action: roda
 * no navegador e chama as actions.
 */

// A Server Action lançou em vez de devolver um Resultado: corpo grande demais,
// rede caída ou deploy novo no meio ("Failed to find Server Action"). Recarregar
// resolve os dois últimos.
export const ERRO_SEM_RESPOSTA = "Não foi possível enviar agora. Recarregue a página e tente de novo.";

// O upload responde na hora com `status: "pendente"` e o parsing roda em
// background, então o resultado só aparece consultando de novo.
const INTERVALO_CONSULTA_MS = 1500;
const ESPERA_MAXIMA_MS = 90_000;
export const DEMORA_PROCESSAMENTO = "O processamento demorou mais que o esperado. Tente de novo em instantes.";

const TERMINAIS: readonly SituacaoExtrato["status"][] = [
  "concluido",
  "concluido_com_erros",
  "erro",
];

export type Etapa = "ocioso" | "conferindo" | "enviando" | "processando" | "conciliando";

export const RECADO: Record<Exclude<Etapa, "ocioso">, string> = {
  conferindo: "Conferindo os arquivos…",
  enviando: "Enviando os extratos…",
  processando: "Lendo os lançamentos…",
  conciliando: "Comparando banco e sistema…",
};

// a linha menor sob o recado: o que o sistema faz naquela etapa, sem prometer o que não faz
export const DETALHE: Record<Exclude<Etapa, "ocioso">, string> = {
  conferindo: "Vendo se colunas e datas estão no formato certo",
  enviando: "Mandando os arquivos para o servidor",
  processando: "Separando data, descrição e valor de cada linha",
  conciliando: "Vendo o que está correto e o que precisa da sua decisão",
};

function esperar(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Evita o piscar do palco sem esperar que a animação inteira termine em cada envio.
const MINIMO_POR_ETAPA_MS = 350;

/** Marca agora como o início da etapa na tela. */
export function marcarEtapa(inicio: { current: number }) {
  inicio.current = Date.now();
}

/** Espera o que falta para a etapa que começou em `inicio` ter ficado o mínimo na tela. */
export function segurarEtapa(inicio: { current: number }) {
  return esperar(Math.max(0, MINIMO_POR_ETAPA_MS - (Date.now() - inicio.current)));
}

export type Origem = "banco" | "sistema";

/** PDF no envio padrão: o relatório do sistema entra por Importar via IA, não pela folha. */
export function ehPdf(arquivo: File): boolean {
  return arquivo.name.toLowerCase().endsWith(".pdf") || arquivo.type === "application/pdf";
}

/**
 * O mesmo arquivo escolhido nos dois lados. Nome, tamanho e data de modificação
 * identificam o arquivo que a pessoa pegou de novo; o conteúdo igual de dois
 * exports diferentes (banco e sistema) continua sendo uma conciliação válida.
 */
export function mesmoArquivo(a: File, b: File): boolean {
  return a === b || (a.name === b.name && a.size === b.size && a.lastModified === b.lastModified);
}

/** Um CSV que o backend não lê como está, esperando a pessoa apontar as colunas. */
export type Pendente = {
  origem: Origem;
  arquivo: File;
  analise: Extract<Analise, { motivo: "colunas" | "formato" }>;
};

// o que cada lado aceita: o banco exporta OFX ou CSV; o ERP, CSV. O PDF de lançamentos do ERP
// espera o spike do backend (#84), que decide até 13/10 se ele entra no MVP.
const FORMATOS: Record<Origem, string> = { banco: "OFX ou CSV", sistema: "CSV" };

/** O que o backend deixa saber de um extrato que ele recusou inteiro. */
export function motivoDaRecusa(situacao: SituacaoExtrato): string {
  const [primeira] = situacao.erros;
  if (primeira) {
    // sem dizer quantas linhas passaram: no arquivo com erros demais, quase todas podem estar certas (#693)
    return `O extrato do ${situacao.origem} não foi importado (linha ${primeira.identificador}: ${primeira.motivo}).`;
  }
  // erro do arquivo inteiro: o backend não grava o motivo, só o status
  return `O servidor não conseguiu ler o extrato do ${situacao.origem}. Confira se é o arquivo certo, exportado em ${FORMATOS[situacao.origem]}.`;
}

/**
 * O período de cada extrato, escrito para a tela, quando os dois não têm nenhum dia em comum: quase sempre é um
 * arquivo do mês errado (#676). Null se eles se cruzam ou se falta o período de um lado.
 */
export function periodosSemDiaEmComum(banco: SituacaoExtrato, sistema: SituacaoExtrato): Record<Origem, string> | null {
  if (!banco.periodo_inicio || !banco.periodo_fim || !sistema.periodo_inicio || !sistema.periodo_fim) return null;
  // AAAA-MM-DD ordena como texto
  if (banco.periodo_inicio <= sistema.periodo_fim && sistema.periodo_inicio <= banco.periodo_fim) return null;
  return {
    banco: periodo(banco.periodo_inicio, banco.periodo_fim),
    sistema: periodo(sistema.periodo_inicio, sistema.periodo_fim),
  };
}

export function subir(arquivo: File, origem: Origem) {
  const dados = new FormData();
  dados.append("arquivo", arquivo);
  // O campo que trava a integração (issue #20): obrigatório e sem default no
  // backend — ausente, o FastAPI devolve 422 antes de olhar o arquivo.
  dados.append("origem", origem);
  return enviarExtrato(dados);
}

async function consultar(id: string) {
  try {
    return await situacaoDoExtrato(id);
  } catch {
    return { ok: false, status: 0, erro: "Não foi possível consultar o extrato. Tente de novo." } as const;
  }
}

// Vive apenas na tela deste par e empresa. Nunca persiste arquivos nem ids entre sessões.
export type Enviados = Partial<Record<Origem, { arquivo: File; id: string }>>;

export type EnvioConfirmado = { extratoId: string; leitura?: SituacaoExtrato };

export async function enviarSeNecessario(
  arquivo: File, origem: Origem, enviados: Enviados, vivo: () => boolean,
): Promise<Resultado<EnvioConfirmado> | null> {
  const anterior = enviados[origem];
  if (anterior?.arquivo === arquivo) {
    // Confirmar que o id ainda existe antes de mandar o outro lado. Só o 404 e a leitura que terminou em erro (a pessoa
    // clicou de novo, e a falha pode ter sido passageira) permitem substituí-lo.
    const atual = await aguardarProcessamento(anterior.id, vivo);
    if (!vivo()) return null;
    if (!atual) return { ok: false, status: 504, erro: DEMORA_PROCESSAMENTO };
    if (!("ok" in atual)) {
      if (atual.status !== "erro") return { ok: true, dados: { extratoId: anterior.id, leitura: atual } };
    } else if (atual.status !== 404) return atual;
    delete enviados[origem];
  }
  if (!vivo()) return null;
  // Sem id de resposta não dá para distinguir um envio perdido de uma gravação já feita (#339).
  // A repetição de um POST nunca é automática.
  const incerto: Falha = {
    ok: false, status: 0,
    erro: `Não foi possível confirmar o envio de “${arquivo.name}”. Confira em Extratos se ele já chegou antes de reenviar.`,
  };
  try {
    const resposta = await subir(arquivo, origem);
    if (resposta.ok) enviados[origem] = { arquivo, id: resposta.dados.extratoId };
    else if (resposta.status === 0 || resposta.status === 504) return { ...incerto, status: resposta.status };
    return resposta;
  } catch {
    return incerto;
  }
}

/** Consulta até o parsing terminar. Devolve null se desistiu de esperar (ou a tela saiu). */
export async function aguardarProcessamento(
  extratoId: string,
  vivo: () => boolean,
): Promise<SituacaoExtrato | Falha | null> {
  const limite = Date.now() + ESPERA_MAXIMA_MS;
  let falhasSeguidas = 0;
  while (vivo() && Date.now() < limite) {
    const resposta = await consultar(extratoId);
    if (!vivo()) return null;
    if (!resposta.ok) {
      // Só consultas são repetidas. Autorização, arquivo ausente e limite de uso voltam à tela.
      if (![0, 408, 500, 502, 503, 504].includes(resposta.status) || ++falhasSeguidas > 2) return resposta;
    } else {
      falhasSeguidas = 0;
      if (TERMINAIS.includes(resposta.dados.status)) return resposta.dados;
    }
    await esperar(Math.min(INTERVALO_CONSULTA_MS, Math.max(0, limite - Date.now())));
  }
  return null;
}

async function analisarArquivo(arquivo: File): Promise<Analise> {
  const bytes = await lerBytes(arquivo);
  if (bytes.byteLength < 256 * 1024 || typeof Worker === "undefined") return analisarCsv(bytes);
  let worker: Worker | undefined;
  try {
    worker = new Worker(new URL("./csv.worker.ts", import.meta.url), { type: "module" });
    const leitor = worker;
    return await new Promise<Analise>((resolve, reject) => {
      leitor.onmessage = (evento: MessageEvent<Analise>) => resolve(evento.data);
      leitor.onerror = leitor.onmessageerror = () => reject(new Error("Falha no leitor de CSV"));
      leitor.postMessage(bytes, [bytes.buffer]);
    });
  } catch {
    // Um navegador sem suporte ou que bloqueou o script ainda pode importar.
    return analisarCsv(bytes.byteLength ? bytes : await lerBytes(arquivo));
  } finally {
    worker?.terminate();
  }
}

/**
 * O CSV passa pelas regras do backend antes de subir: pronto para subir como está,
 * ilegível (o erro), ou esperando a pessoa apontar as colunas (a importação
 * interrompida). OFX o backend lê direto.
 */
export async function conferirCsv(
  arquivo: File,
  origem: Origem,
): Promise<{ pronto: true } | { pronto: false; erro: string } | { pronto: false; pendente: Pendente }> {
  if (!arquivo.name.toLowerCase().endsWith(".csv")) return { pronto: true };
  const analise = await analisarArquivo(arquivo);
  if (analise.pronto) return { pronto: true };
  if (analise.motivo === "ilegivel") {
    return { pronto: false, erro: `Não foi possível ler "${arquivo.name}": ${analise.mensagem}` };
  }
  return { pronto: false, pendente: { origem, arquivo, analise } };
}
