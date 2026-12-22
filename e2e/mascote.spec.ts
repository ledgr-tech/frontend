import { expect, test } from "@playwright/test";

test.describe("Abertura da landing no celular", () => {
  test.use({ viewport: { width: 412, height: 823 }, hasTouch: true, reducedMotion: "no-preference" });

  test("o menu abre antes do JavaScript e permanece aberto após a hidratação", async ({ page }) => {
    const scripts = Promise.withResolvers<void>();
    await page.route("**/_next/static/**/*.js*", async (rota) => {
      await scripts.promise;
      await rota.continue();
    });
    await page.goto("/", { waitUntil: "commit" });
    const botao = page.locator(".site-menu-botao");
    const menu = page.getByRole("navigation", { name: "Menu do site" });
    try {
      await botao.tap();
      await expect(menu).toBeVisible();
      await expect(menu.getByRole("link", { name: "Começar agora" })).toHaveAttribute("href", "/cadastro");
    } finally {
      scripts.resolve();
    }
    await expect(botao).toHaveAttribute("aria-expanded", "true");
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(botao).toBeFocused();
  });

  test("o menu leva aos planos mesmo com as seções distantes adiadas", async ({ page }) => {
    await page.goto("/");
    const preco = page.locator("#preco");
    await expect(preco).toHaveAttribute("data-adiada", "");
    await expect(preco).toHaveCSS("content-visibility", "auto");
    await page.getByRole("button", { name: "Abrir menu" }).tap();
    await page.locator('.site-menu-link[href="#preco"]').tap();
    await expect(page.locator("[data-adiada]")).toHaveCount(0);
    await expect.poll(() => preco.evaluate((el) => {
      return Math.abs(el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop));
    })).toBeLessThan(3);
    // A primeira chegada pode coincidir com o ajuste de altura das seções.
    await page.waitForTimeout(500);
    expect(await preco.evaluate((el) =>
      Math.abs(el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop)),
    )).toBeLessThan(3);
  });

  test("o salto ao fim alcança o rodapé", async ({ page }) => {
    await page.goto("/");
    const rodape = page.locator(".landing > footer");
    await expect(rodape).toHaveAttribute("data-adiada", "");
    await page.keyboard.press("End");
    await expect(page.locator("[data-adiada]")).toHaveCount(0);
    await expect(rodape).toBeInViewport();
  });

  test("a barra de rolagem chega ao fim mesmo na tela estreita", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    const rodape = page.locator(".landing > footer");
    await expect(rodape).toHaveAttribute("data-adiada", "");
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await expect(rodape).not.toHaveAttribute("data-adiada", "");
    await expect.poll(() => page.evaluate(() => {
      return document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
    })).toBeLessThan(3);
  });
});

// Os demais fluxos rodam com movimento reduzido. Aqui precisamos exercitar o SVG real.
for (const tela of [
  { nome: "desktop", width: 1440, height: 900, hasTouch: false },
  { nome: "celular", width: 412, height: 823, hasTouch: true },
]) {
  test.describe(`Mascote no ${tela.nome}`, () => {
    test.use({
      reducedMotion: "no-preference",
      viewport: { width: tela.width, height: tela.height },
      hasTouch: tela.hasTouch,
    });

    for (const ancora of ["#preco", "#conexao-ia"]) {
      test(`abrir ${ancora} alinha a seção depois de medir a página`, async ({ page }) => {
        await page.goto(`/${ancora}`);
        await expect(page.locator(".vitrine-compacta[data-medida]")).toBeAttached();
        if (!tela.hasTouch) await expect(page.locator("#por-que")).toHaveAttribute("data-presa", "");
        const secao = page.locator(ancora);
        await expect.poll(() => secao.evaluate((el) => {
          const margem = parseFloat(getComputedStyle(el).scrollMarginTop);
          return Math.abs(el.getBoundingClientRect().top - margem);
        })).toBeLessThan(3);
      });
    }

    test("recarregar com #preco no endereço devolve o ponto em que a pessoa estava", async ({ page }) => {
      await page.goto("/#preco");
      await expect(page.locator(".vitrine-compacta[data-medida]")).toBeAttached();
      await page.waitForTimeout(500); // o realinhamento da abertura termina antes de a pessoa rolar
      await page.evaluate(() => window.scrollTo({ top: 6000, behavior: "instant" }));
      await page.waitForTimeout(300);
      await page.reload();
      await expect(page.locator(".vitrine-compacta[data-medida]")).toBeAttached();
      await page.waitForTimeout(500);
      // a restauração do navegador varia algumas centenas de px com a altura das seções; os planos ficam a ~9 mil daqui
      expect(Math.abs((await page.evaluate(() => window.scrollY)) - 6000)).toBeLessThan(1000);
    });

    test("Pular encerra a apresentação da vareta e libera a rolagem", async ({ page }) => {
      await page.goto("/");
      await expect(page.locator("html")).not.toHaveAttribute("data-abrindo", /.*/);
      const palco = page.locator(".mascote-que-clica");
      await palco.evaluate((el) => {
        // Chegar na posição de leitura da cena antes do clique.
        window.scrollBy({ top: el.getBoundingClientRect().top - 84, behavior: "instant" });
      });
      const pular = page.getByRole("button", { name: "Pular", exact: true });
      await expect(pular).toBeVisible();
      const livre = () => page.evaluate(() => window.dispatchEvent(new WheelEvent("wheel", { cancelable: true })));
      expect(await livre()).toBe(false);
      if (tela.hasTouch) await pular.tap();
      else await pular.click();
      await expect(pular).toHaveCount(0);
      expect(await livre()).toBe(true);
      await expect(palco).not.toHaveAttribute("data-apresentando", "true");
    });

    test("o login anima atrás do cartão e mantém o formulário acessível", async ({ page }) => {
      await page.goto("/login");
      const palco = page.locator(".login-mascote-palco");
      // No login a folha sobe atrás da borda. O grupo #personagem fica na origem.
      const folha = palco.locator("svg [data-folha]").first();
      await expect(folha).toBeAttached();
      await expect(palco).toHaveCSS("opacity", "1");
      await expect(page.locator(".login-mascote-frente > svg")).toHaveCount(1);
      const pose = () => folha.getAttribute("transform");
      const primeira = await pose();
      await expect.poll(pose).not.toBe(primeira);
      const senha = page.getByLabel("Senha", { exact: true });
      await senha.click();
      await expect(senha).toBeFocused();
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(page.locator(".login-mascote svg")).toHaveCount(0);
      await expect(senha).toBeEditable();
    });

    test("monta só a cena visível, pausa ao sair e volta sem duplicar o desenho", async ({ page }) => {
      await page.goto("/");
      const palco = page.locator(".problema-mascote");
      const desenho = palco.locator(".mascote-vivo-palco > svg");
      await expect(palco).toBeAttached();
      await expect(desenho).toHaveCount(0);
      const trazer = () => palco.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await trazer();
      await expect(palco).toBeEnabled();
      await expect(desenho).toHaveCount(1);
      await expect(page.locator(".perguntas-mascote svg")).toHaveCount(0);
      const corpo = desenho.locator("#personagem");
      const pose = () => corpo.getAttribute("transform");
      const primeira = await pose();
      await expect.poll(pose).not.toBe(primeira);

      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await expect(palco).not.toBeInViewport();
      // Deixar o observador de interseção rodar antes de conferir vários quadros consecutivos.
      const parou = await corpo.evaluate(async (el) => {
        const quadro = () => new Promise<void>((ok) => requestAnimationFrame(() => ok()));
        await quadro();
        await quadro();
        const antes = el.outerHTML;
        for (let i = 0; i < 10; i++) await quadro();
        return el.outerHTML === antes;
      });
      expect(parou).toBe(true);
      const parada = await pose();
      await trazer();
      await expect(desenho).toHaveCount(1);
      await expect.poll(pose).not.toBe(parada);

      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(desenho).toHaveCount(0);
      await expect(palco).toBeDisabled();
      await expect(palco.locator("img")).toBeVisible();
    });
  });
}
