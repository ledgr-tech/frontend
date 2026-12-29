import { expect, test, type Page } from "@playwright/test";

const SENHA = "ledgr2026";
const CAFE_AROMA = "semplano@cafearoma.com.br";
// conta só deste teste: a Bom Preço é ativada por código no assinatura.spec, que roda antes
const MERCADO_VILA = "acabou@mercadovila.com.br";

const DENTRO_DA_EMPRESA = /\/e\/[0-9a-f-]{36}\//;

async function entrar(page: Page, email: string, senha = SENHA) {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(email);
  await page.getByLabel(/^senha$/i).fill(senha);
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(DENTRO_DA_EMPRESA);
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

test("a saúde do site e do simulador responde sem sessão", async ({ request }) => {
  const resposta = await request.get("/api/saude", { maxRedirects: 0 });
  expect(resposta.status()).toBe(200);
  expect(await resposta.json()).toEqual({ ok: true });
});

test("F16 senha errada e e-mail inexistente dão a mesma mensagem", async ({ page }) => {
  await page.goto("/login");
  const senha = page.getByLabel(/^senha$/i);

  await page.getByLabel(/e-?mail/i).first().fill("financeiro@telhacerta.com.br");
  await senha.fill("senha-errada");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await expect(senha).toHaveAccessibleDescription("E-mail ou senha incorretos. Confira e tente de novo.");

  await page.getByLabel(/e-?mail/i).first().fill(`inexistente-${Date.now()}@example.com`);
  await senha.fill("qualquer-senha");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await expect(senha).toHaveAccessibleDescription("E-mail ou senha incorretos. Confira e tente de novo.");
});

test("o link de uma tela sobrevive ao login, e a aba leva o nome dela (#714)", async ({ page }) => {
  const tela = "/e/e0000000-0000-4000-8000-000000000001/extratos?filtro=problema";
  await page.goto(tela);
  await expect(page).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("voltar") === tela);

  await page.getByLabel(/e-?mail/i).first().fill("financeiro@telhacerta.com.br");
  await page.getByLabel(/^senha$/i).fill(SENHA);
  await page.getByRole("button", { name: /^entrar$/i }).click();

  await expect(page).toHaveURL(tela);
  await expect(page.getByRole("button", { name: /^Com problema/ })).toHaveAttribute("aria-pressed", "true");
  // o título vem do Shell, não do metadata: só no navegador dá para ver que sobra um só
  await expect(page).toHaveTitle(/^Extratos · Telha Certa/);
  await expect(page.locator("head title")).toHaveCount(1);
});

test("o filtro escolhido sobrevive a abrir a conciliação, voltar e recarregar (#714)", async ({ page }) => {
  await entrar(page, "financeiro@telhacerta.com.br");
  await page.goto("/e/e0000000-0000-4000-8000-000000000001/historico");
  await pularTutorial(page);

  const comPendencia = page.getByRole("button", { name: /^Com pendência/ });
  await comPendencia.click();
  await expect(page).toHaveURL(/\/historico\?filtro=pendentes$/);

  await page.getByRole("link", { name: "Abrir a comparação" }).click();
  await page.waitForURL(/\/conciliacoes\//);
  await page.goBack();
  await expect(comPendencia).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expect(comPendencia).toHaveAttribute("aria-pressed", "true");
});

test("F17 Esqueci a senha confirma o envio para qualquer e-mail", async ({ page }) => {
  const email = `inexistente-${Date.now()}@example.com`;
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(email);
  await page.getByRole("button", { name: "Esqueci a senha", exact: true }).click();

  const formulario = page.getByRole("dialog", { name: "Esqueceu a senha?" });
  await formulario.getByLabel("E-mail da conta").fill(email);
  await formulario.getByRole("button", { name: "Enviar link", exact: true }).click();

  const confirmacao = page.getByRole("dialog", { name: "Confira seu e-mail." });
  await expect(confirmacao.getByRole("heading", { name: "Confira seu e-mail." })).toBeVisible();
  await expect(confirmacao).toContainText(`Se houver uma conta com ${email}`);
  await expect(confirmacao.getByRole("button", { name: "Voltar ao login", exact: true })).toBeVisible();
});

test("F18 semplano@cafearoma.com.br entra e chega à Assinatura, também pelo endereço antigo /plano", async ({ page }) => {
  await entrar(page, CAFE_AROMA);

  await page.goto("/plano");
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\/assinatura/);
  await pularTutorial(page);

  await expect(page.getByRole("heading", { name: "Assinatura", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Assinar o Padrão" })).toBeEnabled();
  await expect(page.getByText("Tenho um código de ativação")).toBeVisible();
});

test("F19 acabou@mercadovila.com.br vê os planos no lugar da nova conciliação", async ({ page }) => {
  await entrar(page, MERCADO_VILA);
  const empresa = page.url().match(/\/e\/([0-9a-f-]{36})\//)![1];

  await page.goto(`/e/${empresa}/conciliacoes/nova`);
  await pularTutorial(page);

  await expect(page.getByRole("heading", { name: "Nova conciliação", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Seu teste de 14 dias acabou." })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Assinar o / }).first()).toBeVisible();
});
