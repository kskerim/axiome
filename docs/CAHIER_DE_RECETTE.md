# Cahier de recette - Axiome

Version 1.0 du 27 juillet 2026.

Ce document décrit la stratégie de test du projet, les cas de test exécutés et
les anomalies. Il sert de référence pour vérifier qu'une évolution n'a
rien cassé avant une mise en ligne.

---

## 1. Périmètre et stratégie

L'application repose sur quatre couches, testées différemment.

| Couche | Contenu | Type de test | Outil |
|---|---|---|---|
| Logique | Moteur d'analyse, calculs financiers | Tests unitaires | Vitest |
| Composants | Rendu réel de l'application, sans navigateur | Tests d'intégration | Vitest, jsdom, Testing Library |
| Interface | Parcours utilisateur dans un vrai navigateur | Tests end-to-end | Playwright, Cypress |
| Données | Policies Row Level Security de Supabase | Tests de sécurité | Vitest, client Supabase |

La couche intermédiaire existe pour une raison pratique : elle s'exécute en
quelques secondes, sans navigateur à installer, donc elle tourne dans toutes
les intégrations continues. Elle a d'ailleurs révélé une erreur dans les
premiers scénarios end-to-end, qui oubliaient de sélectionner une catégorie et
n'auraient donc jamais rien enregistré.

**Méthode retenue pour les tests unitaires : l'analyse aux limites.** Chaque
détecteur du moteur repose sur un seuil chiffré. Pour chaque seuil, trois cas
sont écrits : juste en dessous, exactement dessus, juste au-dessus. S'y ajoute
le nombre minimum de données requis pour que le détecteur se déclenche.

| Détecteur | Seuil | Minimum de données |
|---|---|---|
| Dérive d'abonnement | hausse supérieure à 5 % | 3 prélèvements récurrents |
| Dépassement de moyenne | supérieur à 30 % | 2 mois |
| Anomalie de montant | supérieur à 2,5 écarts-types | 5 dépenses chez le marchand |
| Tendance à la hausse | 4 mois de hausse stricte | 4 mois |

**Hors périmètre pour cette version :** les composants graphiques, la
performance et l'accessibilité. Le graphique Recharts et les composants de mise
en page ne sont pas couverts.

---

## 2. Environnement d'exécution

| Élément | Valeur |
|---|---|
| Système | Windows 11, Node 22 |
| Navigateurs | Chromium de bureau et profil mobile Pixel 7 |
| Application testée | build de production servi par `vite preview` sur le port 4173 |
| Base de données | projet Supabase `axiome`, région ouest Europe |
| Jeu de données | injecté par test, aucune dépendance entre cas |

Les tests end-to-end s'exécutent sur le build de production et non sur le
serveur de développement, parce que c'est le code livré qui doit être validé.
Aucune clé Supabase n'est nécessaire : l'application bascule en mode simulation
quand les variables d'environnement sont absentes.

---

## 3. Cas de test unitaires

### 3.1 Moteur d'analyse, `src/engine/analyse.ts`

| ID | Cas | Résultat attendu |
|---|---|---|
| CT-U-01 | Hausse d'abonnement de 4 % sur 3 prélèvements | Aucune alerte |
| CT-U-02 | Hausse d'abonnement d'exactement 5 % | Aucune alerte, le seuil est strict |
| CT-U-03 | Hausse d'abonnement de 6 % | Une alerte, sévérité attention |
| CT-U-04 | Hausse d'abonnement de 25 % | Une alerte, sévérité critique |
| CT-U-05 | Deux prélèvements seulement | Aucune alerte |
| CT-U-06 | Hausse forte sur transactions non récurrentes | Aucune alerte |
| CT-U-07 | Prélèvements saisis dans le désordre | Variation calculée sur l'ordre chronologique |
| CT-U-08 | Dépassement de moyenne de 13 % | Aucune alerte |
| CT-U-09 | Dépassement de moyenne de 33 % | Une alerte, sévérité attention |
| CT-U-10 | Dépassement de moyenne de 67 % | Une alerte, sévérité critique |
| CT-U-11 | Un seul mois de données | Aucune alerte |
| CT-U-12 | Revenus en forte hausse | Aucune alerte, seules les dépenses comptent |
| CT-U-13 | Dépense à 3 écarts-types | Une alerte, sévérité info |
| CT-U-14 | Dépense à 2,2 écarts-types | Aucune alerte |
| CT-U-15 | Quatre dépenses chez le marchand | Aucune alerte, minimum non atteint |
| CT-U-16 | Valeur aberrante ancienne, suivie de neuf dépenses normales | Aucune alerte, seules les trois dernières sont examinées |
| CT-U-17 | Quatre mois de hausse continue, plus 60 % | Une alerte, sévérité attention |
| CT-U-18 | Quatre mois de hausse continue, plus 15 % | Une alerte, sévérité info |
| CT-U-19 | Hausse interrompue au troisième mois | Aucune alerte |
| CT-U-20 | Trois mois de hausse | Aucune alerte |
| CT-U-21 | Aucune transaction | Tableau d'alertes vide |
| CT-U-22 | Alertes de sévérités différentes | Tri critique, puis attention, puis info |
| CT-U-23 | Deux appels successifs sur le même jeu | Identifiants d'alerte identiques |
| CT-U-24 | Message d'alerte | Contient le nom du marchand |

### 3.2 Calculs financiers, `src/lib/calculs.ts`

L'horloge est figée au 15 juillet 2026 pour toute cette section. Trois de ces
fonctions lisent la date du jour : sans horloge figée, les tests passeraient en
juillet et échoueraient en août.

| ID | Cas | Résultat attendu |
|---|---|---|
| CT-U-25 | Solde, revenus et dépenses du mois en cours | Valeurs exactes, mois précédent exclu |
| CT-U-26 | Variations par rapport au mois précédent | Pourcentages exacts |
| CT-U-27 | Aucune transaction | Tous les indicateurs à zéro |
| CT-U-28 | Mois précédent vide | Variation à zéro, aucune division par zéro |
| CT-U-29 | Transaction d'un mois antérieur | Comptée dans le solde, pas dans les revenus du mois |
| CT-U-30 | Charges fixes et dépenses variables | Séparation correcte, reste à vivre exact |
| CT-U-31 | Détail des charges fixes | Une ligne par catégorie fixe consommée |
| CT-U-32 | Aucun revenu | Budget disponible nul, 100 % consommé |
| CT-U-33 | Dépenses supérieures au budget | Pourcentage plafonné à 100, reste à vivre négatif |
| CT-U-34 | Transactions du mois précédent | Ignorées |
| CT-U-35 | Budget dépassé | Restant négatif, indicateur de dépassement actif |
| CT-U-36 | Plusieurs catégories | Tri du plus consommé au moins consommé |
| CT-U-37 | Catégorie budgétée sans dépense | Conservée, 0 % consommé |
| CT-U-38 | Catégorie sans budget ni dépense | Exclue du résultat |
| CT-U-39 | Budget nul avec dépense réelle | 100 % consommé, dépassement actif |
| CT-U-40 | Revenus dans une catégorie budgétée | Ignorés du calcul de dépense |
| CT-U-41 à CT-U-44 | Formatage des montants | Euros sans décimale, négatifs, arrondi, zéro |
| CT-U-45 à CT-U-47 | Formatage des variations | Signe explicite, une décimale |
| CT-U-48 | Évolution mensuelle | Douze points retournés |
| CT-U-49 | Cumul du solde | Report correct de mois en mois |
| CT-U-50 | Fin de la fenêtre affichée | Dernier point sur le mois en cours |
| CT-U-51 | Glissement de la fenêtre | Suit la date du jour quand l'horloge avance |
| CT-U-52 | Transaction du mois en cours | Visible sur le dernier point |
| CT-U-53 | Transaction hors fenêtre | Non comptée dans le graphique |

---

## 4. Cas de test end-to-end

### 4.1 Playwright, `tests/e2e/`

| ID | Cas | Résultat attendu |
|---|---|---|
| CT-E2E-01 | Affichage de la page d'accueil | Formulaire de connexion visible |
| CT-E2E-02 | Bascule vers l'inscription | Champs prénom et nom affichés |
| CT-E2E-03 | Retour vers la connexion | Champs d'inscription masqués |
| CT-E2E-04 | Entrée en mode simulation | Application accessible sans compte |
| CT-E2E-05 | Email invalide | Aucune navigation, l'utilisateur reste sur l'accueil |
| CT-E2E-06 | Tableau de bord après simulation | Bouton d'ajout visible |
| CT-E2E-07 | Ouverture et fermeture de la modale | Modale visible puis masquée par Échap |
| CT-E2E-08 | Ajout d'une dépense | Transaction visible dans la liste |
| CT-E2E-09 | Signe du montant | Une dépense est stockée en négatif |
| CT-E2E-10 | Rechargement de la page | La session de simulation est effacée, comportement volontaire |
| CT-E2E-11 | Filtre par catégorie | Seule la catégorie choisie reste visible |
| CT-E2E-12 | Navigation entre les trois pages | URL correcte à chaque étape |
| CT-E2E-13 | Page Analyses sans donnée | Message d'état vide affiché |
| CT-E2E-14 | Dérive d'abonnement saisie | Alerte affichée avec le nom du marchand et les montants calculés |
| CT-E2E-15 | Transactions saisies | Les trois échéances visibles dans la liste |
| CT-E2E-16 | Soumission sans catégorie | Aucune transaction créée, modale toujours ouverte |

Chaque cas s'exécute sur deux profils, navigateur de bureau et mobile.

Le jeu de données de CT-E2E-14 et CT-E2E-15 est saisi par le formulaire
d'ajout, et non écrit directement dans `localStorage`. L'entrée en mode
simulation supprime la clé `axiome-store` puis remet le store à zéro, donc
toute donnée posée avant le premier rendu serait effacée.

### 4.3 Intégration, `tests/integration/`

Rendu réel des composants React dans jsdom, sans navigateur.

| ID | Cas | Résultat attendu |
|---|---|---|
| CT-I-01 | Libellés de la page d'accueil | Présents dans le DOM produit |
| CT-I-02 | Bascule vers l'inscription | Champs prénom et nom rendus |
| CT-I-03 | Entrée en mode simulation | Trois liens de navigation rendus |
| CT-I-04 | État initial du mode simulation | Aucune transaction |
| CT-I-05 | Champs de la modale d'ajout | Montant, marchand, catégories et bouton présents |
| CT-I-06 | Saisie complète d'une dépense | Enregistrée en négatif dans le store |
| CT-I-07 | Départ de la page, `beforeunload` | Session de simulation effacée |
| CT-I-08 | Mise en cache arrière, `pagehide` | Session de simulation effacée |
| CT-I-09 | Passage de l'onglet en arrière-plan | Session de simulation effacée |

`beforeunload` ne se déclenche pas quand le système supprime un onglet en
arrière-plan, cas courant sur mobile, ni lors d'une fermeture brutale.
CT-I-08 et CT-I-09 figent les deux signaux complémentaires écoutés pour que
l'effacement de la session de démonstration ne repose pas sur un seul
événement peu fiable.

### 4.2 Cypress, `cypress/e2e/`

| ID | Cas | Résultat attendu |
|---|---|---|
| CT-CY-01 | Page d'accueil | Connexion, inscription et simulation proposées |
| CT-CY-02 | Mode simulation | Application ouverte |
| CT-CY-03 | Ajout d'une dépense | Visible dans la liste et stockée en négatif |

---

## 5. Cas de test de sécurité

Ces cas vérifient les quatre policies Row Level Security depuis le point de vue
d'un attaquant, avec la clé publique anonyme, exactement comme le ferait un
navigateur. Ils exigent deux comptes de test, voir `tests/rls/isolation.test.ts`.

| ID | Cas | Résultat attendu |
|---|---|---|
| SEC-01 | Le propriétaire lit sa transaction | Une ligne retournée |
| SEC-02 | Un autre utilisateur tente de lire | Zéro ligne |
| SEC-03 | Un utilisateur non authentifié tente de lire | Zéro ligne |
| SEC-04 | Un autre utilisateur tente de modifier | Montant inchangé |
| SEC-05 | Un autre utilisateur tente de supprimer | Ligne toujours présente |
| SEC-06 | Un utilisateur insère au nom d'un autre | Insertion refusée |

Ces six cas s'exécutent depuis le client et exigent deux comptes de test. Les
mêmes règles ont par ailleurs été vérifiées directement sur la base, en
simulant les rôles et les jetons dans des transactions annulées, ce qui ne
demande aucun compte. Résultats relevés sur le projet :

| Contrôle | Résultat |
|---|---|
| Lignes vues par le propriétaire | 2, la totalité des siennes |
| Lignes vues par un autre compte authentifié | 0 |
| Lignes vues sans authentification | 0 |
| `update` sans clause `where` par un tiers | 0 ligne modifiée |
| `delete` sans clause `where` par un tiers | 0 ligne supprimée |
| Insertion au nom d'un autre compte | refusée, `new row violates row-level security policy` |
| Réattribution de ses propres lignes à un autre compte | refusée, même erreur |

Le dernier contrôle mérite une note. La policy `update own` ne déclare pas de
`with check`. PostgreSQL réutilise alors l'expression `using` pour valider la
nouvelle ligne, ce que cette vérification confirme sur le comportement réel et
non sur la lecture de la documentation.

### 5.1 Contrôles de configuration

Ces six cas testent le comportement. Une partie de la sécurité ne se teste
pourtant pas depuis le client, elle se lit dans la configuration de la base.
Les points suivants ont été relevés directement sur le projet Supabase, et le
schéma correspondant est versionné dans `supabase/schema.sql`.

| Contrôle | Attendu | Constaté |
|---|---|---|
| RLS activée sur `transactions` | `rowsecurity = true` | conforme |
| Nombre de policies | 4, une par opération | conforme |
| Condition de chaque policy | `auth.uid() = user_id` | conforme |
| `user_id` non nul, clé étrangère vers `auth.users` | oui, `on delete cascade` | conforme |
| Vues dans `public` | aucune, une vue contourne la RLS | conforme |
| Fonctions `security definer` | aucune | conforme |
| Droits `truncate` de `anon` | retiré, non filtré par la RLS | corrigé |

Deux points restent ouverts et sont décrits en anomalies : la protection contre
les mots de passe compromis, et l'exposition du schéma GraphQL.

---

## 6. Anomalies

Une anomalie corrigée reste consignée avec son historique : la trace de ce qui
a été trouvé, et de la façon dont la correction a été vérifiée, vaut autant que
la correction elle-même.

| ID | Sévérité | Statut |
|---|---|---|
| ANO-001 | Majeure | Corrigée |
| ANO-002 | Mineure | Ouverte |
| ANO-003 | Majeure | Ouverte, bloquée par le plan tarifaire |
| ANO-004 | Mineure | Ouverte, acceptée |
| ANO-005 | Mineure | Ouverte |

### ANO-001 - Le graphique d'évolution affiche une fenêtre figée

| Champ | Valeur |
|---|---|
| Sévérité | Majeure |
| Composant | `src/lib/calculs.ts`, fonction `calculerEvolutionMensuelle` |
| Détectée par | CT-U-50 |
| Statut | **Corrigée** |

**Description.** La fenêtre de douze mois était construite à partir de la date
fixe `new Date(2025, 2 + i, 1)`, soit de mars 2025 à février 2026. Le
commentaire du code annonçait pourtant « les 12 derniers mois ».

**Impact.** Au 28 juillet 2026, le graphique se terminait cinq mois dans le
passé. Aucune transaction récente n'y apparaissait, et il se serait vidé
progressivement à mesure que le temps passe.

**Correction appliquée.** La fenêtre part désormais du mois en cours :
`new Date(maintenant.getFullYear(), maintenant.getMonth() - 11 + i, 1)`. Un
indice de mois négatif est normalisé par `Date`, qui recule d'une année, ce qui
couvre le passage d'une année à l'autre sans traitement particulier.

**Vérification.** CT-U-50 vérifiait auparavant le défaut, pour que la
correction se remarque le jour où elle serait faite. Il a été réécrit et
complété par trois cas : fin de fenêtre sur le mois en cours, glissement
effectif quand l'horloge avance jusqu'en décembre 2026, et présence d'une
transaction du mois en cours sur le dernier point. CT-U-53 vérifie la borne
inférieure avec une transaction du mois précédant immédiatement la fenêtre.

### ANO-002 - Jeu de données de démonstration jamais utilisé

| Champ | Valeur |
|---|---|
| Sévérité | Mineure, maintenance |
| Composant | `src/data/mock-data.ts` |
| Détectée par | Analyse statique, vérification sur le build de production |
| Statut | Ouverte |

**Description.** Le module `src/data/mock-data.ts` génère environ 400 lignes de
transactions de démonstration, mais il n'est importé nulle part. Vérification
faite sur le build : aucune chaîne propre à ce module n'y figure. C'est du code
mort embarqué dans le dépôt.

**Correction proposée.** Soit supprimer le module, soit l'utiliser, voir la
remarque ci-dessous.

**Remarque produit, hors anomalie.** Le mode simulation démarre volontairement
vide : `activerSimulation` efface le stockage local, et trois écouteurs
l'effacent à nouveau au départ de la page, voir CT-I-07 à CT-I-09. Le
comportement est donc conforme au code, ce n'est pas un défaut. En revanche,
c'est le parcours de découverte de l'application : un visiteur qui clique sur
« Essayer en mode simulation » voit des indicateurs à zéro et aucune alerte.
Charger `mock-data` à ce moment précis résoudrait les deux points d'un coup.

### ANO-003 - Protection contre les mots de passe compromis désactivée

| Champ | Valeur |
|---|---|
| Sévérité | Majeure |
| Composant | Configuration Supabase Auth, fournisseur e-mail |
| Détectée par | Analyseur de sécurité Supabase, `auth_leaked_password_protection` |
| Statut | Ouverte, bloquée par le plan tarifaire |

**Description.** Supabase Auth sait refuser les mots de passe présents dans les
fuites recensées par HaveIBeenPwned. L'option est désactivée sur le projet.

**Impact.** Un utilisateur peut protéger ses relevés bancaires avec un mot de
passe déjà publié dans une fuite. Comme la clé anonyme est publique et que la
sécurité repose entièrement sur l'authentification et les policies, le mot de
passe est la seule barrière devant les données d'un compte.

**Blocage.** Le réglage se trouve dans *Authentication > Attack Protection*,
puis dans les paramètres du fournisseur e-mail. Il porte la mention
« Disponible uniquement avec l'abonnement Pro et supérieur ». Le projet étant
sur le plan gratuit, l'option ne peut pas être activée sans changer
d'abonnement. Ce n'est donc pas un oubli de configuration.

**État de la politique de mot de passe, relevé sur le projet.** Trois réglages
voisins sont accessibles sur le plan gratuit et restent volontairement en
l'état, la décision étant assumée pour un projet d'école :

| Réglage | Valeur | Remarque |
|---|---|---|
| Longueur minimale | 6 caractères | Supabase recommande 8 dans son propre libellé |
| Exigences de composition | aucune | ni chiffre ni majuscule imposés |
| Confirmation d'adresse e-mail | désactivée | une inscription est possible avec une adresse non détenue |

**Correction proposée.** À court terme, porter la longueur minimale à 8 et
ajouter une exigence de composition, deux réglages gratuits et sans effet sur
les comptes existants. La confirmation d'adresse alourdirait une démonstration
en direct, elle relève d'un arbitrage. La protection contre les mots de passe
divulgués suppose, elle, un passage au plan Pro.

### ANO-004 - La table est visible dans le schéma GraphQL avant connexion

| Champ | Valeur |
|---|---|
| Sévérité | Mineure |
| Composant | Droits `select` de `anon` sur `public.transactions` |
| Détectée par | Analyseur de sécurité Supabase, `pg_graphql_anon_table_exposed` |
| Statut | Ouverte, acceptée |

**Description.** Le rôle `anon` disposant du droit `select`, la table apparaît
dans le schéma GraphQL exposé par le projet. Sa structure, noms de colonnes
compris, est donc découvrable sans être connecté.

**Impact.** Aucune fuite de données : la Row Level Security filtre les lignes,
et `auth.uid()` valant `null` pour un visiteur anonyme, aucune ligne n'est
retournée, ce que vérifie SEC-03. Seule la forme de la table est exposée.

**Décision.** Accepté en l'état. Retirer `select` à `anon` empêcherait le
client Supabase de fonctionner avant l'établissement de la session. Le point
est consigné pour qu'il soit su, non subi.

### ANO-005 - Le service de logos marchands n'existe plus

| Champ | Valeur |
|---|---|
| Sévérité | Mineure, produit |
| Composant | `src/lib/logos.ts`, fonction `getLogoUrl` |
| Détectée par | Vérification de résolution DNS |
| Statut | Ouverte |

**Description.** `getLogoUrl` construit des adresses vers
`logo.clearbit.com`. Le sous-domaine ne résout plus, alors que `clearbit.com`
et les autres domaines testés résolvent normalement : le service a été arrêté.

**Impact.** Aucun visuellement : `MerchantAvatar` intercepte l'erreur de
chargement et affiche les initiales du marchand. La table de correspondance
d'environ deux cents entrées ne sert donc plus à rien, et chaque rendu déclenche
des requêtes vouées à échouer.

**Correction proposée.** Deux options. Assumer les initiales et supprimer la
table, ou brancher un autre fournisseur. Dans ce second cas, noter qu'une
application de finances personnelles transmettrait alors à un tiers la liste
des enseignes fréquentées par ses utilisateurs, ce qui mérite une décision
explicite.

### Comportements figés par les tests, sans anomalie

| Comportement | Test | Pourquoi il est figé |
|---|---|---|
| La catégorie est obligatoire à la saisie | CT-E2E-16 | Un formulaire sans catégorie reste bloqué sans message en haut de la modale |
| La session de simulation est effacée au rechargement | CT-E2E-10, CT-I-07 à CT-I-09 | Choix volontaire, aucune trace laissée après une démonstration |
| La clé de mois interne s'écrit `2026-00` pour janvier | CT-U-08 à CT-U-12 | `getMonth()` est indexé à zéro, le tri reste correct mais la clé est trompeuse |

---

## 7. Exécution

```bash
npm run typecheck         # types de l'application et des tests
npm run test              # tests unitaires
npm run test:coverage     # tests unitaires avec couverture
npm run test:integration  # tests d'intégration, rendu réel sans navigateur
npm run test:e2e          # tests end-to-end Playwright
npm run test:cypress      # parcours critique Cypress
npm run test:rls          # tests de sécurité, identifiants requis
```

L'intégration continue exécute la vérification de types, le build, les tests
unitaires avec seuils de couverture et les tests d'intégration, à chaque envoi
sur la branche principale et sur chaque demande de fusion. Trois travaux
suivent : les tests end-to-end Playwright, le parcours critique Cypress, et
l'isolation RLS.

Ce dernier ne s'exécute pas sur les demandes de fusion. GitHub ne transmet pas
les secrets du dépôt à une demande venant d'un fork : la suite s'y ignorerait
et afficherait un résultat vert sans avoir rien vérifié. Tant que les six
secrets ne sont pas renseignés dans les réglages du dépôt, une étape émet un
avertissement visible dans le résumé d'exécution, pour la même raison.
