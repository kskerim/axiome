import { test, expect, type Page } from "@playwright/test";
import { ajouterDepense, contenu, entrerEnSimulation, naviguerVers } from "./helpers";

/**
 * CT-E2E-13 a CT-E2E-15 du cahier de recette.
 * Verification du moteur d'analyse depuis l'interface : les alertes calculees
 * par la couche logique doivent effectivement apparaitre sur la page Analyses.
 *
 * Les tests unitaires prouvent que le moteur detecte correctement. Ces tests
 * prouvent que le resultat arrive bien jusqu'a l'ecran, ce qui est une
 * verification differente.
 *
 * Le jeu de donnees se saisit par le formulaire et non par ecriture dans
 * localStorage. Une version precedente injectait axiome-store avant d'entrer
 * en simulation, ce qui ne pouvait pas fonctionner : activerSimulation
 * supprime la cle et App appelle reinitialiser() dans la foulee, donc les
 * transactions etaient effacees avant le premier rendu. Passer par
 * l'interface coute quelques secondes mais teste le chemin reel.
 */

/**
 * Trois prelevements du meme abonnement, de 10.00 a 12.50, soit +25%.
 * detecterSubscriptionCreep exige au moins trois echeances recurrentes du
 * meme marchand et une hausse superieure a 5%. Au-dela de 20%, la severite
 * passe a critique.
 */
const PRELEVEMENTS = [
  { date: "2026-01-05", montant: "10" },
  { date: "2026-02-05", montant: "11" },
  { date: "2026-03-05", montant: "12.50" },
];

// saisit l'abonnement en hausse par le formulaire d'ajout
async function saisirAbonnementEnHausse(page: Page): Promise<void> {
  for (const prelevement of PRELEVEMENTS) {
    await ajouterDepense(page, {
      marchand: "Netflix",
      montant: prelevement.montant,
      categorie: "Abonnements",
      date: prelevement.date,
      recurrente: true,
    });
  }
}

test("CT-E2E-13 la page Analyses affiche l'etat vide sans transaction", async ({ page }) => {
  await entrerEnSimulation(page);
  await naviguerVers(page, "Analyses IA");

  await expect(contenu(page).getByText(/Aucune anomalie/i)).toBeVisible();
});

test("CT-E2E-14 une derive d'abonnement remonte jusqu'a l'ecran", async ({ page }) => {
  await entrerEnSimulation(page);
  await saisirAbonnementEnHausse(page);

  await naviguerVers(page, "Analyses IA");

  // le marchand est aussi cite dans le message de l'alerte, d'ou exact
  await expect(contenu(page).getByText("Netflix", { exact: true })).toBeVisible();
  await expect(contenu(page).getByText("Hausse d'abonnement")).toBeVisible();
  // les montants calcules par le moteur doivent apparaitre tels quels
  await expect(contenu(page).getByText(/10\.00.*12\.50/)).toBeVisible();
  await expect(contenu(page).getByText(/Aucune anomalie/i)).toBeHidden();
});

test("CT-E2E-15 les transactions saisies apparaissent dans la liste", async ({ page }) => {
  await entrerEnSimulation(page);
  await saisirAbonnementEnHausse(page);

  await naviguerVers(page, "Transactions");

  await expect(contenu(page).getByText("Netflix", { exact: true })).toHaveCount(
    PRELEVEMENTS.length
  );
});
