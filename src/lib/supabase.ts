import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// ces valeurs viennent du fichier .env.local a la racine du projet
// VITE_SUPABASE_URL=https://xxxxx.supabase.co
// VITE_SUPABASE_ANON_KEY=eyJ...
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Refus de demarrer sur une URL non chiffree. La cle anonyme et le jeton de
// session transitent a chaque requete : en clair, n'importe qui sur le meme
// reseau les lit. Supabase sert en https, donc une valeur en http ne peut
// venir que d'une erreur de configuration, et il vaut mieux qu'elle se voie
// tout de suite plutot qu'en production.
if (supabaseUrl && !supabaseUrl.startsWith("https://")) {
  throw new Error(
    "VITE_SUPABASE_URL doit commencer par https://. Connexion non chiffree refusee."
  );
}

// client supabase unique pour toute l'application
// si les variables ne sont pas definies, le client reste null (mode simulation uniquement)
export const supabase: SupabaseClient = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        // Le jeton d'acces expire au bout d'une heure cote Supabase. Sans
        // rafraichissement automatique, la session meurt en pleine utilisation.
        autoRefreshToken: true,
        // La session survit a la fermeture de l'onglet. Elle reste bornee par
        // l'expiration du jeton de rafraichissement, reglee cote Supabase.
        persistSession: true,
        // Recupere la session depuis l'URL apres un lien de confirmation ou de
        // reinitialisation, puis nettoie la barre d'adresse. Sans cela, un
        // jeton reste visible dans l'historique et dans les referrers.
        detectSessionInUrl: true,
      },
    })
  : (null as unknown as SupabaseClient);
