import { mapaCompleto, type Analise, type Mapa, type Papel } from "./csv-extrato";

/**
 * As colunas que a pessoa apontou num CSV, para já virem preenchidas no próximo arquivo com o mesmo cabeçalho (#730).
 * Ficam no navegador, uma lista por pessoa e por empresa. Do arquivo vai só o resumo do cabeçalho, nunca o texto dele
 * nem célula. Continuam lá depois de Sair, de propósito: a sessão dura 7 dias, e o arquivo é um por mês.
 */

type Parada = Extract<Analise, { motivo: "colunas" | "formato" }>;

/** `inverterDebito` só vem quando a pessoa contrariou o que a coluna de débito sugere; null segue a sugestão do arquivo. */
export type EscolhaDeColunas = { mapa: Mapa; inverterDebito: boolean | null };

type Guardada = EscolhaDeColunas & { cabecalho: string };

const CHAVE = "ledgr:colunas-do-csv";
const MAXIMO = 20;
const PAPEIS: (Papel | null)[] = ["data", "historico", "valor", "sentido", "ignorar", null];

const chaveDe = (dono: string, empresa: string) => `${CHAVE}:${dono.toLowerCase()}:${empresa}`;

async function resumirCabecalho({ delimitador, tabela }: Parada): Promise<string> {
  const texto = JSON.stringify([delimitador, ...tabela.colunas]);
  const resumo = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(resumo), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function ler(chave: string): (Partial<Guardada> | null)[] {
  try {
    const lista: unknown = JSON.parse(window.localStorage.getItem(chave) ?? "[]");
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

/**
 * O guardado vem do navegador, então é conferido antes de valer. Quem reconhece a coluna de débito/crédito é o
 * conteúdo de cada arquivo, não a pessoa: se ela não é a mesma, preencher trocaria o sinal em silêncio.
 */
function serve(mapa: unknown, doArquivo: Mapa): mapa is Mapa {
  return (
    Array.isArray(mapa) &&
    mapa.length === doArquivo.length &&
    mapa.every((papel, i) => PAPEIS.includes(papel) && (papel === "sentido") === (doArquivo[i] === "sentido")) &&
    mapaCompleto(mapa)
  );
}

/** A escolha da última vez para este cabeçalho, ou null: sem ela, sem `dono` (a demonstração) ou sem armazenamento. */
export async function colunasLembradas(dono: string, empresa: string, analise: Parada): Promise<EscolhaDeColunas | null> {
  if (!dono || !empresa) return null;
  try {
    const cabecalho = await resumirCabecalho(analise);
    const achada = ler(chaveDe(dono, empresa)).find((item) => item?.cabecalho === cabecalho);
    if (!achada || !serve(achada.mapa, analise.mapa)) return null;
    const { mapa, inverterDebito } = achada;
    // Até a string "false" inverteria os débitos se fosse usada como um booleano.
    if (inverterDebito !== null && typeof inverterDebito !== "boolean") return null;
    return { mapa, inverterDebito };
  } catch {
    // sem https não há crypto.subtle: só não lembra
    return null;
  }
}

export async function lembrarColunas(dono: string, empresa: string, analise: Parada, escolha: EscolhaDeColunas): Promise<void> {
  if (!dono || !empresa) return;
  try {
    const chave = chaveDe(dono, empresa);
    const nova: Guardada = { cabecalho: await resumirCabecalho(analise), ...escolha };
    const outras = ler(chave).filter((item) => item && item.cabecalho !== nova.cabecalho);
    window.localStorage.setItem(chave, JSON.stringify([nova, ...outras].slice(0, MAXIMO)));
  } catch {
    // aba privada, armazenamento cheio ou bloqueado: a pessoa aponta de novo na próxima vez, como antes
  }
}
