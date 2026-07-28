import { test, expect } from "@playwright/test";

/**
 * CT-E2E-01 a CT-E2E-05 du cahier de recette.
 * Parcours d'entree dans l'application : page d'accueil, bascule entre les
 * deux modes du formulaire, et acces au mode simulation.
 */

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("CT-E2E-01 la page d'accueil s'affiche avec le formulaire de connexion", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Connexion" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Inscription" })).toBeVisible();
  await expect(page.getByPlaceholder("votre@email.com")).toBeVisible();
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
});

test("CT-E2E-02 la bascule vers l'inscription affiche les champs nom et prenom", async ({ page }) => {
  await expect(page.getByPlaceholder("Jean")).toBeHidden();

  await page.getByRole("button", { name: "Inscription" }).click();

  await expect(page.getByPlaceholder("Jean")).toBeVisible();
  await expect(page.getByPlaceholder("Dupont")).toBeVisible();
  await expect(page.getByRole("button", { name: "Creer mon compte" })).toBeVisible();
});

test("CT-E2E-03 le retour vers la connexion masque les champs d'inscription", async ({ page }) => {
  await page.getByRole("button", { name: "Inscription" }).click();
  await page.getByRole("button", { name: "Connexion" }).click();

  await expect(page.getByPlaceholder("Jean")).toBeHidden();
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
});

test("CT-E2E-04 le mode simulation ouvre l'application sans compte", async ({ page }) => {
  await page.getByRole("button", { name: "Essayer en mode simulation" }).click();

  await expect(page.getByRole("link", { name: "Tableau de bord" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Transactions" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Analyses IA" })).toBeVisible();
});

test("CT-E2E-05 le formulaire refuse un email invalide", async ({ page }) => {
  await page.getByPlaceholder("votre@email.com").fill("pas-un-email");
  await page.getByPlaceholder("votre mot de passe").fill("azerty123");
  await page.getByRole("button", { name: "Se connecter" }).click();

  // l'application reste sur l'accueil, aucune navigation ne doit avoir lieu
  await expect(page.getByRole("button", { name: "Se connecter" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tableau de bord" })).toBeHidden();
});
