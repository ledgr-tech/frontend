import { readFileSync } from "node:fs";
import { afterEach, describe, it, expect, vi } from "vitest";

let caminho: string | null = "/";
vi.mock("next/headers", () => ({
  headers: async () => new Headers(caminho === null ? {} : { "x-ledgr-caminho": caminho }),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** O que o layout diz do endereço pedido, no domínio de produção. */
async function paginaEm(pedido: string | null) {
  caminho = pedido;
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "ledgrfinance.com.br");
  const { generateMetadata, generateViewport } = await import("./layout");
  return { ...(await generateMetadata()), ...(await generateViewport()) };
}

describe("site metadata", () => {
  // é o texto da prévia quando alguém manda o link: leva o argumento do pitch, como o hero
  it("describes the site by its pitch: keep your system, get only what does not match", async () => {
    const pagina = await paginaEm("/");
    expect(pagina.description).toMatch(/do sistema de gestão que você já usa/);
    expect(pagina.description).toMatch(/aponta só o que não bate/);
    expect(pagina.openGraph?.description).toBe(pagina.description);
    expect(pagina.title).toBe("Ledgr · Conciliação bancária");
    expect(pagina.openGraph?.title).toBe("Ledgr · Pare de conciliar extrato à mão.");
  });

  it("cada página pública aponta para si mesma, no endereço do sitemap", async () => {
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "ledgrfinance.com.br");
    const { default: sitemap } = await import("./sitemap");
    const canonicos: unknown[] = [];
    for (const pagina of ["/", "/cadastro", "/privacidade", "/termos"]) canonicos.push((await paginaEm(pagina)).alternates?.canonical);
    expect(canonicos).toEqual([
      "https://ledgrfinance.com.br",
      "https://ledgrfinance.com.br/cadastro",
      "https://ledgrfinance.com.br/privacidade",
      "https://ledgrfinance.com.br/termos",
    ]);
    expect(canonicos).toEqual(sitemap().map(({ url }) => url));
  });

  // o openGraph de uma página substitui o do layout inteiro: sem repetir tudo, a prévia perde o endereço ou a imagem
  it("a prévia do link de cada página pública tem o título, o endereço e a imagem dela", async () => {
    const inicial = await paginaEm("/");
    expect(inicial.openGraph?.url).toBe("https://ledgrfinance.com.br");
    for (const [caminhoDaPagina, modulo] of [
      ["/cadastro", await import("./(auth)/cadastro/page")],
      ["/privacidade", await import("./(marketing)/privacidade/page")],
      ["/termos", await import("./(marketing)/termos/page")],
    ] as const) {
      const { title, description, openGraph } = modulo.metadata;
      expect(openGraph).toMatchObject({ title, description, url: `https://ledgrfinance.com.br${caminhoDaPagina}`, siteName: "Ledgr" });
      expect(openGraph?.images).toMatchObject({ url: "/opengraph-image" });
    }
    expect((await paginaEm("/login")).openGraph?.url).toBeUndefined();
  });

  it("os parâmetros do endereço não entram no canônico", async () => {
    expect((await paginaEm("/cadastro?plano=padrao&utm_source=x")).alternates?.canonical).toBe("https://ledgrfinance.com.br/cadastro");
  });

  it("as telas com login, a Central e os passos de um fluxo não têm canônico nem cor do tema", async () => {
    const privadas = [
      "/e/3f1c0d5e-8a42-4b77-9c31-0d9e4a6f1b20/visao-geral",
      "/ajuda/extratos",
      "/novidades",
      "/admin",
      "/login?voltar=%2Fextratos",
      "/relatorio",
      "/redefinir-senha",
      "/termos/outra",
      null,
    ];
    for (const endereco of privadas) {
      const pagina = await paginaEm(endereco);
      expect(pagina.alternates, String(endereco)).toBeUndefined();
      expect(pagina.themeColor, String(endereco)).toBeUndefined();
    }
  });

  it("a cor do tema é o fundo do site", async () => {
    const fundo = readFileSync("app/globals.css", "utf8").match(/--color-bg: (#[0-9a-f]{6});/)![1];
    expect((await paginaEm("/")).themeColor).toBe(fundo);
  });
});
