# Axiome

[![CI](https://github.com/kskerim/axiome/actions/workflows/ci.yml/badge.svg)](https://github.com/kskerim/axiome/actions/workflows/ci.yml)

Application web de gestion de finances personnelles. Suivi des revenus et des
dépenses, budgets par catégorie, projection de fin de mois, et détection
automatique d'anomalies dans les habitudes de dépense.

Conçue et développée de bout en bout, du cadrage à la mise en ligne.
Elle tourne en production sur Vercel.

---

## Sommaire

- [Ce que fait l'application](#ce-que-fait-lapplication)
- [Stack technique](#stack-technique)
- [Architecture](#architecture)
- [Le moteur d'analyse](#le-moteur-danalyse)
- [Sécurité des données](#sécurité-des-données)
- [Stratégie de test](#stratégie-de-test)
- [Lancer le projet](#lancer-le-projet)

---

## Ce que fait l'application

Trois écrans.

**Tableau de bord.** Solde, revenus et dépenses du mois avec leur variation par
rapport au mois précédent. Graphique d'évolution du solde. Reste à vivre, qui
sépare les charges fixes des dépenses variables. Jauges de consommation des
budgets par catégorie.

**Transactions.** Liste complète, filtrable par catégorie et triable par
colonne. Ajout par une modale avec bascule dépense ou revenu, choix de la
catégorie et indicateur de récurrence.

**Analyses.** Alertes produites par le moteur d'analyse, triées par sévérité.

Un mode simulation permet d'essayer l'application sans créer de compte.

---

## Stack technique

| Domaine | Choix |
|---|---|
| Interface | React 19, TypeScript 5.9, Tailwind CSS 4 |
| Build | Vite 7, découpage manuel du bundle en chunks |
| État | Zustand 5 avec persistance locale |
| Navigation | React Router 7, chargement différé des pages |
| Formulaires | React Hook Form et Zod |
| Visualisation | Recharts, TanStack Table |
| Composants | Radix UI, Lucide, Sonner |
| Back-end | Supabase, PostgreSQL, authentification et Row Level Security |
| Tests | Vitest, Playwright, Cypress |
| Déploiement | Vercel, déploiement continu |

---

## Architecture

```
src/
  engine/analyse.ts       moteur d'analyse par règles
  lib/calculs.ts          calculs financiers, fonctions pures
  lib/transactions-db.ts  accès Supabase
  lib/supabase.ts         client unique
  store/index.ts          store Zustand, synchronisation base et local
  contexts/AuthContext    session, inscription, connexion, mode simulation
  pages/                  trois écrans
  components/             mise en page et composants d'interface
tests/
  unit/                   tests unitaires de la couche logique
  integration/            rendu réel des composants dans jsdom
  e2e/                    tests end-to-end Playwright
  rls/                    tests de sécurité des policies
cypress/e2e/              parcours critique en doublon
docs/CAHIER_DE_RECETTE.md stratégie de test, cas et anomalies
```

La logique métier est isolée dans `engine` et `lib`, sans dépendance à React ni
à la base. C'est ce qui la rend testable sans navigateur.

---

## Le moteur d'analyse

Un moteur à base de règles, pas un modèle statistique appris. Quatre
détecteurs, chacun avec un seuil explicite et documenté.

| Détecteur | Ce qu'il cherche | Seuil |
|---|---|---|
| Dérive d'abonnement | Un prélèvement récurrent qui augmente mois après mois | hausse supérieure à 5 % |
| Dépassement de moyenne | Une catégorie qui explose son historique | supérieur à 30 % |
| Anomalie de montant | Une dépense inhabituelle chez un marchand connu | supérieur à 2,5 écarts-types |
| Tendance à la hausse | Une catégorie en hausse continue | 4 mois consécutifs |

Chaque seuil est couvert par trois tests, juste en dessous, exactement dessus,
juste au-dessus.

---

## Sécurité des données

L'application interroge Supabase directement depuis le navigateur, sans serveur
intermédiaire. L'isolation repose donc entièrement sur la Row Level Security de
PostgreSQL : quatre policies sur la table `transactions`, une par opération,
toutes de la forme `auth.uid() = user_id`.

Cette isolation est vérifiée par une suite de tests dédiée qui se place du point
de vue d'un attaquant : un second compte tente de lire, modifier, supprimer et
usurper les données du premier. Voir `tests/rls/isolation.test.ts`.

Le schéma et les règles sont versionnés dans [`supabase/schema.sql`](supabase/schema.sql),
et non seulement dans le tableau de bord. Une règle de sécurité qui ne vit
nulle part dans le dépôt ne peut être ni relue, ni comparée d'une version à
l'autre, ni restaurée. Le script est rejouable et enveloppé dans une
transaction, pour que recréer une policy ne laisse jamais la table découverte
entre le `drop` et le `create`.

Deux précisions sur ce que fait ce script. La policy `update own` ne déclare
pas de `with check` : PostgreSQL réutilise alors l'expression `using`, donc un
compte ne peut ni modifier les lignes d'un autre, ni réattribuer les siennes.
Et les droits `truncate`, `trigger` et `references` ont été retirés à `anon` et
`authenticated` : `truncate` en particulier n'est pas filtré par la Row Level
Security, aucune policy ne s'y applique. L'application n'utilise que `select`,
`insert` et `delete`.

Les clés vivent dans `.env.local`, jamais versionné. Il faut cependant être
précis sur ce que cela protège : Vite remplace les variables `VITE_*` par leur
valeur au moment du build, donc la clé anonyme et l'URL du projet se retrouvent
dans le JavaScript servi au navigateur. C'est le fonctionnement prévu par
Supabase, cette clé est publiable et ne donne aucun droit par elle-même. La
conséquence mérite d'être énoncée clairement : **la Row Level Security est la
seule chose qui protège les données**, d'où la suite de tests ci-dessus. Ce qui
ne doit jamais sortir, c'est la clé `service_role`, qui contourne toutes les
policies. Elle n'est utilisée nulle part dans ce dépôt, y compris par les tests
de sécurité, qui attaquent la base avec la clé anonyme comme le ferait un
navigateur.

Pour exécuter ces tests en intégration continue, six secrets sont à créer dans
les réglages du dépôt, sous *Settings > Secrets and variables > Actions* :

| Secret | Contenu |
|---|---|
| `VITE_SUPABASE_URL` | URL du projet Supabase |
| `VITE_SUPABASE_ANON_KEY` | Clé anonyme, la même que dans `.env.local` |
| `RLS_USER_A_EMAIL` | Email du premier compte de test |
| `RLS_USER_A_PASSWORD` | Mot de passe du premier compte de test |
| `RLS_USER_B_EMAIL` | Email du second compte de test |
| `RLS_USER_B_PASSWORD` | Mot de passe du second compte de test |

Les deux comptes doivent être créés une seule fois dans l'application, et servir
uniquement à cela. Tant que ces secrets sont absents, le travail d'intégration
continue s'exécute mais la suite s'ignore : un avertissement le signale dans le
résumé d'exécution, pour qu'un travail vert ne soit pas confondu avec une
isolation vérifiée.

---

## Stratégie de test

| Niveau | Périmètre | Outil | Volume |
|---|---|---|---|
| Unitaire | Moteur d'analyse et calculs financiers | Vitest | 51 cas |
| Intégration | Rendu réel des composants, sans navigateur | Vitest, jsdom, Testing Library | 9 cas |
| End-to-end | Parcours utilisateur, bureau et mobile | Playwright | 16 cas sur 2 profils |
| End-to-end | Parcours critique en doublon | Cypress | 3 cas |
| Sécurité | Policies Row Level Security | Vitest et client Supabase | 6 cas |

Couverture de la couche logique : 100 % des lignes, 100 % des fonctions,
90 % des branches. Des seuils bloquants sont configurés dans
`vitest.config.ts` : la suite échoue si la couverture repasse sous ces valeurs.

La méthode, les cas détaillés et les anomalies ouvertes sont documentés dans
[docs/CAHIER_DE_RECETTE.md](docs/CAHIER_DE_RECETTE.md).

L'intégration continue exécute, à chaque envoi et à chaque demande de fusion :
la vérification des types de l'application et des tests, le build de production,
les tests unitaires avec leurs seuils de couverture, et les tests d'intégration.
Les tests end-to-end Playwright tournent dans un second travail, avec les
navigateurs installés, et le parcours critique Cypress dans un troisième. Un
quatrième vérifie l'isolation RLS ; il ne s'exécute pas sur les demandes de
fusion, car GitHub ne transmet pas les secrets du dépôt à une demande venant
d'un fork et la suite s'y ignorerait sans le dire.

---

## Lancer le projet

```bash
npm install
cp .env.local.example .env.local   # renseigner les clés Supabase
npm run dev                        # http://localhost:5173
```

Sans clés Supabase, l'application démarre en mode simulation.

### Commandes

```bash
npm run build             # build de production
npm run typecheck         # vérification des types
npm run test              # tests unitaires
npm run test:coverage     # tests unitaires avec couverture
npm run test:integration  # tests d'intégration, rendu réel sans navigateur
npm run test:e2e          # tests end-to-end Playwright
npm run test:cypress      # parcours critique Cypress
npm run test:rls          # tests de sécurité, identifiants requis
```
