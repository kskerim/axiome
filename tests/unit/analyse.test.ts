import { describe, it, expect } from "vitest";
import { analyserTransactions } from "@/engine/analyse";
import type { Transaction, CategorieTransaction, TypeAlerte } from "@/types";

/**
 * Tests unitaires du moteur d'analyse.
 *
 * Methode : analyse aux limites. Chaque detecteur repose sur un seuil chiffre.
 * Pour chaque seuil on couvre trois cas, juste en dessous, exactement dessus,
 * juste au-dessus, plus le nombre minimum de donnees requis pour que le
 * detecteur se declenche.
 *
 * Seuils du moteur :
 *   - derive d'abonnement : hausse superieure a 5 %, minimum 3 prelevements
 *   - depassement de moyenne : superieur a 30 %, minimum 2 mois
 *   - anomalie de montant : superieur a 2,5 ecarts-types, minimum 5 depenses
 *   - tendance a la hausse : 4 mois consecutifs de hausse stricte
 */

let compteur = 0;

function tx(
  date: string,
  montant: number,
  categorie: CategorieTransaction,
  marchand = "Marchand",
  isRecurring = false
): Transaction {
  compteur += 1;
  return {
    id: `tx-${compteur}`,
    date: new Date(date),
    montant,
    categorie,
    marchand,
    isRecurring,
  };
}

function alertesDeType(transactions: Transaction[], type: TypeAlerte) {
  return analyserTransactions(transactions).filter((a) => a.type === type);
}

// ---------------------------------------------------------------- derive d'abonnement
describe("detecterSubscriptionCreep", () => {
  const abo = (date: string, montant: number) =>
    tx(date, montant, "abonnements", "Netflix", true);

  it("ne signale rien quand la hausse reste sous le seuil de 5 %", () => {
    const a = alertesDeType(
      [abo("2026-01-05", -10), abo("2026-02-05", -10.2), abo("2026-03-05", -10.4)],
      "subscription_creep"
    );
    expect(a).toHaveLength(0);
  });

  it("ne signale rien a exactement 5 %, le seuil est strict", () => {
    const a = alertesDeType(
      [abo("2026-01-05", -10), abo("2026-02-05", -10.2), abo("2026-03-05", -10.5)],
      "subscription_creep"
    );
    expect(a).toHaveLength(0);
  });

  it("signale une hausse de 6 % en severite attention", () => {
    const a = alertesDeType(
      [abo("2026-01-05", -10), abo("2026-02-05", -10.3), abo("2026-03-05", -10.6)],
      "subscription_creep"
    );
    expect(a).toHaveLength(1);
    expect(a[0]!.severite).toBe("attention");
    expect(a[0]!.marchand).toBe("Netflix");
    expect(a[0]!.variation).toBeCloseTo(6, 5);
  });

  it("passe en severite critique au-dela de 20 %", () => {
    const a = alertesDeType(
      [abo("2026-01-05", -10), abo("2026-02-05", -11), abo("2026-03-05", -12.5)],
      "subscription_creep"
    );
    expect(a[0]!.severite).toBe("critique");
  });

  it("ignore un marchand avec seulement deux prelevements", () => {
    const a = alertesDeType(
      [abo("2026-01-05", -10), abo("2026-02-05", -20)],
      "subscription_creep"
    );
    expect(a).toHaveLength(0);
  });

  it("ignore les transactions non recurrentes malgre la hausse", () => {
    const a = alertesDeType(
      [
        tx("2026-01-05", -10, "abonnements", "Spotify", false),
        tx("2026-02-05", -15, "abonnements", "Spotify", false),
        tx("2026-03-05", -20, "abonnements", "Spotify", false),
      ],
      "subscription_creep"
    );
    expect(a).toHaveLength(0);
  });

  it("prend le premier et le dernier prelevement dans l'ordre chronologique, pas dans l'ordre de saisie", () => {
    const desordre = [
      abo("2026-03-05", -12.5),
      abo("2026-01-05", -10),
      abo("2026-02-05", -11),
    ];
    const a = alertesDeType(desordre, "subscription_creep");
    expect(a[0]!.variation).toBeCloseTo(25, 5);
  });
});

// ---------------------------------------------------------------- depassement de moyenne
describe("detecterDepassementMoyenne", () => {
  const dep = (date: string, montant: number) => tx(date, montant, "alimentation", "Carrefour");

  it("ne signale rien sous 30 % de depassement", () => {
    const a = alertesDeType(
      [dep("2026-01-10", -100), dep("2026-02-10", -130)],
      "depassement_moyenne"
    );
    expect(a).toHaveLength(0);
  });

  it("signale un depassement de 33 % en severite attention", () => {
    const a = alertesDeType(
      [dep("2026-01-10", -100), dep("2026-02-10", -200)],
      "depassement_moyenne"
    );
    expect(a).toHaveLength(1);
    expect(a[0]!.severite).toBe("attention");
    expect(a[0]!.categorie).toBe("alimentation");
  });

  it("passe en critique au-dela de 60 % de depassement", () => {
    const a = alertesDeType(
      [dep("2026-01-10", -100), dep("2026-02-10", -500)],
      "depassement_moyenne"
    );
    expect(a[0]!.severite).toBe("critique");
  });

  it("exige au moins deux mois de donnees", () => {
    const a = alertesDeType(
      [dep("2026-02-01", -100), dep("2026-02-10", -900)],
      "depassement_moyenne"
    );
    expect(a).toHaveLength(0);
  });

  it("ignore les revenus, seules les depenses comptent", () => {
    const a = alertesDeType(
      [
        tx("2026-01-10", 1000, "revenus", "Employeur"),
        tx("2026-02-10", 5000, "revenus", "Employeur"),
      ],
      "depassement_moyenne"
    );
    expect(a).toHaveLength(0);
  });
});

// ---------------------------------------------------------------- anomalie de montant
describe("detecterAnomaliesMontant", () => {
  const chez = (date: string, montant: number) => tx(date, montant, "restauration", "Le Bistrot");

  function neufDepensesRegulieres() {
    return [
      chez("2026-01-01", -20), chez("2026-01-02", -20), chez("2026-01-03", -20),
      chez("2026-01-04", -20), chez("2026-01-05", -20), chez("2026-01-06", -20),
      chez("2026-01-07", -20), chez("2026-01-08", -20), chez("2026-01-09", -20),
    ];
  }

  it("signale une depense a plus de 2,5 ecarts-types de la moyenne", () => {
    const a = alertesDeType(
      [...neufDepensesRegulieres(), chez("2026-02-01", -300)],
      "anomalie_montant"
    );
    expect(a).toHaveLength(1);
    expect(a[0]!.severite).toBe("info");
    expect(a[0]!.marchand).toBe("Le Bistrot");
  });

  it("ne signale rien pour un ecart de 2,2 ecarts-types", () => {
    const a = alertesDeType(
      [
        chez("2026-01-01", -20), chez("2026-01-02", -20), chez("2026-01-03", -20),
        chez("2026-01-04", -20), chez("2026-01-05", -20), chez("2026-02-01", -30),
      ],
      "anomalie_montant"
    );
    expect(a).toHaveLength(0);
  });

  it("exige au moins cinq depenses chez le marchand", () => {
    const a = alertesDeType(
      [
        chez("2026-01-01", -20), chez("2026-01-02", -20),
        chez("2026-01-03", -20), chez("2026-02-01", -900),
      ],
      "anomalie_montant"
    );
    expect(a).toHaveLength(0);
  });

  it("ne regarde que les trois depenses les plus recentes", () => {
    // la valeur aberrante est ancienne, six depenses regulieres la suivent
    const a = alertesDeType(
      [
        chez("2026-01-01", -300),
        chez("2026-02-01", -20), chez("2026-02-02", -20), chez("2026-02-03", -20),
        chez("2026-02-04", -20), chez("2026-02-05", -20), chez("2026-02-06", -20),
        chez("2026-02-07", -20), chez("2026-02-08", -20), chez("2026-02-09", -20),
      ],
      "anomalie_montant"
    );
    expect(a).toHaveLength(0);
  });
});

// ---------------------------------------------------------------- tendance a la hausse
describe("detecterTendancesHausse", () => {
  const loisir = (date: string, montant: number) => tx(date, montant, "loisirs", "Fnac");

  it("signale quatre mois de hausse continue", () => {
    const a = alertesDeType(
      [
        loisir("2026-01-10", -100), loisir("2026-02-10", -120),
        loisir("2026-03-10", -140), loisir("2026-04-10", -160),
      ],
      "tendance_hausse"
    );
    expect(a).toHaveLength(1);
    expect(a[0]!.severite).toBe("attention");
    expect(a[0]!.variation).toBeCloseTo(60, 5);
  });

  it("reste en severite info sous 50 % de hausse", () => {
    const a = alertesDeType(
      [
        loisir("2026-01-10", -100), loisir("2026-02-10", -105),
        loisir("2026-03-10", -110), loisir("2026-04-10", -115),
      ],
      "tendance_hausse"
    );
    expect(a[0]!.severite).toBe("info");
  });

  it("ne signale rien si la hausse n'est pas continue", () => {
    const a = alertesDeType(
      [
        loisir("2026-01-10", -100), loisir("2026-02-10", -120),
        loisir("2026-03-10", -110), loisir("2026-04-10", -160),
      ],
      "tendance_hausse"
    );
    expect(a).toHaveLength(0);
  });

  it("exige quatre mois, trois ne suffisent pas", () => {
    const a = alertesDeType(
      [
        loisir("2026-01-10", -100), loisir("2026-02-10", -200),
        loisir("2026-03-10", -300),
      ],
      "tendance_hausse"
    );
    expect(a).toHaveLength(0);
  });
});

// ---------------------------------------------------------------- comportement global
describe("analyserTransactions", () => {
  it("retourne un tableau vide sans transaction", () => {
    expect(analyserTransactions([])).toEqual([]);
  });

  it("trie les alertes par severite, critique avant attention avant info", () => {
    const transactions = [
      // critique : abonnement en hausse de 25 %
      tx("2026-01-05", -10, "abonnements", "Netflix", true),
      tx("2026-02-05", -11, "abonnements", "Netflix", true),
      tx("2026-03-05", -12.5, "abonnements", "Netflix", true),
      // info : tendance a la hausse de 15 % sur quatre mois
      tx("2026-01-10", -100, "loisirs", "Fnac"),
      tx("2026-02-10", -105, "loisirs", "Fnac"),
      tx("2026-03-10", -110, "loisirs", "Fnac"),
      tx("2026-04-10", -115, "loisirs", "Fnac"),
    ];
    const severites = analyserTransactions(transactions).map((a) => a.severite);
    const ordre = { critique: 0, attention: 1, info: 2 } as const;
    const rangs = severites.map((s) => ordre[s]);
    expect(rangs).toEqual([...rangs].sort((x, y) => x - y));
    expect(severites).toContain("critique");
  });

  it("remet le compteur d'identifiants a zero a chaque appel", () => {
    const transactions = [
      tx("2026-01-05", -10, "abonnements", "Netflix", true),
      tx("2026-02-05", -11, "abonnements", "Netflix", true),
      tx("2026-03-05", -12.5, "abonnements", "Netflix", true),
    ];
    const premier = analyserTransactions(transactions).map((a) => a.id);
    const second = analyserTransactions(transactions).map((a) => a.id);
    expect(second).toEqual(premier);
    expect(premier[0]).toBe("alerte-1");
  });

  it("produit un message lisible contenant le nom du marchand", () => {
    const a = alertesDeType(
      [
        tx("2026-01-05", -10, "abonnements", "Netflix", true),
        tx("2026-02-05", -11, "abonnements", "Netflix", true),
        tx("2026-03-05", -12.5, "abonnements", "Netflix", true),
      ],
      "subscription_creep"
    );
    expect(a[0]!.message).toContain("Netflix");
    expect(a[0]!.message.length).toBeGreaterThan(20);
  });
});
