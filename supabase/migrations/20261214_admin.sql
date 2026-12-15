-- ===================== Admin securise cote base (14 decembre 2026) =====================
-- Remplace la verification d'admin par profiles.is_admin (colonne lisible par le client via un
-- simple `select`, voir 20261119_2_profiles_is_admin.sql) par une table dediee totalement
-- inaccessible depuis l'API du client : aucune policy RLS (ni select, ni insert, ni update, ni
-- delete) et REVOKE explicite -- la seule facon d'y lire/ecrire est le role postgres (dashboard
-- Supabase, SQL editor) ou une fonction security definer comme is_admin() ci-dessous. Le client
-- ne verifie donc jamais lui-meme un drapeau : il appelle is_admin() et recoit un booleen, sans
-- jamais voir la table.
--
-- Aucun admin n'est insere par cette migration (voir le resume de la tache) : a faire a la main
-- dans Supabase, `insert into public.admins (user_id) values ('<uuid>');`. Les deux comptes qui
-- avaient profiles.is_admin=true avant cette migration ne sont PAS repris automatiquement.

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;
-- Intentionnellement AUCUNE policy : RLS activee + zero policy = aucune ligne jamais visible ni
-- modifiable via l'API PostgREST, quel que soit le role (authenticated ou anon).

revoke all on public.admins from anon, authenticated;

-- ===================== is_admin() =====================
-- Vrai si auth.uid() figure dans public.admins. security definer (proprietaire = postgres,
-- contourne RLS pour sa propre lecture de la table) + search_path fixe (empeche un objet de meme
-- nom cree dans un autre schema de detourner l'appel). Jamais executable par anon ni par le role
-- `public` generique -- seulement authenticated.
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists(select 1 from public.admins where user_id = auth.uid());
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ===================== admin_overview() =====================
-- UNIQUEMENT des agregats (nombre d'utilisateurs, inscriptions 7j/30j, nombre total de paris,
-- paris des 7 derniers jours, nombre de pools, nombre d'utilisateurs ayant active Betrics Rank)
-- -- aucun courriel, pseudo, montant ou identifiant individuel. Leve 'forbidden' pour tout non-
-- admin -- jamais de reponse partielle.
--
-- "Paris" additionne `paris` (paris manuels) et `bets_auto` (paris importes). "7 derniers jours"
-- utilise la meilleure colonne de date disponible par table : bets_auto.created_at (horodatage
-- reel de creation) et paris.date_pari (seule colonne de date de cette table -- elle n'a pas de
-- created_at distinct, voir le commentaire de 20261202_rank.sql pour le detail de cette
-- limitation connue, deja acceptee ailleurs dans le projet).
create or replace function public.admin_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;

  select jsonb_build_object(
    'total_users', (select count(*) from auth.users),
    'signups_7d', (select count(*) from auth.users where created_at >= now() - interval '7 days'),
    'signups_30d', (select count(*) from auth.users where created_at >= now() - interval '30 days'),
    'total_bets', (
      (select count(*) from paris) + (select count(*) from bets_auto)
    ),
    'bets_7d', (
      (select count(*) from paris where date_pari >= (current_date - interval '7 days'))
      + (select count(*) from bets_auto where created_at >= now() - interval '7 days')
    ),
    'total_pools', (select count(*) from pools),
    'rank_opted_in_users', (select count(*) from profiles where leaderboard_visible = true)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;
