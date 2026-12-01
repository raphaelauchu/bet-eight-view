import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from './supabase';

// ===================== Preferences d'affichage (format des cotes, devise) =====================
// Source unique de verite pour src/oddsFormat.js:formatOdds/parseOdds/formatCurrency partout
// dans l'app connectee -- jamais une lecture directe de profiles.odds_format/currency ailleurs,
// toujours via usePreferences(). Mise en cache localStorage (lue immediatement au montage, avant
// meme la premiere reponse reseau) pour eviter un flash au format par defaut, puis corrigee par
// la vraie valeur du profil une fois chargee -- et PROPAGEE immediatement (contexte React) a
// chaque changement dans les reglages, sans recharger la page.
//
// Ecoute sa PROPRE souscription supabase.auth.onAuthStateChange (plutot que de recevoir
// `utilisateur` en prop depuis App.js) : decouple entierement ce fournisseur de l'etat interne
// (deja tres charge) d'App.js -- voir son export par defaut, qui enveloppe desormais l'app
// entiere avec ce Provider.
//
// Devise : PAR DEFAUT des nouveaux comptes/paris et des totaux affiches -- AUCUNE conversion de
// taux de change nulle part. Si des comptes de bankroll ont deja chacun leur propre devise, cette
// preference ne les modifie jamais (voir src/Bankroll.js) ; des montants dans des devises
// differentes sont affiches chacun dans la leur, jamais additionnes sans l'indiquer.

const LOCAL_KEY = 'betrics_preferences_v1';
const DEFAUT = { oddsFormat: 'decimal', currency: 'CAD' };

function lireCache() {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (!raw) return DEFAUT;
    const parsed = JSON.parse(raw);
    return {
      oddsFormat: parsed.oddsFormat === 'american' ? 'american' : 'decimal',
      currency: parsed.currency === 'USD' ? 'USD' : 'CAD',
    };
  } catch { return DEFAUT; }
}
function ecrireCache(prefs) {
  try { window.localStorage.setItem(LOCAL_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
}

const PreferencesContext = createContext({ ...DEFAUT, setOddsFormat: () => {}, setCurrency: () => {} });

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
      const { data } = await supabase.from('profiles').select('odds_format, currency').eq('id', utilisateurId).single();
      if (annule || !data) return;
      const next = {
        oddsFormat: data.odds_format === 'american' ? 'american' : 'decimal',
        currency: data.currency === 'USD' ? 'USD' : 'CAD',
      };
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
      if (patch.currency) colonnes.currency = patch.currency;
      supabase.from('profiles').upsert({ id: utilisateurId, ...colonnes, updated_at: new Date().toISOString() });
    }
  }, [utilisateurId]);

  const value = {
    oddsFormat: prefs.oddsFormat,
    currency: prefs.currency,
    setOddsFormat: (v) => appliquer({ oddsFormat: v }),
    setCurrency: (v) => appliquer({ currency: v }),
  };

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  return useContext(PreferencesContext);
}
