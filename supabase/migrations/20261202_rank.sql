-- ===================== Classement des parieurs (style "Wealth rank", adapte) =====================
-- Chaque utilisateur voit SA position (pourcentage, rang, evolution) parmi un groupe de
-- comparaison -- AUCUNE liste d'autres utilisateurs, AUCUN pseudo d'autrui n'est jamais retourne
-- ni stocke nulle part dans ce fichier. Participation facultative (opt-in explicite, voir
-- profiles.leaderboard_visible), desactivable a tout moment (voir src/SettingsPage.js).
--
-- Seuils mis en miroir avec src/rankConfig.js (MIN_BETS_ALL=50, MIN_BETS_30D=20,
-- MIN_COHORT_SIZE=20) -- garder les deux synchronises si ces valeurs changent un jour.
--
-- ===================== Limite connue sur la regle "saisi avant l'evenement" =====================
-- bets_auto a un VRAI horodatage de creation (`created_at`, voir 20260823_email_parsing_bets_auto.sql)
-- distinct de la date de l'evenement (`game_date`) -- la regle "saisi avant l'evenement" est donc
-- appliquee pour cette table (created_at::date <= game_date).
-- `paris` (paris manuels, table creee hors migrations -- voir 20260824_2_rls_bets_bankroll.sql) n'a
-- qu'UNE seule colonne de date (`date_pari`, utilisee a la fois comme date de mise ET de reglement,
-- voir src/bankrollCalc.js:normalizeBet) : aucune colonne fiable de date de CREATION de la ligne
-- n'existe pour cette table. Lui ajouter un `created_at` maintenant ne resoudrait rien : Postgres
-- devrait evaluer `now()` au moment de cette migration pour TOUTES les lignes existantes (valeur
-- volatile, pas de "fast default" possible), ce qui ferait croire a tort que chaque pari manuel
-- deja enregistre a ete saisi aujourd'hui -- pire que de ne pas avoir la colonne du tout. La regle
-- "saisi avant l'evenement" n'est donc PAS appliquee aux paris manuels : un pari manuel reglee
-- (gagne/perdu) est admissible sans verification temporelle supplementaire. Voir le resume de la
-- tache qui a introduit ce fichier pour le detail communique a l'utilisateur.

-- ===================== Participation facultative =====================
alter table profiles add column if not exists leaderboard_visible boolean not null default false;
alter table profiles add column if not exists leaderboard_opt_in_at timestamptz;

-- ===================== Instantanes quotidiens de rang =====================
-- Un instantane par (utilisateur, jour, portee, metrique, periode) -- cree paresseusement a
-- l'ouverture de la page (voir get_my_rank ci-dessous), jamais par une tache planifiee. Sert
-- uniquement a calculer "depuis hier" (comparaison au dernier instantane anterieur a aujourd'hui).
create table if not exists rank_snapshots (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  scope text not null check (scope in ('national', 'region')),
  metric text not null check (metric in ('roi', 'win_rate')),
  period text not null check (period in ('30d', 'all')),
  rank int not null,
  participants int not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day, scope, metric, period)
);

alter table rank_snapshots enable row level security;

-- Lecture : seulement ses propres lignes. AUCUNE policy insert/update/delete pour `authenticated`
-- -- les ecritures passent exclusivement par get_my_rank (security definer, proprietaire de la
-- fonction = proprietaire de la table = contourne RLS pour ses propres ecritures, meme convention
-- que delete_my_account()/is_username_available ci-ailleurs dans ce dossier).
drop policy if exists "rank_snapshots_select_own" on rank_snapshots;
create policy "rank_snapshots_select_own" on rank_snapshots
  for select using (auth.uid() = user_id);

-- ===================== RPC get_my_rank =====================
-- Retourne UNIQUEMENT des agregats concernant l'utilisateur appelant : { status, rank,
-- participants, percentile, my_value, my_bets, bets_needed, gap_to_next_tier,
-- change_since_yesterday }. Jamais l'id, le pseudo ou une valeur individuelle d'un autre
-- utilisateur -- le groupe de comparaison n'est jamais retourne, seulement son effet agrege
-- (rang/participants/percentile).
create or replace function public.get_my_rank(p_scope text, p_metric text, p_period text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_visible boolean;
  v_country text;
  v_region text;
  v_min_bets int;
  v_min_cohort int := 20;
  v_my_decided int;
  v_my_win int;
  v_my_stake numeric;
  v_my_profit numeric;
  v_my_value numeric;
  v_rank int;
  v_participants int;
  v_percentile int;
  v_values_desc numeric[];
  v_target_percentile int;
  v_target_rank int;
  v_value_at_target numeric;
  v_gap numeric;
  v_prev_rank int;
  v_change int;
  v_today date := current_date;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if p_scope not in ('national', 'region') then
    raise exception 'invalid_scope';
  end if;
  if p_metric not in ('roi', 'win_rate') then
    raise exception 'invalid_metric';
  end if;
  if p_period not in ('30d', 'all') then
    raise exception 'invalid_period';
  end if;

  select leaderboard_visible, country, region into v_visible, v_country, v_region
  from profiles where id = v_uid;

  if coalesce(v_visible, false) is not true then
    return jsonb_build_object(
      'status', 'not_opted_in', 'rank', null, 'participants', null, 'percentile', null,
      'my_value', null, 'my_bets', null, 'bets_needed', null,
      'gap_to_next_tier', null, 'change_since_yesterday', null
    );
  end if;

  if p_scope = 'region' and v_region is null then
    return jsonb_build_object(
      'status', 'cohort_too_small', 'rank', null, 'participants', null, 'percentile', null,
      'my_value', null, 'my_bets', null, 'bets_needed', null,
      'gap_to_next_tier', null, 'change_since_yesterday', null
    );
  end if;

  v_min_bets := case when p_period = '30d' then 20 else 50 end;

  -- ===================== Agregat personnel (paris admissibles) =====================
  with admissible as (
    select statut, mise::numeric as mise, profit::numeric as profit,
           date_pari::date as ref_date
    from paris
    where user_id = v_uid and statut in ('gagne', 'perdu')
    union all
    select statut, mise::numeric, resultat::numeric,
           coalesce(verified_at::date, created_at::date)
    from bets_auto
    where user_id = v_uid and statut in ('gagne', 'perdu')
      and (game_date is null or created_at::date <= game_date)
  )
  select
    count(*),
    count(*) filter (where statut = 'gagne'),
    coalesce(sum(mise), 0),
    coalesce(sum(profit), 0)
  into v_my_decided, v_my_win, v_my_stake, v_my_profit
  from admissible
  where p_period = 'all' or ref_date >= (v_today - interval '30 days')::date;

  if coalesce(v_my_decided, 0) < v_min_bets then
    return jsonb_build_object(
      'status', 'not_enough_bets', 'rank', null, 'participants', null, 'percentile', null,
      'my_value', null, 'my_bets', coalesce(v_my_decided, 0), 'bets_needed', v_min_bets - coalesce(v_my_decided, 0),
      'gap_to_next_tier', null, 'change_since_yesterday', null
    );
  end if;

  v_my_value := case
    when p_metric = 'roi' then
      case when v_my_stake > 0 then round(100.0 * v_my_profit / v_my_stake, 1) else 0 end
    else
      case when v_my_decided > 0 then round(100.0 * v_my_win / v_my_decided) else 0 end
  end;

  -- ===================== Groupe de comparaison =====================
  -- Participants opt-in (leaderboard_visible), meme pays (+ meme region si portee='region'),
  -- ayant eux-memes atteint le minimum de paris admissibles pour cette periode. Inclut
  -- necessairement l'utilisateur appelant (deja verifie ci-dessus).
  with admissible as (
    select user_id, statut, mise::numeric as mise, profit::numeric as profit,
           date_pari::date as ref_date
    from paris
    where statut in ('gagne', 'perdu')
    union all
    select user_id, statut, mise::numeric, resultat::numeric,
           coalesce(verified_at::date, created_at::date)
    from bets_auto
    where statut in ('gagne', 'perdu')
      and (game_date is null or created_at::date <= game_date)
  ),
  admissible_period as (
    select * from admissible a
    where p_period = 'all' or a.ref_date >= (v_today - interval '30 days')::date
  ),
  agg as (
    select
      ap.user_id,
      count(*) as decided_count,
      count(*) filter (where ap.statut = 'gagne') as win_count,
      coalesce(sum(ap.mise), 0) as stake_sum,
      coalesce(sum(ap.profit), 0) as profit_sum
    from admissible_period ap
    group by ap.user_id
  ),
  cohort as (
    select
      case
        when p_metric = 'roi' then
          case when a.stake_sum > 0 then round(100.0 * a.profit_sum / a.stake_sum, 1) else 0 end
        else
          case when a.decided_count > 0 then round(100.0 * a.win_count / a.decided_count) else 0 end
      end as value
    from profiles pr
    join agg a on a.user_id = pr.id
    where pr.leaderboard_visible = true
      and pr.country is not null
      and pr.country = v_country
      and (p_scope = 'national' or pr.region = v_region)
      and a.decided_count >= v_min_bets
  )
  select
    count(*),
    count(*) filter (where value > v_my_value) + 1,
    array_agg(value order by value desc)
  into v_participants, v_rank, v_values_desc
  from cohort;

  if coalesce(v_participants, 0) < v_min_cohort then
    return jsonb_build_object(
      'status', 'cohort_too_small', 'rank', null, 'participants', null, 'percentile', null,
      'my_value', v_my_value, 'my_bets', v_my_decided, 'bets_needed', null,
      'gap_to_next_tier', null, 'change_since_yesterday', null
    );
  end if;

  v_percentile := greatest(1, least(100, ceil(100.0 * v_rank / v_participants)::int));

  -- ===================== Ecart jusqu'au palier de pourcentage suivant =====================
  if v_percentile <= 1 then
    v_gap := null;
  else
    v_target_percentile := v_percentile - 1;
    v_target_rank := greatest(1, floor(v_target_percentile * v_participants / 100.0)::int);
    v_value_at_target := v_values_desc[v_target_rank];
    v_gap := case
      when v_value_at_target is not null and v_value_at_target > v_my_value
      then round(v_value_at_target - v_my_value, 1)
      else null
    end;
  end if;

  -- ===================== Depuis hier =====================
  -- Dernier instantane STRICTEMENT anterieur a aujourd'hui pour ce scope/metrique/periode.
  -- Rang qui diminue = progression -> change_since_yesterday positif (places gagnees).
  select rank into v_prev_rank
  from rank_snapshots
  where user_id = v_uid and scope = p_scope and metric = p_metric and period = p_period
    and day < v_today
  order by day desc
  limit 1;

  v_change := case when v_prev_rank is not null then v_prev_rank - v_rank else null end;

  insert into rank_snapshots (user_id, day, scope, metric, period, rank, participants)
  values (v_uid, v_today, p_scope, p_metric, p_period, v_rank, v_participants)
  on conflict (user_id, day, scope, metric, period)
  do update set rank = excluded.rank, participants = excluded.participants;

  return jsonb_build_object(
    'status', 'ok',
    'rank', v_rank,
    'participants', v_participants,
    'percentile', v_percentile,
    'my_value', v_my_value,
    'my_bets', v_my_decided,
    'bets_needed', null,
    'gap_to_next_tier', v_gap,
    'change_since_yesterday', v_change
  );
end;
$$;

revoke all on function public.get_my_rank(text, text, text) from public, anon;
grant execute on function public.get_my_rank(text, text, text) to authenticated;

-- ===================== Suppression de compte =====================
-- rank_snapshots.user_id references auth.users(id) on delete cascade (voir plus haut) : deja
-- couvert automatiquement par le "delete from auth.users" final de delete_my_account()
-- (20261127_3_delete_account.sql), rien a modifier dans cette migration anterieure. Verifie sur
-- Postgres 16 local (voir le resume de la tache) : un rank_snapshots existant disparait bien
-- quand le compte est supprime.
