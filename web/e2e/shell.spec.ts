import { expect, test } from "@playwright/test";

test("landing searches warehouses", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Où stocker vos produits ?" })).toBeVisible();
  await page.getByRole("searchbox").fill("zzzz introuvable qwerty");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await expect(page).toHaveURL(/\/search\?q=zzzz/);
  await expect(page.getByText("Aucun entrepôt ne correspond pour l'instant.")).toBeVisible();
});

test("protected areas redirect to login", async ({ page }) => {
  await page.goto("/c/tariffs");
  await expect(page).toHaveURL(/\/login\?next=%2Fc%2Ftariffs/);
});

test("PWA manifest and service worker are served", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.short_name).toBe("Silo");
  expect((await request.get("/sw.js")).ok()).toBe(true);
  expect((await request.get("/offline.html")).ok()).toBe(true);
});
