// ===================== Catalogue des bookmakers (etape "Tes bookmakers" du parcours guide) =======
// src/GuidedOnboarding.js : recherche sur TOUT le catalogue (sans filtre de region), mais la
// grille par defaut ne montre que les entrees disponibles dans le pays+region choisis a l'etape
// 2 (voir bookmakersForRegion). Deux notions distinctes, volontairement non fusionnees :
// - `kind` (quand present) correspond EXACTEMENT a bankroll_accounts.kind (voir
//   src/AddAccountBody.js:ACCOUNT_KIND_OPTIONS / src/bankrollCalc.js:BOOKMAKER_VERS_KIND) -- la
//   liste restreinte de sportsbooks deja "reconnus" ailleurs dans l'app. Un compte cree a partir
//   d'une entree SANS `kind` (la grande majorite du catalogue) obtient kind='other' avec son nom
//   affiche tel quel (voir src/guidedOnboardingStorage.js:ecrireProfilEtTerminerOnboarding).
// - `verified: false` sur TOUTES les entrees, y compris les 6 premieres deja utilisees dans le
//   code/les donnees de Betrics : la disponibilite exacte par province/Etat n'a PAS ete validee
//   par un humain pour un lancement public -- voir docs/BOOKMAKERS_CATALOG.md, genere a partir de
//   ce fichier pour validation avant de l'exposer a tout le monde. Aucun lien d'affiliation nulle
//   part dans ce fichier ni dans le composant qui le consomme.
//
// `regions` : tableau de codes region (memes codes que src/profileConfig.js:REGIONS_BY_COUNTRY,
// ex. 'QC', 'ON', 'NJ') OU la chaine 'ALL' (disponible partout dans les `countries` listes).

export const BOOKMAKERS_CATALOG = [
  // ===== Deja utilises dans les donnees/le code de Betrics (voir src/bankrollCalc.js) =====
  { slug: 'bet365', name: 'bet365', kind: 'bet365', countries: ['CA', 'US'], regions: 'ALL', verified: false },
  { slug: 'betway', name: 'Betway', kind: 'betway', countries: ['CA', 'US'], regions: 'ALL', verified: false },
  { slug: 'bet99', name: 'Bet99', kind: 'bet99', countries: ['CA'], regions: 'ALL', verified: false },
  { slug: 'sports-interaction', name: 'Sports Interaction', kind: 'sports_interaction', countries: ['CA'], regions: 'ALL', verified: false },
  { slug: 'mise-o-jeu', name: 'Mise-o-jeu+', kind: 'mise_o_jeu', countries: ['CA'], regions: ['QC'], verified: false },
  { slug: 'draftkings', name: 'DraftKings', kind: null, countries: ['CA', 'US'], regions: 'ALL', verified: false },

  // ===== Autres operateurs connus -- Canada =====
  { slug: 'fanduel', name: 'FanDuel', kind: null, countries: ['CA', 'US'], regions: 'ALL', verified: false },
  { slug: 'betmgm', name: 'BetMGM', kind: null, countries: ['CA', 'US'], regions: 'ALL', verified: false },
  { slug: 'caesars', name: 'Caesars Sportsbook', kind: null, countries: ['CA', 'US'], regions: 'ALL', verified: false },
  { slug: 'pointsbet', name: 'PointsBet', kind: null, countries: ['CA', 'US'], regions: 'ALL', verified: false },
  { slug: 'proline', name: 'PROLINE+', kind: null, countries: ['CA'], regions: ['ON'], verified: false },
  { slug: 'thescore-bet', name: 'theScore Bet', kind: null, countries: ['CA'], regions: ['ON'], verified: false },
  { slug: 'playnow', name: 'PlayNow', kind: null, countries: ['CA'], regions: ['BC', 'MB'], verified: false },
  { slug: 'rivalry', name: 'Rivalry', kind: null, countries: ['CA'], regions: 'ALL', verified: false },
  { slug: 'nordicbet', name: 'NorthStar Bets', kind: null, countries: ['CA'], regions: ['ON'], verified: false },

  // ===== Autres operateurs connus -- Etats-Unis =====
  { slug: 'espnbet', name: 'ESPN BET', kind: null, countries: ['US'], regions: 'ALL', verified: false },
  { slug: 'fanatics', name: 'Fanatics Sportsbook', kind: null, countries: ['US'], regions: 'ALL', verified: false },
  { slug: 'hardrock', name: 'Hard Rock Bet', kind: null, countries: ['US'], regions: 'ALL', verified: false },
  { slug: 'bally-bet', name: 'Bally Bet', kind: null, countries: ['US'], regions: 'ALL', verified: false },
];

function disponibleDans(bookmaker, country, region) {
  if (!country || !bookmaker.countries.includes(country)) return false;
  if (bookmaker.regions === 'ALL') return true;
  return !!region && bookmaker.regions.includes(region);
}

// Grille par defaut de l'etape -- filtree par pays+region (voir src/GuidedOnboarding.js, etape 2).
// Jamais utilisee pour la recherche (voir searchBookmakers, qui couvre tout le catalogue).
export function bookmakersForRegion(country, region) {
  return BOOKMAKERS_CATALOG.filter(b => disponibleDans(b, country, region));
}

// Recherche sur le NOM, sans filtre de pays/region -- un bookmaker hors de la region de
// l'utilisateur doit rester trouvable (demande explicite).
export function searchBookmakers(query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return BOOKMAKERS_CATALOG;
  return BOOKMAKERS_CATALOG.filter(b => b.name.toLowerCase().includes(q));
}

export function findBookmakerBySlug(slug) {
  return BOOKMAKERS_CATALOG.find(b => b.slug === slug) || null;
}
