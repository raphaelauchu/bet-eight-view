// usePredictions.js
// Lit public/data/predictions_latest.json (produit chaque matin par predict_daily.py).
// Un seul téléchargement par session : toutes les fiches partagent le même résultat.
import { useEffect, useState } from 'react';

const URL_PREDICTIONS = '/data/predictions_latest.json';
let cache = null;
let enCours = null;

function charger() {
  if (cache) return Promise.resolve(cache);
  if (!enCours) {
    enCours = fetch(`${URL_PREDICTIONS}?v=${new Date().toISOString().slice(0, 10)}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        cache = data;
        return data;
      })
      .catch((err) => {
        enCours = null;
        throw err;
      });
  }
  return enCours;
}

const normaliser = (s) =>
  (s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/gi, '')
    .toLowerCase();

// Trouve la prédiction d'un joueur : par ID NHL d'abord, sinon par nom (+ équipe si fournie).
export function trouverPrediction(data, { playerId, name, team, opp } = {}) {
  if (!data?.joueurs) return null;
  let p = null;
  if (playerId != null) p = data.joueurs.find((j) => String(j.playerId) === String(playerId));
  if (!p && name) {
    const n = normaliser(name);
    p = data.joueurs.find((j) => normaliser(j.name) === n && (!team || j.team === team));
  }
  if (p && opp && p.opp !== opp) return null; // la prédiction ne concerne pas ce matchup
  return p;
}

export default function usePredictions() {
  const [etat, setEtat] = useState({ data: cache, loading: !cache, error: null });

  useEffect(() => {
    if (cache) return undefined;
    let actif = true;
    charger()
      .then((data) => actif && setEtat({ data, loading: false, error: null }))
      .catch((error) => actif && setEtat({ data: null, loading: false, error }));
    return () => {
      actif = false;
    };
  }, []);

  return etat;
}
