import { test, expect, type Page } from "@playwright/test";

/**
 * CT-E2E-06 a CT-E2E-12 du cahier de recette.
 * Ajout de transaction, restitution dans la liste, filtrage et navigation.
 *
 * Chaque test part d'un stockage local vide, donc d'une application sans
 * aucune transaction. C'est l'etat reel du mode simulation aujourd'hui, voir
 * l'anomalie ANO-002 du cahier de recette.
 */

async function entrerEnSimulation(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Essayer en mode simulation" }).click();
  await expect(page.getByRole("link", { name: "Tableau de bord" })).toBeVisible();
}

async function ouvrirModale(page: Page) {
  await page.getByRole("button", { name: /Nouvelle transaction|^Ajouter$/ }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
}

/**
 * La categorie est obligatoire, validee par Zod. Elle se choisit dans une
 * grille de boutons, pas dans une liste deroulante. Un formulaire soumis sans
 * categorie reste bloque sans message visible en haut de la modale, ce qui
 * rend l'oubli difficile a diagnostiquer.
 */
async function ajouterDepense(
  page: Page,
  marchand: string,
  montant: string,
  categorie = "Alimentation"
) {
  await ouvrirModale(page);
  const modale = page.getByRole("dialog");
  await modale.getByPlaceholder("0.00").fill(montant);
  await modale.getByPlaceholder("ex: carrefour, amazon, uber...").fill(marchand);
  await modale.getByRole("button", { name: categorie, exact: true }).click();
  await modale.getByRole("button", { name: "Ajouter cette depense" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.clear());
});

test("CT-E2E-06 le tableau de bord s'affiche apres l'entree en simulation", async ({ page }) => {
  await entrerEnSimulation(page);
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("button", { name: /Nouvelle transaction|^Ajouter$/ }).first()
  ).toBeVisible();
});

test("CT-E2E-07 la modale d'ajout s'ouvre et se ferme", async ({ page }) => {
  await entrerEnSimulation(page);

  await ouvrirModale(page);
  await expect(page.getByPlaceholder("0.00")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("CT-E2E-08 une depense ajoutee apparait dans la liste des transactions", async ({ page }) => {
  await entrerEnSimulation(page);
  await ajouterDepense(page, "Boulangerie Test", "12.50");

  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(page.getByText("Boulangerie Test").first()).toBeVisible();
});

test("CT-E2E-09 le montant saisi est enregistre comme une depense, donc en negatif", async ({ page }) => {
  await entrerEnSimulation(page);
  await ajouterDepense(page, "Test Signe", "40");

  const stocke = await page.evaluate(() => window.localStorage.getItem("axiome-store"));
  expect(stocke).toBeTruthy();
  const etat = JSON.parse(stocke as string);
  const transactions = etat.state.transactions as Array<{ marchand: string; montant: number }>;
  const ajoutee = transactions.find((t) => t.marchand === "Test Signe");
  expect(ajoutee).toBeDefined();
  expect(ajoutee!.montant).toBe(-40);
});

/**
 * Comportement volontaire, verifie dans le code : activerSimulation vide le
 * stockage local, et un ecouteur beforeunload le vide a nouveau au depart de
 * la page. Une session de demonstration ne laisse donc aucune trace. Le test
 * fige cette regle pour qu'une modification future soit remarquee.
 */
test("CT-E2E-10 les donnees de simulation ne survivent pas au rechargement", async ({ page }) => {
  await entrerEnSimulation(page);
  await ajouterDepense(page, "Ephemere", "25");

  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(page.getByText("Ephemere")).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Essayer en mode simulation" }).click();
  await page.getByRole("link", { name: "Transactions" }).click();

  await expect(page.getByText("Ephemere")).toBeHidden();
});

test("CT-E2E-11 le filtre par categorie restreint la liste", async ({ page }) => {
  await entrerEnSimulation(page);
  await ajouterDepense(page, "Course Filtre", "30", "Alimentation");
  await ajouterDepense(page, "Ticket Filtre", "2.10", "Transport");

  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(page.getByText("Course Filtre")).toBeVisible();
  await expect(page.getByText("Ticket Filtre")).toBeVisible();

  await page.getByRole("button", { name: "Alimentation", exact: true }).click();
  await expect(page.getByText("Course Filtre")).toBeVisible();
  await expect(page.getByText("Ticket Filtre")).toBeHidden();

  await page.getByRole("button", { name: "Toutes", exact: true }).click();
  await expect(page.getByText("Ticket Filtre")).toBeVisible();
});

test("CT-E2E-16 un formulaire sans categorie ne cree pas de transaction", async ({ page }) => {
  await entrerEnSimulation(page);
  await ouvrirModale(page);

  const modale = page.getByRole("dialog");
  await modale.getByPlaceholder("0.00").fill("15");
  await modale.getByPlaceholder("ex: carrefour, amazon, uber...").fill("Sans Categorie");
  await modale.getByRole("button", { name: "Ajouter cette depense" }).click();

  // la modale reste ouverte, la validation bloque la soumission
  await expect(page.getByRole("dialog")).toBeVisible();

  const stocke = await page.evaluate(() => window.localStorage.getItem("axiome-store"));
  const etat = stocke ? JSON.parse(stocke) : { state: { transactions: [] } };
  const trouvee = (etat.state.transactions as Array<{ marchand: string }>).find(
    (t) => t.marchand === "Sans Categorie"
  );
  expect(trouvee).toBeUndefined();
});

test("CT-E2E-12 la navigation entre les trois pages fonctionne", async ({ page }) => {
  await entrerEnSimulation(page);

  await page.getByRole("link", { name: "Transactions" }).click();
  await expect(page).toHaveURL(/\/transactions$/);

  await page.getByRole("link", { name: "Analyses IA" }).click();
  await expect(page).toHaveURL(/\/insights$/);

  await page.getByRole("link", { name: "Tableau de bord" }).click();
  await expect(page).toHaveURL(/\/$/);
});
