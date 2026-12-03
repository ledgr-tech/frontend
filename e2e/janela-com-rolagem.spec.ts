import { expect, test, type Page } from "@playwright/test";

const EMAIL = "financeiro@telhacerta.com.br";
const SENHA = "ledgr2026";

async function entrar(page: Page) {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(EMAIL);
  await page.getByLabel(/^senha$/i).fill(SENHA);
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
  return page.url().match(/\/e\/([0-9a-f-]{36})\//)![1];
}

async function fecharTutorial(page: Page) {
  const fechar = page.getByRole("button", { name: "Fechar o tutorial", exact: true });
  await fechar.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  if (await fechar.isVisible().catch(() => false)) {
    await fechar.click();
    await expect(fechar).not.toBeVisible();
  }
}

test("seletor de empresa: a tabela rola até Gerenciar empresas na janela", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 420 });
  const empresa = await entrar(page);
  // fora de Empresas (e longe da janela de boas-vindas da Visão geral): Gerenciar empresas tem de levar até lá
  await page.goto(`/e/${empresa}/extratos`);
  await fecharTutorial(page);

  const seletor = page.getByRole("button", { name: /^Empresa:/ });
  await seletor.click();
  const janela = page.getByRole("dialog", { name: "Trocar de empresa" });
  const caixa = janela.locator(".dialog");

  await expect.poll(() => caixa.evaluate((elemento) => elemento.getBoundingClientRect().bottom)).toBeLessThanOrEqual(420);
  await expect.poll(() => caixa.evaluate((elemento) => elemento.scrollHeight > elemento.clientHeight)).toBe(true);

  const gerenciar = janela.getByRole("link", { name: "Gerenciar empresas", exact: true });
  await gerenciar.scrollIntoViewIfNeeded();
  await expect(gerenciar).toBeVisible();
  await gerenciar.click();
  await page.waitForURL((url) => url.pathname === `/e/${empresa}/empresas`);
  await expect(page.getByRole("heading", { name: "Empresas", exact: true })).toBeVisible();
});

test("Adicionar empresa: Cancelar fica acessível e fecha a janela", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 420 });
  const empresa = await entrar(page);
  await page.goto(`/e/${empresa}/empresas`);
  await fecharTutorial(page);

  await page.getByRole("button", { name: "Adicionar empresa", exact: true }).click();
  const janela = page.getByRole("dialog", { name: "Adicionar empresa" });
  await expect.poll(() => janela.locator(".dialog").evaluate((elemento) => elemento.getBoundingClientRect().bottom)).toBeLessThanOrEqual(420);
  const cancelar = janela.getByRole("button", { name: "Cancelar", exact: true });
  await cancelar.scrollIntoViewIfNeeded();
  await expect(cancelar).toBeVisible();
  await cancelar.click();
  await expect(janela).not.toBeVisible();
});
