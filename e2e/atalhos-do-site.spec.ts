import { expect, test } from "@playwright/test";

test("os atalhos públicos levam à seção correta sem login", async ({ page }) => {
  await page.goto("/precos");
  await expect(page).toHaveURL(/\/#preco$/);
  await expect(page.locator("#preco")).toBeInViewport();
  await expect(page).toHaveTitle("Ledgr · Conciliação bancária para escritórios de contabilidade");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", "Ledgr · Pare de conciliar extrato à mão.");

  await page.goto("/seguranca");
  await expect(page).toHaveURL(/\/privacidade#seguranca$/);
  await expect(page.locator("#seguranca")).toBeInViewport();
});
