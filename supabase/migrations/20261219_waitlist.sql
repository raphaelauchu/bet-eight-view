-- ===================== Mode liste d'attente avant le lancement (19 decembre 2026) ================
-- Purement additif (voir docs/FEATURE_FLAGS.md, "Regle des migrations additives") : nouvelles
-- colonnes avec DEFAULT, nouvelles fonctions, aucune policy RLS existante modifiee. Derriere
-- src/securityConfig.js:WAITLIST_MODE (actif par defaut, coupable via REACT_APP_WAITLIST_MODE=
-- false) -- le portier cote client (src/App.js) decide qui voit le dashboard, cette migration
-- fournit seulement la colonne de verite + les RPCs qui la protegent. AUCUN grandfathering :
-- TOUS les profils (nouveaux ET existants) repassent a 'waitlist' ci-dessous.

-- ===================== 1) Colonnes =====================

alter table profiles add column if not exists access_status text not null default 'waitlist';
alter table profiles drop constraint if exists profiles_access_status_check;
alter table profiles add constraint profiles_access_status_check check (access_status in ('waitlist', 'approved'));

alter table profiles add column if not exists referral_code text;
alter table profiles drop constraint if exists profiles_referral_code_unique;
alter table profiles add constraint profiles_referral_code_unique unique (referral_code);

alter table profiles add column if not exists referred_by uuid references profiles(id);

-- ===================== 2) Generation du code de parrainage =====================
-- 8 caracteres, alphabet sans 0/O/1/I (ambigus a l'oeil/a la saisie manuelle). security definer :
-- la verification d'unicite doit voir TOUTES les lignes profiles, pas seulement la propre ligne de
-- l'appelant (RLS "select own profile" la restreindrait sinon a une seule ligne visible).
create or replace function generate_referral_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_exists boolean;
begin
  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(v_chars, (floor(random() * length(v_chars)) + 1)::int, 1);
    end loop;
    select exists(select 1 from profiles where referral_code = v_code) into v_exists;
    exit when not v_exists;
  end loop;
  return v_code;
end;
$$;

revoke all on function generate_referral_code() from public, anon, authenticated;

-- ===================== 3) Protection des colonnes sensibles (trigger) =====================
-- `access_status` : un client authentifie ne peut JAMAIS se l'attribuer lui-meme (RLS "update own
-- profile" existante permet par ailleurs de modifier sa propre ligne -- necessaire pour username/
-- avatar/etc., voir 20261119_2_profiles_is_admin.sql pour le meme constat applique a is_admin).
-- Seul un admin (is_admin(), via admin_approve_user/admin_approve_all_waitlist ci-dessous) ou le
-- role postgres (migration/SQL editor, auth.uid() est alors NULL) peut le changer.
-- `referral_code` : genere une seule fois (INSERT), puis immuable pour tout le monde -- aucune
-- raison legitime de le changer ensuite.
-- `referred_by` : protege par un drapeau de transaction (set_config) plutot que par is_admin(),
-- car c'est l'UTILISATEUR PARRAINE lui-meme (jamais un admin) qui le positionne -- uniquement via
-- claim_referral() ci-dessous, qui valide self-referral/code inconnu/deja-reclame AVANT d'ecrire.
-- Un update direct du client (hors de cette RPC) sur cette colonne est donc toujours annule.
create or replace function protect_waitlist_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_privilegie boolean;
begin
  v_privilegie := auth.uid() is null or public.is_admin();

  if TG_OP = 'INSERT' then
    if not v_privilegie then
      new.access_status := 'waitlist';
    end if;
    if new.referral_code is null then
      new.referral_code := public.generate_referral_code();
    end if;
    return new;
  end if;

  if new.access_status is distinct from old.access_status and not v_privilegie then
    new.access_status := old.access_status;
  end if;

  if new.referral_code is distinct from old.referral_code and old.referral_code is not null then
    new.referral_code := old.referral_code;
  end if;

  if new.referred_by is distinct from old.referred_by
     and coalesce(current_setting('app.allow_referral_write', true), '') <> 'true' then
    new.referred_by := old.referred_by;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_waitlist_columns on profiles;
create trigger trg_protect_waitlist_columns
  before insert or update on profiles
  for each row
  execute function protect_waitlist_columns();

-- ===================== 4) Migration des donnees existantes (idempotente) =====================
-- Explicite et redondant avec le DEFAULT de la colonne (deliberement, pour documenter la decision
-- produit "aucun grandfathering") : TOUS les profils existants repassent a 'waitlist'. Execute par
-- le role postgres (migration) -- auth.uid() est NULL ici, le trigger ci-dessus ne bloque donc pas
-- cette ecriture (voir le commentaire "Seul un admin ou le role postgres" plus haut).
--
-- ATTENTION si ce fichier est rejoue APRES le debut des approbations admin (admin_approve_user/
-- admin_approve_all_waitlist) : cette ligne repasserait alors aussi les comptes deja approuves a
-- 'waitlist' (verifie contre un cluster PG16 local). Comportement voulu pour le deploiement
-- initial de cette migration (point zero, "aucun grandfathering") -- ne JAMAIS rejouer ce fichier
-- a la main depuis l'editeur SQL une fois des approbations reelles en cours.
update profiles set access_status = 'waitlist';

-- Backfill des codes de parrainage -- UNE ligne a la fois (boucle, pas un seul UPDATE de masse) :
-- une seule instruction UPDATE sur plusieurs lignes partage le meme instantane MVCC pour toutes
-- ses lignes, donc la verification d'unicite de generate_referral_code() ne verrait pas les codes
-- deja assignes aux AUTRES lignes de ce meme UPDATE -- risque theorique de collision. Une boucle
-- avec une instruction par ligne evite ce risque (chaque UPDATE voit les ecritures precedentes de
-- la meme transaction).
do $$
declare
  r record;
begin
  for r in select id from profiles where referral_code is null loop
    update profiles set referral_code = generate_referral_code() where id = r.id;
  end loop;
end $$;

-- ===================== 5) RPCs =====================

-- get_my_access() : statut d'acces + statut admin en un seul appel (src/App.js, portier).
create or replace function get_my_access()
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'forbidden';
  end if;
  select access_status into v_status from profiles where id = auth.uid();
  return jsonb_build_object('access_status', coalesce(v_status, 'waitlist'), 'is_admin', public.is_admin());
end;
$$;

revoke all on function get_my_access() from public, anon;
grant execute on function get_my_access() to authenticated;

-- claim_referral(p_code) : une seule fois par utilisateur (refuse si referred_by deja positionne),
-- refuse un code inconnu ET l'auto-parrainage. set_config local (voir protect_waitlist_columns)
-- pour autoriser l'ecriture de referred_by QUE pour la duree de cette transaction.
create or replace function claim_referral(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deja uuid;
  v_referrer_id uuid;
begin
  if auth.uid() is null then
    raise exception 'forbidden';
  end if;

  select referred_by into v_deja from profiles where id = auth.uid();
  if v_deja is not null then
    raise exception 'already_claimed';
  end if;

  select id into v_referrer_id from profiles where referral_code = p_code;
  if v_referrer_id is null then
    raise exception 'invalid_code';
  end if;
  if v_referrer_id = auth.uid() then
    raise exception 'self_referral';
  end if;

  perform set_config('app.allow_referral_write', 'true', true);
  update profiles set referred_by = v_referrer_id where id = auth.uid();

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function claim_referral(text) from public, anon;
grant execute on function claim_referral(text) to authenticated;

-- get_my_referrals() : nombre d'amis parraines dont le courriel est VERIFIE uniquement
-- (auth.users.email_confirmed_at non nul) -- anti-abus, voir le texte de la tache. Les paliers de
-- recompense (src/referralConfig.js) restent calcules cote client a partir de ce seul nombre,
-- jamais duplique ici -- un seul fichier a modifier si les paliers changent.
create or replace function get_my_referrals()
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_count int;
begin
  if auth.uid() is null then
    raise exception 'forbidden';
  end if;

  select count(*) into v_count
  from profiles p
  join auth.users u on u.id = p.id
  where p.referred_by = auth.uid() and u.email_confirmed_at is not null;

  return jsonb_build_object('verified_count', v_count);
end;
$$;

revoke all on function get_my_referrals() from public, anon;
grant execute on function get_my_referrals() to authenticated;

-- admin_approve_user(p_email) / admin_approve_all_waitlist() : reservees aux admins -- 'forbidden'
-- sinon, jamais de reponse partielle. v_privilegie dans protect_waitlist_columns() les laisse
-- passer car l'appelant (l'admin) a is_admin()=true dans cette meme session.
create or replace function admin_approve_user(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;

  select id into v_user_id from auth.users where email = p_email;
  if v_user_id is null then
    raise exception 'not_found';
  end if;

  update profiles set access_status = 'approved' where id = v_user_id;

  return jsonb_build_object('ok', true, 'user_id', v_user_id);
end;
$$;

revoke all on function admin_approve_user(text) from public, anon;
grant execute on function admin_approve_user(text) to authenticated;

create or replace function admin_approve_all_waitlist()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if not public.is_admin() then
    raise exception 'forbidden';
  end if;

  update profiles set access_status = 'approved' where access_status = 'waitlist';
  get diagnostics v_count = row_count;

  return jsonb_build_object('ok', true, 'approved_count', v_count);
end;
$$;

revoke all on function admin_approve_all_waitlist() from public, anon;
grant execute on function admin_approve_all_waitlist() to authenticated;

-- ===================== 6) admin_overview() : ajoute les agregats liste d'attente/approuves =======
-- Remplace entierement la fonction (meme corps que supabase/migrations/20261214_admin.sql, PLUS
-- les deux nouvelles cles) -- uniquement des agregats, toujours aucune donnee individuelle.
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
    'rank_opted_in_users', (select count(*) from profiles where leaderboard_visible = true),
    'waitlist_count', (select count(*) from profiles where access_status = 'waitlist'),
    'approved_count', (select count(*) from profiles where access_status = 'approved')
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;
