// @vitest-environment node
//
// node, e não jsdom: o `emailDaSessao` confere o token com o jose, que no jsdom recusa a chave (ver lib/token.test.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  baixarDoBackend,
  chamarBackend,
  ehContaInativa,
  emailDaSessao,
  ErroBackend,
  MUITAS_TENTATIVAS,
  SEM_EXPLICACAO,
} from "./backend";
import { assinarToken } from "./token";

// o cookie da sessão é o JWT, e só um token válido segue para o backend: o dos testes é assinado de verdade
process.env.NEXTAUTH_SECRET = "segredo-de-teste-compartilhado-com-o-backend";
const JWT = await assinarToken({
  usuarioId: "u",
  email: "ana@telhacerta.com.br",
  contaId: "e",
  authTime: Math.floor(Date.now() / 1000),
});
const cookie = vi.hoisted(() => ({ valor: undefined as string | undefined, seguro: undefined as string | undefined }));
// nenhuma chamada grava cookie: a conta inativa vem do GET /me (#594)
const aviso = vi.hoisted(() => ({ set: vi.fn() }));
// os cabeçalhos que a Vercel escreve na requisição do navegador; `null` = fora de uma requisição
const requisicao = vi.hoisted(() => ({ cabecalhos: {} as Record<string, string> | null }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (nome: string) => {
      const valor = { "__Secure-authjs.session-token": cookie.seguro, "authjs.session-token": cookie.valor }[nome];
      return valor ? { value: valor } : undefined;
    },
    set: (...args: unknown[]) => aviso.set(...args),
  }),
  headers: async () => {
    if (!requisicao.cabecalhos) throw new Error("`headers` was called outside a request scope.");
    return new Headers(requisicao.cabecalhos);
  },
}));

// "Status;Valor" com o BOM do UTF-8 na frente, como o backend manda o CSV
const BOM = [0xef, 0xbb, 0xbf];
const CSV = new Uint8Array([...BOM, ...new TextEncoder().encode("Status;Valor\r\nMatch exato;10,00\r\n")]);

const fetch = vi.fn();

describe("baixarDoBackend", () => {
  beforeEach(() => {
    cookie.valor = JWT;
    fetch.mockReset();
    vi.stubGlobal("fetch", fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("devolve a resposta crua, com o token no cabeçalho e os bytes intactos", async () => {
    fetch.mockResolvedValue(new Response(CSV, { headers: { "Content-Type": "text/csv; charset=utf-8" } }));

    const resposta = await baixarDoBackend("/conciliacoes/b/exportar");

    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:8000/conciliacoes/b/exportar");
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${JWT}`);
    // sem decodificar como texto: é o que preserva o BOM que o Excel precisa
    expect(new Uint8Array(await resposta.arrayBuffer())).toEqual(CSV);
    expect(resposta.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
  });

  it("sem sessão, recusa antes de chamar o backend", async () => {
    cookie.valor = undefined;

    await expect(baixarDoBackend("/conciliacoes/b/exportar")).rejects.toMatchObject({ status: 401 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("traz o status e o detalhe do erro do backend", async () => {
    fetch.mockResolvedValue(Response.json({ detail: "Extrato não encontrado." }, { status: 404 }));

    const erro = await baixarDoBackend("/conciliacoes/b/exportar").catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroBackend);
    expect(erro).toMatchObject({ status: 404, detalhe: "Extrato não encontrado." });
  });
});

describe("chamarBackend", () => {
  beforeEach(() => {
    cookie.valor = JWT;
    fetch.mockReset();
    vi.stubGlobal("fetch", fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("na chamada pública, vai sem Bearer mesmo sem sessão — é onde a sessão nasce", async () => {
    cookie.valor = undefined;
    fetch.mockResolvedValue(Response.json({ id: "u" }));

    await chamarBackend("/login", { method: "POST", corpo: { email: "a@b.com", senha: "x" }, publica: true });

    const [, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).has("Authorization")).toBe(false);
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
  });

  it("guarda o Retry-After do 429 em segundos", async () => {
    fetch.mockResolvedValue(
      Response.json({ detail: "Limite de convites por hora atingido." }, { status: 429, headers: { "Retry-After": "120" } }),
    );

    await expect(chamarBackend("/empresa/convites", { method: "POST", corpo: {} })).rejects.toMatchObject({
      status: 429,
      segundosParaTentar: 120,
    });
  });

  it("429 sem detail vira MUITAS_TENTATIVAS e mantém o Retry-After", async () => {
    fetch.mockResolvedValue(
      Response.json({ error: "Rate limit exceeded: 5 per 1 minute" }, { status: 429, headers: { "Retry-After": "42" } }),
    );

    const erro = await chamarBackend("/login", { publica: true }).catch((e: unknown) => e);

    expect(erro).toMatchObject({
      detalhe: MUITAS_TENTATIVAS,
      segundosParaTentar: 42,
    });

    fetch.mockResolvedValue(Response.json({ detail: "Limite de requisições excedido." }, { status: 429 }));

    const erroComDetalhe = await chamarBackend("/login", { publica: true }).catch((e: unknown) => e);

    expect(erroComDetalhe).toMatchObject({ detalhe: "Limite de requisições excedido." });
  });

  it("sem explicação do backend, a pessoa lê uma frase comum, e o número fica no registro técnico", async () => {
    fetch.mockResolvedValue(new Response("<html>Bad gateway</html>", { status: 502 }));

    const erro = await chamarBackend("/extratos").catch((e: unknown) => e);

    expect(erro).toMatchObject({ status: 502, detalhe: SEM_EXPLICACAO, message: "O servidor respondeu 502." });
    expect(SEM_EXPLICACAO).not.toMatch(/\d/);
    expect(erro).toMatchObject({ explicado: false });
  });

  it("no 422 em lista, que se repetiria igual, pede para conferir os dados", async () => {
    fetch.mockResolvedValue(Response.json({ detail: [{ type: "value_error", loc: ["body", "email"], msg: "inválido" }] }, { status: 422 }));
    const erro = await chamarBackend("/convites", { method: "POST", corpo: {} }).catch((e: unknown) => e);
    expect(erro).toMatchObject({ detalhe: "Confira os dados e tente de novo.", campos: ["email"], explicado: false, message: "O servidor respondeu 422." });
  });

  it("do 422 do FastAPI, guarda quais campos do corpo foram recusados", async () => {
    fetch.mockResolvedValue(
      Response.json(
        {
          detail: [
            { type: "value_error", loc: ["body", "cnpj"], msg: "Value error, CNPJ inválido" },
            { type: "missing", loc: ["body", "razao_social"], msg: "Field required" },
          ],
        },
        { status: 422 },
      ),
    );

    const erro = await chamarBackend("/register", { method: "POST", corpo: {}, publica: true }).catch(
      (e: unknown) => e,
    );

    expect(erro).toMatchObject({
      status: 422,
      campos: ["cnpj", "razao_social"],
      mensagens: { cnpj: "Value error, CNPJ inválido", razao_social: "Field required" },
    });
  });

  // sem prazo, um backend que aceita a conexão e não responde prende a tela até a hospedagem desistir
  it("sai sempre com um prazo, mesmo quando quem chama não deu um", async () => {
    fetch.mockResolvedValue(Response.json({}));

    await chamarBackend("/execucoes");

    const [, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal!.aborted).toBe(false);
  });

  it("o prazo de quem chama vale no lugar do padrão", async () => {
    fetch.mockResolvedValue(Response.json({}));
    const prazo = new AbortController().signal;

    await chamarBackend("/conciliacoes", { method: "POST", corpo: {}, signal: prazo });

    const [, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(init.signal).toBe(prazo);
  });
});

// O backend limita /login, /register e /senha/* por IP (backend #64), e quem chama é o servidor do
// Next: sem repassar o IP do navegador, uma pessoa errando a senha trava o login de todo mundo.
describe("IP do navegador nas chamadas públicas", () => {
  const SEGREDO = "segredo-de-teste";

  beforeEach(() => {
    cookie.valor = JWT;
    requisicao.cabecalhos = { "x-real-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1, 10.0.0.1" };
    fetch.mockReset();
    fetch.mockResolvedValue(Response.json({}));
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("LEDGR_SEGREDO_PROXY", SEGREDO);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  async function cabecalhosDoLogin() {
    await chamarBackend("/login", { method: "POST", corpo: {}, publica: true });
    const [, init] = fetch.mock.calls[0] as [string, RequestInit];
    return new Headers(init.headers);
  }

  it("manda o IP do x-real-ip junto com o segredo", async () => {
    const cabecalhos = await cabecalhosDoLogin();

    expect(cabecalhos.get("X-Ledgr-IP-Cliente")).toBe("203.0.113.7");
    expect(cabecalhos.get("X-Ledgr-Segredo-Proxy")).toBe(SEGREDO);
  });

  it("sem x-real-ip, usa o primeiro item do x-forwarded-for", async () => {
    requisicao.cabecalhos = { "x-forwarded-for": "198.51.100.1, 10.0.0.1" };

    expect((await cabecalhosDoLogin()).get("X-Ledgr-IP-Cliente")).toBe("198.51.100.1");
  });

  it("sem o segredo configurado, não manda nenhum dos dois", async () => {
    vi.stubEnv("LEDGR_SEGREDO_PROXY", "");

    const cabecalhos = await cabecalhosDoLogin();

    expect(cabecalhos.has("X-Ledgr-IP-Cliente")).toBe(false);
    expect(cabecalhos.has("X-Ledgr-Segredo-Proxy")).toBe(false);
  });

  it("fora de uma requisição (headers() lança), chama o backend sem eles", async () => {
    requisicao.cabecalhos = null;

    const cabecalhos = await cabecalhosDoLogin();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(cabecalhos.has("X-Ledgr-IP-Cliente")).toBe(false);
    expect(cabecalhos.has("X-Ledgr-Segredo-Proxy")).toBe(false);
  });

  it("uma rota com token só leva o IP quando pede (ipDoCliente, o resgate do código), junto com o Bearer", async () => {
    fetch.mockImplementation(async () => Response.json({}));
    await chamarBackend("/assinatura/codigo", { method: "POST", corpo: {}, ipDoCliente: true });
    await chamarBackend("/me");
    const [comIp, semIp] = (fetch.mock.calls as [string, RequestInit][]).map(([, init]) => new Headers(init.headers));
    expect(comIp.get("Authorization")).toBe(`Bearer ${JWT}`);
    expect(comIp.get("X-Ledgr-IP-Cliente")).toBe("203.0.113.7");
    expect(comIp.get("X-Ledgr-Segredo-Proxy")).toBe(SEGREDO);
    expect(semIp.has("X-Ledgr-IP-Cliente")).toBe(false);
  });

  it("uma leitura em cache (a landing) sai sem o IP de quem visita e sem o no-store; as outras, sempre no-store", async () => {
    fetch.mockImplementation(async () => Response.json([]));
    await chamarBackend("/assinatura/precos", { publica: true, next: { revalidate: 600 } });
    const [, emCache] = fetch.mock.calls[0] as [string, RequestInit & { next?: { revalidate: number } }];
    expect(new Headers(emCache.headers).has("X-Ledgr-IP-Cliente")).toBe(false);
    expect(emCache.cache).toBeUndefined();
    expect(emCache.next).toEqual({ revalidate: 600 });

    await chamarBackend("/assinatura/precos", { publica: true });
    expect((fetch.mock.calls[1] as [string, RequestInit])[1].cache).toBe("no-store");

    // com token, ou sem tempo de revalidação, nunca vai para o cache, e a rota pública segue com o IP
    await chamarBackend("/me", { next: { revalidate: 600 } });
    await chamarBackend("/assinatura/precos", { publica: true, next: { revalidate: 0 } });
    for (const [, init] of fetch.mock.calls.slice(2) as [string, RequestInit & { next?: unknown }][]) {
      expect(init.cache).toBe("no-store");
      expect(init.next).toBeUndefined();
    }
    expect(new Headers((fetch.mock.calls[3] as [string, RequestInit])[1].headers).get("X-Ledgr-IP-Cliente")).toBe("203.0.113.7");
  });

  it("sem IP na requisição, não manda o segredo sozinho", async () => {
    requisicao.cabecalhos = {};

    const cabecalhos = await cabecalhosDoLogin();

    expect(cabecalhos.has("X-Ledgr-IP-Cliente")).toBe(false);
    expect(cabecalhos.has("X-Ledgr-Segredo-Proxy")).toBe(false);
  });

  // as rotas logadas limitam pelo token: o segredo não precisa sair nelas
  it("nas chamadas com sessão, não manda", async () => {
    await chamarBackend("/execucoes");

    const [, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).has("X-Ledgr-Segredo-Proxy")).toBe(false);
  });
});

describe("a sessão que segue para o backend", () => {
  beforeEach(() => {
    cookie.valor = JWT;
    requisicao.cabecalhos = {};
    fetch.mockReset();
    fetch.mockImplementation(async () => Response.json({}));
    vi.stubGlobal("fetch", fetch);
  });

  afterEach(() => {
    cookie.seguro = undefined;
    vi.unstubAllGlobals();
  });

  const bearer = () => new Headers((fetch.mock.calls[0] as [string, RequestInit])[1].headers).get("Authorization");

  it("lê o e-mail do mesmo cookie que vai no Bearer, com a assinatura conferida", async () => {
    await chamarBackend("/me");

    expect(await emailDaSessao()).toBe("ana@telhacerta.com.br");
    expect(bearer()).toBe(`Bearer ${JWT}`);
  });

  it("valor malformado é sessão ausente", async () => {
    const malformados = [
      "jwt-de-teste",
      JWT.slice(1),
      JWT.slice(0, -4),
      JWT.slice(0, JWT.lastIndexOf(".") + 1),
      // um caractere ASCII qualquer a mais
      ...Array.from({ length: 128 }, (_, codigo) => String.fromCharCode(codigo) + JWT),
    ];
    for (const valor of malformados) {
      cookie.valor = valor;
      expect(await emailDaSessao()).toBeNull();
      await expect(chamarBackend("/me")).rejects.toMatchObject({ status: 401 });
      await expect(baixarDoBackend("/conciliacoes/b/exportar")).rejects.toMatchObject({ status: 401 });
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("com dois cookies, vale o primeiro que confere, para o e-mail e para o Bearer", async () => {
    cookie.seguro = "jwt-de-teste";
    await chamarBackend("/me");

    expect(await emailDaSessao()).toBe("ana@telhacerta.com.br");
    expect(bearer()).toBe(`Bearer ${JWT}`);
  });

  it("sem cookie, sem sessão", async () => {
    cookie.valor = undefined;

    expect(await emailDaSessao()).toBeNull();
    await expect(chamarBackend("/me")).rejects.toMatchObject({ status: 401 });
  });
});

describe("a empresa ativa nas chamadas ao backend (#169)", () => {
  const A = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
  const B = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

  beforeEach(() => {
    cookie.valor = JWT;
    requisicao.cabecalhos = {};
    fetch.mockReset();
    fetch.mockImplementation(async () => Response.json({}));
    vi.stubGlobal("fetch", fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function enviado(): Headers {
    return new Headers((fetch.mock.calls[0] as [string, RequestInit])[1].headers);
  }

  it("manda X-Ledgr-Empresa com a empresa que o proxy deixou no pedido", async () => {
    requisicao.cabecalhos = { "x-ledgr-empresa": A };
    await chamarBackend("/extratos");
    expect(enviado().get("X-Ledgr-Empresa")).toBe(A);
  });

  it("sem empresa no pedido, não manda o cabeçalho", async () => {
    await chamarBackend("/extratos");
    expect(enviado().has("X-Ledgr-Empresa")).toBe(false);
  });

  it("fora de uma requisição, segue sem o cabeçalho", async () => {
    requisicao.cabecalhos = null;
    await chamarBackend("/extratos");
    expect(enviado().has("X-Ledgr-Empresa")).toBe(false);
  });

  it("a empresa passada à chamada vence a do pedido (o CSV, que não passa pelo proxy)", async () => {
    requisicao.cabecalhos = { "x-ledgr-empresa": A };
    await chamarBackend("/extratos", { empresa: B });
    expect(enviado().get("X-Ledgr-Empresa")).toBe(B);
    fetch.mockClear();
    await baixarDoBackend("/conciliacoes/x/exportar", { empresa: B });
    expect(enviado().get("X-Ledgr-Empresa")).toBe(B);
  });

  it("um valor que não é UUID, no pedido ou na chamada, não vai ao backend", async () => {
    requisicao.cabecalhos = { "x-ledgr-empresa": "lixo" };
    await chamarBackend("/extratos", { empresa: "../outra" });
    expect(enviado().has("X-Ledgr-Empresa")).toBe(false);
    fetch.mockClear();
    await chamarBackend("/extratos");
    expect(enviado().has("X-Ledgr-Empresa")).toBe(false);
  });

  it("a chamada pública (login, cadastro) nunca leva a empresa", async () => {
    requisicao.cabecalhos = { "x-ledgr-empresa": A };
    await chamarBackend("/login", { method: "POST", corpo: {}, publica: true });
    expect(enviado().has("X-Ledgr-Empresa")).toBe(false);
  });
});

describe("a conta inativa (backend #156)", () => {
  const INATIVA = "Esta conta está inativa. Você pode consultar e exportar os dados, mas não pode fazer alterações. Fale com o Ledgr para reativar.";

  beforeEach(() => {
    cookie.valor = JWT;
    requisicao.cabecalhos = {};
    aviso.set.mockReset();
    fetch.mockReset();
    vi.stubGlobal("fetch", fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("um 422 com a lista de erros traz o total, que passa do tamanho da lista", async () => {
    const erros = [{ caminho: "lancamentos[0].valor", lancamento: 1, mensagem: "O valor precisa ser um número." }];
    fetch.mockResolvedValue(Response.json({ detail: "x", erros, total_erros: 200 }, { status: 422 }));

    const erro = await chamarBackend("/importacoes-ia", { method: "POST", corpo: {} }).catch((e: unknown) => e);

    expect(erro).toMatchObject({ status: 422, erros, totalErros: 200 });
  });

  it("o 403 dela traz o código, sem cookie: a barra de cima lê a conta inativa do GET /me (#594)", async () => {
    fetch.mockResolvedValue(Response.json({ detail: INATIVA, codigo: "conta_inativa" }, { status: 403 }));

    const erro = await chamarBackend("/extratos/upload", { method: "POST", corpo: {} }).catch((e: unknown) => e);

    expect(erro).toMatchObject({ status: 403, detalhe: INATIVA, codigo: "conta_inativa" });
    expect(ehContaInativa(erro)).toBe(true);
    expect(aviso.set).not.toHaveBeenCalled();
  });

  it("o 403 de papel não é conta inativa e não mexe no aviso", async () => {
    fetch.mockResolvedValue(Response.json({ detail: "Só o admin ou o gestor." }, { status: 403 }));

    const erro = await chamarBackend("/fechamentos", { method: "POST", corpo: {} }).catch((e: unknown) => e);

    expect(ehContaInativa(erro)).toBe(false);
    expect(aviso.set).not.toHaveBeenCalled();
  });
});

describe("empresa indisponível durante uma ação", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    requisicao.cabecalhos = null;
    vi.doUnmock("next/cache");
  });

  it("relê o layout apenas no 404 de empresa, preservando o erro da ação", async () => {
    const refresh = vi.fn();
    vi.doMock("next/cache", () => ({ refresh }));
    cookie.valor = JWT;
    requisicao.cabecalhos = { "x-ledgr-empresa": "e1000000-0000-4000-8000-000000000001" };
    vi.stubGlobal("fetch", fetch);
    fetch.mockReset();
    for (const detail of ["Extrato não encontrado.", "Empresa não encontrada."]) {
      fetch.mockResolvedValueOnce(Response.json({ detail }, { status: 404 }));
      await expect(chamarBackend("/extratos")).rejects.toMatchObject({ status: 404, detalhe: detail });
    }
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
