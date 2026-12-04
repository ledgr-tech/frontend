import { expect, test, type Page } from "@playwright/test";

// o fake que o playwright.config sobe, sempre: nunca o LEDGR_API_URL do terminal, que pode apontar
// para um backend de verdade e levaria o token e as empresas criadas para lá
const API = "http://localhost:8000";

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
  // a caixa tem ~360px: só rola numa tela abaixo de 398px de altura
  await page.setViewportSize({ width: 390, height: 360 });
  const empresa = await entrar(page);
  await page.goto(`/e/${empresa}/empresas`);
  await fecharTutorial(page);

  await page.getByRole("button", { name: "Adicionar empresa", exact: true }).click();
  const janela = page.getByRole("dialog", { name: "Adicionar empresa" });
  await expect.poll(() => janela.locator(".dialog").evaluate((elemento) => elemento.getBoundingClientRect().bottom)).toBeLessThanOrEqual(360);
  // sem rolagem a asserção acima passaria com ou sem a correção
  await expect.poll(() => janela.locator(".dialog").evaluate((elemento) => elemento.scrollHeight > elemento.clientHeight)).toBe(true);
  const cancelar = janela.getByRole("button", { name: "Cancelar", exact: true });
  await cancelar.scrollIntoViewIfNeeded();
  await expect(cancelar).toBeVisible();
  await cancelar.click();
  await expect(janela).not.toBeVisible();
});

function cnpjValido(semente: string) {
  let cnpj = semente.padStart(12, "0").slice(-12);
  for (const pesos of [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]) {
    const resto = [...cnpj].reduce((soma, digito, i) => soma + Number(digito) * pesos[i], 0) % 11;
    cnpj += resto < 2 ? "0" : String(11 - resto);
  }
  return cnpj;
}

// o caso do #563: três empresas removidas em 390x844 deixavam o Fechar abaixo da tela
test("Empresas removidas: com três removidas, a janela rola até o Fechar", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const empresa = await entrar(page);
  const token = (await page.context().cookies()).find((cookie) => cookie.name.endsWith("authjs.session-token"))!.value;
  const headers = { Authorization: `Bearer ${token}`, "X-Ledgr-Empresa": empresa };
  // cria e remove uma de cada vez: ocupa só uma vaga a mais do plano (3 de 5 no fake), mesmo com o
  // empresas-removidas.spec.ts rodando junto; removida não conta no limite
  for (let i = 0; i < 3; i++) {
    const criada = await page.request.post(`${API}/empresas`, {
      headers,
      data: { cnpj: cnpjValido(`${i}${Math.floor(Math.random() * 1e11)}`), razao_social: `Rolagem ${Date.now()}-${i} Ltda` },
    });
    expect(criada.ok(), `${criada.status()} ${await criada.text()}`).toBe(true);
    const { id } = await criada.json();
    expect((await page.request.delete(`${API}/empresas/${id}`, { headers })).ok()).toBe(true);
  }

  await page.goto(`/e/${empresa}/empresas`);
  await fecharTutorial(page);
  await page.getByRole("button", { name: "Empresas removidas", exact: true }).click();
  const janela = page.getByRole("dialog", { name: "Empresas removidas" });
  const caixa = janela.locator(".dialog");
  await expect.poll(() => caixa.evaluate((elemento) => elemento.getBoundingClientRect().bottom)).toBeLessThanOrEqual(844);
  await expect.poll(() => caixa.evaluate((elemento) => elemento.scrollHeight > elemento.clientHeight)).toBe(true);

  const fechar = janela.getByRole("button", { name: "Fechar", exact: true });
  await fechar.scrollIntoViewIfNeeded();
  await fechar.click();
  await expect(janela).not.toBeVisible();
});
