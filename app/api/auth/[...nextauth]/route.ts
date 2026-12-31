import type { NextRequest } from "next/server";
import { handlers } from "@/auth";
import { COOKIE_NAO_MANTER_GOOGLE } from "@/lib/google";

export const { POST } = handlers;

/** O cookie da sessão com valor; o vazio é o NextAuth apagando um pedaço antigo, e fica como veio. */
const COOKIE_DA_SESSAO = /^(?:__Secure-)?authjs\.session-token(?:\.\d+)?=[^;]/;

/**
 * Na volta do Google quem grava a sessão é o NextAuth, nesta resposta e sempre com prazo. Para quem desmarcou
 * "Manter sessão ativa", o prazo sai do cookie e ela termina com o navegador, como em `tornarCookieDeSessao`.
 */
export async function GET(pedido: NextRequest): Promise<Response> {
  const resposta = await handlers.GET(pedido);
  if (!pedido.nextUrl.pathname.endsWith("/callback/google") || !pedido.cookies.has(COOKIE_NAO_MANTER_GOOGLE)) return resposta;
  const cabecalhos = new Headers(resposta.headers);
  cabecalhos.delete("set-cookie");
  for (const cookie of resposta.headers.getSetCookie()) {
    cabecalhos.append("set-cookie", COOKIE_DA_SESSAO.test(cookie) ? cookie.replace(/;\s*(?:expires|max-age)=[^;]*/gi, "") : cookie);
  }
  return new Response(resposta.body, { status: resposta.status, statusText: resposta.statusText, headers: cabecalhos });
}
