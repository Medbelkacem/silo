import { expect, test } from "@playwright/test";
import { login, signup, uniq } from "./helpers";

test("space request → offer → booking → transfer → scan-in; next delivery leaves from the warehouse", async ({ browser }) => {
  const id = uniq();
  const admin = await login(browser, "e2e-admin@test.silo").catch(() =>
    signup(browser, { roles: [/^Propriétaire de stock/], email: "e2e-admin@test.silo", name: "Admin E2E", org: "Silo HQ" }));

  // Warehouse owner, verified, publishes a cold room in Sétif
  const host = await signup(browser, { roles: [/^Propriétaire de stock/], email: `h-${id}@test.silo`, name: "Hôte", org: `Entrepôt ${id}`, wilaya: "19" });
  await host.goto("/h/profile");
  await host.getByRole("button", { name: "Demander la vérification" }).click();
  await admin.goto("/a");
  await admin.getByRole("listitem").filter({ hasText: `Entrepôt ${id}` }).getByRole("button", { name: "Vérifier" }).click();
  await host.goto("/h/spaces/new");
  await host.getByLabel("Titre").fill(`Chambre froide ${id}`);
  await host.getByLabel("Wilaya").selectOption("19");
  await host.getByLabel("Commune").fill("El Eulma");
  await host.getByLabel("Type").selectOption("CHILLED");
  await host.getByLabel("Surface (m²)").fill("300");
  await host.getByLabel("Prix par mois (DA)").fill("90000");
  await host.getByRole("button", { name: "Publier l'espace" }).click();
  await expect(host.getByText(`Chambre froide ${id}`)).toBeVisible();

  // Seller with stock in Batna
  const seller = await signup(browser, { roles: [/^Vendeur/], email: `s2-${id}@test.silo`, name: "Vendeur", org: `Laiterie ${id}`, wilaya: "5" });
  await seller.goto("/s/products/new");
  await seller.getByLabel("Nom du produit").fill(`Fromage ${id}`);
  await seller.getByLabel("SKU").fill(`FRO-${id}`);
  await seller.getByLabel("Catégorie").selectOption("alimentation");
  await seller.getByLabel("Quantité").fill("100");
  await seller.getByLabel("Wilaya").selectOption("5");
  await seller.getByLabel("Commune").fill("Batna");
  await seller.getByLabel(/Adresse du dépôt/).fill("Route de Biskra");
  await seller.getByRole("button", { name: "Ajouter au stock" }).click();
  await expect(seller.getByText("Stock par emplacement")).toBeVisible();

  // Map view finds the space; a too-specific search turns into a space request
  await seller.goto(`/search?q=${encodeURIComponent(`Chambre froide ${id}`)}`);
  await seller.getByRole("tab", { name: "Carte" }).click();
  await expect(seller.getByRole("button", { name: new RegExp(`Chambre froide ${id}, 90 000 DA`) })).toBeVisible();
  await seller.goto(`/search?q=${encodeURIComponent(`hangar introuvable ${id}`)}`);
  await seller.getByRole("link", { name: "Publier une demande d'espace" }).click();
  await seller.getByLabel("Ce que vous cherchez").fill(`100 m² au frais à Sétif ${id}`);
  await seller.getByLabel("Surface (m²)").fill("100");
  await seller.getByLabel("Type d'espace").selectOption("CHILLED");
  await seller.getByLabel("Wilaya").selectOption("19");
  await seller.getByRole("button", { name: "Publier la demande" }).click();
  await expect(seller.getByText(/Demande transmise à/)).toBeVisible();
  const requestUrl = seller.url();

  // The host answers with an offer
  await host.goto("/h/requests");
  await host.getByRole("link", { name: new RegExp(`100 m² au frais à Sétif ${id}`) }).click();
  await host.getByLabel("Prix par mois (DA)").fill("30000");
  await host.getByRole("button", { name: "Envoyer l'offre" }).click();
  await expect(host.locator("main").getByText("Mes offres")).toBeVisible();

  // Seller accepts → booking request → host accepts (agreement)
  await seller.goto(requestUrl);
  await seller.getByRole("button", { name: "Accepter" }).click();
  await seller.getByLabel("Date de début").fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  await seller.getByLabel("Durée (mois)").fill("2");
  await seller.getByRole("button", { name: "Réserver" }).click();
  await expect(seller).toHaveURL(/\/s\/bookings/);
  await host.goto("/h/bookings");
  await host.getByRole("button", { name: "Accepter" }).click();
  await expect(host.locator("main").getByText("Acceptée")).toBeVisible();

  // Seller sends 40 units; host counts 39
  await seller.goto("/s/bookings");
  await seller.getByRole("link", { name: "Envoyer du stock" }).click();
  await seller.getByLabel("Quantité").fill("40");
  await seller.getByRole("button", { name: "Créer le transfert" }).click();
  await seller.getByRole("button", { name: "Marquer expédié" }).click();
  await expect(seller.getByText("En route")).toBeVisible();
  await host.goto("/h/transfers");
  await host.getByLabel(/Reçu/).fill("39");
  await host.getByRole("button", { name: "Confirmer la réception" }).click();
  await expect(host.getByText("Écart entre envoyé et reçu, enregistré.")).toBeVisible();
  await seller.goto("/s/settlements");
  await expect(seller.getByText("Loyer mois 2/2")).toBeVisible();

  // A company delivers from Sétif; the next delivery to Sétif leaves from the warehouse and the host prepares it
  const company = await signup(browser, { roles: [/^Société de livraison/], email: `co2-${id}@test.silo`, name: "Chef", org: `Est Express ${id}`, wilaya: "19" });
  await company.goto("/c/profile");
  await company.getByRole("button", { name: "Demander la vérification" }).click();
  await admin.goto("/a");
  await admin.getByRole("listitem").filter({ hasText: `Est Express ${id}` }).getByRole("button", { name: "Vérifier" }).click();
  await company.goto("/c/tariffs");
  await company.getByLabel("Depuis").selectOption("19");
  await company.getByLabel("Tarif (DA)").fill("400");
  await company.getByRole("button", { name: "Enregistrer les tarifs" }).click();
  await expect(company.getByText("58 tarifs")).toBeVisible();

  await seller.goto("/s/shipments/new");
  await seller.getByLabel("Quantité").fill("5");
  await seller.getByLabel("Nom du client").fill("Épicerie Sétif");
  await seller.getByLabel("Téléphone du client").fill("0770 11 22 33");
  await seller.getByLabel("Wilaya").selectOption("19");
  await seller.getByLabel("Commune").fill("Sétif");
  await seller.getByLabel("Adresse").fill("Cité 8 mai 1945");
  await seller.getByLabel(/Prix payé par le client/).fill("6000");
  const ours = seller.getByRole("button", { name: new RegExp(`Est Express ${id}`) });
  await expect(ours).toContainText(`Part de Chambre froide ${id}`);
  await ours.click();
  await seller.getByRole("button", { name: "Créer la livraison" }).click();
  await expect(seller.getByText(/Livraison créée/)).toBeVisible();
  await host.goto("/h/orders");
  await expect(host.getByText(`Fromage ${id}`)).toBeVisible();
  await expect(host.getByText("0770")).toHaveCount(0);
});
