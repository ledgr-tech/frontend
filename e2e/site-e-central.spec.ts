import { expect, test, type APIRequestContext } from "@playwright/test";

// O que só o servidor de verdade mostra: o HTML que o buscador recebe, o que abre sem login e a busca da Central, da
// tecla à seção.

/** Os canônicos que vêm no <head> de uma página, só o caminho: fora da Vercel o domínio é o de lib/site.ts. */
async function canonicos(request: APIRequestContext, caminho: string) {
  const [cabeca] = (await (await request.get(caminho)).text()).split("</head>");
  return [...cabeca.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(([, href]) => new URL(href).pathname);
}

test("cada página pública aponta para si mesma, e as outras não têm canônico", async ({ request }) => {
  for (const pagina of ["/", "/cadastro", "/privacidade", "/termos"]) {
    expect(await canonicos(request, `${pagina}?utm_source=teste`), pagina).toEqual([pagina]);
  }
  for (const pagina of ["/login", "/relatorio"]) expect(await canonicos(request, pagina), pagina).toEqual([]);
});

test("o manifesto e os ícones dele abrem sem login, e a Central não", async ({ request }) => {
  const semSeguir = { maxRedirects: 0 };
  const manifesto = await request.get("/manifest.webmanifest", semSeguir);
  expect(manifesto.status()).toBe(200);
  const { icons } = (await manifesto.json()) as { icons: { src: string }[] };
  for (const { src } of icons) expect((await request.get(src, semSeguir)).status(), src).toBe(200);

  const central = await request.get("/ajuda/extratos", semSeguir);
  expect(central.status()).toBe(307);
  expect(central.headers().location).toMatch(/\/login\b/);
});

test("a busca da Central leva à seção só com o teclado, e o termo não sai da tela", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill("financeiro@telhacerta.com.br");
  await page.getByLabel(/^senha$/i).fill("ledgr2026");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);

  const pedidos: string[] = [];
  page.on("request", (pedido) => pedidos.push(`${pedido.url()} ${pedido.postData() ?? ""}`));
  await page.goto("/ajuda/extratos");
  await expect(page.locator("#ajd-titulo")).toBeFocused();
  // o texto das outras páginas só vem quando alguém usa a busca
  expect(pedidos.filter((pedido) => pedido.includes("conteudo.json"))).toEqual([]);

  await page.keyboard.press("Control+k");
  await page.keyboard.type("FECHAR o mes");
  await expect(page.getByRole("option").first()).toHaveAccessibleName(/^Fechamentos/);
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/ajuda\/fechamentos#fechar$/);
  await expect(page.locator("#fechar")).toBeFocused();
  await expect(page.locator("#fechar")).toBeInViewport();
  expect(pedidos.filter((pedido) => /fechar(?:[ +]|%20)o(?:[ +]|%20)mes/i.test(pedido))).toEqual([]);
  await expect(page.getByText("Não achou o que procurava?").getByRole("link")).toHaveAttribute("href", /^mailto:/);
});
