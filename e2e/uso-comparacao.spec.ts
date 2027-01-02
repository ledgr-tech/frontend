import { expect, test, type Locator, type Page } from "@playwright/test";

const SENHA = "ledgr2026";
const TELHA = "e0000000-0000-4000-8000-000000000001";
const HORIZONTE = "e0000000-0000-4000-8000-000000000002";
const AUTO_PECAS = "e0000000-0000-4000-8000-000000000006";

async function entrar(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(email);
  await page.getByLabel(/^senha$/i).fill(SENHA);
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
}

async function pularTutorial(page: Page) {
  const pular = page.getByRole("button", { name: "Pular", exact: true });
  await pular.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  if (await pular.isVisible().catch(() => false)) {
    await page.getByRole("checkbox", { name: "Não mostrar mais tutoriais" }).check();
    await pular.click();
    await expect(pular).not.toBeVisible();
  }
}

const reais = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// o valor de uma célula da comparação em centavos; sem lançamento naquele lado ("—" ou a folha vazia) é zero
async function centavosDaCelula(celula: Locator): Promise<number> {
  const texto = (await celula.innerText()).trim();
  if (!texto.includes("R$")) return 0;
  return (/[-−]/.test(texto) ? -1 : 1) * Number(texto.replace(/\D/g, ""));
}

async function abrirComparacao(page: Page, email: string, empresa: string) {
  await entrar(page, email);
  await page.goto(`/e/${empresa}/dashboard`);
  await pularTutorial(page);

  const previa = page.getByRole("complementary", { name: "Conciliação escolhida" });
  await expect(previa.getByRole("link", { name: "Abrir a comparação" })).toBeVisible();
  await previa.getByRole("link", { name: "Abrir a comparação" }).click();
  await page.waitForURL(/\/conciliacoes\/[0-9a-f-]{36}/);
  await pularTutorial(page);
}

test("F04 busca por descrição, data e valor e Limpar busca restaura as linhas", async ({ page }) => {
  await abrirComparacao(page, "financeiro@telhacerta.com.br", TELHA);

  const linhas = page.getByRole("table").locator("tbody tr");
  await expect(linhas.first()).toBeVisible();
  const total = await linhas.count();
  const busca = page.getByRole("searchbox", { name: "Buscar nesta conciliação" });

  for (const termo of ["Madeireira Pinheiral", "01/10", "1.183,90"]) {
    await busca.fill(termo);
    await expect.poll(() => linhas.count()).toBeGreaterThan(0);
    await expect.poll(() => linhas.count()).toBeLessThan(total);
  }

  await busca.fill("termo que não existe");
  await expect(page.getByText("Nenhuma linha bate com “termo que não existe” nesta conciliação.")).toBeVisible();
  await page.getByRole("button", { name: "Limpar busca", exact: true }).click();
  await expect(busca).toHaveValue("");
  await expect.poll(() => linhas.count()).toBe(total);
});

test("F05 Ocultar conferidas esconde as linhas marcadas como Visto", async ({ page }) => {
  await abrirComparacao(page, "financeiro@telhacerta.com.br", HORIZONTE);

  // uma linha ainda não conferida: o rótulo é o mesmo nos dois estados, só o aria-pressed muda
  const rotulo = await page
    .getByRole("button", { name: /^Marcar .* como conferida$/, pressed: false })
    .first()
    .getAttribute("aria-label");
  if (!rotulo) throw new Error("A linha não tem o rótulo acessível de conferência.");
  const conferir = page.getByRole("button", { name: rotulo, exact: true });
  const linha = page.getByRole("row").filter({ has: conferir });
  await expect(linha).toBeVisible();
  await conferir.click();
  await expect(conferir).toHaveAttribute("aria-pressed", "true");

  const ocultar = page.getByRole("checkbox", { name: "Ocultar conferidas" });
  try {
    await ocultar.check();
    await expect(linha).toHaveCount(0);
  } finally {
    // desfaz a marca: o fake guarda o Visto e a próxima rodada acharia a linha já conferida
    if (await ocultar.isChecked()) await ocultar.uncheck();
    await conferir.click();
    await expect(conferir).toHaveAttribute("aria-pressed", "false");
  }
});

test("F06 selecionar divergências mostra a soma e Limpar seleção a zera", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await abrirComparacao(page, "limite@autopecasrota.com.br", AUTO_PECAS);

  const divergencias = page.getByRole("checkbox", { name: /^Selecionar:/ });
  const primeira = divergencias.first();
  await expect(primeira).toBeVisible();
  // a soma esperada sai da própria linha: o teste não quebra quando o fake muda os valores
  // a linha da própria caixa: um filtro `has` com o .first() casaria toda linha que tem caixa
  const linha = primeira.locator("xpath=ancestor::tr[1]");
  const banco = await centavosDaCelula(linha.locator('td[data-rotulo="Banco"]'));
  const sistema = await centavosDaCelula(linha.locator('td[data-rotulo="Sistema"]'));
  await primeira.check();

  const selecao = page.getByRole("region", { name: "Linhas selecionadas" });
  await expect(selecao).toContainText("1 linha selecionada");
  const valor = (rotulo: string) =>
    selecao.locator("dl > div").filter({ has: page.locator("dt").getByText(rotulo, { exact: true }) }).locator("dd");
  await expect(valor("Banco")).toHaveText(reais(banco));
  await expect(valor("Sistema")).toHaveText(reais(sistema));
  await expect(valor("Diferença")).toHaveText(reais(banco - sistema));
  await selecao.getByRole("button", { name: "Limpar seleção", exact: true }).click();
  await expect(selecao).toHaveCount(0);
});

test("F07 justificar três linhas em lote", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await entrar(page, "financeiro@telhacerta.com.br");
  await page.goto(`/e/${TELHA}/conciliacoes/nova`);
  await pularTutorial(page);

  // anos 1990: o fluxos-principais fecha um mês entre 2000 e 2024 na Telha, e mês fechado recusa conciliar
  const ano = 1990 + Math.floor(Math.random() * 10);
  const mes = String(1 + Math.floor(Math.random() * 12)).padStart(2, "0");
  const id = Date.now();
  const correspondencias = [
    { dia: "01", descricao: "Recebimento correspondente um", valor: "125.00" },
    { dia: "02", descricao: "Recebimento correspondente dois", valor: "250.00" },
    { dia: "03", descricao: "Recebimento correspondente três", valor: "375.00" },
  ];
  const novasDivergencias = [
    { dia: "04", descricao: "Recebimento sem par um", valor: "91.00" },
    { dia: "05", descricao: "Recebimento sem par dois", valor: "82.00" },
    { dia: "06", descricao: "Recebimento sem par três", valor: "73.00" },
  ];
  const linhasBanco = [...correspondencias, ...novasDivergencias]
    .map(
      (linha, i) =>
        `<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>${ano}${mes}${linha.dia}<TRNAMT>${linha.valor}<FITID>${id}${i}<MEMO>${linha.descricao}</STMTTRN>`,
    )
    .join("\n");
  const linhasSistema = correspondencias
    .map((linha) => `${ano}-${mes}-${linha.dia};${linha.descricao};${linha.valor}`)
    .join("\n");
  await page.getByLabel("Extrato do banco").setInputFiles({
    name: `banco-${id}.ofx`,
    mimeType: "application/x-ofx",
    buffer: Buffer.from(`OFXHEADER:100\nDATA:OFXSGML\nVERSION:102\n\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKTRANLIST>\n<DTSTART>${ano}${mes}01\n<DTEND>${ano}${mes}06\n${linhasBanco}\n</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`),
  });
  await page.getByLabel("Extrato do sistema").setInputFiles({
    name: `sistema-${id}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from(`data;descricao;valor\n${linhasSistema}\n`),
  });
  await page.getByRole("button", { name: "Conciliar extratos" }).click();
  await page.waitForURL(/\/conciliacoes\/[0-9a-f-]{36}/);
  await pularTutorial(page);

  const divergencias = page.getByRole("checkbox", { name: /^Selecionar:/ });
  await expect(divergencias).toHaveCount(3);
  for (let i = 0; i < 3; i++) await divergencias.nth(i).check();

  await page.getByRole("button", { name: "Justificar as 3 linhas selecionadas" }).click();
  await page.getByRole("textbox", { name: "Motivo da justificativa" }).fill("Conferidas com os comprovantes.");
  await page.getByRole("button", { name: "Justificar", exact: true }).click();
  await expect(page.getByText("3 linhas justificadas.", { exact: true })).toBeVisible();
});

test("a sessão vence enquanto a pessoa escreve: o login diz, e a justificativa volta com ela", async ({ page }) => {
  await abrirComparacao(page, "financeiro@telhacerta.com.br", HORIZONTE);
  const comparacao = page.url();
  const caixa = page.getByRole("checkbox", { name: /^Selecionar:/ }).last();
  const descricao = (await caixa.getAttribute("aria-label"))!.replace(/^Selecionar: \d\d\/\d\d /, "");
  const linha = page.getByRole("button", { name: descricao, exact: true }).last();
  const campo = page.getByLabel("Justificativa").first();

  await linha.click();
  await campo.fill("Tarifa cobrada pelo banco e não lançada.");
  await page.context().clearCookies();
  await page.getByRole("button", { name: "Justificar", exact: true }).first().click();

  await expect(page.getByRole("heading", { level: 1, name: "Sua sessão venceu. Entre de novo." })).toBeVisible();
  // o endereço não leva o texto, e o que ficou na aba não leva o e-mail
  expect(page.url()).not.toContain("Tarifa");
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain("telhacerta");

  await page.getByLabel(/e-?mail/i).first().fill("financeiro@telhacerta.com.br");
  await page.getByLabel(/^senha$/i).fill(SENHA);
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await expect(page).toHaveURL(comparacao);
  await linha.click();
  await expect(campo).toHaveValue("Tarifa cobrada pelo banco e não lançada.");
  expect(await page.evaluate(() => sessionStorage.getItem("ledgr:por-gravar"))).toBeNull();
});
