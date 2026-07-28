/// <reference types="cypress" />

/**
 * CT-CY-01 a CT-CY-03 du cahier de recette.
 *
 * Parcours critique couvert une seconde fois avec un autre moteur
 * d'automatisation : entree en mode simulation, ajout d'une depense,
 * verification de sa presence dans la liste.
 */

describe("Parcours critique : de l'accueil a la transaction enregistree", () => {
  beforeEach(() => {
    cy.clearLocalStorage();
    cy.visit("/");
  });

  it("CT-CY-01 la page d'accueil propose la connexion et le mode simulation", () => {
    cy.contains("button", "Connexion").should("be.visible");
    cy.contains("button", "Inscription").should("be.visible");
    cy.contains("button", "Essayer en mode simulation").should("be.visible");
  });

  it("CT-CY-02 le mode simulation ouvre l'application", () => {
    cy.contains("button", "Essayer en mode simulation").click();
    cy.contains("a", "Tableau de bord").should("be.visible");
    cy.contains("a", "Transactions").should("be.visible");
    cy.contains("a", "Analyses IA").should("be.visible");
  });

  it("CT-CY-03 une depense ajoutee est enregistree en negatif et visible dans la liste", () => {
    cy.contains("button", "Essayer en mode simulation").click();

    cy.contains("button", /Nouvelle transaction|^Ajouter$/).first().click();
    cy.get('input[placeholder="0.00"]').type("12.50");
    cy.get('input[placeholder="ex: carrefour, amazon, uber..."]').type("Boulangerie Cypress");
    // la categorie est obligatoire, elle se choisit dans une grille de boutons
    cy.get('[role="dialog"]').contains("button", "Alimentation").click();
    cy.contains("button", "Ajouter cette depense").click();

    cy.contains("a", "Transactions").click();
    cy.contains("Boulangerie Cypress").should("be.visible");

    cy.window().then((win) => {
      const brut = win.localStorage.getItem("axiome-store");
      expect(brut, "le store est persiste").to.be.a("string");
      const etat = JSON.parse(brut as string);
      const ajoutee = etat.state.transactions.find(
        (t: { marchand: string }) => t.marchand === "Boulangerie Cypress"
      );
      expect(ajoutee, "la transaction existe dans le store").to.exist;
      expect(ajoutee.montant, "une depense est stockee en negatif").to.eq(-12.5);
    });
  });
});
