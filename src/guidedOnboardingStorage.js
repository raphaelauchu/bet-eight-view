// ===================== Parcours guide : persistance locale + reprise (16 decembre 2026) ==========
// Les reponses des etapes 1-4 (nom/pseudo/naissance/region/style de bankroll/cotes) restent
// UNIQUEMENT dans localStorage tant qu'aucun compte n'existe -- exigence explicite (Loi 25,
// Quebec) : aucune donnee personnelle envoyee au serveur avant la creation reelle du compte.
// Jamais le mot de passe (securite -- un mot de passe ne doit jamais transiter par
// localStorage). Meme principe que l'ancien src/Onboarding.js (LOCAL_STORAGE_KEY/
// readLocalOnboardingAnswers/saveLocalOnboardingAnswers/clearLocalOnboardingAnswers), cle
// DIFFERENTE (forme des reponses incompatible avec l'ancien parcours) pour ne jamais melanger
// les deux pendant la periode de transition.
import { validatePhone } from './phoneUtils';

export const GUIDED_ONBOARDING_LOCAL_KEY = 'betrics_guided_onboarding_pending_v1';

export function readGuidedOnboardingAnswers() {
  try {
    const raw = window.localStorage.getItem(GUIDED_ONBOARDING_LOCAL_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function saveGuidedOnboardingAnswers(reponses) {
  try { window.localStorage.setItem(GUIDED_ONBOARDING_LOCAL_KEY, JSON.stringify(reponses)); } catch { /* ignore */ }
}

export function clearGuidedOnboardingAnswers() {
  try { window.localStorage.removeItem(GUIDED_ONBOARDING_LOCAL_KEY); } catch { /* ignore */ }
}

// Valeurs par defaut d'un jeu de reponses vide -- utilise a la fois pour l'etat initial du
// composant et pour fusionner avec des reponses locales/un profil partiel incomplets (jamais
// `undefined` dans un champ controle).
export function reponsesVides() {
  return {
    firstName: '', lastName: '', username: '',
    country: 'CA', region: '', birthDate: '',
    bookmakers: [], oddsFormat: 'decimal',
    phone: '', marketingConsent: false,
  };
}

// Fusionne (dans cet ordre de priorite) : reponses locales > ligne `profiles` existante > valeurs
// vides. Les reponses locales sont TOUJOURS les plus recentes (derniere frappe de l'utilisateur,
// pas encore synchronisee) -- une ligne `profiles` existante (compte deja authentifie, profil
// partiellement rempli par un essai precedent) sert de repli champ par champ.
export function fusionnerReponses(reponsesLocales, profilExistant) {
  const vides = reponsesVides();
  const p = profilExistant || {};
  const l = reponsesLocales || {};
  return {
    firstName: l.firstName || p.first_name || vides.firstName,
    lastName: l.lastName || p.last_name || vides.lastName,
    username: l.username || p.username || vides.username,
    country: l.country || p.country || vides.country,
    region: l.region || p.region || vides.region,
    birthDate: l.birthDate || p.birth_date || vides.birthDate,
    bookmakers: l.bookmakers || vides.bookmakers,
    oddsFormat: l.oddsFormat || p.odds_format || vides.oddsFormat,
    phone: l.phone || p.phone || vides.phone,
    marketingConsent: l.marketingConsent != null ? l.marketingConsent : (p.marketing_consent || vides.marketingConsent),
  };
}

// Premiere etape incomplete (1, 2 ou 4) a partir d'un jeu de reponses fusionne (voir
// fusionnerReponses) -- 5 si tout le reste est deja rempli. L'etape 3 (bookmakers) est
// INTENTIONNELLEMENT absente de cette fonction : elle est "passable" sans rien cocher, donc
// jamais un point de reprise bloquant -- un utilisateur qui a deja rempli 1/2/4 ne doit jamais
// se retrouver renvoye a l'etape 3 simplement parce qu'il n'a coche aucun bookmaker. Etape 4
// (cotes/ligues) a toujours une valeur par defaut (`oddsFormat` initialise a 'decimal') -- jamais
// bloquante en soi, mais sert quand meme de point de reprise si rien d'autre n'est manquant.
export function premiereEtapeIncomplete(reponses) {
  if (!(reponses.firstName && reponses.lastName && reponses.username)) return 1;
  if (!(reponses.birthDate && reponses.region)) return 2;
  if (!reponses.oddsFormat) return 4;
  return 5;
}

// Ecrit le profil complet sur `profiles` (memes champs que src/ProfileSetup.js aurait ecrits, PLUS
// les champs propres au parcours guide), cree les bookmakers coches (etape 3) et marque profil +
// onboarding completes -- UNIQUE point d'ecriture, appele a la fois par src/GuidedOnboarding.js
// (compte deja authentifie au moment de finir : Google, ou courriel sans confirmation requise) ET
// par src/App.js (application des reponses locales a la premiere connexion APRES une confirmation
// de courriel -- meme chemin que l'ancien src/Onboarding.js pour le meme cas).
//
// `bankroll_style` n'est plus envoye (l'etape a ete remplacee par les bookmakers, voir
// docs/FEATURE_FLAGS.md) -- la colonne `profiles.bankroll_style` reste en place mais inutilisee.
export async function ecrireProfilEtTerminerOnboarding(supabase, userId, reponses) {
  const maintenant = new Date().toISOString();
  // SEUL format jamais enregistre : E.164 (voir src/phoneUtils.js). Le champ est deja valide a ce
  // stade (gate cote UI, src/GuidedOnboarding.js) -- `e164` vaut `null` si le champ etait vide ou,
  // par securite, si une valeur invalide avait quand meme atteint cette fonction (ex. reponses
  // locales perimees d'un essai precedent).
  const { e164: telephone } = validatePhone(reponses.phone, reponses.country);
  const { error } = await supabase.from('profiles').upsert({
    id: userId,
    first_name: (reponses.firstName || '').trim(),
    last_name: (reponses.lastName || '').trim(),
    username: reponses.username,
    country: reponses.country,
    region: reponses.region,
    birth_date: reponses.birthDate,
    odds_format: reponses.oddsFormat,
    currency: reponses.country === 'US' ? 'USD' : 'CAD',
    phone: telephone,
    marketing_consent: !!reponses.marketingConsent,
    marketing_consent_at: reponses.marketingConsent ? maintenant : null,
    profile_completed_at: maintenant,
    onboarding_completed: true,
    onboarding_completed_at: maintenant,
    updated_at: maintenant,
  });
  if (error) return { error };
  return ecrireBookmakersChoisis(supabase, userId, reponses.bookmakers);
}

// Chaque bookmaker coche a l'etape 3 devient DEUX lignes : une preference (`user_bookmakers`,
// pour se souvenir de ce qui a ete choisi) et un compte Bankroll a 0$ immediatement utilisable
// (`bankroll_accounts`, meme mecanisme que l'ancien src/Onboarding.js:finalize()) -- `kind`
// reconnu (voir src/bookmakersCatalog.js) quand il existe, sinon 'other' avec le nom tel quel.
// Aucun depot/solde invente : un compte sans transaction vaut deja 0$ (src/bankrollCalc.js).
async function ecrireBookmakersChoisis(supabase, userId, bookmakers) {
  for (const bm of (bookmakers || [])) {
    const { error: erreurPref } = await supabase.from('user_bookmakers')
      .insert({ user_id: userId, name: bm.name, slug: bm.slug || null, is_custom: !!bm.isCustom });
    if (erreurPref) return { error: erreurPref };
    const { error: erreurCompte } = await supabase.from('bankroll_accounts')
      .insert({ user_id: userId, name: bm.name, kind: bm.kind || 'other' });
    if (erreurCompte) return { error: erreurCompte };
  }
  return { error: null };
}
