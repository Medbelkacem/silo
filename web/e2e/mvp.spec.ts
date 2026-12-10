import { expect, test } from "@playwright/test";
import { login, signup, uniq } from "./helpers";

test("seller ships from stock to a customer; independent courier delivers offline with the code; company receives the cash", async ({ browser }) => {
  const id = uniq();
  const product = `Thé vert ${id}`;
  const admin = await signup(browser, { roles: [/^Propriétaire de stock/], email: "e2e-admin@test.silo", name: "Admin E2E", org: "Silo HQ" })
    .catch(() => login(browser, "e2e-admin@test.silo"));

  // Seller: stock in own depot
  const seller = await signup(browser, { roles: [/^Vendeur/], email: `seller-${id}@test.silo`, name: "Vendeur Test", org: `Boutique ${id}`, wilaya: "5" });
  await expect(seller.getByRole("heading", { name: "Tableau de bord vendeur" })).toBeVisible();
  await seller.goto("/s/products/new");
  await seller.getByLabel("Nom du produit").fill(product);
  await seller.getByLabel("SKU").fill(`THE-${id}`);
  await seller.getByLabel("Catégorie").selectOption("alimentation");
  await seller.getByLabel("Quantité").fill("30");
  await seller.getByLabel("Wilaya").selectOption("5");
  await seller.getByLabel("Commune").fill("Batna");
  await seller.getByLabel(/Adresse du dépôt/).fill("Zone industrielle, lot 2");
  await seller.getByRole("button", { name: "Ajouter au stock" }).click();
  await expect(seller.getByText("Stock par emplacement")).toBeVisible();

  // Delivery company: verified, tariffs Batna → all wilayas
  const company = await signup(browser, { roles: [/^Société de livraison/], email: `co-${id}@test.silo`, name: "Chef Livraison", org: `Express ${id}`, wilaya: "16" });
  await company.goto("/c/profile");
  await company.getByRole("button", { name: "Demander la vérification" }).click();
  await admin.goto("/a");
  const row = admin.getByRole("listitem").filter({ hasText: `Express ${id}` });
  await row.getByRole("button", { name: "Vérifier" }).click();
  await expect(row).toHaveCount(0);
  await company.goto("/c/tariffs");
  await company.getByLabel("Depuis").selectOption("5");
  await company.getByLabel("Tarif (DA)").fill("650");
  await company.getByRole("button", { name: "Enregistrer les tarifs" }).click();
  await expect(company.getByText("58 tarifs")).toBeVisible();

  const courier = await signup(browser, { roles: [/^Livreur/], email: `k-${id}@test.silo`, name: "Livreur Libre" });

  // Seller creates a delivery from stock to a customer in Alger
  await seller.goto("/s/shipments/new");
  await seller.getByLabel("Quantité").fill("4");
  await seller.getByLabel("Nom du client").fill("Client Final");
  await seller.getByLabel("Téléphone du client").fill("0661 23 45 67");
  await seller.getByLabel("Wilaya").selectOption("16");
  await seller.getByLabel("Commune").fill("Bab Ezzouar");
  await seller.getByLabel("Adresse").fill("Cité 1000 logements, bloc 4");
  await seller.getByLabel(/Prix payé par le client/).fill("2600");
  await seller.getByRole("button", { name: new RegExp(`Express ${id}`) }).click();
  await expect(seller.getByText("3 250 DA")).toBeVisible();
  await seller.getByRole("button", { name: "Créer la livraison" }).click();
  await expect(seller.getByText(/Livraison créée/)).toBeVisible();
  const tracking = (await seller.locator("p.num.text-lg").first().textContent())!.trim();
  const link = (await seller.locator("span.num.truncate").textContent())!.trim();

  // Courier takes the job on the open board, scans at the depot, leaves
  await courier.goto("/k");
  const offer = courier.getByRole("listitem").filter({ hasText: product });
  await offer.getByRole("button", { name: "Prendre cette livraison" }).click();
  await courier.goto("/k/scan");
  await courier.getByLabel("Ou tapez le numéro du colis").fill(tracking);
  await courier.getByRole("button", { name: "Scanner un colis" }).last().click();
  await courier.getByRole("button", { name: "Partir livrer" }).click();

  // End customer reads the code on the tracking page
  const customer = await (await browser.newContext()).newPage();
  await customer.goto(link);
  await expect(customer.getByText("Votre code de remise")).toBeVisible();
  const code = (await customer.locator("span.num.h-16").allTextContents()).join("");
  expect(code).toMatch(/^\d{4}$/);

  // Offline at the door: queued on the phone, synced when the network returns
  await courier.getByLabel("Code à 4 chiffres du client").fill(code);
  await expect(courier.getByLabel("Montant encaissé (DA)")).toHaveValue("3250");
  await courier.context().setOffline(true);
  await courier.getByRole("button", { name: "Confirmer la remise" }).last().click();
  await expect(courier.getByText(/Enregistré hors ligne/)).toBeVisible();
  await courier.context().setOffline(false);
  await expect(courier.getByRole("button", { name: "Tout est synchronisé" })).toBeVisible({ timeout: 30_000 });
  await courier.reload();
  await expect(courier.getByText("Colis livré.")).toBeVisible();

  // Company marks the cash received; the seller is owed the price
  await company.goto("/c/cash");
  await company.getByRole("button", { name: "Marquer comme reçu" }).click();
  await expect(company.getByText("Reçu", { exact: true }).last()).toBeVisible();
  await seller.goto("/s/settlements");
  await expect(seller.locator("main").getByText("2 600 DA").first()).toBeVisible();
});
