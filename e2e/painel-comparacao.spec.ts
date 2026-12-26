import { expect, test, type Page } from "@playwright/test";

const EMAIL = "financeiro@telhacerta.com.br";
const SENHA = "ledgr2026";

const combinacoes = [1100, 1199, 1200, 1440].flatMap((largura) =>
  (["aberto", "recolhido"] as const).map((menu) => ({
    largura,
    menu,
    painelEsperado: menu === "aberto" ? largura >= 1440 : largura >= 1200,
  })),
);

async function pularTutorial(page: Page) {
  const pular = page.getByRole("button", { name: "Pular", exact: true });
  await pular.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  if (await pular.isVisible().catch(() => false)) {
    await page.getByRole("checkbox", { name: "Não mostrar mais tutoriais" }).check();
    await pular.click();
    await expect(pular).not.toBeVisible();
  }
}

async function entrarNaComparacao(page: Page, largura: number, menu: "aberto" | "recolhido") {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(EMAIL);
  await page.getByLabel(/^senha$/i).fill(SENHA);
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
  const empresa = page.url().match(/\/e\/([0-9a-f-]{36})\//)![1];

  const abrirMenu = page.getByRole("button", { name: "Abrir menu", exact: true });
  if (await abrirMenu.isVisible()) await abrirMenu.click();
  await expect(page.getByRole("button", { name: "Recolher menu", exact: true })).toBeVisible();
  if (menu === "recolhido") {
    await page.getByRole("button", { name: "Recolher menu", exact: true }).click();
    await expect(page.getByRole("button", { name: "Abrir menu", exact: true })).toBeVisible();
  }

  await page.goto(`/e/${empresa}/dashboard`);
  await pularTutorial(page);
  // com o ano: os testes de fluxo sorteiam um mês de outro ano no mesmo servidor, e às vezes sai setembro
  const setembro = page.getByRole("region", { name: "Setembro de 2026" });
  await expect(setembro).toBeVisible();
  await setembro.getByRole("button", { name: /09-setembro-banco-itau\.ofx/i }).dblclick();
  await page.waitForURL(/\/conciliacoes\/[0-9a-f-]{36}/);
  await pularTutorial(page);
}

test.describe("painel da comparação em diferentes larguras", () => {
  for (const { largura, menu, painelEsperado } of combinacoes) {
    test(`largura ${largura}px, menu ${menu}`, async ({ page }) => {
      await entrarNaComparacao(page, largura, menu);

      await expect(page.getByRole("heading", { name: "Comparação direta", exact: true })).toBeVisible();
      const tabela = page.locator(".dash-tabela-rolagem").getByRole("table");
      await expect(tabela).toBeVisible();
      const painel = page.getByRole("complementary", { name: "Detalhe da linha", exact: true });
      if (painelEsperado) await expect.soft(painel).toBeVisible();
      else await expect.soft(painel).toHaveCount(0);

      // pelo cabeçalho: numa linha só de um lado, o outro vira uma célula única ("sem lançamento")
      const descricoes = tabela.getByRole("columnheader", { name: /^Descrição/ });
      await expect(descricoes).toHaveCount(2);
      for (const lado of [0, 1]) {
        const caixa = await descricoes.nth(lado).boundingBox();
        expect.soft(caixa?.width ?? 0).toBeGreaterThanOrEqual(60);
      }

      const rolagem = await page.locator(".dash-tabela-rolagem").evaluate((element) => ({
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      }));
      expect.soft(rolagem.scrollWidth).toBeLessThanOrEqual(rolagem.clientWidth + 1);

      const sistema = await tabela.getByRole("columnheader", { name: "Sistema", exact: true }).boundingBox();
      expect.soft(sistema).not.toBeNull();
      if (sistema) expect.soft(sistema.x + sistema.width).toBeLessThanOrEqual(largura);
    });
  }
});

// F4 (22/12): o flex-basis de 360px do título valia de altura no painel lateral, que é uma coluna, e abria ~320px vazios
test("o topo do painel lateral da linha não guarda altura vazia", async ({ page }) => {
  await entrarNaComparacao(page, 1440, "aberto");
  await page.getByRole("row").filter({ has: page.getByRole("button", { name: /^Marcar .* como conferida$/ }) }).first().dblclick();
  const titulo = page.getByRole("dialog").locator(".dash-cabecalho > div:first-child");
  await expect(titulo).toBeVisible();
  const vazio = await titulo.evaluate((el) => el.getBoundingClientRect().bottom - el.lastElementChild!.getBoundingClientRect().bottom);
  expect(vazio).toBeLessThan(8);
});
