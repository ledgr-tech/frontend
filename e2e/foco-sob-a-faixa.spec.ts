import { expect, test, type Page } from "@playwright/test";

// #608 (WCAG 2.4.11): descendo com Tab pela comparação no celular, o focado não fica atrás da faixa
// "N linhas selecionadas", que gruda no pé da tela. Os da própria faixa ficam de fora: ela está sempre à vista.

async function entrar(page: Page) {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill("financeiro@telhacerta.com.br");
  await page.getByLabel(/^senha$/i).fill("ledgr2026");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
  return page.url().match(/\/e\/([0-9a-f-]{36})\//)![1];
}

async function pularTutorial(page: Page) {
  const pular = page.getByRole("button", { name: "Pular", exact: true });
  await pular.waitFor({ state: "visible", timeout: 3000 }).catch(() => {});
  if (await pular.isVisible()) {
    await page.getByRole("checkbox", { name: "Não mostrar mais tutoriais" }).check();
    await pular.click();
  }
}

/** O focado está encoberto quando o ponto logo acima da borda de baixo dele cai na faixa. */
function focoSobAFaixa(page: Page) {
  return page.evaluate(() => {
    const alvo = document.activeElement as HTMLElement | null;
    const faixa = document.querySelector(".lote-faixa");
    if (!alvo || !faixa || faixa.contains(alvo) || !alvo.closest(".comparacao-corpo")) return null;
    const r = alvo.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom <= 0 || r.top >= innerHeight) return null;
    const x = Math.min(Math.max(r.left + Math.min(r.width / 2, 12), 0), innerWidth - 1);
    const ponto = document.elementFromPoint(x, Math.min(r.bottom - 2, innerHeight - 1));
    if (!ponto || !faixa.contains(ponto)) return null;
    const rotulo = (alvo.getAttribute("aria-label") ?? alvo.textContent ?? "").trim().slice(0, 40);
    return `${alvo.tagName.toLowerCase()} "${rotulo}" (bottom ${Math.round(r.bottom)})`;
  });
}

test("na revisão por IA, a página cabe no celular e o foco não fica atrás da faixa das páginas (390px)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const empresa = await entrar(page);
  await page.goto(`/e/${empresa}/conciliacoes/nova/ia`);
  await pularTutorial(page);
  // acima de mil linhas a revisão tem páginas (#730); o backend de teste cria o rascunho do tamanho pedido
  await page.getByLabel("Arquivo da IA").setInputFiles({ name: "sistema.json", mimeType: "application/json", buffer: Buffer.from('{"linhas": 1001}') });
  await page.getByRole("button", { name: "Importar e conferir" }).click();
  const faixa = page.getByRole("navigation", { name: "Páginas do rascunho" });
  await faixa.waitFor();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Corrigir linha 60", exact: true }).focus();
  const encobertos: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Shift+Tab");
    const problema = await faixa.evaluate((elemento) => {
      const alvo = document.activeElement!;
      const r = alvo.getBoundingClientRect();
      const ponto = document.elementFromPoint(r.left + r.width / 2, r.top + 2);
      return elemento.contains(ponto) && !elemento.contains(alvo) ? alvo.getAttribute("aria-label") : null;
    });
    if (problema) encobertos.push(problema);
  }
  expect(encobertos).toEqual([]);
});

test("o foco não fica atrás da faixa da seleção com Tab (390px)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const empresa = await entrar(page);
  await page.goto(`/e/${empresa}/dashboard`);
  await pularTutorial(page);
  const comparacao = page.locator(`a[href^="/e/${empresa}/conciliacoes/"]:not([href$="/nova"])`).first();
  await page.goto((await comparacao.getAttribute("href"))!);
  await pularTutorial(page);

  const caixas = page.locator(".comparacao-corpo .celula-selecao input:not(:disabled)");
  await caixas.first().waitFor();
  await caixas.first().check();
  await page.locator(".lote-faixa").waitFor();
  await caixas.first().focus();

  const encobertos: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const problema = await focoSobAFaixa(page);
    if (problema) encobertos.push(problema);
  }
  expect(encobertos).toEqual([]);
});
