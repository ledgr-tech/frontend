import { expect, test, type Page } from "@playwright/test";

// #575 (WCAG 2.4.11): voltando com Shift+Tab, o navegador rola o foco até o topo da tela. Sem o
// scroll-margin-top dos focáveis do conteúdo, ele parava embaixo da barra que gruda ali (.app-topo em tela larga,
// .app-aside no celular) e o anel de foco sumia.

async function entrar(page: Page) {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill("financeiro@telhacerta.com.br");
  await page.getByLabel(/^senha$/i).fill("ledgr2026");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
  return page.url().match(/\/e\/([0-9a-f-]{36})\//)![1];
}

async function pularTutorial(page: Page) {
  const pular = page.getByRole("button", { name: "Pular", exact: true });
  await pular.waitFor({ state: "visible", timeout: 3000 }).catch(() => {});
  if (await pular.isVisible()) {
    await page.getByRole("checkbox", { name: "Não mostrar mais tutoriais" }).check();
    await pular.click();
  }
}

/** O focado está encoberto quando o ponto logo abaixo da borda de cima dele cai em outro elemento. */
function focoEncoberto(page: Page) {
  return page.evaluate(() => {
    const alvo = document.activeElement as HTMLElement | null;
    if (!alvo || alvo === document.body || !alvo.closest(".app-conteudo")) return null;
    const r = alvo.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom <= 0 || r.top >= innerHeight) return null;
    const x = Math.min(Math.max(r.left + Math.min(r.width / 2, 12), 0), innerWidth - 1);
    const y = Math.max(r.top + 2, 0);
    const ponto = document.elementFromPoint(x, y);
    if (ponto && (alvo.contains(ponto) || ponto.contains(alvo))) return null;
    const rotulo = (alvo.getAttribute("aria-label") ?? alvo.textContent ?? "").trim().slice(0, 40);
    return `${alvo.tagName.toLowerCase()} "${rotulo}" (top ${Math.round(r.top)}) sob ${ponto?.closest("[class]")?.className ?? "?"}`;
  });
}

for (const largura of [390, 1440]) {
  test(`o foco não fica atrás da barra do topo com Shift+Tab (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    const empresa = await entrar(page);

    for (const tela of ["historico", "visao-geral", "extratos", "dashboard", "fechamentos", "empresas"]) {
      await page.goto(`/e/${empresa}/${tela}`);
      await pularTutorial(page);
      await page.locator(".app-conteudo h1").first().waitFor();
      // do fim da página, volta pelo conteúdo com Shift+Tab
      await page.evaluate(() => {
        const focaveis = [...document.querySelectorAll<HTMLElement>(".app-conteudo :is(a[href], button, input, select, textarea, [tabindex='0'])")]
          .filter((e) => !e.hasAttribute("disabled") && e.offsetParent !== null);
        focaveis.at(-1)?.focus();
      });
      const encobertos: string[] = [];
      for (let i = 0; i < 30; i++) {
        await page.keyboard.press("Shift+Tab");
        const problema = await focoEncoberto(page);
        if (problema) encobertos.push(problema);
      }
      expect.soft(encobertos, tela).toEqual([]);
    }
  });
}

// O outro lado: o que gruda já está sempre à vista. Com um scroll-padding na página inteira, o foco na busca
// ou em Avisos achava que a barra estava escondida e rolava a página até o topo; com a margem dos focáveis do
// conteúdo, o mesmo valia para "Ver o histórico", na faixa de filtros grudada de Conciliações.
test("o foco no que gruda no topo não rola a página (1440px)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  const empresa = await entrar(page);
  const casos = [
    { tela: "visao-geral", alvo: ".app-topo input" },
    { tela: "visao-geral", alvo: ".app-topo button" },
    { tela: "dashboard", alvo: ".extratos-filtros a, .extratos-filtros button" },
  ];
  for (const { tela, alvo } of casos) {
    await page.goto(`/e/${empresa}/${tela}`);
    await pularTutorial(page);
    await page.locator(".app-conteudo h1").first().waitFor();
    const rolagem = await page.evaluate(async (seletor) => {
      window.scrollTo(0, Math.min(371, document.documentElement.scrollHeight - innerHeight));
      await new Promise((r) => setTimeout(r, 150));
      const antes = scrollY;
      const elemento = [...document.querySelectorAll<HTMLElement>(seletor)].at(-1)!;
      elemento.focus();
      await new Promise((r) => setTimeout(r, 150));
      return { antes, depois: scrollY, focado: document.activeElement === elemento };
    }, alvo);
    expect(rolagem.antes, `${tela}: a página precisa estar rolada para o teste valer`).toBeGreaterThan(100);
    expect(rolagem.focado, alvo).toBe(true);
    expect(rolagem.depois, `${tela} ${alvo}`).toBe(rolagem.antes);
  }
});

// #608: a Central de ajuda e Novidades não têm a barra do app, e sim a pílula flutuante (.ajd-barra), que gruda
// no topo por cima do conteúdo. Voltando com Shift+Tab, o focado não para atrás dela.
for (const largura of [390, 1440]) {
  test(`o foco não fica atrás da barra da Central com Shift+Tab (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await entrar(page);

    for (const tela of ["/ajuda", "/novidades"]) {
      await page.goto(tela);
      await page.locator("main h1").first().waitFor();
      await page.evaluate(() => {
        const focaveis = [...document.querySelectorAll<HTMLElement>("main :is(a[href], button, input, select, textarea, [tabindex='0'])")]
          .filter((e) => !e.hasAttribute("disabled") && e.offsetParent !== null);
        focaveis.at(-1)?.focus();
      });
      const encobertos: string[] = [];
      for (let i = 0; i < 30; i++) {
        await page.keyboard.press("Shift+Tab");
        const problema = await page.evaluate(() => {
          const alvo = document.activeElement as HTMLElement | null;
          const barra = document.querySelector(".ajd-barra-menu");
          if (!alvo || !barra || !alvo.closest("main")) return null;
          const r = alvo.getBoundingClientRect();
          const b = barra.getBoundingClientRect();
          if (!r.width || !r.height || r.bottom <= 0) return null;
          const sob = r.top < b.bottom && r.bottom > b.top && r.left < b.right && r.right > b.left;
          return sob ? `${alvo.tagName.toLowerCase()} "${(alvo.textContent ?? "").trim().slice(0, 40)}" (top ${Math.round(r.top)})` : null;
        });
        if (problema) encobertos.push(problema);
      }
      expect.soft(encobertos, tela).toEqual([]);
    }
  });
}
