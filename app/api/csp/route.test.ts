import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

afterEach(() => vi.restoreAllMocks());

function pedido(corpo: string, tipo = "application/csp-report", tamanho: string | null = String(corpo.length)): Request {
  const cabecalhos: Record<string, string> = { "content-type": tipo };
  if (tamanho !== null) cabecalhos["content-length"] = tamanho;
  return new Request("http://localhost/api/csp", { method: "POST", body: corpo, headers: cabecalhos });
}

describe("POST /api/csp (S1-19c)", () => {
  it("registra só a diretiva, o bloqueado e a página, e responde 204 sem corpo", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const relatorio = {
      "csp-report": { "violated-directive": "script-src", "blocked-uri": "https://mal.example/x.js", "document-uri": "https://ledgr.app/", extra: "x".repeat(500) },
    };

    const resposta = await POST(pedido(JSON.stringify(relatorio)));

    expect(resposta.status).toBe(204);
    expect(await resposta.text()).toBe("");
    expect(aviso).toHaveBeenCalledWith(
      "[csp] violação",
      JSON.stringify({ diretiva: "script-src", bloqueado: "https://mal.example/x.js", pagina: "https://ledgr.app/" }),
    );
  });

  it("retira parâmetros e fragmentos das URLs antes de registrar", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const relatorio = { "csp-report": {
      "blocked-uri": "https://example.com/script.js?email=a@b.com#token=x",
      "document-uri": "https://ledgr.app/login?email=a@b.com#token=x",
    } };

    expect((await POST(pedido(JSON.stringify(relatorio)))).status).toBe(204);
    expect(aviso).toHaveBeenCalledWith(
      "[csp] violação",
      JSON.stringify({ diretiva: "", bloqueado: "https://example.com/script.js", pagina: "https://ledgr.app/login" }),
    );
  });

  it("aceita o formato novo do navegador (reports+json)", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const relatorio = [{ type: "csp-violation", body: { effectiveDirective: "img-src", blockedURL: "https://x.example/a.png", documentURL: "https://ledgr.app/" } }];

    expect((await POST(pedido(JSON.stringify(relatorio), "application/reports+json"))).status).toBe(204);
    expect(aviso.mock.calls[0][1]).toContain("img-src");
  });

  it("troca o id da empresa e corta o endereço que não se lê como URL", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const id = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
    const relatorio = { "csp-report": { "violated-directive": `img-src\n${"é".repeat(300)}`, "blocked-uri": `/e/${id}/x?a=b#c`, "document-uri": `https://ledgr.app/e/${id}/conciliacoes/${id}` } };

    expect((await POST(pedido(JSON.stringify(relatorio)))).status).toBe(204);
    const registrado = JSON.parse(aviso.mock.calls[0][1]);
    expect(registrado).toMatchObject({ bloqueado: "/e/[id]/x", pagina: "https://ledgr.app/e/[id]/conciliacoes/[id]" });
    expect(registrado.diretiva).toBe(`img-src?${"?".repeat(192)}`);
  });

  it("registra até 30 por minuto e volta a registrar no minuto seguinte", async () => {
    vi.useFakeTimers({ now: Date.now() + 3_600_000 });
    try {
      const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
      const enviar = () => POST(pedido(JSON.stringify({ "csp-report": { "violated-directive": "img-src" } })));
      const juntos = await Promise.all(Array.from({ length: 40 }, enviar));
      expect(juntos.filter(({ status }) => status === 204)).toHaveLength(30);
      expect((await enviar()).status).toBe(429);
      expect(aviso).toHaveBeenCalledTimes(30);
      vi.advanceTimersByTime(60_000);
      expect((await enviar()).status).toBe(204);
      expect(aviso).toHaveBeenCalledTimes(31);
    } finally {
      vi.useRealTimers();
    }
  });

  it("recusa sem registrar: tipo errado, sem tamanho, grande demais ou fora do formato", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect((await POST(pedido("{}", "text/plain"))).status).toBe(415);
    expect((await POST(pedido("{}", "application/csp-report", null))).status).toBe(413);
    expect((await POST(pedido("x", "application/csp-report", "20000"))).status).toBe(413);
    expect((await POST(pedido("não é json"))).status).toBe(400);
    expect(aviso).not.toHaveBeenCalled();
  });
});
