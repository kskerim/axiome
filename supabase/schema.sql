-- Schema et securite de la base Axiome.
--
-- Ce fichier est la reference versionnee de ce qui protege les donnees. Il
-- existe parce que la cle anonyme est publiee dans le bundle navigateur :
-- les policies ci-dessous sont donc la seule chose qui empeche un compte de
-- lire les transactions d'un autre. Une regle de securite qui ne vit que
-- dans le tableau de bord ne peut etre ni relue, ni comparee, ni restauree.
--
-- Le script est idempotent, il peut etre rejoue sur une base existante.
-- Il reflete l'etat verifie de la base, il ne le modifie pas.
--
-- Tout est dans une transaction : recreer une policy passe par un drop, et
-- sans transaction la table resterait sans protection entre les deux ordres.

begin;

-- ---------------------------------------------------------------------------
-- table des transactions
-- ---------------------------------------------------------------------------

create table if not exists public.transactions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  date       date not null,
  marchand   text not null,
  montant    numeric not null,
  categorie  text not null,
  recurrente boolean default false,
  created_at timestamptz default now()
);

-- user_id est not null et referencie auth.users : une ligne orpheline est
-- impossible, et la suppression d'un compte emporte ses transactions.

create index if not exists idx_transactions_user_id
  on public.transactions using btree (user_id);

-- ---------------------------------------------------------------------------
-- row level security
-- ---------------------------------------------------------------------------

-- sans cette ligne les policies ci-dessous ne s'appliquent pas du tout.
alter table public.transactions enable row level security;

drop policy if exists "select own" on public.transactions;
create policy "select own" on public.transactions
  for select using (auth.uid() = user_id);

drop policy if exists "insert own" on public.transactions;
create policy "insert own" on public.transactions
  for insert with check (auth.uid() = user_id);

-- postgres reutilise l'expression using comme with check quand cette derniere
-- est absente sur un update. L'usurpation est donc bloquee dans les deux sens :
-- on ne peut modifier que ses lignes, et pas les reattribuer a un autre compte.
drop policy if exists "update own" on public.transactions;
create policy "update own" on public.transactions
  for update using (auth.uid() = user_id);

drop policy if exists "delete own" on public.transactions;
create policy "delete own" on public.transactions
  for delete using (auth.uid() = user_id);

-- pour le role anon, auth.uid() vaut null. null = user_id ne vaut jamais vrai,
-- donc un visiteur non authentifie ne voit et ne modifie aucune ligne.

-- ---------------------------------------------------------------------------
-- droits
-- ---------------------------------------------------------------------------

-- truncate n'est pas filtre par la row level security : aucune policy ne
-- s'applique a cette operation. trigger et references ne servent pas non plus
-- a l'application, qui ne fait que select, insert et delete. On les retire
-- pour ne laisser que ce qui passe reellement par les policies.
revoke truncate, trigger, references on table public.transactions from anon;
revoke truncate, trigger, references on table public.transactions from authenticated;

grant select, insert, update, delete on table public.transactions to anon;
grant select, insert, update, delete on table public.transactions to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- verification
-- ---------------------------------------------------------------------------

-- L'isolation reelle est verifiee par tests/rls/isolation.test.ts, qui attaque
-- la base avec la cle anonyme depuis deux comptes distincts, comme le ferait
-- un navigateur. Lire ce fichier ne suffit pas a prouver que la regle tient :
-- lancer npm run test:rls le prouve.
