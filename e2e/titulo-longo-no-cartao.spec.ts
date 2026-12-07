import { expect, test } from "@playwright/test";

// #574: o título do cartão da escolhida (.conc-previa-titulo) quebra uma palavra longa sem espaços, como a
// razão social "Benachrichtigungseinstellungen Tecnologia da Informação Ltda", em vez de vazar do cartão.
// O fake de sempre não tem essa empresa, então o teste troca o texto do título na tela já montada.
const PALAVRA_LONGA = "Benachrichtigungseinstellungen Tecnologia da Informação Ltda";

test("o título do cartão quebra a palavra longa em 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill("financeiro@telhacerta.com.br");
  await page.getByLabel(/^senha$/i).fill("ledgr2026");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
  const empresa = page.url().match(/\/e\/([0-9a-f-]{36})\//)![1];

  await page.goto(`/e/${empresa}/empresas`);
  const pular = page.getByRole("button", { name: "Pular", exact: true });
  await pular.waitFor({ state: "visible", timeout: 3000 }).catch(() => {});
  if (await pular.isVisible()) {
    await page.getByRole("checkbox", { name: "Não mostrar mais tutoriais" }).check();
    await pular.click();
  }
  const titulo = page.locator(".conc-previa .conc-previa-titulo").first();
  await expect(titulo).toBeVisible();
  await titulo.evaluate((h, texto) => { h.textContent = texto; }, PALAVRA_LONGA);

  const medida = await titulo.evaluate((h) => {
    const cartao = h.closest(".conc-previa")!.getBoundingClientRect();
    const texto = document.createRange();
    texto.selectNodeContents(h);
    const linhas = [...texto.getClientRects()];
    return {
      direitaDoTexto: Math.max(...linhas.map((r) => r.right)),
      direitaDoCartao: cartao.right,
      larguraDaPagina: document.documentElement.scrollWidth,
    };
  });
  expect(medida.direitaDoTexto).toBeLessThanOrEqual(medida.direitaDoCartao);
  expect(medida.larguraDaPagina).toBeLessThanOrEqual(390);
});
