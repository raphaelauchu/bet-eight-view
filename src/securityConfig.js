// ===================== Interrupteur de l'authentification a deux facteurs TOTP (6 decembre
// 2026) =====================
// Meme mecanisme que les autres drapeaux du projet (src/authConfig.js, src/onboardingConfig.js) :
// mise de cote DELIBEREE du TOTP par application (decision produit, pas un retrait) -- rien n'est
// supprime cote code : l'onglet "Authentification a deux facteurs" et ses points d'entree dans
// src/SecurityPage.js (ancienne UI a onglets, toujours presente, voir
// SecurityPageAvecOngletsTotp) restent intacts et se reaffichent tels quels si ce drapeau repasse
// a `true`. La porte MFA a la connexion (aal1 -> aal2, src/App.js + src/TwoFactorChallenge.js)
// N'EST PAS gee par ce drapeau et reste active en permanence : un compte qui aurait deja un
// facteur TOTP verifie (active avant cette mise de cote) continuerait d'etre bloque dessus a
// chaque connexion, flag ou pas -- seule la possibilite d'EN ACTIVER UN NOUVEAU depuis les
// reglages est masquee par ce drapeau.
export const TWO_FACTOR_TOTP_ENABLED = false;

// ===================== Mode liste d'attente avant le lancement (19 decembre 2026) =================
// Actif par DEFAUT (contrairement aux autres drapeaux de ce fichier/src/featureFlags.js, qui sont
// la plupart du temps a `false`) -- c'est l'etat normal avant le lancement public : tout nouvel
// inscrit cree un vrai compte verifie mais voit src/WaitlistPage.js au lieu du dashboard tant que
// `profiles.access_status` (supabase/migrations/20261219_waitlist.sql) n'est pas 'approved'. Coupe
// entierement le portier via REACT_APP_WAITLIST_MODE=false (PAS REACT_APP_FEATURE_WAITLIST_MODE --
// volontairement EN DEHORS du systeme src/featureFlags.js:isFeatureEnabled, dont la semantique
// "admin voit toujours la fonctionnalite" serait inversee ici : un admin doit au contraire
// TOUJOURS CONTOURNER la liste d'attente, jamais la "voir en avant-premiere" comme une feature a
// tester -- ce contournement est gere explicitement cote appelant (src/App.js, compare `isAdmin`
// en plus de `WAITLIST_MODE`), jamais via ce flag seul.
// Fonction (pas une constante precalculee) -- relit `process.env` a CHAQUE appel, meme
// convention de testabilite que src/featureFlags.js:isFeatureEnabled (un test peut ainsi faire
// `process.env.REACT_APP_WAITLIST_MODE = 'false'` dans son `beforeEach` et l'effet est immediat,
// sans devoir re-importer le module).
export function isWaitlistModeEnabled() {
  const override = process.env.REACT_APP_WAITLIST_MODE;
  if (override != null) return override === 'true' || override === '1';
  return true;
}
