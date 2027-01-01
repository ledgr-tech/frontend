import { expect, test, type Page } from "@playwright/test";

const SENHA = "ledgr2026";
const EMPRESA = "e0000000-0000-4000-8000-000000000001";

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

test("F01 analista não vê ações de fechamento, API nem Conexões", async ({ page }) => {
  await entrar(page, "analista@telhacerta.com.br");

  await page.goto(`/e/${EMPRESA}/fechamentos`);
  await pularTutorial(page);
  // o aviso prova que o painel do mês carregou: sem ele, a ausência do "Fechar" não diria nada
  await expect(page.getByText("Só o admin ou o gestor do escritório fecham e reabrem o mês.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Fechar / })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Reabrir / })).toHaveCount(0);

  await page.keyboard.press("Control+,");
  const configuracoes = page.getByRole("dialog", { name: "Configurações" });
  // idem: a janela aberta, com uma seção que o analista vê, antes de dizer que API e Conexões faltam
  await expect(configuracoes.getByRole("button", { name: "Conciliação", exact: true })).toBeVisible();
  await expect(configuracoes.getByRole("button", { name: "API", exact: true })).toHaveCount(0);
  await expect(configuracoes.getByRole("button", { name: "Conexões", exact: true })).toHaveCount(0);
});

test("F02 gestor convida somente uma pessoa com papel de analista", async ({ page }) => {
  await entrar(page, "gestor@telhacerta.com.br");
  await page.goto(`/e/${EMPRESA}/empresas?aba=equipe`);
  await pularTutorial(page);

  await page.getByRole("button", { name: "Convidar pessoa", exact: true }).click();
  const convite = page.getByRole("dialog", { name: "Convidar pessoa" });
  await expect(convite.getByRole("button", { name: /^Analista/ })).toBeDisabled();
  await expect(convite.getByRole("button", { name: /^Gestor/ })).toHaveCount(0);

  const email = `e2e-${Date.now()}@example.com`;
  await convite.getByLabel("E-mail da pessoa").fill(email);
  await convite.getByRole("button", { name: "Enviar convite", exact: true }).click();
  await expect(convite.getByRole("status")).toContainText(`Convite enviado para ${email}`);

  // cancela o convite, para não acumular pendentes na Telha a cada rodada no mesmo fake
  await page.keyboard.press("Escape");
  await expect(convite).toBeHidden();
  const pendentes = page.getByRole("table", { name: "Convites pendentes" });
  await pendentes.getByRole("button", { name: email }).click();
  const cancelar = page.getByRole("complementary", { name: "Convite escolhido" }).getByRole("button", { name: "Cancelar convite" });
  await cancelar.click();
  await expect(page.getByText("O link do convite deixa de funcionar na hora.")).toBeVisible();
  await cancelar.click();
  await expect(pendentes.getByRole("button", { name: email })).toHaveCount(0);
});

test("F03 admin muda o papel de André para Gestor e o painel atualiza", async ({ page }) => {
  await entrar(page, "financeiro@telhacerta.com.br");
  await page.goto(`/e/${EMPRESA}/empresas?aba=equipe`);
  await pularTutorial(page);

  const painel = page.getByRole("complementary", { name: "Pessoa escolhida" });
  try {
    await page.getByRole("button", { name: "André Analista", exact: true }).click();
    await page.getByRole("button", { name: "Papel de André Analista" }).click();
    await page.getByRole("menuitemradio", { name: /^Gestor/ }).click();

    await expect(painel.locator(".rotulo")).toHaveText("Gestor");
    await expect(page.getByRole("row", { name: /André Analista.*Gestor/ })).toBeVisible();
  } finally {
    await page.getByRole("button", { name: "André Analista", exact: true }).click();
    await page.getByRole("button", { name: "Papel de André Analista" }).click();
    await page.getByRole("menuitemradio", { name: /^Analista/ }).click();

    await expect(painel.locator(".rotulo")).toHaveText("Analista");
    await expect(page.getByRole("row", { name: /André Analista.*Analista/ })).toBeVisible();
  }
});
