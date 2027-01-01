import { expect, test, type Page } from "@playwright/test";
import { apiDoSimulador } from "./servidor-falso";

const empresa = "e1000000-0000-4000-8000-000000000001";

async function entrar(page: Page, usuario = "operador") {
  await page.goto("/login");
  await page
    .getByLabel(/e-?mail/i)
    .first()
    .fill(usuario + "@prazo.test");
  await page.getByLabel(/^senha$/i).fill("ledgr2026");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/(e\/[0-9a-f-]{36}\/|acesso-empresas)/);
}

async function equipe(page: Page) {
  await entrar(page);
  await page.goto(`/e/${empresa}/empresas?aba=equipe`);
  const pular = page.getByRole("button", { name: "Pular", exact: true });
  await pular.waitFor({ timeout: 4000 }).catch(() => {});
  if (await pular.isVisible()) await pular.click();
}

test("o operador publica e encerra o código mostrado na Assinatura", async ({ page }) => {
  await entrar(page);
  await page.goto("/admin/promocoes");
  await page.getByRole("button", { name: "Nova promoção" }).click();
  const codigo = "SOL-" + Date.now();
  await page.getByLabel("Nome interno").fill("Semana do Sol");
  await page.getByRole("combobox", { name: "Plano", exact: true }).selectOption("padrao");
  await page.getByLabel("Desconto", { exact: true }).fill("20");
  await page
    .getByLabel("Último dia", { exact: false })
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  await page.getByLabel("Código opcional").fill(codigo);
  await page.getByLabel("Exibir código").check();
  await page.getByRole("button", { name: "Criar promoção" }).click();
  const artigo = page.getByRole("article").filter({ hasText: codigo });
  await expect(artigo).toContainText("Criada por Operador");
  const assinatura = `/e/${empresa}/assinatura`;
  await page.goto(assinatura);
  const plano = page.getByRole("region", { name: "Plano escolhido" });
  await expect(plano.getByText("R$ 239,20 na primeira cobrança")).toBeVisible();
  await expect(plano.getByText(codigo, { exact: true })).toBeVisible();
  await page.goto("/admin/promocoes");
  await artigo.getByRole("button", { name: "Encerrar promoção" }).click();
  await artigo.getByRole("button", { name: "Confirmar encerramento" }).click();
  await expect(artigo).toContainText("Encerrada por Operador");
  await page.goto(assinatura);
  await expect(plano).toBeVisible();
  await expect(page.getByText(codigo, { exact: true })).toHaveCount(0);
});

test("o convite exige escolha e mantém a empresa e o prazo", async ({ page }) => {
  await equipe(page);
  await page.getByRole("button", { name: "Convidar pessoa", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "Convidar pessoa" });
  await modal.getByLabel("E-mail da pessoa").fill(`teste-${Date.now()}@example.com`);
  await modal.getByText("Enviar convite").click();
  await expect(modal.getByText(/Escolha o acesso/)).toBeVisible();
  await modal.getByLabel("Só estas empresas").check();
  await modal.getByLabel("Buscar empresas").fill("Lua");
  await modal.getByLabel(/Lua Ltda/).check();
  await modal.getByRole("combobox", { name: "Prazo", exact: true }).selectOption("14");
  await modal.getByText("Enviar convite").click();
  await expect(modal.getByRole("status")).toContainText("Convite enviado");
  await page.keyboard.press("Escape");
  await expect(page.getByText("1 empresa(s) · 14 dias").first()).toBeVisible();
});

test("conceder, restringir, estender e revogar um acesso", async ({ page }) => {
  await equipe(page);
  await page.getByRole("button", { name: "Bia Prazo" }).click();
  await page.getByRole("button", { name: "Gerenciar acesso" }).click();
  const modal = page.getByRole("dialog", { name: "Acesso de Bia Prazo" });
  await modal.getByLabel(/Sol Ltda/).check();
  await modal.getByText("Conceder às selecionadas").click();
  await expect(modal.getByText("Acessos ativos (1)")).toBeVisible();
  await modal.getByLabel("Restringir às empresas liberadas").click();
  await modal.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(modal.getByLabel("Restringir às empresas liberadas")).toBeChecked();
  await modal.getByRole("button", { name: "Estender" }).click();
  await modal.getByRole("combobox").selectOption("sem");
  await modal.getByText("Confirmar extensão").click();
  await expect(modal.getByText("Ativo · Sem prazo")).toBeVisible();
  await modal.getByText("Revogar", { exact: true }).click();
  await modal.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(modal.getByText("Acessos ativos (0)")).toBeVisible();
  await modal.getByText("Histórico (1)").click();
  await expect(modal.getByText(/Revogado por Operador/)).toBeVisible();
});

test("analista com o último acesso vencido sai da empresa antiga sem expor nomes", async ({ page, context }) => {
  await entrar(page, "caio");
  await context.addCookies([{ name: "ledgr-empresa-recente", value: empresa, url: new URL("/", page.url()).href }]);
  await page.goto(`/e/${empresa}/empresas`);
  await expect(page.getByRole("heading", { name: "Nenhuma empresa liberada" })).toBeVisible();
  await expect(page.getByText(/Sol Ltda|Lua Ltda/)).toHaveCount(0);
  await expect
    .poll(async () => (await context.cookies()).some((c) => c.name === "ledgr-empresa-recente"))
    .toBe(false);
});

test("analista só vê a empresa delegada e recebe o aviso de vencimento", async ({ page }) => {
  await entrar(page, "dina");
  await page.goto(`/e/${empresa}/empresas`);
  await expect(page.getByText(/Seu acesso a esta empresa termina em/)).toBeVisible();
  await expect(page.getByText(/Lua Ltda/)).toHaveCount(0);
  await page.goto("/e/e1000000-0000-4000-8000-000000000002/empresas");
  await expect(page.getByRole("heading", { name: "Escolha uma empresa" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sol Ltda" })).toBeVisible();
  await expect(page.getByText(/Lua Ltda/)).toHaveCount(0);
});

// reler a tela a cada volta à janela levava a rolagem ao topo e, sem internet, derrubava a página (#714)
test("voltar à janela confere o acesso do analista sem reler a tela", async ({ page }) => {
  await entrar(page, "dina");
  await page.goto(`/e/${empresa}/historico`);
  await expect(page.getByText(/Seu acesso a esta empresa termina em/)).toBeVisible();
  await page.waitForLoadState("networkidle");

  const releituras: string[] = [];
  page.on("request", (pedido) => {
    if (pedido.url().includes("_rsc=")) releituras.push(pedido.url());
  });
  // duas voltas: quando a segunda conferência responde, a releitura que a primeira pedisse já teria saído
  for (let volta = 0; volta < 2; volta++) {
    const conferencia = page.waitForResponse((resposta) => "next-action" in resposta.request().headers());
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    expect((await conferencia).ok()).toBe(true);
  }
  expect(releituras).toEqual([]);
});

const fake = `${apiDoSimulador}/dev`;

for (const removida of [false, true]) {
  test(removida ? "empresa removida antes do aceite não libera a matriz" : "aceite por e-mail abre só a filial com prazo", async ({ page, request }) => {
    const resposta = await request.post(`${fake}/convite-prazo?removida=${Number(removida)}`);
    expect(resposta.status()).toBe(201);
    const { token, empresa: filial } = await resposta.json();
    await page.goto("/aceitar-convite#token=" + token);
    await page.getByLabel("Seu nome", { exact: true }).fill("Ana Teste");
    await page.getByLabel("Senha", { exact: true }).fill("Exemplo-Ledgr-2026");
    await page.getByLabel("Repita a senha", { exact: true }).fill("Exemplo-Ledgr-2026");
    await page.getByRole("button", { name: "Criar conta e entrar" }).click();
    if (removida) {
      await expect(page.getByRole("heading", { name: "Nenhuma empresa liberada" })).toBeVisible({ timeout: 15000 });
      await expect(page.getByText(/Filial de teste/)).toHaveCount(0);
    } else {
      await page.waitForURL(`**/e/${filial}/visao-geral`);
      await expect(page.getByText(/Seu acesso a esta empresa termina em/)).toBeVisible();
      await page.goto(`/e/${filial}/empresas`);
      await expect(page.getByRole("row", { name: /Filial de teste/ })).toBeVisible();
      await expect(page.getByText(/empresas do plano/)).toHaveCount(0);
    }
    await expect(page.getByText(/Matriz de teste/)).toHaveCount(0);
  });
}

test("vencimento na aba aberta atualiza a conta e remove a empresa recente sem navegar manualmente", async ({ page, request, context }) => {
  const prazo = fake + "/vencimento-na-aba";
  expect((await request.post(prazo)).ok()).toBe(true);
  await page.clock.install();
  await entrar(page, "eva");
  await page.goto(`/e/${empresa}/empresas`);
  await expect(page.getByText(/Seu acesso a esta empresa termina em/)).toBeVisible();
  await context.addCookies([{ name: "ledgr-empresa-recente", value: empresa, url: new URL("/", page.url()).href }]);
  expect((await request.post(prazo + "?vencido=1")).ok()).toBe(true);
  await page.clock.fastForward(61000);
  await expect(page.getByRole("heading", { name: "Nenhuma empresa liberada" })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/Sol Ltda|Lua Ltda/)).toHaveCount(0);
  await expect.poll(async () => (await context.cookies()).some(c => c.name === "ledgr-empresa-recente")).toBe(false);
});
