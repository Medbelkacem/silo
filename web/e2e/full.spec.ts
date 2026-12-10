import { expect, test, type Page } from "@playwright/test";
import { login, signup, uniq } from "./helpers";

async function verify(admin: Page, names: string[]) {
  await admin.goto("/a");
  for (const name of names) {
    const row = admin.getByRole("listitem").filter({ hasText: name });
    await row.getByRole("button", { name: "Vérifier" }).click();
    await expect(row).toHaveCount(0);
  }
}

test("request → offer → accept, then booking → transfer → scan-in at the host", async ({ browser }) => {
  const id = uniq();
  const admin = await login(browser, "e2e-admin@test.silo").catch(() =>
    signup(browser, { roles: [/^Acheteur/], email: "e2e-admin@test.silo", name: "Admin E2E", org: "Silo HQ" }));

  const seller = await signup(browser, { roles: [/^Vendeur/], email: `s2-${id}@test.silo`, name: "Vendeur", org: `Semoulerie ${id}`, wilaya: "5" });
  await seller.goto("/s/profile");
  await seller.getByRole("button", { name: "Demander la vérification" }).click();
  const host = await signup(browser, { roles: [/^Hôte d'espace/], email: `h-${id}@test.silo`, name: "Hôte", org: `Entrepôt ${id}`, wilaya: "19" });
  await host.goto("/h/profile");
  await host.getByRole("button", { name: "Demander la vérification" }).click();
  await verify(admin, [`Semoulerie ${id}`, `Entrepôt ${id}`]);

  // Seller publishes semolina
  await seller.goto("/s/products/new");
  await seller.getByLabel("Nom du produit").fill(`Semoule fine ${id}`);
  await seller.getByLabel("SKU").fill(`SEM-${id}`);
  await seller.getByLabel("Catégorie").selectOption("alimentation");
  await seller.getByLabel("À partir de").fill("1");
  await seller.getByLabel("Prix unitaire (DA)").fill("2500");
  await seller.getByLabel("Quantité en stock").fill("100");
  await seller.getByLabel("Wilaya").selectOption("5");
  await seller.getByLabel("Commune").fill("Batna");
  await seller.getByLabel(/Adresse exacte/).fill("Route de Biskra");
  await seller.getByRole("button", { name: "Créer le produit" }).click();
  await expect(seller.getByText("Publié")).toBeVisible();

  // Host publishes a space
  await host.goto("/h/spaces/new");
  await host.getByLabel("Titre").fill(`Hangar ${id}`);
  await host.getByLabel("Wilaya").selectOption("19");
  await host.getByLabel("Commune").fill("El Eulma");
  await host.getByLabel("Surface (m²)").fill("300");
  await host.getByLabel("Prix par mois (DA)").fill("90000");
  await host.getByRole("button", { name: "Publier l'espace" }).click();
  await expect(host.getByText(`Hangar ${id}`)).toBeVisible();

  // Buyer: empty search → post a request
  const buyer = await signup(browser, { roles: [/^Acheteur/], email: `b2-${id}@test.silo`, name: "Acheteur", org: `Épicerie ${id}`, wilaya: "16" });
  await buyer.goto(`/search?tab=products&q=${encodeURIComponent(`semoule extra grosse ${id} introuvable`)}`);
  await buyer.getByRole("link", { name: "Publier une demande" }).click();
  await buyer.getByLabel("Ce que vous cherchez").fill(`Semoule fine ${id}`);
  await buyer.getByLabel("Catégorie").selectOption("alimentation");
  await buyer.getByLabel("Quantité").fill("10");
  await buyer.getByRole("button", { name: "Publier la demande" }).click();
  await expect(buyer.getByText(/Demande transmise à/)).toBeVisible();
  const requestUrl = buyer.url();

  // Seller sees it and sends an offer
  await seller.goto("/s/requests");
  await seller.getByRole("link", { name: new RegExp(`Semoule fine ${id}`) }).click();
  await seller.getByLabel("Prix unitaire").fill("2400");
  await seller.getByRole("button", { name: "Envoyer l'offre" }).click();
  await expect(seller.getByText("Mes offres")).toBeVisible();

  // Buyer compares and accepts → an order exists at the offered price
  await buyer.goto(requestUrl);
  await expect(buyer.getByText("Meilleur prix")).toBeVisible();
  await buyer.getByRole("button", { name: "Accepter" }).click();
  await expect(buyer.getByText(/Commander .* × 10/)).toBeVisible();
  // No tariff from Batna yet for any company of this run → the buyer is told so
  await expect(buyer.getByText(/Aucune société ne livre/).or(buyer.getByRole("combobox", { name: "Société de livraison" }))).toBeVisible();

  // Seller books the host's space from the space page
  await seller.goto(`/search?tab=spaces&q=${encodeURIComponent(`Hangar ${id}`)}`);
  await seller.getByRole("tab", { name: "Carte" }).click();
  await expect(seller.getByRole("button", { name: new RegExp(`Hangar ${id}, 90 000 DA`) })).toBeVisible();
  await seller.getByRole("tab", { name: "Liste" }).click();
  await seller.getByRole("link", { name: new RegExp(`Hangar ${id}`) }).click();
  await seller.getByLabel("Surface (m²)").fill("100");
  await seller.getByLabel("Durée (mois)").fill("2");
  await expect(seller.getByText("30 000 DA")).toBeVisible();
  await seller.getByRole("button", { name: "Envoyer la demande" }).click();
  await expect(seller).toHaveURL(/\/s\/bookings/);

  // Host accepts, agreement recorded
  await host.goto("/h/bookings");
  await host.getByRole("button", { name: "Accepter" }).click();
  await expect(host.getByText("Acceptée")).toBeVisible();

  // Seller sends 40 units to the space
  await seller.goto("/s/bookings");
  await seller.getByRole("link", { name: "Envoyer du stock" }).click();
  await seller.getByLabel("Quantité").fill("40");
  await seller.getByRole("button", { name: "Créer le transfert" }).click();
  await seller.getByRole("button", { name: "Marquer expédié" }).click();
  await expect(seller.getByText("En route")).toBeVisible();

  // Host counts 39 and confirms; booking becomes active, monthly fees recorded
  await host.goto("/h/transfers");
  await host.getByLabel(/Reçu/).fill("39");
  await host.getByRole("button", { name: "Confirmer la réception" }).click();
  await expect(host.getByText("Écart entre envoyé et reçu, enregistré.")).toBeVisible();

  await seller.goto("/s/products");
  await seller.getByRole("link", { name: new RegExp(`Semoule fine ${id}`) }).click();
  await expect(seller.locator("main").getByText(`Hangar ${id}`).first()).toBeVisible();
  await seller.goto("/s/settlements");
  await expect(seller.getByText("Loyer de stockage").first()).toBeVisible();
  await expect(seller.getByText("Loyer mois 2/2")).toBeVisible();
});
