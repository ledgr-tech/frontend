import { expect, test, type Page } from "@playwright/test";

const SENHA = "ledgr2026";
const TELHA = "e0000000-0000-4000-8000-000000000001";
const AUTOPECAS = "e0000000-0000-4000-8000-000000000006";
const CNPJ_TELHA = /12\.345\.678\/0001-95/;
const RAZAO_TELHA = "Telha Certa Materiais de Construção Ltda";

async function entrar(page: Page, email: string) {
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

test("F13 cadastrar com CNPJ inválido mostra o erro sob o campo", async ({ page }) => {
  await entrar(page, "financeiro@telhacerta.com.br");
  await page.goto(`/e/${TELHA}/empresas`);
  await pularTutorial(page);

  await page.getByRole("button", { name: "Adicionar empresa", exact: true }).click();
  const cadastro = page.getByRole("dialog", { name: "Adicionar empresa" });
  const cnpj = cadastro.getByLabel("CNPJ", { exact: true });
  await cnpj.fill("123");
  await cadastro.getByLabel("Razão social", { exact: true }).fill("Empresa inválida");
  await cadastro.getByRole("button", { name: "Cadastrar empresa", exact: true }).click();

  await expect(cnpj).toHaveAttribute("aria-invalid", "true");
  await expect(cadastro.getByText("O CNPJ tem 14 caracteres. Confira o número.", { exact: true })).toBeVisible();
});

test("F14 editar o nome de exibição atualiza o topo e permite voltar à razão social", async ({ page }) => {
  await entrar(page, "financeiro@telhacerta.com.br");
  await page.goto(`/e/${TELHA}/empresas`);
  await pularTutorial(page);
  const nomeExibicao = `Telha E2E ${Date.now()}`;

  try {
    const linha = page.getByRole("row", { name: CNPJ_TELHA });
    await linha.getByRole("button").click();
    const painel = page.getByRole("complementary", { name: "Empresa escolhida" });
    await painel.getByRole("button", { name: "Editar nome", exact: true }).click();
    await painel.getByLabel("Nome de exibição", { exact: true }).fill(nomeExibicao);
    await painel.getByRole("button", { name: "Salvar", exact: true }).click();

    await expect(page.getByRole("button", { name: `Empresa: ${nomeExibicao}`, exact: true })).toBeVisible();
    await expect(painel.getByRole("heading", { name: nomeExibicao, exact: true })).toBeVisible();

    await painel.getByRole("button", { name: "Editar nome", exact: true }).click();
    await painel.getByRole("button", { name: "Voltar à razão social", exact: true }).click();
    await expect(page.getByRole("button", { name: `Empresa: ${RAZAO_TELHA}`, exact: true })).toBeVisible();
    await expect(painel.getByRole("heading", { name: RAZAO_TELHA, exact: true })).toBeVisible();
  } finally {
    await page.goto(`/e/${TELHA}/empresas`);
    await pularTutorial(page);
    const linha = page.getByRole("row", { name: CNPJ_TELHA });
    await linha.getByRole("button").click();
    const painel = page.getByRole("complementary", { name: "Empresa escolhida" });
    await painel.getByRole("button", { name: "Editar nome", exact: true }).click();
    const voltar = painel.getByRole("button", { name: "Voltar à razão social", exact: true });
    // espera o formulário: sem o botão, o nome já é a razão social
    if (await voltar.waitFor({ timeout: 5000 }).then(() => true, () => false)) {
      await voltar.click();
      await expect(painel.getByRole("heading", { name: RAZAO_TELHA, exact: true })).toBeVisible();
    }
  }
});

test("F15 limite@autopecasrota.com.br vê Adicionar empresa desligado e a faixa no limite", async ({ page }) => {
  await entrar(page, "limite@autopecasrota.com.br");
  await page.goto(`/e/${AUTOPECAS}/empresas`);
  await pularTutorial(page);

  await expect(page.getByRole("button", { name: "Adicionar empresa", exact: true })).toBeDisabled();
  const faixa = page.locator(".faixa-plano").first();
  await expect(faixa).toContainText("2 de 1 empresa");
  await expect(faixa.locator('[data-no-limite="true"]')).toBeVisible();
  await expect(faixa).toContainText("A conta tem mais empresas (2) do que o plano permite (1).");
});
