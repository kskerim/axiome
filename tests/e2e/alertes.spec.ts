import { test, expect, type Page } from "@playwright/test";

/**
 * CT-E2E-13 a CT-E2E-15 du cahier de recette.
 * Verification du moteur d'analyse depuis l'interface : les alertes calculees
 * par la couche logique doivent effectivement apparaitre sur la page Analyses.
 *
 * Les tests unitaires prouvent que le moteur detecte correctement. Ces tests
 * prouvent que le resultat arrive bien jusqu'a l'ecran, ce qui est une
 * verification differente.
 */

const CLE_STORE = "axiome-store";

/**
 * Injecte un jeu de donnees directement dans le stockage local avant le
 * chargement de l'application. Cela evite de saisir douze transactions a la
 * main dans l'interface pour declencher une alerte.
 */
async function injecterTransactions(
  page: Page,
  transactions: Array<{ date: string; montant: number; categorie: string; marchand: string; isRecurring: boolean }>
) {
  await page.addInitScript(
    ([cle, txs]) => {
      window.localStorage.setItem(
        cle as string,
        JSON.stringify({
          state: {
            transactions: txs,
            budgets: {},
            filtreCategorie: "toutes",
          },
          version: 1,
        })
      );
    },
    [CLE_STORE, transactions] as const
  );
}

function abonnement(date: string, montant: number) {
  return {
    id: `abo-${date}`,
    date,
    montant,
    categorie: "abonnements",
    marchand: "Netflix",
    isRecurring: true,
  };
}

test("CT-E2E-13 la page Analyses affiche l'etat vide sans transaction", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.clear());
  await page.goto("/");
  await page.getByRole("button", { name: "Essayer en mode simulation" }).click();
  await page.getByRole("link", { name: "Analyses IA" }).click();

  await expect(page.getByText(/Aucune anomalie/i)).toBeVisible();
});

test("CT-E2E-14 une derive d'abonnement remonte jusqu'a l'ecran", async ({ page }) => {
  await injecterTransactions(page, [
    abonnement("2026-01-05T00:00:00.000Z", -10),
    abonnement("2026-02-05T00:00:00.000Z", -11),
    abonnement("2026-03-05T00:00:00.000Z", -12.5),
  ]);

  await page.goto("/");
  await page.getByRole("button", { name: "Essayer en mode simulation" }).click();
  await page.getByRole("link", { name: "Analyses IA" }).click();

  await expect(page.getByText(/Netflix/i).first()).toBeVisible();
  await expect(page.getByText(/Aucune anomalie/i)).toBeHidden();
});

test("CT-E2E-15 les transactions injectees apparaissent dans la liste", async ({ page }) => {
  await injecterTransactions(page, [
    abonnement("2026-01-05T00:00:00.000Z", -10),
    abonnement("2026-02-05T00:00:00.000Z", -11),
    abonnement("2026-03-05T00:00:00.000Z", -12.5),
  ]);

  await page.goto("/");
  await page.getByRole("button", { name: "Essayer en mode simulation" }).click();
  await page.getByRole("link", { name: "Transactions" }).click();

  await expect(page.getByText("Netflix").first()).toBeVisible();
});
