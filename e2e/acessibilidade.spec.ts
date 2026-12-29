import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ehViolacaoConhecida } from "./acessibilidade-conhecidas";

// Conjunto pequeno e estável: landing, login, cadastro e a Visão geral depois de entrar.
// As telas do app que o outro trabalho está mudando ficam de fora de propósito.

const EMAIL = "financeiro@telhacerta.com.br";
const SENHA = "ledgr2026";

async function entrar(page: Page) {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(EMAIL);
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

async function violacoesNovas(page: Page, tela: string) {
  const resultado = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const novas: string[] = [];
  for (const violacao of resultado.violations) {
    for (const no of violacao.nodes) {
      const alvo = no.target.join(" ");
      if (!ehViolacaoConhecida(tela, violacao.id, alvo)) {
        novas.push(`${violacao.id} ${alvo}: ${violacao.help}`);
      }
    }
  }
  return novas;
}

test("landing, login e cadastro não ganham violação nova de acessibilidade", async ({ page }) => {
  for (const caminho of ["/", "/login", "/cadastro"] as const) {
    const resposta = await page.goto(caminho);
    expect(resposta?.ok()).toBe(true);
    expect(await violacoesNovas(page, caminho), caminho).toEqual([]);
  }
});

test("a Visão geral não ganha violação nova de acessibilidade", async ({ page }) => {
  await entrar(page);
  await pularTutorial(page);
  const boasVindas = page.getByRole("dialog", { name: "Boas-vindas" });
  if (await boasVindas.isVisible().catch(() => false)) {
    await boasVindas.getByRole("button", { name: "Agora não", exact: true }).click();
  }
  const empresa = new URL(page.url()).pathname.split("/")[2];
  const tela = `/e/${empresa}/visao-geral`;
  const resposta = await page.goto(tela);
  expect(resposta?.ok()).toBe(true);
  await expect(page).toHaveURL(tela);
  await pularTutorial(page);
  // A tela de falha também tem o título "Visão geral". A tabela exige os dados da empresa.
  await expect(page.getByRole("table", { name: "Atividade recente" })).toBeVisible();
  expect(await violacoesNovas(page, "visao-geral")).toEqual([]);
});
