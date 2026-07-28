import { test, expect } from "@playwright/test";
import {
  ajouterDepense,
  contenu,
  entrerEnSimulation,
  naviguerVers,
  ouvrirModale,
} from "./helpers";

/**
 * CT-E2E-06 a CT-E2E-12 et CT-E2E-16 du cahier de recette.
 * Ajout de transaction, restitution dans la liste, filtrage et navigation.
 *
 * Chaque test part d'un stockage local vide, donc d'une application sans
 * aucune transaction. C'est l'etat reel du mode simulation aujourd'hui, voir
 * l'anomalie ANO-002 du cahier de recette.
 *
 * Les recherches de libelle passent par contenu() : le formulaire affiche un
 * toast reprenant le nom du marchand, qui sinon correspond au meme texte que
 * la ligne du tableau et fait echouer le mode strict de Playwright.
 */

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

  const modale = await ouvrirModale(page);
  await expect(modale.getByPlaceholder("0.00")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(modale).toBeHidden();
});

test("CT-E2E-08 une depense ajoutee apparait dans la liste des transactions", async ({ page }) => {
  await entrerEnSimulation(page);
  await ajouterDepense(page, { marchand: "Boulangerie Test", montant: "12.50" });

  await naviguerVers(page, "Transactions");
  await expect(contenu(page).getByText("Boulangerie Test")).toBeVisible();
});

test("CT-E2E-09 le montant saisi est enregistre comme une depense, donc en negatif", async ({ page }) => {
  await entrerEnSimulation(page);
  await ajouterDepense(page, { marchand: "Test Signe", montant: "40" });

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
  await ajouterDepense(page, { marchand: "Ephemere", montant: "25" });

  await naviguerVers(page, "Transactions");
  await expect(contenu(page).getByText("Ephemere")).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Essayer en mode simulation" }).click();
  await naviguerVers(page, "Transactions");

  await expect(contenu(page).getByText("Ephemere")).toBeHidden();
});

test("CT-E2E-11 le filtre par categorie restreint la liste", async ({ page }) => {
  await entrerEnSimulation(page);
  await ajouterDepense(page, {
    marchand: "Course Filtre",
    montant: "30",
    categorie: "Alimentation",
  });
  await ajouterDepense(page, {
    marchand: "Ticket Filtre",
    montant: "2.10",
    categorie: "Transport",
  });

  await naviguerVers(page, "Transactions");
  await expect(contenu(page).getByText("Course Filtre")).toBeVisible();
  await expect(contenu(page).getByText("Ticket Filtre")).toBeVisible();

  await contenu(page).getByRole("button", { name: "Alimentation", exact: true }).click();
  await expect(contenu(page).getByText("Course Filtre")).toBeVisible();
  await expect(contenu(page).getByText("Ticket Filtre")).toBeHidden();

  await contenu(page).getByRole("button", { name: "Toutes", exact: true }).click();
  await expect(contenu(page).getByText("Ticket Filtre")).toBeVisible();
});

test("CT-E2E-16 un formulaire sans categorie ne cree pas de transaction", async ({ page }) => {
  await entrerEnSimulation(page);
  const modale = await ouvrirModale(page);

  await modale.getByPlaceholder("0.00").fill("15");
  await modale.getByPlaceholder("ex: carrefour, amazon, uber...").fill("Sans Categorie");
  await modale.getByRole("button", { name: "Ajouter cette depense" }).click();

  // la modale reste ouverte, la validation bloque la soumission
  await expect(modale).toBeVisible();

  const stocke = await page.evaluate(() => window.localStorage.getItem("axiome-store"));
  const etat = stocke ? JSON.parse(stocke) : { state: { transactions: [] } };
  const trouvee = (etat.state.transactions as Array<{ marchand: string }>).find(
    (t) => t.marchand === "Sans Categorie"
  );
  expect(trouvee).toBeUndefined();
});

test("CT-E2E-12 la navigation entre les trois pages fonctionne", async ({ page }) => {
  await entrerEnSimulation(page);

  await naviguerVers(page, "Transactions");
  await expect(page).toHaveURL(/\/transactions$/);

  await naviguerVers(page, "Analyses IA");
  await expect(page).toHaveURL(/\/insights$/);

  await naviguerVers(page, "Tableau de bord");
  await expect(page).toHaveURL(/\/$/);
});
