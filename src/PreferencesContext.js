import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from './supabase';

// ===================== Preferences d'affichage (format des cotes) =====================
// Source unique de verite pour src/oddsFormat.js:formatOdds/parseOdds partout dans l'app
// connectee -- jamais une lecture directe de profiles.odds_format ailleurs, toujours via
// usePreferences(). Mise en cache localStorage (lue immediatement au montage, avant meme la
// premiere reponse reseau) pour eviter un flash au format par defaut, puis corrigee par la vraie
// valeur du profil une fois chargee -- et PROPAGEE immediatement (contexte React) a chaque
// changement dans les reglages, sans recharger la page.
//
// Ecoute sa PROPRE souscription supabase.auth.onAuthStateChange (plutot que de recevoir
// `utilisateur` en prop depuis App.js) : decouple entierement ce fournisseur de l'etat interne
// (deja tres charge) d'App.js -- voir son export par defaut, qui enveloppe desormais l'app
// entiere avec ce Provider.
//
// Devise retiree (refonte des Reglages du 5 decembre 2026) : `currency`/`setCurrency` n'existent
// plus ici -- `formatCurrency` (src/oddsFormat.js) n'avait d'ailleurs deja plus aucun appelant
// dans l'app avant ce retrait. `profiles.currency` reste en base (aucune migration), simplement
// plus jamais lue/ecrite depuis ce contexte.

const LOCAL_KEY = 'betrics_preferences_v1';
const DEFAUT = { oddsFormat: 'decimal' };

function lireCache() {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return DEFAUT;
    const parsed = JSON.parse(raw);
    return { oddsFormat: parsed.oddsFormat === 'american' ? 'american' : 'decimal' };
  } catch { return DEFAUT; }
}
function ecrireCache(prefs) {
  try { window.localStorage.setItem(LOCAL_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
}

const PreferencesContext = createContext({ ...DEFAUT, setOddsFormat: () => {} });

export function PreferencesProvider({ children }) {
  const [prefs, setPrefs] = useState(() => lireCache());
  const [utilisateurId, setUtilisateurId] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setUtilisateurId(session?.user?.id ?? null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUtilisateurId(session?.user?.id ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!utilisateurId) return;
    let annule = false;
    (async () => {
      const { data } = await supabase.from('profiles').select('odds_format').eq('id', utilisateurId).single();
      if (annule || !data) return;
      const next = { oddsFormat: data.odds_format === 'american' ? 'american' : 'decimal' };
      setPrefs(next);
      ecrireCache(next);
    })();
    return () => { annule = true; };
  }, [utilisateurId]);

  const appliquer = useCallback((patch) => {
    setPrefs(prev => {
      const next = { ...prev, ...patch };
      ecrireCache(next);
      return next;
    });
    if (utilisateurId) {
      const colonnes = {};
      if (patch.oddsFormat) colonnes.odds_format = patch.oddsFormat;
      supabase.from('profiles').upsert({ id: utilisateurId, ...colonnes, updated_at: new Date().toISOString() });
    }
  }, [utilisateurId]);

  const value = {
    oddsFormat: prefs.oddsFormat,
    setOddsFormat: (v) => appliquer({ oddsFormat: v }),
  };

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
