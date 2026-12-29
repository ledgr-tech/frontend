import { expect, test, type Page } from "@playwright/test";

// Medidas que só o navegador dá: o que cabe em cada largura e o que se lê (verificação de 23/12).
// Os seletores levam :visible: enquanto a tela chega por partes, o React guarda uma cópia escondida dela.
const SENHA = "ledgr2026";

async function entrar(page: Page, email = "financeiro@telhacerta.com.br") {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(email);
  await page.getByLabel(/^senha$/i).fill(SENHA);
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/(e\/[0-9a-f-]{36}\/|acesso-empresas)/);
  return page.url().match(/\/e\/([0-9a-f-]{36})\//)?.[1] ?? "";
}

const sobraDeLado = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** O contraste do texto com o fundo da página, com as cores já misturadas pelo navegador. */
const contraste = (page: Page, seletor: string) =>
  page.locator(`${seletor}:visible`).first().evaluate((elemento) => {
    const tela = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const pintar = (cor: string) => {
      tela.fillStyle = cor;
      tela.fillRect(0, 0, 1, 1);
      return [...tela.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
    };
    const luz = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    let dono: Element | null = elemento;
    while (dono && /^(rgba\(0, 0, 0, 0\)|transparent)$/.test(getComputedStyle(dono).backgroundColor)) dono = dono.parentElement;
    const fundo = luz(pintar(dono ? getComputedStyle(dono).backgroundColor : "#fff"));
    const texto = luz(pintar(getComputedStyle(elemento).color));
    return (Math.max(fundo, texto) + 0.05) / (Math.min(fundo, texto) + 0.05);
  });

test("no /admin, a tabela rola dentro do cartão no celular, e os seletores ficam na mesma linha no computador", async ({ page }) => {
  await entrar(page, "operador@prazo.test");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/admin");
  const cartao = page.locator(".adm-cartao-tabela:visible");
  await expect(cartao).toBeVisible();
  expect(await sobraDeLado(page)).toBeLessThanOrEqual(0);
  const abrir = page.getByRole("link", { name: /^Abrir / }).first();
  await abrir.scrollIntoViewIfNeeded();
  await expect(abrir).toBeInViewport({ ratio: 1 });

  await page.setViewportSize({ width: 1280, height: 800 });
  const topo = (rotulo: string) => page.getByLabel(rotulo, { exact: true }).evaluate((e) => Math.round(e.getBoundingClientRect().top));
  expect(await topo("Ordem")).toBe(await topo("Estado"));
});

test("a busca cede espaço a Avisos e o fundo do app cobre a calha e os números do Histórico", async ({ page }) => {
  const empresa = await entrar(page);
  await page.goto(`/e/${empresa}/historico`);
  const barra = page.locator(".app-topo:visible");
  await barra.locator(".app-avisos-conta").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await barra.locator(".seletor-topo-nome").evaluate((nome) => {
    nome.textContent = "Empresa com nome longo para ocupar todo o seletor";
  });
  for (const largura of [940, 1024, 1099]) {
    await page.setViewportSize({ width: largura, height: 800 });
    const busca = await barra.locator(".app-busca-campo").boundingBox();
    const avisos = await barra.locator(".app-avisos-envelope button").boundingBox();
    expect(busca!.width).toBeGreaterThan(0);
    expect((await barra.locator(".seletor-topo-nome").boundingBox())!.width).toBeGreaterThan(0);
    await expect(barra.locator(".app-avisos-envelope")).toBeInViewport({ ratio: 1 });
    expect(Math.abs(busca!.y + busca!.height / 2 - avisos!.y - avisos!.height / 2)).toBeLessThan(1);
    expect(await sobraDeLado(page)).toBeLessThanOrEqual(0);
  }
  for (const tema of ["claro", "escuro"]) {
    await page.evaluate((t) => document.documentElement.setAttribute("data-tema", t), tema);
    const fundo = await page.locator(".app-shell:visible").evaluate((e) => getComputedStyle(e).backgroundColor);
    await expect(page.locator("html")).toHaveCSS("background-color", fundo);
    await expect(page.locator(".grafico-fio-valor:visible").first()).toHaveCSS("background-color", fundo);
  }
});

for (const largura of [768, 820, 850, 900, 921]) {
  test(`Novidades em ${largura}px: a janela não cobre a frase da capa e os filtros cabem`, async ({ page }) => {
    await entrar(page);
    await page.setViewportSize({ width: largura, height: 900 });
    await page.goto("/novidades");
    const lados = (seletor: string) => page.locator(`${seletor}:visible`).last().evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
    expect((await lados(".nov-janela")).top).toBeGreaterThanOrEqual((await lados(".nov-capa-frase")).bottom);
    // o último botão dentro da pílula: a pílula sozinha nunca passa da coluna
    expect((await lados(".nov-filtro")).right).toBeLessThanOrEqual((await lados(".nov-filtros")).right);
  });
}

for (const tema of ["claro", "escuro"] as const) {
  test(`Novidades: os textos apagados têm contraste de 4,5:1 no tema ${tema}`, async ({ page }) => {
    await entrar(page);
    await page.goto("/novidades");
    await page.evaluate((t) => document.documentElement.setAttribute("data-tema", t), tema);
    for (const seletor of [".nov-mes:not([aria-current])", ".nov-filtro-qtd", ".nov-ed-data", ".nov-nota-quando", ".nov-rotulo", ".nov-link-ajuda", ".nov-foto figcaption", ".nov-quem"]) {
      expect(await contraste(page, seletor), seletor).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test("o saldo da Visão geral cabe no cartão, também na casa do milhão", async ({ page }) => {
  // a Horizonte: na Telha Certa, integracao-sistema.spec.ts concilia um mês sem saldo antes deste arquivo
  await entrar(page);
  await page.goto("/e/e0000000-0000-4000-8000-000000000002/visao-geral");
  const numero = page.locator(".vg-saldo > .vg-saldo-numero:visible");
  await expect(numero).toBeVisible();
  for (const valor of [null, "-R$ 1.057.772,67"]) {
    if (valor) await numero.evaluate((e, texto) => { e.textContent = texto; }, valor);
    for (const largura of [375, 768, 1024, 1180, 1280, 1920]) {
      await page.setViewportSize({ width: largura, height: 900 });
      const sobra = await numero.evaluate((e) => {
        const trecho = document.createRange();
        trecho.selectNodeContents(e);
        const cartao = e.closest(".vg-bloco")!;
        return trecho.getBoundingClientRect().right - (cartao.getBoundingClientRect().right - parseFloat(getComputedStyle(cartao).paddingRight));
      });
      expect(sobra, `${valor ?? "saldo da conta"} em ${largura}px`).toBeLessThanOrEqual(1);
    }
  }
});

test("o nome de cada categoria cabe no cartão, e a zerada não fica mais larga que a com lançamentos", async ({ page }) => {
  const empresa = await entrar(page);
  await page.goto(`/e/${empresa}/dashboard`);
  const comparacao = page.locator(`a[href^="/e/${empresa}/conciliacoes/"]:not([href$="/nova"])`).first();
  await page.goto((await comparacao.getAttribute("href"))!);
  const categorias = page.locator(".relatorio-categoria:visible");
  await expect(categorias).toHaveCount(5);
  // o nome mais longo, "Sem correspondência", com lançamentos e depois zerado
  for (const zeradas of ["valor diverge|duplicidade|outra data", "correspondência|duplicidade|outra data"]) {
    await categorias.evaluateAll(
      (lista, nomes) => lista.forEach((e) => ((e as HTMLButtonElement).disabled = new RegExp(nomes, "i").test(e.textContent ?? ""))),
      zeradas,
    );
    for (const largura of [375, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width: largura, height: 900 });
      const cartoes = await categorias.evaluateAll((lista) =>
        lista.map((e) => {
          const texto = document.createRange();
          texto.selectNodeContents(e.querySelector(".relatorio-rotulo")!);
          const cartao = e.getBoundingClientRect();
          return { zerada: (e as HTMLButtonElement).disabled, largura: cartao.width, sobra: texto.getBoundingClientRect().right - cartao.right };
        }),
      );
      expect(Math.max(...cartoes.map((c) => c.sobra)), `${zeradas} em ${largura}px`).toBeLessThanOrEqual(0);
      if (largura < 1280) continue; // lado a lado; abaixo disso a grade é de colunas iguais
      const larguras = (zerada: boolean) => cartoes.filter((c) => c.zerada === zerada).map((c) => c.largura);
      expect(Math.max(...larguras(true)), `${zeradas} em ${largura}px`).toBeLessThanOrEqual(Math.min(...larguras(false)) + 1);
    }
  }
});

test("a rodada antiga cabe em 768px: sem a coluna Visto, o valor do sistema não sai cortado", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  const empresa = await entrar(page);
  await page.goto(`/e/${empresa}/dashboard`);
  const comparacao = page.locator(`a[href^="/e/${empresa}/conciliacoes/"]:not([href$="/nova"])`).first();
  await page.goto((await comparacao.getAttribute("href"))!);
  await page.getByRole("link", { name: /rodada 1|^1$/i }).first().click();
  await page.waitForURL(/\?sistema=/);
  const tabela = page.locator(".dash-tabela-rolagem");
  await expect(tabela.locator("col.col-conferir")).toHaveCount(0);
  await expect.poll(() => tabela.evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
});

test("Fechamentos mostra dois meses por linha em 1280px", async ({ page }) => {
  const empresa = await entrar(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/e/${empresa}/fechamentos`);
  const grade = page.locator(".fech-area .extratos-grade:visible").first();
  await expect(grade).toBeVisible();
  const colunas = await grade.evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length);
  expect(colunas).toBeGreaterThanOrEqual(2);
});

test("em Fechamentos, o cartão do link do cliente não esmaga o passo ao lado", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const empresa = await entrar(page);
  await page.goto(`/e/${empresa}/fechamentos?mes=2026-08`);
  const passos = page.locator(".fech-passo");
  await expect(passos.nth(1)).toBeVisible();
  // o backend falso não oferece o link: entra um cartão com a largura da lista de links ativos
  await passos.last().locator(".fech-passo-corpo").evaluate((e) =>
    e.insertAdjacentHTML("beforeend", '<div class="card fech-link-cliente"><div style="width: 360px">Links ativos</div></div>'),
  );
  const larguras = await passos.evaluateAll((lista) => lista.slice(0, 2).map((e) => e.getBoundingClientRect().width));
  expect(Math.abs(larguras[0] - larguras[1])).toBeLessThanOrEqual(1);
});

test("no relatório, a situação que desce para a linha de baixo alinha com o título", async ({ page }) => {
  const empresa = await entrar(page);
  for (const largura of [375, 768, 1024, 1920]) {
    await page.setViewportSize({ width: largura, height: 900 });
    await page.goto(`/e/${empresa}/fechamentos/2026-08/relatorio`);
    const medida = await page.locator(".rel-situacao:visible").evaluate((e) => {
      const topo = e.closest(".rel-topo")!;
      const primeiro = topo.firstElementChild!.getBoundingClientRect();
      const texto = document.createRange();
      texto.selectNodeContents(e.querySelector("p")!);
      return { desceu: e.getBoundingClientRect().top >= primeiro.bottom, dentro: Math.round(texto.getBoundingClientRect().left - primeiro.left) };
    });
    if (largura === 768) expect(medida.desceu, "em 768px a situação tem de descer, senão a medida não prova nada").toBe(true);
    if (medida.desceu) expect(medida.dentro, `${largura}px`).toBeLessThanOrEqual(1);
  }
});

for (const documento of ["/termos", "/privacidade"]) {
  test(`em ${documento}, os links do texto são sublinhados`, async ({ page }) => {
    await page.goto(documento);
    await expect(page.locator(".legal a")).not.toHaveCount(0);
    const semLinha = await page.locator(".legal a").evaluateAll((links) =>
      links.filter((a) => !getComputedStyle(a).textDecorationLine.includes("underline")).map((a) => a.textContent),
    );
    expect(semLinha).toEqual([]);
  });
}
