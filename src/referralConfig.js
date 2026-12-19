// ===================== Parrainage -- liste d'attente (19 decembre 2026) ===========================
// Constantes de recompense dans CE SEUL fichier (src/WaitlistPage.js les consomme, jamais de
// chiffre duplique/invente ailleurs) -- la base ne connait que le NOMBRE d'amis verifies
// (RPC get_my_referrals(), voir supabase/migrations/20261219_waitlist.sql), jamais les paliers
// eux-memes : changer une valeur ici n'exige aucune migration. Recompenses UNIQUEMENT en temps
// d'abonnement (mois gratuits), jamais en argent -- voir src/WaitlistPage.js pour la formulation
// "jusqu'a" + le lien vers les conditions (src/RewardsTermsPage.js, "[A CONFIRMER]").

// Tout le monde recoit ce nombre de mois gratuits au lancement, independamment du parrainage.
export const LAUNCH_FREE_MONTHS = 1;

// Paliers de parrainage -- NON cumulatifs : atteindre un palier donne droit au total de mois
// indique (pas une addition des paliers precedents). Trie par nombre d'amis croissant.
export const REFERRAL_REWARD_TIERS = [
  { friends: 3, bonusMonths: 1 },
  { friends: 5, bonusMonths: 3 },
];

// Mois bonus actuellement acquis pour un nombre donne d'amis verifies -- le plus haut palier
// atteint, jamais une somme des paliers.
export function bonusMonthsForVerifiedCount(verifiedCount) {
  let bonus = 0;
  for (const palier of REFERRAL_REWARD_TIERS) {
    if (verifiedCount >= palier.friends) bonus = palier.bonusMonths;
  }
  return bonus;
}

// Prochain palier non encore atteint (ou null si tous sont deja atteints) -- utilise par
// src/WaitlistPage.js pour afficher "encore X amis pour Y mois".
export function nextReferralTier(verifiedCount) {
  return REFERRAL_REWARD_TIERS.find(p => verifiedCount < p.friends) || null;
}

// ===================== Code de parrainage dans l'URL (?ref=CODE) =====================
// Memorise en localStorage des la visite de l'accueil public (src/PublicSite.js), jamais ecrase
// par une visite ulterieure SANS ?ref= (sinon un partage de lien perdrait son attribution si le
// visiteur revient directement sur betrics.ca avant de creer son compte) -- reclame une seule fois
// via claim_referral() a la toute premiere connexion (src/App.js:chargerProfil), puis efface.
export const REFERRAL_LOCAL_KEY = 'betrics_pending_referral_code';

export function readStoredReferralCode() {
  try { return window.localStorage.getItem(REFERRAL_LOCAL_KEY) || null; } catch { return null; }
}

export function saveReferralCode(code) {
  try { window.localStorage.setItem(REFERRAL_LOCAL_KEY, code); } catch { /* ignore */ }
}

export function clearStoredReferralCode() {
  try { window.localStorage.removeItem(REFERRAL_LOCAL_KEY); } catch { /* ignore */ }
}

// A appeler une fois au chargement de l'accueil public avec `window.location.search` -- capture
// ?ref=CODE s'il est present ET qu'aucun code n'est deja memorise.
export function captureReferralCodeFromUrl(search) {
  const code = new URLSearchParams(search || '').get('ref');
  if (!code) return;
  if (readStoredReferralCode()) return;
  saveReferralCode(code.trim().toUpperCase());
}
