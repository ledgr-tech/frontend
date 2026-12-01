import { cookies, headers } from "next/headers";
import { ehUuid } from "./rotas";
import { empresaDaRequisicao } from "./rotas-servidor";
import { lerToken } from "./token";

/**
 * Único ponto de contato com o backend (FastAPI). Roda **só no servidor**:
 * quem chama são Server Actions e Server Components, nunca o navegador.
 *
 * O motivo é o token. O JWT vive num cookie httpOnly e, pela decisão de
 * arquitetura da Sprint 2, não pode ser exposto ao JavaScript do client — então
 * a chamada com `Authorization: Bearer` acontece deste lado e o navegador só vê
 * o resultado. (A decisão original falava em "rota proxy"; Server Action entrega
 * a mesma propriedade com menos peça móvel, e sem abrir um caminho genérico
 * pro backend.)
 */

const URL_BASE = process.env.LEDGR_API_URL ?? "http://localhost:8000";

/**
 * Quanto uma chamada espera antes de desistir, quando quem chama não deu prazo. Sem isso, um
 * backend que aceita a conexão e não responde prende a tela até a hospedagem cortar. As leituras
 * voltam em menos de um segundo; 30 s cobre a partida a frio do Railway com folga. O estouro
 * chega como `DOMException` "TimeoutError".
 */
export const PRAZO_PADRAO_MS = 30_000;

/** Nomes de cookie do NextAuth v5 — o prefixo `__Secure-` aparece sob https. */
const COOKIES_SESSAO = ["__Secure-authjs.session-token", "authjs.session-token"];

export class ErroBackend extends Error {
  constructor(
    readonly status: number,
    readonly detalhe: string,
    /** Num 422 do FastAPI, os campos do corpo que não passaram na validação. */
    readonly campos: string[] = [],
    /** A `msg` de cada campo desse 422, para quando o campo sozinho não diz o motivo (o CNPJ na Receita, #119). */
    readonly mensagens: Record<string, string> = {},
    /** O `Retry-After` de um 429, em segundos, quando o backend manda (o limite de convites por hora). */
    readonly segundosParaTentar?: number,
    /** A lista `erros` de um 422 que traz `detail` em texto (a importação via IA, backend #172): um item por campo errado. */
    readonly erros: { caminho: string; lancamento: number | null; mensagem: string }[] = [],
    /** O `codigo` do corpo, quando o backend manda um (o `conta_inativa` do backend #156). */
    readonly codigo?: string,
    /** O `total_erros` desse mesmo 422: a lista `erros` para em 50, e este conta todos. */
    readonly totalErros?: number,
  ) {
    super(detalhe);
    this.name = "ErroBackend";
  }
}

/**
 * A conta inativa (backend #156) recusa toda escrita com 403, mas não é falta de papel: o `detalhe`
 * dela já diz o que houve e o que fazer, e as telas o mostram no lugar do texto de papel.
 */
export function ehContaInativa(erro: unknown): erro is ErroBackend & { codigo: "conta_inativa" } {
  return erro instanceof ErroBackend && erro.codigo === "conta_inativa";
}

const COOKIE_CONTA_INATIVA = "ledgr-conta-inativa";

/**
 * O `GET /me` não diz que a conta está inativa: só a escrita recusada diz. O cookie leva o aviso à
 * barra de cima, porque gravar cookie numa Server Action já renderiza o layout de novo. A primeira
 * escrita que passar apaga o cookie (passam também as da própria pessoa, como as preferências; a
 * recusa seguinte grava de novo).
 * ponytail: dura 10 min depois da última recusa, porque nada avisa a reativação. Com um campo no
 * `GET /me`, ler dele e apagar isto.
 */
async function lembrarContaInativa(inativa: boolean): Promise<void> {
  try {
    const pote = await cookies();
    if (inativa) {
      pote.set(COOKIE_CONTA_INATIVA, "1", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 600,
      });
    } else if (pote.has(COOKIE_CONTA_INATIVA)) {
      pote.delete(COOKIE_CONTA_INATIVA);
    }
  } catch {
    // renderizando uma página não se grava cookie: fica só o texto do erro
  }
}

/**
 * O cookie é do navegador, não da conta: quem entra ou sai começa sem o aviso (o `events` do `auth.ts`),
 * ou a recusa de um convite, ou a conta de quem usou o navegador antes, apareceria em outra conta.
 */
export async function esquecerContaInativa(): Promise<void> {
  await lembrarContaInativa(false);
}

/** Para o layout: houve uma escrita recusada por conta inativa há pouco. */
export async function contaRecusouPorInativa(): Promise<boolean> {
  return (await cookies()).has(COOKIE_CONTA_INATIVA);
}

/**
 * O valor do cookie já **é** o JWT que o backend espera: `auth.ts` troca o
 * encode do NextAuth pra HS256. Sem essa troca precisaria decodificar o JWE e
 * reassinar aqui.
 */
async function tokenDaSessao(): Promise<string | null> {
  const pote = await cookies();
  for (const nome of COOKIES_SESSAO) {
    const valor = pote.get(nome)?.value;
    if (valor) return valor;
  }
  return null;
}

/**
 * O e-mail do token que vai no Bearer, com a assinatura conferida; null sem sessão válida. A trava da
 * conta de demonstração lê daqui, e não do `auth()`: ele lê os cookies de outro jeito, e com dois no
 * navegador a trava via uma conta enquanto o backend recebia a outra.
 */
export async function emailDaSessao(): Promise<string | null> {
  const token = await tokenDaSessao();
  return (token && (await lerToken(token))?.email) || null;
}

/**
 * O backend limita `/login`, `/register` e `/senha/*` por IP (backend #64), e quem chama é este
 * servidor: sem repassar o IP do navegador, o backend vê o da Vercel, o mesmo para todo mundo, e
 * dez senhas erradas de uma pessoa travam o login de todos. Ele só confia no IP repassado quando
 * vem com `LEDGR_SEGREDO_PROXY`, o segredo que os dois lados guardam (nunca `NEXT_PUBLIC_`).
 * Na Vercel, `x-real-ip` e `x-forwarded-for` são escritos por ela, não pelo navegador.
 */
async function ipDoNavegador(cabecalhos: Headers): Promise<void> {
  const segredo = process.env.LEDGR_SEGREDO_PROXY;
  if (!segredo) return;
  let ip: string | undefined;
  try {
    const requisicao = await headers();
    ip = requisicao.get("x-real-ip")?.trim() || requisicao.get("x-forwarded-for")?.split(",")[0]?.trim();
  } catch {
    // fora de uma requisição (o build, por exemplo): segue sem repassar
    return;
  }
  if (!ip) return;
  cabecalhos.set("X-Ledgr-IP-Cliente", ip);
  cabecalhos.set("X-Ledgr-Segredo-Proxy", segredo);
}

/** Só o formato em segundos: o backend nunca manda a data HTTP. */
function segundosDoRetryAfter(resposta: Response): number | undefined {
  const valor = Number(resposta.headers.get("Retry-After"));
  return Number.isInteger(valor) && valor > 0 ? valor : undefined;
}

export const MUITAS_TENTATIVAS = "Muitas tentativas seguidas. Espere um pouco e tente de novo.";

async function erroDaResposta(resposta: Response): Promise<ErroBackend> {
  const segundos = segundosDoRetryAfter(resposta);
  try {
    const corpo = await resposta.json();
    // FastAPI manda `{detail: "..."}`; num 422 de validação, `detail` é uma
    // lista de objetos, que não serve pra mostrar na tela — dela sai só quais
    // campos do corpo falharam (`loc: ["body", "<campo>"]`).
    if (typeof corpo?.detail === "string") {
      const erros = Array.isArray(corpo.erros)
        ? corpo.erros.filter((e: { mensagem?: unknown }) => typeof e?.mensagem === "string")
        : [];
      const codigo = typeof corpo.codigo === "string" ? corpo.codigo : undefined;
      const totalErros = Number.isInteger(corpo.total_erros) ? corpo.total_erros : undefined;
      return new ErroBackend(resposta.status, corpo.detail, [], {}, segundos, erros, codigo, totalErros);
    }
    if (Array.isArray(corpo?.detail)) {
      const itens: { loc: unknown[]; msg?: unknown }[] = corpo.detail.filter(
        (item: { loc?: unknown[] }) => item?.loc?.[0] === "body",
      );
      const campos = itens.map((item) => String(item.loc[1]));
      const mensagens: Record<string, string> = {};
      for (const item of itens) {
        if (typeof item.msg === "string") mensagens[String(item.loc[1])] ??= item.msg;
      }
      return new ErroBackend(resposta.status, `O servidor respondeu ${resposta.status}.`, campos, mensagens);
    }
  } catch {
    // resposta sem corpo JSON (502 do proxy, timeout do Railway)
  }
  const detalhe =
    resposta.status === 429 ? MUITAS_TENTATIVAS : `O servidor respondeu ${resposta.status}.`;
  return new ErroBackend(resposta.status, detalhe, [], {}, segundos);
}

type Opcoes = RequestInit & {
  corpo?: FormData | object;
  /**
   * Sem Bearer: o `/login` e o `/register`, que é onde a sessão nasce, e a
   * recuperação de senha (`/senha/*`), de quem não consegue entrar.
   */
  publica?: boolean;
  /**
   * A empresa ativa (UUID) desta chamada, que vence a do pedido. Quem não passa pelo proxy (o CSV, uma Route
   * Handler em `/api`) a informa aqui; as demais a recebem do `x-ledgr-empresa` que o proxy deixou no pedido.
   */
  empresa?: string;
  /**
   * Uma rota com token que também limita por IP (o resgate do código de ativação, backend #284): repassa o
   * IP do navegador como nas públicas. Sem isso, o backend vê o IP da Vercel e todos dividem o mesmo limite.
   */
  ipDoCliente?: boolean;
};

/** A requisição com o Bearer da sessão; erro do backend vira `ErroBackend`. */
async function requisitar(caminho: string, init: Opcoes = {}): Promise<Response> {
  const { corpo, publica, empresa, next, ipDoCliente, ...resto } = init;
  // cache só em rota pública e com revalidação por tempo (a landing): o que tem token nunca vai para o cache
  const emCache = !!publica && typeof next?.revalidate === "number" && next.revalidate > 0;
  const cabecalhos = new Headers(resto.headers);
  if (!publica) {
    const token = await tokenDaSessao();
    if (!token) throw new ErroBackend(401, "Sessão expirada.");
    cabecalhos.set("Authorization", `Bearer ${token}`);
    // a empresa da aba, conferida no backend a cada chamada (ADR-019); as rotas da conta a ignoram
    const ativa = empresa ?? (await empresaDaRequisicao());
    if (ativa && ehUuid(ativa)) cabecalhos.set("X-Ledgr-Empresa", ativa);
    if (ipDoCliente) await ipDoNavegador(cabecalhos);
  } else if (!emCache) {
    // as rotas logadas limitam pelo token; o IP só importa onde ainda não há sessão. Na resposta em
    // cache ele não vai: os cabeçalhos entram na chave do cache, e cada visitante teria a sua entrada
    await ipDoNavegador(cabecalhos);
  }

  let body: BodyInit | undefined;
  if (corpo instanceof FormData) {
    // sem Content-Type de propósito: o fetch precisa gerar o boundary do multipart
    body = corpo;
  } else if (corpo !== undefined) {
    cabecalhos.set("Content-Type", "application/json");
    body = JSON.stringify(corpo);
  }

  const resposta = await fetch(`${URL_BASE}${caminho}`, {
    ...resto,
    headers: cabecalhos,
    body,
    ...(emCache ? { next } : { cache: "no-store" as const }),
    signal: resto.signal ?? AbortSignal.timeout(PRAZO_PADRAO_MS),
  });

  if (!resposta.ok) {
    const erro = await erroDaResposta(resposta);
    if (ehContaInativa(erro)) await lembrarContaInativa(true);
    throw erro;
  }
  if ((resto.method ?? "GET").toUpperCase() !== "GET") await lembrarContaInativa(false);
  return resposta;
}

export async function chamarBackend<T>(caminho: string, init: Opcoes = {}): Promise<T> {
  const resposta = await requisitar(caminho, init);
  if (resposta.status === 204) return undefined as T;
  return (await resposta.json()) as T;
}

/**
 * Para arquivo (o CSV da conciliação): a resposta vem crua, para quem chama
 * repassar os bytes. Ler como texto descartaria o BOM do UTF-8, e sem ele o
 * Excel abre os acentos quebrados.
 */
export async function baixarDoBackend(caminho: string, opcoes: { empresa?: string } = {}): Promise<Response> {
  return requisitar(caminho, opcoes);
}
