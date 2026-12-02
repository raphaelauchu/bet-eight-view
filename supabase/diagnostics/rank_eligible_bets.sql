-- ===================== Diagnostic Betrics Rank (lecture seule) =====================
-- Liste, pour UN utilisateur donne, chacun de ses paris (table `paris` + `bets_auto`) avec son
-- statut brut, sa date de reference et s'il est admissible pour get_my_rank ou la raison exacte du
-- refus -- a executer tel quel dans l'editeur SQL de Supabase pour verifier un compte precis sans
-- rien modifier (aucun INSERT/UPDATE/DELETE dans ce fichier).
--
-- Reflete la logique CORRIGEE de get_my_rank (voir supabase/migrations/20261202_2_rank_counts.sql) :
-- un pari REGLE (statut 'gagne' ou 'perdu'), dans l'une ou l'autre table, est admissible sans
-- verification de date de creation -- ni `paris` ni `bets_auto` n'ont de colonne fiable pour
-- "quand le pari a ete PLACE au book" (voir le commentaire de cette migration pour le detail).
--
-- Utilisation : remplacer l'UUID ci-dessous par celui du compte a inspecter (Reglages > Connexion
-- et securite affiche l'email, ou chercher dans auth.users / profiles par email/username).

with cible as (
  select '00000000-0000-0000-0000-000000000000'::uuid as user_id -- <-- remplacer par le bon UUID
)
select
  'paris' as table_origine,
  p.id,
  p.statut as statut_brut,
  p.mise,
  p.cote,
  p.profit,
  p.date_pari::date as date_reference,
  case
    when p.statut in ('gagne', 'perdu') then 'admissible'
    when p.statut = 'actif' then 'exclu : en attente de reglement (pending_bets)'
    when p.statut = 'annule' then 'exclu : pari annule/remis (push) -- jamais gagne ni perdu'
    else 'exclu : statut non reconnu (' || coalesce(p.statut, 'NULL') || ')'
  end as admissibilite
from paris p, cible c
where p.user_id = c.user_id

union all

select
  'bets_auto' as table_origine,
  b.id,
  b.statut as statut_brut,
  b.mise,
  b.cote,
  b.resultat as profit,
  coalesce(b.verified_at::date, b.created_at::date) as date_reference,
  case
    when b.statut in ('gagne', 'perdu') then 'admissible'
    when b.statut = 'pending' then 'exclu : en attente de reglement (pending_bets)'
    when b.statut = 'annule' then 'exclu : pari annule/remis (push) -- jamais gagne ni perdu'
    else 'exclu : statut non reconnu (' || coalesce(b.statut, 'NULL') || ')'
  end as admissibilite
from bets_auto b, cible c
where b.user_id = c.user_id

order by date_reference desc nulls last;

-- Resume rapide (compte total admissible, equivalent au `my_bets` retourne par get_my_rank pour
-- la periode 'all') :
--
-- with cible as (select '00000000-0000-0000-0000-000000000000'::uuid as user_id)
-- select count(*) as total_admissible_all
-- from (
--   select 1 from paris, cible where paris.user_id = cible.user_id and statut in ('gagne','perdu')
--   union all
--   select 1 from bets_auto, cible where bets_auto.user_id = cible.user_id and statut in ('gagne','perdu')
-- ) x;
