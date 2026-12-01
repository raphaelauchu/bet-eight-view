// ===================== Fonctions pures : section "Fonctions" de l'accueil =====================
// Utilisees par src/LandingPlayerPropCard.js (voir src/LandingFeaturesV2.js pour l'orchestration
// des blocs -- le bloc Bankroll, lui, reutilise directement src/bankrollCalc.js, aucune fonction
// dediee necessaire ici). Aucun composant/JSX : testable independamment de React, voir
// landingFeaturesCalc.test.js. La carte "Comparateur de cotes" (EV/devig/probabilite equitable)
// qui vivait ici a ete retiree avec le comparateur -- voir l'historique git pour la reintroduire.

// ===================== Carte "Fiches joueur" =====================

// `games` : [{ value, date, opponent, home }], ordre chronologique (le plus ancien en premier).
// `filter` : 'last5' | 'last10' | 'home' | 'away' | tout autre valeur -> liste complete (aucun
// filtre actif, etat par defaut de la carte).
export function filterPlayerGames(games, filter) {
  const list = games || [];
  if (filter === 'home') return list.filter(g => g.home);
  if (filter === 'away') return list.filter(g => !g.home);
  if (filter === 'last5') return list.slice(-5);
  if (filter === 'last10') return list.slice(-10);
  return list;
}

// Taux de reussite ("hit rate") + moyenne d'une liste de matchs DEJA filtree, pour une ligne
// donnee -- une valeur EGALE a la ligne compte comme un succes (convention standard "plus de",
// ex. ligne 2.5 ou exactement 3 -> reussi). Liste vide -> zeros (jamais de division par 0).
export function computeHitStats(games, line) {
  const list = games || [];
  if (list.length === 0) return { hits: 0, total: 0, rate: 0, average: 0 };
  const hits = list.filter(g => g.value >= line).length;
  const average = list.reduce((a, g) => a + g.value, 0) / list.length;
  return { hits, total: list.length, rate: Math.round((hits / list.length) * 100), average };
}
