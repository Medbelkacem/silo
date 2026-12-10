import { expect, test } from "@playwright/test";
import { login, signup, uniq } from "./helpers";

test("seller lists, buyer orders for a customer, independent courier delivers with the code, company receives cash", async ({ browser }) => {
  const id = uniq();
  const product = `Thé vert ${id}`;

  // Admin (allow-listed email) and seller
  const admin = await signup(browser, { roles: [/^Acheteur/], email: "e2e-admin@test.silo", name: "Admin E2E", org: "Silo HQ" }).catch(() => login(browser, "e2e-admin@test.silo"));
  const seller = await signup(browser, { roles: [/^Vendeur/], email: `seller-${id}@test.silo`, name: "Vendeur Test", org: `Grossiste ${id}`, wilaya: "5" });
  await expect(seller.getByRole("heading", { name: "Tableau de bord vendeur" })).toBeVisible();
  await seller.getByRole("button", { name: "Demander la vérification" }).click();
  await expect(seller.getByText("Demande envoyée")).toBeVisible();

  const company = await signup(browser, { roles: [/^Société de livraison/], email: `co-${id}@test.silo`, name: "Chef Livraison", org: `Express ${id}`, wilaya: "16" });
  await company.goto("/c/profile");
  await company.getByRole("button", { name: "Demander la vérification" }).click();

  // Admin verifies both
  await admin.goto("/a");
  for (const name of [`Grossiste ${id}`, `Express ${id}`]) {
    const row = admin.getByRole("listitem").filter({ hasText: name });
    await row.getByRole("button", { name: "Vérifier" }).click();
    await expect(row).toHaveCount(0);
  }

  // Seller adds a product with stock and tiers
  await seller.goto("/s/products/new");
  await seller.getByLabel("Nom du produit").fill(product);
  await seller.getByLabel("SKU").fill(`THE-${id}`);
  await seller.getByLabel("Catégorie").selectOption("alimentation");
  await seller.getByLabel("Commande minimum").fill("2");
  await seller.getByLabel("À partir de").fill("2");
  await seller.getByLabel("Prix unitaire (DA)").fill("450");
  await seller.getByLabel("Quantité en stock").fill("30");
  await seller.getByLabel("Wilaya").selectOption("5");
  await seller.getByLabel("Commune").fill("Batna");
  await seller.getByLabel(/Adresse exacte/).fill("Zone industrielle, lot 2");
  await seller.getByRole("button", { name: "Créer le produit" }).click();
  await expect(seller.getByText("Publié")).toBeVisible();

  // Company sets a tariff Batna -> all wilayas
  await company.goto("/c/tariffs");
  await company.getByLabel("Depuis").selectOption("5");
  await company.getByLabel("Tarif (DA)").fill("650");
  await company.getByRole("button", { name: "Enregistrer les tarifs" }).click();
  await expect(company.getByText("58 tarifs")).toBeVisible();

  // Independent courier
  const courier = await signup(browser, { roles: [/^Livreur/], email: `k-${id}@test.silo`, name: "Livreur Libre" });

  // Buyer finds it by search (accent/typo tolerant) and orders to a customer
  const buyer = await signup(browser, { roles: [/^Acheteur/], email: `b-${id}@test.silo`, name: "Revendeur", org: `Boutique ${id}`, wilaya: "16" });
  await buyer.goto(`/search?tab=products&q=${encodeURIComponent(`the vert ${id}`)}`);
  await buyer.getByRole("link", { name: new RegExp(product) }).click();
  await buyer.getByLabel(/Quantité/).fill("4");
  await buyer.getByRole("button", { name: "Mon client" }).click();
  await buyer.getByLabel("Nom du destinataire").fill("Client Final");
  await buyer.getByLabel("Téléphone du destinataire").fill("0661 23 45 67");
  await buyer.getByLabel("Commune").fill("Bab Ezzouar");
  await buyer.getByLabel("Adresse").fill("Cité 1000 logements, bloc 4");
  await buyer.getByLabel(/Prix payé par votre client/).fill("2600");
  await buyer.getByRole("button", { name: new RegExp(`Express ${id}`) }).click();
  await buyer.getByRole("button", { name: "Passer la commande" }).click();
  await expect(buyer.getByText("Commande envoyée au vendeur.")).toBeVisible();
  const orderUrl = buyer.url();

  // Seller confirms; customer contact is hidden from the seller
  await seller.goto("/s");
  await seller.getByRole("link", { name: new RegExp(product) }).first().click();
  await expect(seller.getByText("Client de l'acheteur (coordonnées masquées)")).toBeVisible();
  await expect(seller.getByText("0661")).toHaveCount(0);
  await seller.getByRole("button", { name: "Confirmer et réserver le stock" }).click();
  await expect(seller.getByText("Étiquette colis")).toBeVisible();
  const tracking = (await seller.locator("p.num.text-lg").first().textContent())!.trim();

  // Courier sees the job on the open board, claims it, scans at pickup, leaves
  await courier.goto("/k");
  const offer = courier.getByRole("listitem").filter({ hasText: product });
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: "Prendre cette livraison" }).click();
  await courier.goto("/k/scan");
  await courier.getByLabel("Ou tapez le numéro du colis").fill(tracking);
  await courier.getByRole("button", { name: "Scanner un colis" }).last().click();
  await expect(courier.getByRole("button", { name: "Partir livrer" })).toBeVisible();
  await courier.getByRole("button", { name: "Partir livrer" }).click();

  // End customer opens the tracking link and reads the 4-digit code
  await buyer.goto(orderUrl);
  const link = (await buyer.locator("span.num.truncate").textContent())!.trim();
  const customer = await (await browser.newContext()).newPage();
  await customer.goto(link);
  await expect(customer.getByText("Votre code de remise")).toBeVisible();
  const code = (await customer.locator("span.num.h-16").allTextContents()).join("");
  expect(code).toMatch(/^\d{4}$/);

  // Courier is offline at the door: the delivery is queued on the phone, then synced when the network returns
  await courier.getByLabel("Code à 4 chiffres du client").fill(code);
  await expect(courier.getByLabel("Montant encaissé (DA)")).toHaveValue("3250");
  await courier.context().setOffline(true);
  await courier.getByRole("button", { name: "Confirmer la remise" }).last().click();
  await expect(courier.getByText(/Enregistré hors ligne/)).toBeVisible();
  await expect(courier.getByRole("button", { name: /Hors ligne · 1 en attente/ })).toBeVisible();
  await courier.context().setOffline(false);
  await expect(courier.getByRole("button", { name: "Tout est synchronisé" })).toBeVisible({ timeout: 30_000 });
  await courier.reload();
  await expect(courier.getByText("Colis livré.")).toBeVisible();

  // Company marks the cash as received
  await company.goto("/c/cash");
  await company.getByRole("button", { name: "Marquer comme reçu" }).click();
  await expect(company.getByText("Reçu", { exact: true }).last()).toBeVisible();

  // Buyer sees the order delivered and the margin on the dashboard
  await buyer.goto("/b");
  await expect(buyer.getByText("marge revendeur")).toBeVisible();
  await buyer.goto(orderUrl);
  await expect(buyer.locator("main").getByText("Livrée", { exact: true }).first()).toBeVisible();
});
