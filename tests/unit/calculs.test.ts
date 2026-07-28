import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  calculerKpi,
  calculerEvolutionMensuelle,
  calculerResteAVivre,
  calculerBudgetsCategorie,
  formaterMontant,
  formaterVariation,
} from "@/lib/calculs";
import type { Transaction, CategorieTransaction } from "@/types";

/**
 * Tests unitaires de la couche calcul.
 *
 * Trois de ces fonctions lisent la date du jour pour determiner le mois en
 * cours. Un test qui dependrait de la vraie horloge passerait en juillet et
 * echouerait en aout. L'horloge est donc figee au 15 juillet 2026 pour toute
 * la suite, et restauree apres chaque test.
 */

const MAINTENANT = new Date(2026, 6, 15); // 15 juillet 2026

let compteur = 0;

function tx(
  annee: number,
  mois: number, // 1 pour janvier
  jour: number,
  montant: number,
  categorie: CategorieTransaction,
  marchand = "Marchand"
): Transaction {
  compteur += 1;
  return {
    id: `tx-${compteur}`,
    date: new Date(annee, mois - 1, jour),
    montant,
    categorie,
    marchand,
    isRecurring: false,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(MAINTENANT);
});

afterEach(() => {
  vi.useRealTimers();
});

// ---------------------------------------------------------------- KPI
describe("calculerKpi", () => {
  it("calcule solde, revenus et depenses du mois en cours", () => {
    const k = calculerKpi([
      tx(2026, 7, 1, 2000, "revenus"),
      tx(2026, 7, 10, -500, "alimentation"),
      tx(2026, 6, 1, 1000, "revenus"),
      tx(2026, 6, 10, -250, "alimentation"),
    ]);
    expect(k.solde).toBe(2250);
    expect(k.revenus).toBe(2000);
    expect(k.depenses).toBe(500);
  });

  it("calcule les variations par rapport au mois precedent", () => {
    const k = calculerKpi([
      tx(2026, 7, 1, 2000, "revenus"),
      tx(2026, 7, 10, -500, "alimentation"),
      tx(2026, 6, 1, 1000, "revenus"),
      tx(2026, 6, 10, -250, "alimentation"),
    ]);
    expect(k.variationRevenus).toBeCloseTo(100, 5);
    expect(k.variationDepenses).toBeCloseTo(100, 5);
    expect(k.variationSolde).toBeCloseTo(200, 5);
  });

  it("renvoie des zeros sans transaction", () => {
    const k = calculerKpi([]);
    expect(k).toMatchObject({ solde: 0, revenus: 0, depenses: 0, variationRevenus: 0 });
  });

  it("renvoie une variation nulle quand le mois precedent est vide, sans division par zero", () => {
    const k = calculerKpi([tx(2026, 7, 1, 2000, "revenus")]);
    expect(k.variationRevenus).toBe(0);
    expect(Number.isFinite(k.variationSolde)).toBe(true);
  });

  it("ignore les mois autres que le mois en cours pour les revenus", () => {
    const k = calculerKpi([tx(2026, 5, 1, 9999, "revenus")]);
    expect(k.revenus).toBe(0);
    expect(k.solde).toBe(9999);
  });
});

// ---------------------------------------------------------------- reste a vivre
describe("calculerResteAVivre", () => {
  it("separe charges fixes et depenses variables", () => {
    const r = calculerResteAVivre([
      tx(2026, 7, 1, 2000, "revenus"),
      tx(2026, 7, 2, -800, "loyer"),
      tx(2026, 7, 5, -300, "alimentation"),
      tx(2026, 7, 8, -100, "restauration"),
    ]);
    expect(r.revenus).toBe(2000);
    expect(r.chargesFixes).toBe(800);
    expect(r.depensesVariables).toBe(400);
    expect(r.budgetDisponible).toBe(1200);
    expect(r.resteAVivre).toBe(800);
    expect(r.pourcentageConsomme).toBe(33);
  });

  it("detaille les charges fixes par categorie", () => {
    const r = calculerResteAVivre([
      tx(2026, 7, 1, 2000, "revenus"),
      tx(2026, 7, 2, -800, "loyer"),
      tx(2026, 7, 3, -40, "box_internet"),
    ]);
    expect(r.detailFixes).toEqual(
      expect.arrayContaining([
        { categorie: "loyer", montant: 800 },
        { categorie: "box_internet", montant: 40 },
      ])
    );
    expect(r.detailFixes).toHaveLength(2);
  });

  it("affiche 100 % consomme quand il n'y a aucun revenu", () => {
    const r = calculerResteAVivre([tx(2026, 7, 5, -300, "alimentation")]);
    expect(r.budgetDisponible).toBe(0);
    expect(r.pourcentageConsomme).toBe(100);
  });

  it("plafonne le pourcentage a 100 en cas de depassement", () => {
    const r = calculerResteAVivre([
      tx(2026, 7, 1, 1000, "revenus"),
      tx(2026, 7, 5, -2000, "alimentation"),
    ]);
    expect(r.pourcentageConsomme).toBe(100);
    expect(r.resteAVivre).toBe(-1000);
  });

  it("ignore les transactions du mois precedent", () => {
    const r = calculerResteAVivre([
      tx(2026, 6, 1, 5000, "revenus"),
      tx(2026, 6, 5, -900, "loyer"),
    ]);
    expect(r.revenus).toBe(0);
    expect(r.chargesFixes).toBe(0);
  });
});

// ---------------------------------------------------------------- budgets
describe("calculerBudgetsCategorie", () => {
  it("marque une categorie en depassement et calcule le restant negatif", () => {
    const b = calculerBudgetsCategorie(
      [tx(2026, 7, 5, -450, "alimentation")],
      { alimentation: 400 }
    );
    expect(b[0]).toMatchObject({
      categorie: "alimentation",
      budget: 400,
      depense: 450,
      pourcentage: 113,
      restant: -50,
      depasse: true,
    });
  });

  it("trie les categories de la plus consommee a la moins consommee", () => {
    const b = calculerBudgetsCategorie(
      [tx(2026, 7, 5, -450, "alimentation"), tx(2026, 7, 6, -20, "transport")],
      { alimentation: 400, transport: 100 }
    );
    expect(b.map((x) => x.categorie)).toEqual(["alimentation", "transport"]);
  });

  it("conserve une categorie budgetee sans depense", () => {
    const b = calculerBudgetsCategorie([], { transport: 100 });
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ depense: 0, pourcentage: 0, restant: 100, depasse: false });
  });

  it("exclut une categorie sans budget et sans depense", () => {
    const b = calculerBudgetsCategorie([], { transport: 0 });
    expect(b).toHaveLength(0);
  });

  it("affiche 100 % quand le budget est nul mais la depense reelle", () => {
    const b = calculerBudgetsCategorie(
      [tx(2026, 7, 5, -50, "transport")],
      { transport: 0 }
    );
    expect(b[0]!.pourcentage).toBe(100);
    expect(b[0]!.depasse).toBe(true);
  });

  it("ignore les revenus dans le calcul des budgets", () => {
    const b = calculerBudgetsCategorie(
      [tx(2026, 7, 5, 3000, "revenus")],
      { revenus: 100 }
    );
    expect(b[0]!.depense).toBe(0);
  });
});

// ---------------------------------------------------------------- formatage
describe("formaterMontant", () => {
  const normaliser = (s: string) => s.replace(/\s/g, " ");

  it("formate un montant en euros sans decimale", () => {
    expect(normaliser(formaterMontant(1234))).toBe("1 234 €");
  });

  it("formate un montant negatif", () => {
    expect(normaliser(formaterMontant(-1234))).toBe("-1 234 €");
  });

  it("arrondit a l'entier le plus proche", () => {
    expect(normaliser(formaterMontant(1234.6))).toBe("1 235 €");
  });

  it("formate zero", () => {
    expect(normaliser(formaterMontant(0))).toBe("0 €");
  });
});

describe("formaterVariation", () => {
  it("prefixe les hausses d'un plus", () => {
    expect(formaterVariation(12.34)).toBe("+12.3%");
  });

  it("conserve le signe des baisses", () => {
    expect(formaterVariation(-5)).toBe("-5.0%");
  });

  it("traite zero comme une hausse nulle", () => {
    expect(formaterVariation(0)).toBe("+0.0%");
  });
});

// ---------------------------------------------------------------- evolution mensuelle
describe("calculerEvolutionMensuelle", () => {
  it("retourne douze points", () => {
    expect(calculerEvolutionMensuelle([])).toHaveLength(12);
  });

  it("cumule le solde de mois en mois", () => {
    // aout et septembre 2025 sont les deux premiers mois de la fenetre
    const points = calculerEvolutionMensuelle([
      tx(2025, 8, 5, 1000, "revenus"),
      tx(2025, 9, 5, -400, "alimentation"),
    ]);
    expect(points[0]!.solde).toBe(1000);
    expect(points[1]!.solde).toBe(600);
    expect(points[11]!.solde).toBe(600);
  });

  /**
   * Correction de ANO-001. La fenetre partait auparavant d'une date en dur,
   * mars 2025, alors que le code annoncait "les 12 derniers mois" : le
   * graphique s'eloignait du present a mesure que le temps passait. Les trois
   * cas suivants verifient qu'elle suit desormais l'horloge. L'horloge etant
   * figee au 15 juillet 2026 pour toute la suite, la fenetre attendue va
   * d'aout 2025 a juillet 2026.
   */
  it("la fenetre se termine au mois en cours", () => {
    const points = calculerEvolutionMensuelle([]);
    expect(points[0]!.mois).toBe("aou 25");
    expect(points[11]!.mois).toBe("jul 26");
  });

  it("la fenetre glisse quand la date du jour avance", () => {
    vi.setSystemTime(new Date(2026, 11, 3)); // 3 decembre 2026
    const points = calculerEvolutionMensuelle([]);
    expect(points[0]!.mois).toBe("jan 26");
    expect(points[11]!.mois).toBe("dec 26");
  });

  it("une transaction du mois en cours apparait sur le dernier point", () => {
    const points = calculerEvolutionMensuelle([tx(2026, 7, 5, 5000, "revenus")]);
    expect(points[11]!.revenus).toBe(5000);
    expect(points[11]!.solde).toBe(5000);
  });

  it("ignore les transactions hors de la fenetre affichee", () => {
    // juillet 2025, soit le mois qui precede immediatement la fenetre
    const points = calculerEvolutionMensuelle([tx(2025, 7, 5, 5000, "revenus")]);
    expect(points.every((p) => p.solde === 0)).toBe(true);
  });
});
