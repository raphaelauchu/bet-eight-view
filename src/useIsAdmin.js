import { useState, useEffect } from 'react';
import { supabase } from './supabase';

// ===================== Verification d'admin (14 decembre 2026) =====================
// Extrait de src/App.js (18 decembre 2026) pour que src/featureFlags.js:useFeature() puisse
// l'utiliser SANS creer de cycle d'import avec App.js (qui importe lui-meme featureFlags.js pour
// filtrer sa navigation) -- App.js re-exporte `useIsAdmin` depuis ce fichier pour que les imports
// existants (`import { useIsAdmin } from './App'`, voir les tests) continuent de fonctionner.
//
// Remplace la lecture de profiles.is_admin (colonne lisible par le client via un simple select,
// voir l'ancienne migration 20261119_2_profiles_is_admin.sql) par un appel RPC
// public.is_admin() -- security definer, lit UNIQUEMENT la table public.admins (RLS activee,
// AUCUNE policy, revoke all : ni le client ni aucune requete authentifiee ne peut la lire/
// l'ecrire directement, voir supabase/migrations/20261214_admin.sql). `false` par defaut tant
// que la reponse n'est pas revenue -- jamais d'affichage furtif de "Admin" pour un non-admin le
// temps de l'appel reseau -- et sur toute erreur. `data` est compare STRICTEMENT a `true` (jamais
// juste `!!data`) : un mock de test generique qui resout `supabase.rpc(...)` en
// `{ data: [], error: null }` (voir les tests d'integration existants pour get_my_sessions/
// get_my_rank) ne doit jamais etre pris a tort pour un admin (`!![]` vaut `true` en JS).
export function useIsAdmin(utilisateur) {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!utilisateur?.id) { setIsAdmin(false); return undefined; }
    let annule = false;
    supabase.rpc('is_admin').then(({ data }) => {
      if (!annule) setIsAdmin(data === true);
    }).catch(() => { if (!annule) setIsAdmin(false); });
    return () => { annule = true; };
  }, [utilisateur?.id]);
  return isAdmin;
}
