-- ===================== Bookmakers choisis a l'etape "Tes bookmakers" du parcours guide ==========
-- (src/GuidedOnboarding.js, src/bookmakersCatalog.js) -- additive, aucune colonne NOT NULL sans
-- defaut, aucune policy existante modifiee (voir docs/FEATURE_FLAGS.md, "Regle des migrations
-- additives"). Table separee de `bankroll_accounts` : `user_bookmakers` est la liste declarative
-- de ce que l'utilisateur a coche a l'inscription (pour reference/preference, jamais un solde),
-- alors que les bankroll_accounts correspondants (voir src/guidedOnboardingStorage.js :
-- ecrireProfilEtTerminerOnboarding, meme pattern que src/Onboarding.js:finalize()) sont les vrais
-- comptes a 0$ qui apparaissent dans Bankroll/Add Bet.

create table if not exists user_bookmakers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  slug text,
  is_custom boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_bookmakers_user on user_bookmakers(user_id);

alter table user_bookmakers enable row level security;

drop policy if exists "user_bookmakers_select_own" on user_bookmakers;
create policy "user_bookmakers_select_own" on user_bookmakers
  for select using (auth.uid() = user_id);

drop policy if exists "user_bookmakers_insert_own" on user_bookmakers;
create policy "user_bookmakers_insert_own" on user_bookmakers
  for insert with check (auth.uid() = user_id);

drop policy if exists "user_bookmakers_update_own" on user_bookmakers;
create policy "user_bookmakers_update_own" on user_bookmakers
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "user_bookmakers_delete_own" on user_bookmakers;
create policy "user_bookmakers_delete_own" on user_bookmakers
  for delete using (auth.uid() = user_id);
