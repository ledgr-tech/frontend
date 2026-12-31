// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "./route";

const doNextAuth = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ handlers: { GET: doNextAuth, POST: vi.fn() } }));

const PRAZO = "Expires=Wed, 06 Jan 2027 12:00:00 GMT";
const SESSAO = "__Secure-authjs.session-token=cabecalho.corpo.assinatura; Path=/";
const RESTO = "HttpOnly; Secure; SameSite=Lax";
const OUTROS = [
  `__Secure-authjs.pkce.code_verifier=; Max-Age=0; Path=/; ${RESTO}`,
  `__Secure-authjs.session-token.0=; Max-Age=0; Path=/; ${RESTO}`,
  `authjs.callback-url=https%3A%2F%2Fledgr.app; Path=/; ${PRAZO}; ${RESTO}`,
];

beforeEach(() => {
  doNextAuth.mockImplementation(async () => {
    const cabecalhos = new Headers({ location: "https://ledgr.app/visao-geral" });
    for (const cookie of [OUTROS[0], `${SESSAO}; ${PRAZO}; ${RESTO}`, ...OUTROS.slice(1)]) cabecalhos.append("set-cookie", cookie);
    return new Response(null, { status: 302, headers: cabecalhos });
  });
});

const pedir = (acao: string, cookie = "") => GET(new NextRequest(`https://ledgr.app/api/auth/${acao}`, { headers: { cookie } }));

it("na volta do Google sem 'Manter sessão ativa', só o cookie da sessão perde o prazo", async () => {
  const resposta = await pedir("callback/google?code=x", "ledgr-nao-manter-google=1");

  expect(resposta.status).toBe(302);
  expect(resposta.headers.get("location")).toBe("https://ledgr.app/visao-geral");
  expect(resposta.headers.getSetCookie()).toEqual([OUTROS[0], `${SESSAO}; ${RESTO}`, ...OUTROS.slice(1)]);
});

it("com a sessão mantida, ou fora da volta do Google, a resposta do NextAuth segue como veio", async () => {
  for (const [acao, cookie] of [["callback/google?code=x", ""], ["session", "ledgr-nao-manter-google=1"]]) {
    const resposta = await pedir(acao, cookie);
    expect(resposta).toBe(await doNextAuth.mock.results.at(-1)?.value);
    expect(resposta.headers.getSetCookie()).toContain(`${SESSAO}; ${PRAZO}; ${RESTO}`);
  }
});
