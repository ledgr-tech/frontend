import { expect, test, type Page } from "@playwright/test";
import { apiDoSimulador } from "./servidor-falso";

// A Assinatura contra o backend de mentira (scripts/backend-fake.mjs): o portal da Stripe de quem já
// assina e o código de ativação das empresas piloto. As respostas da Stripe são as do fake: o portal
// devolve um endereço da Stripe que o teste intercepta, e o código ATIVA-ABCD-EFGH libera o Avançado por 30 dias.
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

test("o código de ativação: o 422, os dois 409 e o código válido, com os textos do backend", async ({ page }) => {
  await entrarNaAssinatura(page, SEM_ASSINATURA);
  await page.getByText("Tenho um código de ativação").click();
  const campo = page.getByLabel("Código de ativação");
  const ativar = page.getByRole("button", { name: "Ativar" });
  // pelo texto: o anunciador de rotas do Next também é um alert
  const recusa = async (codigo: string, texto: string) => {
    await campo.fill(codigo);
    await ativar.click();
    await expect(page.getByText(texto, { exact: true })).toBeVisible();
    // nenhuma recusa diz que o código foi gasto, e o campo segue com o que a pessoa digitou
    await expect(page.getByText(/gasto|consumido/i)).toHaveCount(0);
    await expect(campo).toHaveValue(codigo);
  };

  // inválido, vencido ou já usado: a mesma resposta, sem distinguir
  await recusa("ATIVA-XXXX-XXXX", "Código inválido, expirado ou já usado.");
  // a conta já ativa, e a que já teve assinatura na Stripe (o fake simula os dois, que a tela não mostra de verdade)
  await recusa("SIMULAR-409", "Sua conta já está ativa.");
  await recusa(
    "SIMULAR-409-ENCERRADA",
    "O código não vale para contas que já iniciaram uma assinatura. Para usar o Ledgr, assine pela área de assinatura.",
  );

  // como foi ditado: minúsculas e espaços, que o backend aceita
  await campo.fill("ativa abcd efgh");
  await ativar.click();
  await expect(page.getByText(/^Plano Avançado liberado até \d{2}\/\d{2}(\/\d{4})?\.$/)).toBeVisible();
  // o /me relido já traz a conta no Avançado: o painel abre no plano da conta
  await expect(page.getByRole("region", { name: "Plano escolhido" }).getByRole("heading", { name: "Avançado" })).toBeVisible();
  // nada do código ficou na URL
  expect(page.url()).not.toMatch(/abcd/i);
});

test("o plano Essencial bloqueia apenas a autorização e oferece o link para os planos", async ({ page, request }) => {
  await entrarNaAssinatura(page, ASSINANTE);
  const pedido = await request.get(`${apiDoSimulador}/dev/pedido-mcp`);
  const url = new URL((await pedido.json()).url);
  await page.goto(url.pathname + url.search);
  await expect(page.getByText(/Todos os lançamentos do mês, inclusive os conciliados/)).toBeVisible();
  await expect(page.getByText(/as entradas, as saídas e o saldo final/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Autorizar a leitura" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Recusar" })).toBeEnabled();
  await expect(page.getByRole("link", { name: "Ver planos" })).toHaveAttribute("href", "/assinatura");
});

test("a Central publica a ajuda de Assinatura", async ({ page }) => {
  await entrarNaAssinatura(page, ASSINANTE);
  await page.goto("/ajuda/assinatura");
  await expect(page.getByRole("heading", { name: "Usar um código de ativação" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cancelar a assinatura" })).toBeVisible();
});
