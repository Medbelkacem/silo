import { expect, test } from "@playwright/test";

test("landing search and empty results", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Qui a ce produit en stock ?" })).toBeVisible();
  await page.getByRole("searchbox").fill("zzzz introuvable qwerty");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await expect(page).toHaveURL(/\/search\?tab=products&q=zzzz/);
  await expect(page.getByText("Personne n'a encore publié ce stock.")).toBeVisible();
});

test("protected areas redirect to login", async ({ page }) => {
  await page.goto("/c/tariffs");
  await expect(page).toHaveURL(/\/login\?next=%2Fc%2Ftariffs/);
});

test("PWA manifest and service worker are served", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.short_name).toBe("Silo");
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
  expect((await request.get("/sw.js")).ok()).toBe(true);
  expect((await request.get("/offline.html")).ok()).toBe(true);
});
