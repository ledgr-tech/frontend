// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { chamarBackend } from "./backend";

// O `cache` do React só guarda dentro de um render de Server Components, e o vitest roda fora dele: este imita um
// render (`render.atual`) para provar o que passa por ele, e que nada atravessa de um para outro.
const render = vi.hoisted(() => ({ atual: new Map<unknown, Map<string, unknown>>() }));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T,>(ler: (caminho: string) => T) => (caminho: string) => {
    const guardados = render.atual.get(ler) ?? new Map<string, T>();
    render.atual.set(ler, guardados);
    if (!guardados.has(caminho)) guardados.set(caminho, ler(caminho));
    return guardados.get(caminho) as T;
  },
}));
const A = "3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20";
const B = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const pedido = vi.hoisted(() => ({ token: "ana", empresa: "" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (nome: string) => (nome === "authjs.session-token" ? { value: pedido.token } : undefined) }),
  headers: async () => new Headers(),
}));
// aqui todo token vale: a conferência dele é testada em backend.test.ts
vi.mock("./token", () => ({ lerToken: async (token: string) => ({ email: `${token}@telhacerta.com.br` }) }));
vi.mock("./rotas-servidor", () => ({ empresaDaRequisicao: async () => pedido.empresa }));

const fetch = vi.fn();
beforeEach(() => {
  render.atual = new Map();
  fetch.mockReset().mockImplementation(async () => Response.json({ itens: [] }));
  vi.stubGlobal("fetch", fetch);
});
afterEach(() => void vi.unstubAllGlobals());

it("a mesma leitura no mesmo render vai uma vez ao backend; outro caminho, outra vez", async () => {
  const [a, b] = await Promise.all([chamarBackend("/execucoes"), chamarBackend("/execucoes")]);
  expect(a).toBe(b);
  await chamarBackend("/execucoes?offset=50");
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("com opções (gravação, rota pública, prazo próprio), cada chamada vai ao backend", async () => {
  for (const init of [{ method: "POST", corpo: {} }, { method: "DELETE" }, { signal: AbortSignal.timeout(1000) }, {}]) {
    await chamarBackend("/x", init);
    await chamarBackend("/x", init);
  }
  expect(fetch).toHaveBeenCalledTimes(8);
});

it("outro pedido, de outra pessoa ou empresa, lê de novo com a sessão e a empresa dele", async () => {
  pedido.empresa = A;
  await chamarBackend("/execucoes");
  render.atual = new Map();
  Object.assign(pedido, { token: "bia", empresa: B });
  await chamarBackend("/execucoes");
  const cabecalhos = fetch.mock.calls.map(([, init]) => new Headers((init as RequestInit).headers));
  expect(cabecalhos.map((c) => [c.get("Authorization"), c.get("X-Ledgr-Empresa")])).toEqual([
    ["Bearer ana", A],
    ["Bearer bia", B],
  ]);
});
