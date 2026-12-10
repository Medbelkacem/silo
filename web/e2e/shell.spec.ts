import { expect, test, type Page } from "@playwright/test";

async function otpLogin(page: Page, phone: string) {
  await page.getByLabel(/Numéro de mobile/).fill(phone);
  await page.getByRole("button", { name: "Recevoir le code" }).click();
  const note = page.getByText(/Mode développement : le code est/);
  await expect(note).toBeVisible();
  const code = (await note.textContent())!.match(/(\d{6})/)![1];
  await page.getByLabel("Code à 6 chiffres").fill(code);
  await page.getByRole("button", { name: "Valider" }).click();
}

test("landing search with no stock offers to post a request", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Qui a ce produit en stock ?" })).toBeVisible();
  await page.getByRole("searchbox").fill("huile de table 5L");
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await expect(page).toHaveURL(/\/search\?tab=products&q=huile/);
  await expect(page.getByText("Personne n'a encore publié ce stock.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Publier une demande" })).toHaveAttribute("href", /kind=product&q=huile/);

  await page.getByRole("tab", { name: "Espaces" }).click();
  await expect(page).toHaveURL(/tab=spaces/);
  await expect(page.getByText("Aucun espace ne correspond pour l'instant.")).toBeVisible();
});

test("signup as buyer and seller, empty lists, role guard, Arabic RTL", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("button", { name: /^Acheteur/ }).click();
  await page.getByRole("button", { name: /^Vendeur/ }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await otpLogin(page, "0555123456");

  await page.getByLabel("Votre nom").fill("Test Acheteur");
  await page.getByLabel("Nom de l'entreprise ou de la boutique").fill("Boutique Test");
  await page.getByLabel("Wilaya").selectOption("5");
  await page.getByRole("button", { name: "Terminer" }).click();

  await expect(page).toHaveURL(/\/b$/);
  await expect(page.getByRole("heading", { name: "Que cherchez-vous ?" })).toBeVisible();

  await page.goto("/b/orders");
  await expect(page.getByText("Aucune commande. Cherchez un produit")).toBeVisible();
  await page.goto("/s/products");
  await expect(page.getByText("Aucun produit. Ajoutez votre premier produit")).toBeVisible();

  await page.goto("/h");
  await expect(page.getByRole("heading", { name: "Ce rôle n'est pas activé" })).toBeVisible();
  await page.getByRole("button", { name: "Activer le rôle Hôte d'espace" }).click();
  await expect(page.getByText("Pour commencer")).toBeVisible();

  await page.goto("/a");
  await expect(page.getByText("Cet espace est réservé à l'équipe Silo.")).toBeVisible();

  await page.context().addCookies([{ name: "silo_locale", value: "ar", url: page.url() }]);
  await page.goto("/b/orders");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "طلبياتي" })).toBeVisible();
});

test("protected areas redirect to login", async ({ page }) => {
  await page.goto("/c/tariffs");
  await expect(page).toHaveURL(/\/login\?next=%2Fc%2Ftariffs/);
});

test("admin phone reaches the admin area", async ({ page }) => {
  await page.goto("/login?next=/a");
  await otpLogin(page, "0700000000");
  await expect(page).toHaveURL(/\/a$/);
  await expect(page.getByText("Aucune organisation en attente de vérification.")).toBeVisible();
  await page.goto("/a/categories");
  await expect(page.getByText("Matériaux de construction")).toBeVisible();
});
