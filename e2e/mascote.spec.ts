import { expect, test, type Page } from "@playwright/test";
import { esperarParar } from "./parado";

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

  test("o convite para o cadastro acompanha a página na barra do topo, sem alargar a tela", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    const convite = page.locator(".site-convite");
    await page.locator("#como").scrollIntoViewIfNeeded();
    await expect(convite).toBeInViewport({ ratio: 1 });
    await expect(convite).toHaveAttribute("href", "/cadastro");
    await expect(page.getByRole("button", { name: "Abrir menu" })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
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
    await esperarParar(preco);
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
      await esperarParar(page.locator("#preco")); // o realinhamento da abertura termina antes de a pessoa rolar
      await page.evaluate(() => window.scrollTo({ top: 6000, behavior: "instant" }));
      await esperarParar(page.locator("#preco"));
      await page.reload();
      await expect(page.locator(".vitrine-compacta[data-medida]")).toBeAttached();
      await esperarParar(page.locator("#preco"));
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

    test("a senha tira as mãos da borda e o erro não move o cartão", async ({ page }) => {
      await page.goto("/login");
      const cartao = page.locator(".login-cartao");
      const dedos = page.locator('.login-mascote-frente > svg > g:not([display="none"])');
      await expect(page.locator(".login-mascote")).toHaveAttribute("data-pronto", "");
      await expect(dedos).toHaveCount(2);
      const antes = (await cartao.boundingBox())!.y;
      await page.getByLabel("Senha", { exact: true }).click();
      await expect(dedos).toHaveCount(0);
      await page.getByRole("button", { name: "Entrar", exact: true }).click();
      await expect(page.getByText("Informe seu e-mail.")).toBeVisible();
      await expect(page.locator(".login-mascote-palco")).toBeVisible();
      expect((await cartao.boundingBox())!.y).toBe(antes);
    });

    test("no cadastro o mesmo mascote atravessa as etapas sem sair do lugar", async ({ page }) => {
      await page.goto("/cadastro");
      const cartao = page.locator(".login-cartao");
      await expect(page.locator(".login-mascote")).toHaveAttribute("data-pronto", "");
      const folha = await page.locator(".login-mascote-palco svg [data-folha]").first().elementHandle();
      const antes = (await cartao.boundingBox())!.y;
      const rola = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      expect(await rola()).toBe(0);
      await page.getByRole("button", { name: "Continuar" }).click();
      await expect(page.getByText("Informe seu nome.")).toBeVisible();
      if (!tela.hasTouch) expect(await rola()).toBe(0);
      await page.getByLabel("Seu nome").fill("Ana");
      await page.getByLabel("E-mail").fill("mascote@exemplo.com.br");
      await page.getByLabel("Senha", { exact: true }).fill("conciliar2026");
      // com a senha em uso, as mãos saem da borda
      await expect(page.locator('.login-mascote-frente > svg > g:not([display="none"])')).toHaveCount(0);
      await page.getByRole("button", { name: "Continuar" }).click();
      await expect(page.getByRole("heading", { name: "Vamos cadastrar a empresa." })).toBeVisible();
      expect(await folha!.evaluate((el) => el.isConnected)).toBe(true);
      expect((await cartao.boundingBox())!.y).toBe(antes);
      expect(await rola()).toBe(0);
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

test("o login aceita o que foi digitado antes do JavaScript", async ({ page }) => {
  const scripts = Promise.withResolvers<void>();
  await page.route("**/_next/static/**/*.js*", async (rota) => {
    await scripts.promise;
    await rota.continue();
  });
  await page.goto("/login", { waitUntil: "commit" });
  const email = page.getByLabel("E-mail");
  await email.fill("incompleto@");
  await page.getByLabel("Senha", { exact: true }).fill("qualquer");
  scripts.resolve();
  await expect(page.locator(".login-titulo")).toHaveCSS("opacity", "1");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  // a validação leu o que está nos campos: reclama do formato, e não de campo vazio
  await expect(page.locator(".campo-erro")).toHaveCount(1);
  await expect(page.locator(".campo-erro")).not.toContainText("Informe");
  await expect(email).toHaveValue("incompleto@");
});

test.describe("Login sem o desenho", () => {
  test("com menos movimento, mostra a pose parada e não baixa o motor", async ({ page }) => {
    const pedidos: string[] = [];
    page.on("request", (pedido) => pedidos.push(pedido.url()));
    // o padrão da suíte já é movimento reduzido
    await page.goto("/login", { waitUntil: "networkidle" });
    const pose = page.locator(".login-mascote");
    expect(await pose.evaluate((el) => getComputedStyle(el, "::after").content)).toBe('""');
    expect(pedidos.filter((url) => url.includes("mascote-no-cartao"))).toHaveLength(1);
    await expect(pose.locator("svg")).toHaveCount(0);
  });

  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1366, 657], [1440, 900]]) {
    test(`cabe em ${width}x${height} com o mascote e sem rolagem`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/login");
      await expect(page.locator(".login-mascote")).toBeVisible();
      const sobra = () => page.evaluate(() => {
        const { scrollWidth, scrollHeight } = document.documentElement;
        return [scrollWidth - innerWidth, scrollHeight - innerHeight];
      });
      expect(await sobra()).toEqual([0, 0]);
    });
  }

  test("a saudação mais longa cabe inteira em 320px", async ({ page }) => {
    await page.addInitScript(() => { Math.random = () => 0.75; });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/login");
    const titulo = page.locator(".login-titulo");
    await expect(titulo).toHaveAttribute("aria-label", "Hora de conferir os lançamentos.");
    await expect.poll(() => titulo.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  });

  test("com o celular deitado, o formulário fica com a tela", async ({ page }) => {
    await page.setViewportSize({ width: 812, height: 375 });
    await page.goto("/login");
    await expect(page.locator(".login-mascote")).toBeHidden();
    const topo = (await page.locator(".auth-topo").boundingBox())!;
    expect((await page.locator(".login-cartao").boundingBox())!.y).toBeGreaterThanOrEqual(topo.y + topo.height);
  });
});

test.describe("O mascote no app", () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });

  async function entrar(page: Page) {
    await page.goto("/login");
    await page.getByLabel(/e-?mail/i).first().fill("financeiro@telhacerta.com.br");
    await page.getByLabel(/^senha$/i).fill("ledgr2026");
    await page.getByRole("button", { name: /^entrar$/i }).click();
    await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
    // Numa conta nova vêm as boas-vindas e, depois delas, o tutorial. Qual aparece depende do que rodou antes no simulador.
    const boasVindas = page.getByRole("dialog", { name: "Boas-vindas" });
    const pular = page.getByRole("button", { name: "Pular", exact: true });
    await boasVindas.or(pular).first().waitFor({ timeout: 5000 }).catch(() => {});
    if (await boasVindas.isVisible()) await boasVindas.getByRole("button", { name: "Fechar" }).click();
    await pular.waitFor({ timeout: 2000 }).then(() => pular.click()).catch(() => {});
  }

  test("troca de lugar com o chat, sem cobrir o cartão", async ({ page }) => {
    await entrar(page);
    const barra = page.locator('.mascote-arco[data-lugar="barra"]');
    const chat = page.locator('.mascote-arco[data-lugar="chat"]');
    const painel = page.getByRole("dialog", { name: "Fale com o Ledgr" });
    await expect(barra).toHaveAttribute("data-pronto", "", { timeout: 15_000 });
    // a cor do cartão sob o mouse é da moldura: o desenho dele não pode ser repintado
    await page.getByRole("button", { name: /Fale com o Ledgr/ }).hover();
    await expect(barra.locator('.mascote-arco-palco [id$="-livro"] > path:first-child')).toHaveCSS("fill", "rgb(2, 2, 2)");
    // a camada dos dedos desce por cima do cartão e não pode pegar o clique dele
    await page.getByRole("button", { name: /Fale com o Ledgr/ }).click();
    await expect(painel).toBeVisible();
    await expect(barra).toHaveAttribute("data-recolhido", "true");
    await expect(chat).toHaveAttribute("data-pronto", "");
    // o arco nasce da linha de baixo do topo, e o título fica ao lado dele
    const topo = (await page.locator(".asst-topo").boundingBox())!;
    const arco = (await chat.boundingBox())!;
    expect(arco.y + arco.height).toBeCloseTo(topo.y + topo.height, 0);
    expect((await page.locator(".asst-nome").boundingBox())!.x).toBeGreaterThan(arco.x + arco.width);
    await page.keyboard.press("Escape");
    await expect(chat).toHaveCount(0);
    await expect(barra).not.toHaveAttribute("data-recolhido");
    // clicar nele também abre a conversa
    await barra.click();
    await expect(painel).toBeVisible();
  });

  test("no menu recolhido fica ele em miniatura, que só espia com o chat aberto", async ({ page }) => {
    await entrar(page);
    const barra = page.locator('.mascote-arco[data-lugar="barra"]');
    const figura = page.locator(".app-assistente .mini-mascote");
    await expect(barra).toBeVisible();
    await expect(figura).toBeHidden();
    await page.evaluate(() => { document.documentElement.dataset.menu = "recolhido"; });
    await expect(barra).toBeHidden();
    await expect(figura).toBeVisible();
    await expect(figura).toHaveAttribute("data-rosto", "sereno");
    await page.locator(".app-assistente").click();
    await expect(figura).toHaveAttribute("data-rosto", "espiando");
  });

  test("no celular, a miniatura fica no cartão e no chat, sem o arco", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await entrar(page);
    await page.locator('[aria-controls="secoes-do-app"]').click();
    await expect(page.locator(".app-assistente .mini-mascote")).toBeVisible();
    await expect(page.locator('.mascote-arco[data-lugar="barra"]')).toBeHidden();
    await page.locator(".app-assistente").click();
    await expect(page.locator(".asst-topo .mini-mascote")).toBeVisible();
    await expect(page.locator(".asst-linha .mini-mascote")).toBeVisible();
    await expect(page.locator('.mascote-arco[data-lugar="chat"]')).toBeHidden();
  });

  test("o menu cabe sem rolagem com o arco na janela mais baixa que o mostra", async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 660 });
    await entrar(page);
    await expect(page.locator('.mascote-arco[data-lugar="barra"]')).toBeVisible();
    expect(await page.locator(".app-nav").evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
    await page.setViewportSize({ width: 1366, height: 659 });
    await expect(page.locator('.mascote-arco[data-lugar="barra"]')).toBeHidden();
  });
});
