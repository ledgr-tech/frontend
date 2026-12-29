import { expect, test, type Page } from "@playwright/test";

const EMAIL = "financeiro@telhacerta.com.br";
const SENHA = "ledgr2026";

async function entrar(page: Page) {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(EMAIL);
  await page.getByLabel(/^senha$/i).fill(SENHA);
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
  return page.url().match(/\/e\/([0-9a-f-]{36})\//)![1];
}

async function fecharTutorialSeAparecer(page: Page) {
  const fechar = page.getByRole("button", { name: "Fechar o tutorial", exact: true });
  await fechar.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  if (await fechar.isVisible().catch(() => false)) {
    await fechar.click();
    await expect(fechar).not.toBeVisible();
  }
}

async function conferirCartoes(page: Page) {
  const cartoes = page.locator(".extrato-cartao:visible");
  await expect(cartoes).not.toHaveCount(0);

  const selos = await cartoes.evaluateAll((elementos) =>
    elementos.flatMap((cartao) => {
      const direitaCartao = cartao.getBoundingClientRect().right;
      return Array.from(cartao.querySelectorAll(".selo"))
        .filter((selo) => {
          const retangulo = selo.getBoundingClientRect();
          return retangulo.width > 0 && retangulo.height > 0;
        })
        .map((selo) => {
          const retangulo = selo.getBoundingClientRect();
          return {
            texto: selo.textContent?.trim() ?? "",
            dentro: retangulo.right <= direitaCartao + 1,
          };
        });
    }),
  );

  expect(selos.length).toBeGreaterThan(0);
  expect(
    selos.filter((selo) => !selo.dentro),
    "todo selo visível deve ficar dentro do cartão",
  ).toEqual([]);

  const largura = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(largura.scrollWidth, "a página não deve rolar horizontalmente").toBeLessThanOrEqual(
    largura.clientWidth,
  );
}

test("Extratos: o selo da versão substituída fica na folha, sem rolagem lateral em 375 px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const empresa = await entrar(page);
  await page.goto(`/e/${empresa}/extratos`);
  await fecharTutorialSeAparecer(page);

  // em maços (22/12): a versão substituída aparece ao abrir um maço com mais de uma versão do sistema (o "+N" da
  // capa), na linha do tempo das folhas; o selo dela pode ser o do problema de leitura, o carimbo é sempre o mesmo
  await page.locator(".maco", { has: page.locator(".maco-capa-versoes") }).first().click();
  await expect(page.locator(".maco-solta[data-anterior]").first()).toBeVisible();
  await conferirCartoes(page);

  // a 360 px o nome da taxa quebra em três linhas: a capa cresce com ele, e a barra não é cortada (#734)
  await page.setViewportSize({ width: 360, height: 800 });
  const barras = page.locator(".maco-capa .vg-progresso");
  await expect(barras.first()).toBeVisible();
  const cortadas = await barras.evaluateAll((todas) =>
    todas.filter((barra) => barra.getBoundingClientRect().bottom > barra.closest(".maco-capa")!.getBoundingClientRect().bottom).length,
  );
  expect(cortadas, "a barra da taxa fica inteira dentro da capa").toBe(0);
});

test("Fechamentos: os selos ficam nos cartões sem rolagem lateral em 375 px", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const empresa = await entrar(page);
  await page.goto(`/e/${empresa}/fechamentos`);
  await fecharTutorialSeAparecer(page);

  await conferirCartoes(page);
});
