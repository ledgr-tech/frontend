import { expect, test, type Page } from "@playwright/test";

// A Assinatura contra o backend de mentira (scripts/backend-fake.mjs): o portal da Stripe de quem já
// assina e o código de ativação das empresas piloto. As respostas da Stripe são as do fake: o portal
// volta para a própria Assinatura, e o código PILOTO-2026 libera o Avançado por 90 dias.
const SENHA = "ledgr2026";
// "Auto Peças Rota" assina o Essencial pela Stripe; "Bom Preço" está com o teste encerrado
const ASSINANTE = "limite@autopecasrota.com.br";
const SEM_ASSINATURA = "encerrado@bompreco.com.br";

async function entrarNaAssinatura(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(email);
  await page.getByLabel(/^senha$/i).fill(SENHA);
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
  const empresa = page.url().match(/\/e\/([0-9a-f-]{36})\//)![1];
  await page.goto(`/e/${empresa}/assinatura`);
  return empresa;
}

test("quem assina abre o portal da Stripe pelo Gerenciar assinatura", async ({ page }) => {
  // o fake devolve um endereço da Stripe; o teste não sai para a internet
  await page.route("https://billing.stripe.com/**", (rota) => rota.fulfill({ contentType: "text/html", body: "<h1>Portal da Stripe</h1>" }));
  await entrarNaAssinatura(page, ASSINANTE);
  const painel = page.getByRole("region", { name: "Plano escolhido" });
  await expect(painel.getByText("Trocar de plano ou de cartão, ver faturas e cancelar.")).toBeVisible();
  // quem assina não vê o código de ativação
  await expect(page.getByText("Tenho um código de ativação")).toHaveCount(0);
  await painel.getByRole("button", { name: "Gerenciar assinatura" }).click();
  // na mesma aba
  await page.waitForURL("https://billing.stripe.com/p/session/test_ledgr_fake");
  await expect(page.getByRole("heading", { name: "Portal da Stripe" })).toBeVisible();
});

test("o código de ativação: inválido, conta já ativa e válido", async ({ page }) => {
  await entrarNaAssinatura(page, SEM_ASSINATURA);
  await page.getByText("Tenho um código de ativação").click();
  const campo = page.getByLabel("Código de ativação");
  const ativar = page.getByRole("button", { name: "Ativar" });

  await campo.fill("NAO-EXISTE");
  await ativar.click();
  // pelo texto: o anunciador de rotas do Next também é um alert
  await expect(page.getByText("Código inválido, expirado ou já usado.")).toBeVisible();

  // a conta virou ativa em outra aba: o 409 traz o texto do backend
  await campo.fill("SIMULAR-409");
  await ativar.click();
  await expect(page.getByText("Sua conta já está ativa.")).toBeVisible();

  await campo.fill("  piloto-2026  ");
  await ativar.click();
  await expect(page.getByText(/^Plano Avançado liberado até \d{2}\/\d{2}(\/\d{4})?\.$/)).toBeVisible();
  // o /me relido já traz a conta no Avançado: o painel abre no plano da conta
  await expect(page.getByRole("region", { name: "Plano escolhido" }).getByRole("heading", { name: "Avançado" })).toBeVisible();
  // nada do código ficou na URL
  expect(page.url()).not.toMatch(/piloto/i);
});
