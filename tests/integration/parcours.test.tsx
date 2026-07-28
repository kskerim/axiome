import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "@/App";

/**
 * Rendu reel des composants dans jsdom, sans navigateur.
 * Objectif : verifier que les libelles et les champs utilises par les tests
 * end-to-end existent vraiment dans le DOM produit par React.
 */

beforeEach(() => {
  window.localStorage.clear();
});

describe("Parcours simule dans le DOM", () => {
  it("affiche l'accueil avec les libelles attendus", async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Connexion" })).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Inscription" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("votre@email.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Se connecter" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Essayer en mode simulation" })
    ).toBeInTheDocument();
  });

  it("la bascule inscription affiche prenom et nom", async () => {
    const u = userEvent.setup();
    render(<App />);
    await waitFor(() => screen.getByRole("button", { name: "Inscription" }));
    await u.click(screen.getByRole("button", { name: "Inscription" }));
    expect(screen.getByPlaceholderText("Jean")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Dupont")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Creer mon compte" })).toBeInTheDocument();
  });

  it("le mode simulation ouvre l'application avec ses trois liens", async () => {
    const u = userEvent.setup();
    render(<App />);
    await waitFor(() => screen.getByRole("button", { name: "Essayer en mode simulation" }));
    await u.click(screen.getByRole("button", { name: "Essayer en mode simulation" }));

    await waitFor(() => {
      expect(screen.getAllByRole("link", { name: /Tableau de bord/ }).length).toBeGreaterThan(0);
    });
    expect(screen.getAllByRole("link", { name: /Transactions/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: /Analyses IA/ }).length).toBeGreaterThan(0);
  });

  it("le mode simulation demarre volontairement sans aucune donnee", async () => {
    const u = userEvent.setup();
    render(<App />);
    await waitFor(() => screen.getByRole("button", { name: "Essayer en mode simulation" }));
    await u.click(screen.getByRole("button", { name: "Essayer en mode simulation" }));

    await waitFor(() => screen.getAllByRole("link", { name: /Tableau de bord/ }));
    const brut = window.localStorage.getItem("axiome-store");
    const etat = brut ? JSON.parse(brut) : { state: { transactions: [] } };
    expect(etat.state.transactions).toHaveLength(0);
  });

  it("la modale d'ajout expose les champs utilises par les tests end-to-end", async () => {
    const u = userEvent.setup();
    render(<App />);
    await waitFor(() => screen.getByRole("button", { name: "Essayer en mode simulation" }));
    await u.click(screen.getByRole("button", { name: "Essayer en mode simulation" }));
    await waitFor(() => screen.getAllByRole("link", { name: /Tableau de bord/ }));

    const boutons = screen.getAllByRole("button", { name: /Nouvelle transaction|Ajouter/ });
    await u.click(boutons[0]!);

    const dialogue = await screen.findByRole("dialog");
    expect(within(dialogue).getByPlaceholderText("0.00")).toBeInTheDocument();
    expect(
      within(dialogue).getByPlaceholderText("ex: carrefour, amazon, uber...")
    ).toBeInTheDocument();
    expect(
      within(dialogue).getByRole("button", { name: "Ajouter cette depense" })
    ).toBeInTheDocument();
    expect(within(dialogue).getByRole("button", { name: "Alimentation" })).toBeInTheDocument();
  });

  it("une depense saisie est enregistree en negatif dans le store", async () => {
    const u = userEvent.setup();
    render(<App />);
    await waitFor(() => screen.getByRole("button", { name: "Essayer en mode simulation" }));
    await u.click(screen.getByRole("button", { name: "Essayer en mode simulation" }));
    await waitFor(() => screen.getAllByRole("link", { name: /Tableau de bord/ }));

    await u.click(screen.getAllByRole("button", { name: /Nouvelle transaction|Ajouter/ })[0]!);
    const dialogue = await screen.findByRole("dialog");

    await u.type(within(dialogue).getByPlaceholderText("0.00"), "12.50");
    await u.type(
      within(dialogue).getByPlaceholderText("ex: carrefour, amazon, uber..."),
      "Boulangerie Test"
    );
    // la categorie est obligatoire, elle se choisit dans une grille de boutons
    await u.click(within(dialogue).getByRole("button", { name: "Alimentation" }));
    await u.click(within(dialogue).getByRole("button", { name: "Ajouter cette depense" }));

    await waitFor(() => {
      const brut = window.localStorage.getItem("axiome-store");
      expect(brut).toBeTruthy();
      const etat = JSON.parse(brut as string);
      const t = etat.state.transactions.find((x: any) => x.marchand === "Boulangerie Test");
      expect(t).toBeDefined();
      expect(t.montant).toBe(-12.5);
    });
  });

  it("la session de simulation est effacee au depart de la page", async () => {
    const u = userEvent.setup();
    render(<App />);
    await waitFor(() => screen.getByRole("button", { name: "Essayer en mode simulation" }));
    await u.click(screen.getByRole("button", { name: "Essayer en mode simulation" }));
    await waitFor(() => screen.getAllByRole("link", { name: /Tableau de bord/ }));

    await u.click(screen.getAllByRole("button", { name: /Nouvelle transaction|Ajouter/ })[0]!);
    const dialogue = await screen.findByRole("dialog");
    await u.type(within(dialogue).getByPlaceholderText("0.00"), "9");
    await u.type(
      within(dialogue).getByPlaceholderText("ex: carrefour, amazon, uber..."),
      "Ephemere"
    );
    await u.click(within(dialogue).getByRole("button", { name: "Divers" }));
    await u.click(within(dialogue).getByRole("button", { name: "Ajouter cette depense" }));

    await waitFor(() => {
      expect(window.localStorage.getItem("axiome-store")).toContain("Ephemere");
    });

    // l'ecouteur beforeunload nettoie la session de demonstration
    window.dispatchEvent(new Event("beforeunload"));
    expect(window.localStorage.getItem("axiome-store")).toBeNull();
  });

  /**
   * beforeunload ne couvre pas tous les departs : il ne se declenche pas
   * quand le systeme supprime un onglet en arriere-plan, cas courant sur
   * mobile. Les deux cas suivants figent les signaux ajoutes pour cela.
   */

  // prepare une session de simulation contenant une depense
  async function simulationAvecDepense(u: ReturnType<typeof userEvent.setup>) {
    render(<App />);
    await waitFor(() => screen.getByRole("button", { name: "Essayer en mode simulation" }));
    await u.click(screen.getByRole("button", { name: "Essayer en mode simulation" }));
    await waitFor(() => screen.getAllByRole("link", { name: /Tableau de bord/ }));

    await u.click(screen.getAllByRole("button", { name: /Nouvelle transaction|Ajouter/ })[0]!);
    const dialogue = await screen.findByRole("dialog");
    await u.type(within(dialogue).getByPlaceholderText("0.00"), "9");
    await u.type(
      within(dialogue).getByPlaceholderText("ex: carrefour, amazon, uber..."),
      "Ephemere"
    );
    await u.click(within(dialogue).getByRole("button", { name: "Divers" }));
    await u.click(within(dialogue).getByRole("button", { name: "Ajouter cette depense" }));

    await waitFor(() => {
      expect(window.localStorage.getItem("axiome-store")).toContain("Ephemere");
    });
  }

  it("CT-I-08 la session est effacee quand la page part en cache arriere", async () => {
    const u = userEvent.setup();
    await simulationAvecDepense(u);

    window.dispatchEvent(new Event("pagehide"));
    expect(window.localStorage.getItem("axiome-store")).toBeNull();
  });

  it("CT-I-09 la session est effacee quand l'onglet passe en arriere-plan", async () => {
    const u = userEvent.setup();
    await simulationAvecDepense(u);

    Object.defineProperty(document, "visibilityState", {
      value: "hidden",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(window.localStorage.getItem("axiome-store")).toBeNull();

    // remet l'etat par defaut pour ne pas contaminer les tests suivants
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
  });
});
