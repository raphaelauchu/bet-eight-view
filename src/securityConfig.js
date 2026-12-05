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
