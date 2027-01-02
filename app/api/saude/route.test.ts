import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { limparCacheDaSaude, PRAZO_DA_SAUDE_MS, REUSO_DA_SAUDE_MS } from "@/lib/saude";
import { GET } from "./route";

const API = "http://api.interna.test";

beforeEach(() => {
  limparCacheDaSaude();
  vi.stubEnv("LEDGR_API_URL", API);
});

afterEach(() => {
  limparCacheDaSaude();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("GET /api/saude", () => {
  it("responde 200 quando o GET /health da API está bem, sem cookie nem Authorization", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const resposta = await GET();

    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ ok: true });
    expect(resposta.headers.get("Cache-Control")).toBe(
      `public, max-age=0, s-maxage=${Math.round(REUSO_DA_SAUDE_MS / 1000)}, must-revalidate`,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API}/health`);
    expect(init.credentials).toBe("omit");
    expect(init.cache).toBe("no-store");
    const cabecalhos = new Headers(init.headers);
    expect(cabecalhos.has("Authorization")).toBe(false);
    expect(cabecalhos.has("Cookie")).toBe(false);
    expect(JSON.stringify(await (await GET()).json())).not.toContain("api.interna");
  });

  it("responde 503 quando a API falha, sem vazar URL nem detalhe", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("banco fora", { status: 503 })));

    const resposta = await GET();
    const corpo = await resposta.text();

    expect(resposta.status).toBe(503);
    expect(corpo).toBe(JSON.stringify({ ok: false }));
    expect(resposta.headers.get("Cache-Control")).toBe("no-store");
    expect(corpo).not.toContain(API);
    expect(corpo).not.toContain("banco");
  });

  it("responde 503 quando a API estoura o prazo", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.signal?.aborted) throw new DOMException("Timeout", "TimeoutError");
        return new Response("ok", { status: 200 });
      }),
    );

    const resposta = await GET();

    expect(timeout).toHaveBeenCalledWith(PRAZO_DA_SAUDE_MS);
    expect(resposta.status).toBe(503);
    expect(await resposta.json()).toEqual({ ok: false });
  });

  it("responde 503 sem chamar a API quando LEDGR_API_URL não está configurada", async () => {
    vi.stubEnv("LEDGR_API_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const resposta = await GET();

    expect(resposta.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reusa o resultado por poucos segundos, para a rota pública não martelar a API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    expect((await GET()).status).toBe(200);
    expect((await GET()).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.spyOn(Date, "now").mockReturnValue(Date.now() + REUSO_DA_SAUDE_MS + 1);
    expect((await GET()).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
