-- ===================== Correctif : get_my_rank ne comptait aucun pari admissible =====================
-- Rapporte : un compte avec 4 paris REGLES (gagnes/perdus) voyait "il te faut 50 paris de plus"
-- (donc 50, pas 46) et une barre de progression vide -- la RPC comptait 0 pari admissible.
--
-- DIAGNOSTIC (voir supabase/diagnostics/rank_eligible_bets.sql pour verifier un compte precis) :
-- - Les valeurs de statut ecrites par l'app ('gagne'/'perdu'/'annule'/'actif' pour `paris`,
--   'gagne'/'perdu'/'annule'/'pending' pour `bets_auto', voir src/BetDetailSheet.js:194-196 et
--   src/Bets.js:347) correspondent bien a celles lues par get_my_rank -- PAS la cause.
-- - La colonne reliant un pari a l'utilisateur (`user_id`, comparee a auth.uid()) est identique
--   dans les deux tables et deja utilisee correctement -- PAS la cause.
-- - La RPC lit deja l'union de `paris` ET `bets_auto` -- PAS la cause.
-- - Les types/casts (mise/cote/profit/resultat en numeric, dates) sont corrects -- PAS la cause.
--
-- CAUSE REELLE : la migration precedente (20261202_rank.sql) appliquait aux lignes `bets_auto` la
-- condition `game_date is null or created_at::date <= game_date`, en supposant que `created_at`
-- represente le moment ou l'utilisateur a PLACE le pari (donc "saisi avant l'evenement" = le pari
-- a ete enregistre avant le debut du match). C'est FAUX pour cette table : `bets_auto` est
-- remplie exclusivement par l'import de recus (OCR, voir src/Bets.js:importerBetAuto) -- `created_at`
-- est l'heure ou l'utilisateur a PHOTOGRAPHIE/IMPORTE son recu dans Betrics, pas l'heure ou il a
-- parie au book. Un utilisateur qui importe ses recus apres coup (le flux normal : on importe un
-- pari deja gagne/perdu pour le faire apparaitre dans l'historique) aura TOUJOURS
-- `created_at` (import, aujourd'hui) posterieur a `game_date` (match deja joue) -- la condition
-- rejetait donc la quasi-totalite des paris importes-apres-coup, y compris les 4 paris reels du
-- compte signale. `bets_auto` n'a en realite AUCUNE colonne fiable pour "quand ce pari a ete
-- PLACE" (seulement "quand il a ete importe dans l'app" et "quand le match a eu lieu") : la regle
-- "saisi avant l'evenement" est donc, comme pour `paris` (voir 20261202_rank.sql), IMPOSSIBLE a
-- appliquer correctement sur le schema actuel pour LES DEUX tables. On la retire entierement ici
-- plutot que de la remplacer par une approximation qui resterait fausse pour le cas d'usage normal
-- (import differe). Un pari REGLE (gagne/perdu), dans `paris` ou `bets_auto`, est donc admissible
-- sans verification temporelle -- limite documentee et communiquee a l'utilisateur.
--
-- Ajoute aussi `pending_bets` (paris enregistres mais pas encore regles) a la reponse, pour que la
-- page puisse afficher "X paris en attente compteront une fois regles" en plus du compteur actuel.
--
-- Ne modifie PAS 20261202_rank.sql (table/RLS/policy inchangees) -- uniquement `create or replace
-- function`, meme signature.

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
  v_my_pending int;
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
      'my_value', null, 'my_bets', null, 'pending_bets', null, 'bets_needed', null,
      'gap_to_next_tier', null, 'change_since_yesterday', null
    );
  end if;

  -- ===================== Paris en attente de reglement (pas de filtre de periode : un pari en
  -- attente n'a pas encore de date de reglement a comparer) =====================
  select
    (select count(*) from paris where user_id = v_uid and statut = 'actif')
    + (select count(*) from bets_auto where user_id = v_uid and statut = 'pending')
  into v_my_pending;

  if p_scope = 'region' and v_region is null then
    return jsonb_build_object(
      'status', 'cohort_too_small', 'rank', null, 'participants', null, 'percentile', null,
      'my_value', null, 'my_bets', null, 'pending_bets', v_my_pending, 'bets_needed', null,
      'gap_to_next_tier', null, 'change_since_yesterday', null
    );
  end if;

  v_min_bets := case when p_period = '30d' then 20 else 50 end;

  -- ===================== Agregat personnel (paris admissibles) =====================
  -- Pari REGLE (gagne/perdu) dans `paris` OU `bets_auto` : admissible sans verification de date de
  -- creation -- voir le commentaire en tete de ce fichier (ni l'une ni l'autre table n'a de colonne
  -- fiable pour "quand le pari a ete PLACE", seulement "quand il a ete saisi/importe dans l'app").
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
      'my_value', null, 'my_bets', coalesce(v_my_decided, 0), 'pending_bets', v_my_pending,
      'bets_needed', v_min_bets - coalesce(v_my_decided, 0),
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
      'my_value', v_my_value, 'my_bets', v_my_decided, 'pending_bets', v_my_pending,
      'bets_needed', null, 'gap_to_next_tier', null, 'change_since_yesterday', null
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
    'pending_bets', v_my_pending,
    'bets_needed', null,
    'gap_to_next_tier', v_gap,
    'change_since_yesterday', v_change
  );
end;
$$;

revoke all on function public.get_my_rank(text, text, text) from public, anon;
grant execute on function public.get_my_rank(text, text, text) to authenticated;
