import { expect, test } from "@playwright/test";
import { login, signup, uniq } from "./helpers";

// 1×1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("pickup point with photo upload; customer collects with the code; reliability shows", async ({ browser }) => {
  const id = uniq();
  const admin = await login(browser, "e2e-admin@test.silo").catch(() =>
    signup(browser, { roles: [/^Propriétaire de stock/], email: "e2e-admin@test.silo", name: "Admin E2E", org: "Silo HQ" }));

  // Stock owner: verified, a pickup point in Alger, a space with a real photo
  const host = await signup(browser, { roles: [/^Propriétaire de stock/], email: `hp-${id}@test.silo`, name: "Relais", org: `Relais ${id}`, wilaya: "16" });
  await host.goto("/h/profile");
  await host.getByRole("button", { name: "Demander la vérification" }).click();
  await admin.goto("/a");
  await admin.getByRole("listitem").filter({ hasText: `Relais ${id}` }).getByRole("button", { name: "Vérifier" }).click();
  await host.goto("/h/pickup/points");
  await host.getByLabel("Nom du point").fill(`Relais Kouba ${id}`);
  await host.getByLabel("Wilaya").selectOption("16");
  await host.getByLabel("Commune").fill("Kouba");
  await host.getByLabel("Adresse").fill("12 rue des Frères Bouadou");
  await host.getByRole("button", { name: "Créer le point" }).click();
  await expect(host.getByText(`Relais Kouba ${id}`)).toBeVisible();

  await host.goto("/h/spaces/new");
  await host.getByLabel("Titre").fill(`Box photo ${id}`);
  await host.getByLabel("Wilaya").selectOption("16");
  await host.getByLabel("Commune").fill("Kouba");
  await host.getByLabel("Surface (m²)").fill("30");
  await host.getByLabel("Prix par mois (DA)").fill("25000");
  await host.locator('input[type="file"]').setInputFiles({ name: "box.png", mimeType: "image/png", buffer: PNG });
  await expect(host.getByAltText("Photo 1")).toBeVisible();
  await host.getByRole("button", { name: "Publier l'espace" }).click();
  await host.goto(`/search?q=${encodeURIComponent(`Box photo ${id}`)}`);
  await host.getByRole("link", { name: new RegExp(`Box photo ${id}`) }).click();
  await expect(host.locator("main img").first()).toHaveAttribute("src", /\/api\/media\/[0-9a-f]{32}/);

  // Seller with stock in Batna, a company with rates, an independent courier
  const seller = await signup(browser, { roles: [/^Vendeur/], email: `sp-${id}@test.silo`, name: "Vendeur", org: `Shop ${id}`, wilaya: "5" });
  await seller.goto("/s/products/new");
  await seller.getByLabel("Nom du produit").fill(`Montre ${id}`);
  await seller.getByLabel("SKU").fill(`MON-${id}`);
  await seller.getByLabel("Catégorie").selectOption("electronique");
  await seller.getByLabel("Quantité").fill("20");
  await seller.getByLabel("Wilaya").selectOption("5");
  await seller.getByLabel("Commune").fill("Batna");
  await seller.getByLabel(/Adresse du dépôt/).fill("Cité 500 logements");
  await seller.getByRole("button", { name: "Ajouter au stock" }).click();
  await expect(seller.getByText("Stock par emplacement")).toBeVisible();

  const company = await signup(browser, { roles: [/^Société de livraison/], email: `cp-${id}@test.silo`, name: "Chef", org: `Rapide ${id}`, wilaya: "5" });
  await company.goto("/c/profile");
  await company.getByRole("button", { name: "Demander la vérification" }).click();
  await admin.goto("/a");
  await admin.getByRole("listitem").filter({ hasText: `Rapide ${id}` }).getByRole("button", { name: "Vérifier" }).click();
  await company.goto("/c/tariffs");
  await company.getByLabel("Depuis").selectOption("5");
  await company.getByLabel("Tarif (DA)").fill("500");
  await company.getByRole("button", { name: "Enregistrer les tarifs" }).click();
  await expect(company.getByText("58 tarifs")).toBeVisible();
  const courier = await signup(browser, { roles: [/^Livreur/], email: `kp-${id}@test.silo`, name: "Livreur" });

  // Seller ships to the pickup point; a never-seen number shows "Nouveau client"
  const phone = `07${String(Date.now()).slice(-8)}`;
  await seller.goto("/s/shipments/new");
  await seller.getByLabel("Quantité").fill("1");
  await seller.getByLabel("Nom du client").fill("Samia K.");
  await seller.getByLabel("Téléphone du client").fill(phone);
  await expect(seller.getByText("Nouveau client")).toBeVisible();
  await seller.getByRole("radio", { name: "Point de retrait" }).click();
  await seller.getByLabel("Wilaya").selectOption("16");
  await seller.getByRole("radio", { name: new RegExp(`Relais Kouba ${id}`) }).click();
  await seller.getByLabel(/Prix payé par le client/).fill("4000");
  await seller.getByRole("button", { name: new RegExp(`Rapide ${id}`) }).click();
  await seller.getByRole("button", { name: "Créer la livraison" }).click();
  await expect(seller.getByText(/Livraison créée/)).toBeVisible();
  const tracking = (await seller.locator("p.num.text-lg").first().textContent())!.trim();
  const link = (await seller.locator("span.num.truncate").textContent())!.trim();

  // Courier drops it at the counter (no code, no cash on their side)
  await courier.goto("/k");
  await courier.getByRole("listitem").filter({ hasText: `Montre ${id}` }).getByRole("button", { name: "Prendre cette livraison" }).click();
  await courier.goto("/k/scan");
  await courier.getByLabel("Ou tapez le numéro du colis").fill(tracking);
  await courier.getByRole("button", { name: "Scanner un colis" }).last().click();
  await courier.getByRole("button", { name: "Partir livrer" }).click();
  await expect(courier.getByText(new RegExp(`Déposez ce colis au point de retrait « Relais Kouba ${id} »`))).toBeVisible();

  // Counter receives it; the customer sees the pickup address and code
  await host.goto("/h/pickup");
  await host.getByLabel("Ou tapez le numéro du colis").fill(tracking);
  await host.getByRole("button", { name: "Réceptionner" }).click();
  await expect(host.getByText(new RegExp(`Colis ${tracking} réceptionné`))).toBeVisible();
  const customer = await (await browser.newContext()).newPage();
  await customer.goto(link);
  await expect(customer.getByText("Votre code de retrait")).toBeVisible();
  await expect(customer.getByText("12 rue des Frères Bouadou", { exact: false })).toBeVisible();
  const code = (await customer.locator("span.num.h-16").allTextContents()).join("");

  // Handover at the counter with the code and the cash (4 000 + 500)
  const row = host.getByRole("listitem").filter({ hasText: tracking });
  await row.getByRole("button", { name: "Remettre au client" }).click();
  await row.getByLabel("Code à 4 chiffres du client").fill(code);
  await expect(row.getByLabel("Montant encaissé (DA)")).toHaveValue("4500");
  await row.getByRole("button", { name: "Remettre au client" }).click();
  await host.getByRole("tab", { name: "Historique" }).click();
  await expect(host.getByText("Remis au client")).toBeVisible();

  // The customer is now known as reliable
  await seller.goto("/s/customers");
  await expect(seller.getByText("Client fiable")).toBeVisible();
});
