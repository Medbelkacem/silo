import { expect, type Browser, type Page } from "@playwright/test";

export const PW = "password123";
export const uniq = () => Math.random().toString(36).slice(2, 8);

export async function signup(browser: Browser, opts: { roles: RegExp[]; email: string; name: string; org?: string; wilaya?: string }): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/signup");
  for (const r of opts.roles) await page.getByRole("radio", { name: r }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByLabel("Votre nom").fill(opts.name);
  await page.getByLabel("Email").fill(opts.email);
  await page.getByLabel("Mot de passe").fill(PW);
  if (opts.org) {
    await page.getByLabel("Nom de l'entreprise ou de la boutique").fill(opts.org);
    await page.getByLabel("Wilaya").selectOption(opts.wilaya ?? "16");
  }
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).not.toHaveURL(/signup/);
  return page;
}

export async function login(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mot de passe").fill(PW);
  await page.getByRole("button", { name: "Se connecter", exact: true }).last().click();
  await expect(page).not.toHaveURL(/login/);
  return page;
}
