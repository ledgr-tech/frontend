/**
 * Checagem pública (#71): um monitor de uptime bate em `/api/saude` e esta função pergunta
 * `GET /health` à API. Sem Bearer, cookie ou cabeçalho de proxy: a rota é anônima e não pode
 * levar credencial. Sem `LEDGR_API_URL`, com falha, timeout (~3 s) ou resposta que não é 2xx,
 * devolve falso. O resultado fica ~10 s para a rota não virar amplificador de carga na API.
 */

export const PRAZO_DA_SAUDE_MS = 3_000;
export const REUSO_DA_SAUDE_MS = 10_000;

let cache: { ok: boolean; ate: number } | null = null;
let emCurso: Promise<boolean> | null = null;

/** Só para os testes: o processo de produção reusa o cache até o prazo. */
export function limparCacheDaSaude() {
  cache = null;
  emCurso = null;
}

function urlDoHealth(): string | null {
  const base = process.env.LEDGR_API_URL?.trim();
  if (!base) return null;
  try {
    const origem = new URL(base);
    if (origem.protocol !== "http:" && origem.protocol !== "https:") return null;
    return new URL("/health", origem).toString();
  } catch {
    return null;
  }
}

async function perguntarAApi(): Promise<boolean> {
  const url = urlDoHealth();
  if (!url) return false;
  try {
    const resposta = await fetch(url, {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      redirect: "manual",
      signal: AbortSignal.timeout(PRAZO_DA_SAUDE_MS),
    });
    return resposta.ok;
  } catch {
    return false;
  }
}

export async function apiEstaBem(): Promise<boolean> {
  const agora = Date.now();
  if (cache && cache.ate > agora) return cache.ok;
  if (emCurso) return emCurso;
  emCurso = perguntarAApi()
    .then((ok) => {
      cache = { ok, ate: Date.now() + REUSO_DA_SAUDE_MS };
      return ok;
    })
    .finally(() => {
      emCurso = null;
    });
  return emCurso;
}
