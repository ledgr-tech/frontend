import { expect, test, type Page } from "@playwright/test";

// Build de produção, três amostras por rota. Margem de cerca de 5% para variações do build.
// O carregamento posterior de cenas e painéis não entra no limite dos arquivos iniciais.
const limites = {
  landing: { js: 831_000, css: 225_000 },
  login: { js: 592_000, css: 100_000 },
  visao: { js: 825_000, css: 319_000 },
  empresas: { js: 831_000, css: 319_000 },
  admin: { js: 548_000, css: 319_000 },
};

async function medir(page: Page, caminho: string, tela: keyof typeof limites) {
  const resposta = await page.goto(caminho);
  expect(resposta?.ok()).toBe(true);
  expect(new URL(page.url()).pathname).toBe(caminho);
  const tamanhos = await page.evaluate(() => {
    const recursos = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    function bytes(arquivos: (string | null)[]) {
      let total = 0;
      for (const url of new Set(arquivos)) {
        if (!url?.includes("/_next/static/")) continue;
        const entrada = recursos.find((r) => r.name === url);
        if (!entrada?.decodedBodySize) throw new Error(`Arquivo sem medição: ${url}`);
        total += entrada.decodedBodySize;
      }
      return total;
    }
    // O Chrome ignora o script de compatibilidade nomodule.
    return {
      js: bytes(Array.from(document.scripts, (s) => s.noModule ? null : s.src)),
      css: bytes(Array.from(document.styleSheets, (s) => s.href)),
    };
  });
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
