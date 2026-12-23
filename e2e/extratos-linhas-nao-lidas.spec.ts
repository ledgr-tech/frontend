import { expect, test, type Page } from "@playwright/test";

// Os motivos das linhas não lidas em Extratos (Rodada 6B-1 do plano de desempenho): a tela abre sem buscá-los,
// e o painel busca os do arquivo aberto, uma vez. Só lê: não muda o que os outros testes encontram no backend-fake.

const TELHA_CERTA = "e0000000-0000-4000-8000-000000000001";
const HORIZONTE = "e0000000-0000-4000-8000-000000000002";
const COM_PROBLEMA = "09-setembro-sistema-erp.csv";

async function entrar(page: Page) {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill("analista@telhacerta.com.br");
  await page.getByLabel(/^senha$/i).fill("ledgr2026");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
}

async function abrirExtratos(page: Page, empresa: string) {
  await page.goto(`/e/${empresa}/extratos`);
  const pular = page.getByRole("button", { name: "Pular", exact: true });
  await pular.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  if (await pular.isVisible().catch(() => false)) {
    await page.getByRole("checkbox", { name: "Não mostrar mais tutoriais" }).check();
    await pular.click();
    await expect(pular).not.toBeVisible();
  }
}

/** As Server Actions que leem um extrato (o corpo é o id): as dos avisos e do tutorial ficam de fora. */
function contarLeituras(page: Page) {
  const leituras: string[] = [];
  page.on("request", (pedido) => {
    if (pedido.headers()["next-action"] && /^\["[0-9a-f-]{36}"\]$/.test(pedido.postData() ?? "")) leituras.push(pedido.postData()!);
  });
  return leituras;
}

const folha = (page: Page, nome: string) => page.locator(".extrato-cartao", { has: page.getByTitle(nome, { exact: true }) });
/** O arquivo fica dentro do maço do mês dele: abre o maço, se a folha ainda não está à vista. */
async function abrirMaco(page: Page, mes: string, nome: string) {
  if ((await folha(page, nome).count()) === 0) await page.locator(".maco", { hasText: mes }).first().click();
  await expect(folha(page, nome)).toBeVisible();
}
async function escolher(page: Page, mes: string, nome: string) {
  await abrirMaco(page, mes, nome);
  await folha(page, nome).click();
}
const painel = (page: Page) => page.getByRole("region", { name: "Arquivo selecionado" });

for (const [tela, viewport] of [
  ["computador", { width: 1440, height: 900 }],
  ["celular", { width: 375, height: 812 }],
] as const) {
  test(`${tela}: o motivo vem quando o painel abre, uma vez só por arquivo`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await entrar(page);
    const leituras = contarLeituras(page);
    await abrirExtratos(page, TELHA_CERTA);
    await page.waitForLoadState("networkidle");
    expect(leituras).toEqual([]);

    // pelo teclado: Enter na folha abre o painel do arquivo
    await abrirMaco(page, "Setembro de 2026", COM_PROBLEMA);
    expect(leituras).toEqual([]);
    await folha(page, COM_PROBLEMA).focus();
    await page.keyboard.press("Enter");
    await expect(painel(page).getByRole("heading", { name: COM_PROBLEMA })).toBeVisible();
    await expect(painel(page).getByRole("heading", { name: "1 linha não lida" })).toBeVisible();
    await expect(painel(page).getByRole("listitem")).toHaveCount(1);
    expect(leituras).toHaveLength(1);

    await escolher(page, "Outubro de 2026", "10-outubro-banco-itau.ofx");
    await expect(painel(page).getByText(/não lida/)).toHaveCount(0);
    await escolher(page, "Setembro de 2026", COM_PROBLEMA);
    await expect(painel(page).getByRole("listitem")).toHaveCount(1);
    expect(leituras).toHaveLength(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("sem conexão a contagem fica, e o Tentar de novo recupera", async ({ page }) => {
  await entrar(page);
  await abrirExtratos(page, TELHA_CERTA);
  await page.waitForLoadState("networkidle");
  await page.route("**/extratos", (rota) => (rota.request().headers()["next-action"] ? rota.abort() : rota.continue()));
  await escolher(page, "Setembro de 2026", COM_PROBLEMA);
  await expect(painel(page).getByText("Não deu para carregar os motivos.")).toBeVisible();
  await expect(painel(page).getByRole("heading", { name: "1 linha não lida" })).toBeVisible();

  await page.unroute("**/extratos");
  await painel(page).getByRole("button", { name: "Tentar de novo" }).click();
  await expect(painel(page).getByRole("listitem")).toHaveCount(1);
});

test("trocar de empresa não leva os motivos lidos: a outra lê os dela", async ({ page }) => {
  await entrar(page);
  const leituras = contarLeituras(page);
  await abrirExtratos(page, TELHA_CERTA);
  await escolher(page, "Setembro de 2026", COM_PROBLEMA);
  await expect(painel(page).getByRole("listitem")).toHaveCount(1);

  // pelo seletor, sem recarregar a página: é onde um estado do cliente poderia sobreviver
  await page.getByRole("button", { name: /^Empresa:/ }).click();
  await page.getByRole("dialog", { name: "Trocar de empresa" }).getByRole("button", { name: "Construtora Horizonte Ltda", exact: true }).click();
  await page.waitForURL(new RegExp(`/e/${HORIZONTE}/extratos`));
  await expect(page.getByText("15 arquivos").first()).toBeVisible();
  await expect(painel(page).getByRole("listitem")).toHaveCount(0);
  await escolher(page, "Setembro de 2026", COM_PROBLEMA);
  await expect(painel(page).getByRole("listitem")).toHaveCount(1);
  expect(new Set(leituras).size).toBe(2);
});
