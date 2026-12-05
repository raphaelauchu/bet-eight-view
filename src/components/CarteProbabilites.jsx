// CarteProbabilites.jsx
// Carte « Probabilités du match » de FicheMatchup (Analyses.js), placée sous « Qualité du matchup ».
// Données : public/data/predictions_latest.json, produit chaque matin par predict_daily.py.
import React from 'react';
import usePredictions, { trouverPrediction } from '../hooks/usePredictions';

// vert >= 50 %, jaune 25-50 %, gris < 25 %
const couleurProba = (p) => (p >= 0.5 ? '#22c55e' : p >= 0.25 ? '#eab308' : '#888');
const pct = (p) => `${Math.round(p * 100)}%`;
const nombre = (x) => x.toLocaleString('fr-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const GROUPES = [
  { cle: 'points', titre: 'POINTS', seuils: ['1', '2', '3'], libelle: (k) => `${k}+ PT${k === '1' ? '' : 'S'}` },
  { cle: 'tirs', titre: 'TIRS AU BUT', seuils: ['2', '3', '4'], libelle: (k) => `${k}+ TIRS` },
  { cle: 'buts', titre: 'BUTS', seuils: ['1'], libelle: () => '1+ BUT' },
  { cle: 'passes', titre: 'PASSES', seuils: ['1'], libelle: () => '1+ PASSE' },
  { cle: 'points_an', titre: 'AVANTAGE NUMÉRIQUE', seuils: ['1'], libelle: () => '1+ PT EN AN' },
];

const sTitre = { color: '#666', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '12px' };
const sSousTitre = { color: '#888', fontSize: '9px', fontWeight: 'bold', letterSpacing: '0.5px', marginBottom: '6px' };
const sTuile = { textAlign: 'center', padding: '8px 4px', backgroundColor: '#1a1a1a', borderRadius: '7px' };
const sMessage = { color: '#666', fontSize: '12px', margin: 0 };

export default function CarteProbabilites({ playerId, playerName, team, opp, dateMatch, pad = '20px' }) {
  const { data, loading, error } = usePredictions();
  const pred = trouverPrediction(data, { playerId, name: playerName, team, opp });
  const autreJour = data?.date && dateMatch && data.date !== dateMatch;

  // Points, Buts, Passes et AN côte à côte sur une ligne ; Tirs sur la ligne suivante
  const uneLigne = GROUPES.filter((g) => g.seuils.length === 1);

  return (
    <div style={{ backgroundColor: '#111', borderRadius: '14px', border: '1px solid #222', padding: pad, marginBottom: '12px' }}>
      <div style={sTitre}>PROBABILITÉS DU MATCH</div>

      {loading ? (
        <p style={sMessage}>Chargement...</p>
      ) : autreJour ? (
        <p style={sMessage}>Les probabilités de ce match seront calculées le matin du match.</p>
      ) : error || !pred ? (
        <p style={sMessage}>Aucune projection : joueur absent de l'alignement ou pas encore assez de matchs joués.</p>
      ) : (
        <>
          {GROUPES.filter((g) => g.seuils.length > 1).map((g) => (
            <div key={g.cle} style={{ marginBottom: '10px' }}>
              <div style={sSousTitre}>
                {g.titre} <span style={{ color: '#555', fontWeight: 'normal' }}>· {nombre(pred.attendus[g.cle])} attendu{pred.attendus[g.cle] >= 2 ? 's' : ''}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${g.seuils.length}, 1fr)`, gap: '6px' }}>
                {g.seuils.map((k) => {
                  const p = pred.probabilites[g.cle]?.[k];
                  return p == null ? null : (
                    <div key={k} style={sTuile}>
                      <div style={{ fontSize: '15px', fontWeight: '900', color: couleurProba(p) }}>{pct(p)}</div>
                      <div style={{ fontSize: '9px', color: '#555', marginTop: '2px' }}>{g.libelle(k)}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${uneLigne.length}, 1fr)`, gap: '6px', marginBottom: '10px' }}>
            {uneLigne.map((g) => {
              const p = pred.probabilites[g.cle]?.['1'];
              return p == null ? null : (
                <div key={g.cle} style={sTuile}>
                  <div style={{ fontSize: '15px', fontWeight: '900', color: couleurProba(p) }}>{pct(p)}</div>
                  <div style={{ fontSize: '9px', color: '#555', marginTop: '2px' }}>{g.libelle()}</div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {data?.modele && !loading && (
        <div style={{ color: '#555', fontSize: '10px', lineHeight: 1.5, borderTop: '1px solid #1a1a1a', paddingTop: '8px' }}>
          {data.modele.libelle}
          {data.modele.donnees_jusqu_au ? ` Données jusqu'au ${data.modele.donnees_jusqu_au}.` : ''}
        </div>
      )}
    </div>
  );
}