import { expect, test, type Page } from "@playwright/test";

// Os avisos da barra de cima (Rodada 4 do plano de desempenho): vêm com a página, sem Server Action, e acompanham
// o que a pessoa decide sem recarregar.

const AUTO_PECAS = "e0000000-0000-4000-8000-000000000006";

async function pularTutorial(page: Page) {
  const pular = page.getByRole("button", { name: "Pular", exact: true });
  await pular.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
  if (await pular.isVisible().catch(() => false)) {
    await page.getByRole("checkbox", { name: "Não mostrar mais tutoriais" }).check();
    await pular.click();
    await expect(pular).not.toBeVisible();
  }
}

test("os avisos vêm com a página, sem Server Action, e mudam depois de justificar sem recarregar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.getByLabel(/e-?mail/i).first().fill("limite@autopecasrota.com.br");
  await page.getByLabel(/^senha$/i).fill("ledgr2026");
  await page.getByRole("button", { name: /^entrar$/i }).click();
  await page.waitForURL(/\/e\/[0-9a-f-]{36}\//);
  await pularTutorial(page);

  const acoes: string[] = [];
  page.on("request", (pedido) => {
    if (pedido.headers()["next-action"]) acoes.push(pedido.url());
  });
  // não a Visão geral: a janela de boas-vindas dela cobre a barra
  await page.goto(`/e/${AUTO_PECAS}/dashboard`);
  const avisos = page.getByRole("button", { name: /^Avisos \d/ });
  await expect(avisos).toBeVisible();
  expect(acoes).toEqual([]);

  await avisos.click();
  const divergencias = page.getByRole("link", { name: /divergências? aguardando decisão/ });
  const abertas = async () => Number((await divergencias.innerText()).match(/\d+/)![0]);
  const antes = await abertas();
  await divergencias.click();
  await page.waitForURL(/\/conciliacoes\/[0-9a-f-]{36}/);
  await pularTutorial(page);

  await page.getByRole("checkbox", { name: /^Selecionar:/ }).first().check();
  await page.getByRole("button", { name: /^Justificar a linha selecionada/ }).click();
  const motivo = page.getByRole("textbox", { name: "Motivo da justificativa" });
  await motivo.fill("Conferida com o comprovante.");
  await page.locator("form").filter({ has: motivo }).getByRole("button", { name: "Justificar", exact: true }).click();
  await expect(page.getByText("1 linha justificada.", { exact: true })).toBeVisible();

  await avisos.click();
  await expect.poll(abertas).toBe(antes - 1);
});
