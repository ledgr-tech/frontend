import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ehViolacaoConhecida } from "./acessibilidade-conhecidas";

// As regras da WCAG passam pela landing, login, cadastro, Central de ajuda e telas do app, estas nos dois temas.
// A ordem dos títulos (#734) passa pelas telas do app.

const EMAIL = "financeiro@telhacerta.com.br";
const SENHA = "ledgr2026";

async function entrar(page: Page) {
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill(EMAIL);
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

/** Entra e fecha o que abre por cima da tela (as boas-vindas e o tutorial). Devolve a empresa aberta. */
async function entrarSemJanelas(page: Page) {
  await entrar(page);
  await pularTutorial(page);
  const boasVindas = page.getByRole("dialog", { name: "Boas-vindas" });
  if (await boasVindas.isVisible().catch(() => false)) {
    await boasVindas.getByRole("button", { name: "Agora não", exact: true }).click();
    // só fica marcada como vista depois de sair: antes disso, abriria de novo por cima da próxima tela
    await expect(boasVindas).not.toBeVisible();
  }
  return new URL(page.url()).pathname.split("/")[2];
}

async function violacoesNovas(page: Page, tela: string) {
  const resultado = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const novas: string[] = [];
  for (const violacao of resultado.violations) {
    for (const no of violacao.nodes) {
      const alvo = no.target.join(" ");
      if (!ehViolacaoConhecida(tela, violacao.id, alvo)) {
        novas.push(`${violacao.id} ${alvo}: ${violacao.help}`);
      }
    }
  }
  return novas;
}

test("as páginas públicas e a Central não ganham violação nova de acessibilidade", async ({ page }) => {
  for (const caminho of ["/", "/login", "/cadastro", "/termos", "/privacidade", "/novidades", "/ajuda", "/ajuda/comparacao", "/ajuda/conectar-ia"]) {
    const resposta = await page.goto(caminho);
    expect(resposta?.ok(), caminho).toBe(true);
    expect.soft(await violacoesNovas(page, caminho), caminho).toEqual([]);
  }
});

test("a Visão geral não ganha violação nova de acessibilidade", async ({ page }) => {
  const empresa = await entrarSemJanelas(page);
  const tela = `/e/${empresa}/visao-geral`;
  const resposta = await page.goto(tela);
  expect(resposta?.ok()).toBe(true);
  await expect(page).toHaveURL(tela);
  await pularTutorial(page);
  // A tela de falha também tem o título "Visão geral". A tabela exige os dados da empresa.
  await expect(page.getByRole("table", { name: "Atividade recente" })).toBeVisible();
  expect(await violacoesNovas(page, "visao-geral")).toEqual([]);
});

// a tela inteira montada (menu, ajuda e painéis): os testes de cada tela só veem a parte deles (#734)
test("as telas do app não ganham violação nova, nos dois temas, e os títulos descem um nível de cada vez", async ({ page }) => {
  // são dez telas, cada uma medida duas vezes
  test.slow();
  const empresa = await entrarSemJanelas(page);
  await page.goto(`/e/${empresa}/dashboard`);
  const comparacao = await page.getByRole("link", { name: /^Abrir a comparação/ }).first().getAttribute("href");
  for (const tela of [
    ...["visao-geral", "extratos", "dashboard", "conciliacoes/nova", "conciliacoes/nova/ia", "fechamentos", "historico", "empresas", "assinatura"]
      .map((nome) => `/e/${empresa}/${nome}`),
    comparacao!,
  ]) {
    await page.goto(tela);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForLoadState("networkidle");
    const { violations } = await new AxeBuilder({ page }).withRules(["heading-order"]).analyze();
    expect.soft(violations.flatMap((violacao) => violacao.nodes.map((no) => no.html)), tela).toEqual([]);
    for (const tema of ["claro", "escuro"]) {
      // as cores trocam com transição: medir no meio dela acusa um contraste que ninguém vê
      await page.evaluate(async (valor) => {
        document.documentElement.dataset.tema = valor;
        const transicoes = document.getAnimations().filter((animacao) => animacao instanceof CSSTransition);
        await Promise.allSettled(transicoes.map((transicao) => transicao.finished));
      }, tema);
      expect.soft(await violacoesNovas(page, tela), `${tela} (${tema})`).toEqual([]);
    }
  }
});
