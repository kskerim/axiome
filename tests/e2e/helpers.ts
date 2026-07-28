import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Helpers partages par les scenarios end-to-end.
 *
 * Trois contraintes de l'application justifient ce module.
 *
 * 1. Sous 1024px la sidebar est un tiroir. Fermee, elle porte la classe
 *    -translate-x-full : elle reste dans le DOM, sans display:none, donc
 *    Playwright la juge visible tout en refusant de cliquer dessus, avec
 *    l'erreur "element is outside of the viewport". Il faut ouvrir le menu
 *    avant de naviguer, d'ou naviguerVers.
 *
 * 2. Les toasts sonner reprennent le nom du marchand, et useAlerteAbonnements
 *    en emet un au chargement. Chercher un libelle sur toute la page trouve
 *    donc deux fois le meme texte et fait echouer le mode strict. Les
 *    assertions passent par contenu(), qui cible le <main> et laisse les
 *    notifications de cote.
 *
 * 3. Les transactions se saisissent par le formulaire, jamais par ecriture
 *    directe dans localStorage : activerSimulation supprime axiome-store et
 *    App appelle reinitialiser() a l'entree en simulation, donc toute donnee
 *    posee avant le premier rendu est effacee.
 */

// zone de contenu de la page active, hors sidebar, topbar et toasts
export function contenu(page: Page): Locator {
  return page.getByRole("main");
}

/**
 * Ouvre l'application en mode simulation depuis la page d'accueil.
 *
 * Les appels de logos vers clearbit sont coupes : la suite ne doit pas
 * dependre d'un service tiers pour rester stable en integration continue.
 * L'application retombe alors sur les initiales du marchand, ce qui ne
 * change rien aux libelles verifies ici.
 */
export async function entrerEnSimulation(page: Page): Promise<void> {
  await page.route("**/logo.clearbit.com/**", (route) => route.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Essayer en mode simulation" }).click();
  await expect(contenu(page)).toBeVisible();
}

/**
 * Ouvre le tiroir de navigation quand la mise en page mobile est active.
 *
 * Le test de visibilite du bouton menu ne patiente pas, contrairement aux
 * assertions. On attend donc le shell avant de l'interroger, sinon un shell
 * pas encore monte se lit comme un ecran large et le tiroir reste ferme.
 */
export async function ouvrirMenuSiMobile(page: Page): Promise<void> {
  await expect(contenu(page)).toBeVisible();

  const menu = page.getByRole("button", { name: "Ouvrir le menu" });
  if (!(await menu.isVisible())) return;

  await menu.click();
  // le tiroir glisse en 300ms, on attend qu'il soit reellement atteignable
  await expect(page.getByRole("link", { name: "Tableau de bord" })).toBeInViewport();
}

/**
 * Navigue par la sidebar, en ouvrant d'abord le tiroir sur petit ecran, puis
 * attend que la page de destination soit reellement affichee.
 *
 * Cette attente est indispensable : les trois pages sont chargees par lazy()
 * derriere un Suspense, et React laisse la vue precedente a l'ecran pendant
 * le chargement du chunk. Sans elle, une assertion posee juste apres le clic
 * s'execute encore sur l'ancienne page. Les trois libelles de la sidebar
 * reprennent exactement le titre h1 de leur page, ce qui donne un point
 * d'attente fiable.
 */
export async function naviguerVers(page: Page, lien: string): Promise<void> {
  await ouvrirMenuSiMobile(page);
  await page.getByRole("link", { name: lien }).click();
  await expect(contenu(page).getByRole("heading", { level: 1, name: lien })).toBeVisible();
}

// ouvre la modale d'ajout et retourne son locator
export async function ouvrirModale(page: Page): Promise<Locator> {
  await page
    .getByRole("button", { name: /Nouvelle transaction|^Ajouter$/ })
    .first()
    .click();

  const modale = page.getByRole("dialog");
  await expect(modale).toBeVisible();
  return modale;
}

// une depense telle qu'elle se saisit dans le formulaire
interface DepenseSaisie {
  marchand: string;
  montant: string;
  categorie?: string;
  // format attendu par un input date, aaaa-mm-jj. par defaut, aujourd'hui
  date?: string;
  recurrente?: boolean;
}

/**
 * Remplit la modale d'ajout et valide.
 *
 * La categorie est obligatoire, validee par Zod, et se choisit dans une
 * grille de boutons et non dans une liste deroulante. Un formulaire soumis
 * sans categorie reste bloque sans message visible en haut de la modale,
 * ce qui rend l'oubli difficile a diagnostiquer.
 */
export async function ajouterDepense(
  page: Page,
  {
    marchand,
    montant,
    categorie = "Alimentation",
    date,
    recurrente = false,
  }: DepenseSaisie
): Promise<void> {
  const modale = await ouvrirModale(page);

  await modale.getByPlaceholder("0.00").fill(montant);
  await modale.getByPlaceholder("ex: carrefour, amazon, uber...").fill(marchand);
  if (date) {
    await modale.getByLabel("Date").fill(date);
  }
  await modale.getByRole("button", { name: categorie, exact: true }).click();
  if (recurrente) {
    await modale.getByRole("button", { name: /Depense recurrente/ }).click();
  }

  await modale.getByRole("button", { name: "Ajouter cette depense" }).click();
  await expect(modale).toBeHidden();
}
