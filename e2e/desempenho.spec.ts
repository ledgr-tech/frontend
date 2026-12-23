import { expect, test, type Page } from "@playwright/test";

// Build de produção, três amostras por rota. Margem de cerca de 5% para variações do build.
// 22/12: o CSS da landing (226 mil bytes) e o do app (336 mil) subiram com os maços de Extratos, os guias e o refino
// visual; o do login ficou no limite de antes. O que cresceu está em docs/superpowers/arquitetura/desempenho.md.
// O carregamento posterior de cenas e painéis não entra no limite dos arquivos iniciais.
const limites = {
  landing: { js: 831_000, css: 237_000 },
  login: { js: 592_000, css: 100_000 },
  visao: { js: 825_000, css: 353_000 },
  empresas: { js: 831_000, css: 353_000 },
  admin: { js: 548_000, css: 353_000 },
};

async function medir(page: Page, caminho: string, tela: keyof typeof limites) {
  const resposta = await page.goto(caminho);
  expect(resposta?.ok()).toBe(true);
  expect(new URL(page.url()).pathname).toBe(caminho);
  // O conjunto da abertura foi anotado no evento load (ver o init script do teste).
  const iniciais = await page.evaluate(() => (window as unknown as { iniciais: { js: string[]; css: string[] } }).iniciais);
  const medicao = await page.waitForFunction(({ js, css }) => {
    function bytes(arquivos: string[]) {
      let total = 0;
      for (const url of arquivos) {
        const entradas = performance.getEntriesByName(url, "resource") as PerformanceResourceTiming[];
        const entrada = entradas.find((r) => r.decodedBodySize > 0);
        if (!entrada) return null;
        total += entrada.decodedBodySize;
      }
      return total;
    }
    const scripts = bytes(js);
    const estilos = bytes(css);
    return scripts === null || estilos === null ? false : { js: scripts, css: estilos };
  }, iniciais, { timeout: 5000 });
  const tamanhos = await medicao.jsonValue();
  await medicao.dispose();
  if (!tamanhos) throw new Error(`Sem medição de abertura em ${tela}`);
  await test.info().attach(tela, { body: JSON.stringify(tamanhos), contentType: "application/json" });
  for (const tipo of ["js", "css"] as const) {
    expect(tamanhos[tipo], `${tela} sem medição de ${tipo}`).toBeGreaterThan(0);
    expect.soft(tamanhos[tipo], `Bytes de ${tipo} na abertura de ${tela}`).toBeLessThanOrEqual(limites[tela][tipo]);
  }
}

test("JavaScript e CSS iniciais ficam dentro dos limites de cada página", async ({ page }) => {
  test.skip(process.env.LEDGR_MEDIR_ABERTURA !== "1", "Requer o build de produção.");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  // Anotar no próprio load, antes dos ouvintes da página: o Sentry e as cenas entram logo depois dele, e lidos
  // depois do goto() às vezes já estavam no documento e contavam como abertura.
  await page.addInitScript(() => {
    window.addEventListener("load", () => {
      const urls = (arquivos: (string | null)[]) =>
        [...new Set(arquivos.filter((url): url is string => !!url?.includes("/_next/static/")))];
      Object.assign(window, {
        iniciais: {
          js: urls(Array.from(document.scripts, (s) => (s.noModule ? null : s.src))),
          css: urls(Array.from(document.styleSheets, (s) => s.href)),
        },
      });
    }, { once: true });
  });
  await medir(page, "/", "landing");
  await medir(page, "/login", "login");
  await page.getByLabel(/e-?mail/i).first().fill("operador@prazo.test");
  await page.getByLabel(/^senha$/i).fill("ledgr2026");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
  const empresa = new URL(page.url()).pathname.split("/")[2];
  await medir(page, `/e/${empresa}/visao-geral`, "visao");
  await medir(page, `/e/${empresa}/empresas`, "empresas");
  await medir(page, "/admin", "admin");
});
