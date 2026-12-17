import { expect, test, type Page } from "@playwright/test";

const SENHA = "ledgr2026";
const TELHA = "e0000000-0000-4000-8000-000000000001";
const HORIZONTE = "e0000000-0000-4000-8000-000000000002";
const EMPRESA_DE_OUTRA_CONTA = "e0000000-0000-4000-8000-000000000005";

async function entrar(page: Page, email = "financeiro@telhacerta.com.br") {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(email);
  await page.getByLabel(/^senha$/i).fill(SENHA);
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
}

async function pularTutorial(page: Page) {
  const pular = page.getByRole("button", { name: "Pular", exact: true });
  await pular.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  if (await pular.isVisible().catch(() => false)) {
    await page.getByRole("checkbox", { name: "Não mostrar mais tutoriais" }).check();
    await pular.click();
    await expect(pular).not.toBeVisible();
  }
}

test("F08 busca do topo abre a linha encontrada", async ({ page }) => {
  await entrar(page);
  await pularTutorial(page);

  const boasVindas = page.getByRole("dialog", { name: "Boas-vindas" });
  if (await boasVindas.isVisible().catch(() => false)) {
    await boasVindas.getByRole("button", { name: "Agora não", exact: true }).click();
  }

  const busca = page.getByRole("combobox", { name: "Buscar lançamento" });
  await busca.click();
  await busca.fill("Madeireira Pinheiral");
  await expect(page.getByRole("listbox", { name: "Resultados da busca" })).toBeVisible();

  const resultado = page.getByRole("option", { name: /(?=.*1\.183,90)(?=.*01\/10\/2026)/i });
  await expect(resultado).toBeVisible();
  await resultado.click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\/conciliacoes\/[0-9a-f-]{36}\/[0-9a-f-]{36}\?sistema=[0-9a-f-]{36}$/);
  const linhaAberta = page.getByRole("main");
  await expect(linhaAberta.getByRole("heading", { level: 1, name: /PIX RECEBIDO MADEIREIRA PINHEIRAL/i })).toBeVisible();
  await expect(linhaAberta.getByText("R$ 1.183,90", { exact: true }).first()).toBeVisible();
  await expect(linhaAberta.getByText("01/10/2026", { exact: true }).first()).toBeVisible();
});

test("F09 trocar de empresa pelo seletor mantém a tela atual", async ({ page }) => {
  await entrar(page);
  await page.goto(`/e/${TELHA}/dashboard`);
  await pularTutorial(page);

  await page.getByRole("button", { name: /Empresa: Telha Certa Materiais de Construção Ltda/ }).click();
  const seletor = page.getByRole("dialog", { name: "Trocar de empresa" });
  await seletor.getByRole("button", { name: "Construtora Horizonte Ltda", exact: true }).click();

  await page.waitForURL(`/e/${HORIZONTE}/dashboard`);
  await expect(page.getByRole("button", { name: /Empresa: Construtora Horizonte Ltda/ })).toBeVisible();
});

test("F10 endereço antigo /visao-geral redireciona à empresa recente", async ({ page }) => {
  await entrar(page);

  await page.goto("/visao-geral");
  await page.waitForURL(`/e/${TELHA}/visao-geral`);
});

test("F11 empresa de outra conta retorna 404", async ({ page }) => {
  await entrar(page);

  const resposta = await page.goto(`/e/${EMPRESA_DE_OUTRA_CONTA}/visao-geral`);
  expect(resposta?.status()).toBe(404);
});

test("a barra e o menu aberto não cobrem o botão de fechar a ajuda", async ({ page }) => {
  // A conta com teste encerrado tem um aviso extra na barra, que pode ocupar duas linhas.
  await entrar(page, "encerrado@bompreco.com.br");
  const empresa = page.url().match(/\/e\/([0-9a-f-]{36})\//)![1];
  await page.goto(`/e/${empresa}/empresas`);
  await pularTutorial(page);
  const ajuda = page.getByRole("button", { name: "Ajuda", exact: true });
  for (const width of [1440, 768, 412]) {
    await page.setViewportSize({ width, height: 840 });
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    if (width <= 900 && await menu.getAttribute("aria-expanded") === "false") await menu.click();
    await ajuda.click();
    await page.getByRole("button", { name: /Ajuda desta tela/ }).click();
    await expect(page.getByRole("dialog", { name: "Ajuda: Empresas" })).toBeVisible();
    await page.getByRole("button", { name: "Fechar a ajuda" }).click();
    await expect(ajuda).toBeFocused();
  }
});

test("F12 Central de ajuda volta à tela de origem", async ({ page }) => {
  await entrar(page);
  await page.goto(`/e/${TELHA}/empresas`);
  await pularTutorial(page);

  await page.getByRole("button", { name: "Ajuda", exact: true }).click();
  await page.getByRole("link", { name: /Central de ajuda/ }).click();
  await page.waitForURL("/ajuda/empresas");
  await page.getByRole("link", { name: "Voltar ao Ledgr", exact: true }).click();

  await page.waitForURL(`/e/${TELHA}/empresas`);
});
