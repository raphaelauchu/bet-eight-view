import { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { useIsAdmin } from './useIsAdmin';

// ===================== Systeme d'interrupteurs (feature flags) -- 14 decembre 2026 ================
// Betrics se concentre sur l'analyse avancee des joueurs et la gestion de bankroll pour la beta et
// le lancement -- le Pool n'est PAS offert aux utilisateurs pour l'instant, mais rien n'est
// supprime : le code, les tables, les migrations et les tests du Pool restent intacts, seulement
// caches derriere le drapeau `pool` ci-dessous. Memes outils pour les futures fonctionnalites
// (outils de pooler, fil d'actualite, autres sports) : ajouter un drapeau ici, jamais une branche
// if() eparpillee dans chaque composant. Voir docs/FEATURE_FLAGS.md pour la marche a suivre
// complete (ajouter un drapeau, aperçu Vercel, regle des migrations additives).
export const FEATURE_FLAGS = {
  // Pools NHL (creation/draft/echanges/classement) -- src/Pool.js et les fichiers PoolXxx.js,
  // tables supabase/migrations/20261030_pools_foundation.sql et suivantes. Pas offert pour le
  // lancement -- livre plus tard derriere ce meme drapeau, sans nouvelle migration de schema.
  pool: false,
  // Outils dedies aux createurs/gestionnaires de pool (classements publics, aide au draft...) --
  // pas encore construits, drapeau reserve pour leur livraison future.
  poolTools: false,
  // Fil d'actualite -- pas encore construit, drapeau reserve.
  newsFeed: false,
  // Parcours guide de configuration du compte (ecran d'accueil anime + 5 etapes, apercu en direct
  // du dashboard, voix IA en anglais) -- src/GuidedOnboarding.js, remplace ProfileSetup +
  // l'onboarding actuel UNIQUEMENT quand ce drapeau est actif (voir src/App.js). Pas encore
  // offert : encore en validation (contenu, voix, design) avant un lancement progressif.
  guidedOnboarding: false,
  // Futurs sports (pas encore construits -- un drapeau par sport le moment venu) :
  // nfl: false,
  // mlb: false,
  // nba: false,
};

// Variable d'environnement qui force un drapeau (ex. REACT_APP_FEATURE_POOL=true) -- permet a un
// apercu Vercel d'activer une fonctionnalite cachee SANS toucher a la valeur par defaut utilisee
// en production (voir docs/FEATURE_FLAGS.md). `REACT_APP_` est le prefixe obligatoire de
// Create React App pour qu'une variable soit exposee au bundle client (voir src/supabase.js pour
// le meme usage) -- inlinee au moment du build, jamais lue dynamiquement a l'exécution.
function envOverride(nom) {
  const valeur = process.env[`REACT_APP_FEATURE_${nom.toUpperCase()}`];
  if (valeur == null) return undefined;
  return valeur === 'true' || valeur === '1';
}

// isFeatureEnabled(nom, { isAdmin }) : vrai si le drapeau (ou sa variable d'environnement) est
// active, OU si l'utilisateur est admin -- un admin voit TOUJOURS toute fonctionnalite cachee
// (apercu), jamais besoin de changer un drapeau pour tester. `isAdmin` doit deja etre resolu
// (voir useIsAdmin : false tant que la reponse du RPC is_admin() n'est pas revenue) -- ne jamais
// passer un isAdmin optimiste avant sa resolution, au risque d'un flash furtif de la fonctionnalite
// cachee pour un non-admin.
export function isFeatureEnabled(nom, { isAdmin = false } = {}) {
  if (isAdmin) return true;
  const override = envOverride(nom);
  if (override !== undefined) return override;
  return !!FEATURE_FLAGS[nom];
}

// useFeature(nom) : version "autonome" d'isFeatureEnabled pour un composant qui n'a pas deja
// `isAdmin` sous la main (ex. le site public non connecte, src/PublicSite.js/Navbar.js) -- lit sa
// propre session Supabase et son propre statut admin. Un composant qui connait deja `isAdmin`
// (ex. src/App.js:AppInner, qui l'utilise par ailleurs pour le menu de profil/la page /admin) doit
// appeler isFeatureEnabled(nom, { isAdmin }) directement plutot que ce hook, pour ne jamais
// dupliquer l'abonnement a onAuthStateChange/l'appel RPC is_admin().
export function useFeature(nom) {
  const [utilisateur, setUtilisateur] = useState(null);
  useEffect(() => {
    let annule = false;
    supabase.auth.getSession().then(({ data: { session } }) => { if (!annule) setUtilisateur(session?.user ?? null); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!annule) setUtilisateur(session?.user ?? null);
    });
    return () => { annule = true; subscription.unsubscribe(); };
  }, []);
  const isAdmin = useIsAdmin(utilisateur);
  return isFeatureEnabled(nom, { isAdmin });
}
