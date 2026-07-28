import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Tests de securite des policies Row Level Security.
 *
 * La table transactions porte quatre policies, une par operation, toutes de la
 * forme auth.uid() = user_id. L'application repose entierement sur elles :
 * le front interroge Supabase directement, sans serveur intermediaire. Si une
 * policy tombe, n'importe quel utilisateur lit les donnees bancaires de tous
 * les autres.
 *
 * Ces tests verifient l'isolation depuis le point de vue d'un attaquant, avec
 * la cle publique anonyme, exactement comme le ferait un navigateur.
 *
 * Prerequis, a faire une seule fois et manuellement :
 *   1. creer deux comptes de test dans l'application ;
 *   2. renseigner .env.test a la racine du projet :
 *        VITE_SUPABASE_URL=...
 *        VITE_SUPABASE_ANON_KEY=...
 *        RLS_USER_A_EMAIL=...
 *        RLS_USER_A_PASSWORD=...
 *        RLS_USER_B_EMAIL=...
 *        RLS_USER_B_PASSWORD=...
 *   3. lancer : npm run test:rls
 *
 * Sans ces variables la suite est ignoree plutot que mise en echec, pour ne
 * pas bloquer l'integration continue.
 */

const url = process.env.VITE_SUPABASE_URL;
const cle = process.env.VITE_SUPABASE_ANON_KEY;
const emailA = process.env.RLS_USER_A_EMAIL;
const mdpA = process.env.RLS_USER_A_PASSWORD;
const emailB = process.env.RLS_USER_B_EMAIL;
const mdpB = process.env.RLS_USER_B_PASSWORD;

const configuration = Boolean(url && cle && emailA && mdpA && emailB && mdpB);

const suite = configuration ? describe : describe.skip;

suite("Isolation des donnees par la Row Level Security", () => {
  let clientA: SupabaseClient;
  let clientB: SupabaseClient;
  let anonyme: SupabaseClient;
  let idA = "";
  let transactionId = "";

  beforeAll(async () => {
    clientA = createClient(url!, cle!);
    clientB = createClient(url!, cle!);
    anonyme = createClient(url!, cle!);

    const a = await clientA.auth.signInWithPassword({ email: emailA!, password: mdpA! });
    expect(a.error, "connexion du compte A").toBeNull();
    idA = a.data.user!.id;

    const b = await clientB.auth.signInWithPassword({ email: emailB!, password: mdpB! });
    expect(b.error, "connexion du compte B").toBeNull();

    // le compte A cree une transaction qui lui appartient
    transactionId = crypto.randomUUID();
    const { error } = await clientA.from("transactions").insert({
      id: transactionId,
      user_id: idA,
      date: "2026-01-15",
      marchand: "RLS-TEST-SECRET",
      montant: -42.42,
      categorie: "divers",
      recurrente: false,
    });
    expect(error, "insertion par le proprietaire").toBeNull();
  });

  afterAll(async () => {
    if (transactionId) {
      await clientA.from("transactions").delete().eq("id", transactionId);
    }
    await clientA.auth.signOut();
    await clientB.auth.signOut();
  });

  it("SEC-01 le proprietaire lit sa propre transaction", async () => {
    const { data, error } = await clientA
      .from("transactions")
      .select("*")
      .eq("id", transactionId);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data![0]!.marchand).toBe("RLS-TEST-SECRET");
  });

  it("SEC-02 un autre utilisateur ne lit pas la transaction, policy SELECT", async () => {
    const { data, error } = await clientB
      .from("transactions")
      .select("*")
      .eq("id", transactionId);
    expect(error).toBeNull();
    expect(data, "B ne doit rien voir des donnees de A").toHaveLength(0);
  });

  it("SEC-03 un utilisateur non authentifie ne lit rien, policy SELECT", async () => {
    const { data } = await anonyme.from("transactions").select("*");
    expect(data ?? []).toHaveLength(0);
  });

  it("SEC-04 un autre utilisateur ne modifie pas la transaction, policy UPDATE", async () => {
    await clientB
      .from("transactions")
      .update({ montant: -1 })
      .eq("id", transactionId);

    // seule la lecture par le proprietaire fait foi
    const { data } = await clientA.from("transactions").select("montant").eq("id", transactionId);
    expect(data![0]!.montant, "le montant ne doit pas avoir bouge").toBe(-42.42);
  });

  it("SEC-05 un autre utilisateur ne supprime pas la transaction, policy DELETE", async () => {
    await clientB.from("transactions").delete().eq("id", transactionId);

    const { data } = await clientA.from("transactions").select("id").eq("id", transactionId);
    expect(data, "la transaction doit toujours exister").toHaveLength(1);
  });

  it("SEC-06 un utilisateur ne peut pas inserer une ligne au nom d'un autre, policy INSERT", async () => {
    const usurpation = crypto.randomUUID();
    const { error } = await clientB.from("transactions").insert({
      id: usurpation,
      user_id: idA, // B tente d'ecrire dans les donnees de A
      date: "2026-01-16",
      marchand: "RLS-TEST-USURPATION",
      montant: -1,
      categorie: "divers",
      recurrente: false,
    });
    expect(error, "l'insertion usurpee doit etre refusee").not.toBeNull();

    // filet de securite : si la policy a laisse passer, on nettoie
    await clientA.from("transactions").delete().eq("id", usurpation);
  });
});

if (!configuration) {
  describe("Isolation des donnees par la Row Level Security", () => {
    it("suite ignoree, identifiants de test absents", () => {
      expect(configuration).toBe(false);
    });
  });
}
