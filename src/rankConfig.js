// ===================== Config du Classement des parieurs (src/RankPage.js) =====================
// Seuils mis en MIROIR avec la RPC Postgres public.get_my_rank (voir
// supabase/migrations/20261202_rank.sql) -- garder les deux synchronises si ces valeurs changent
// un jour (la source de verite reelle est cote base de donnees, ces constantes servent cote
// client uniquement a l'affichage -- ex. la barre de progression "paris admissibles restants").
export const RANK_ENABLED = true;

export const MIN_BETS_ALL = 50;
export const MIN_BETS_30D = 20;
export const MIN_COHORT_SIZE = 20;

export function minBetsForPeriod(period) {
  return period === '30d' ? MIN_BETS_30D : MIN_BETS_ALL;
}
