// CarteProbabilites.jsx
// Carte « Probabilités du match » de FicheMatchup (Analyses.js), placée sous « Qualité du matchup ».
// Interactive : on choisit une statistique et une ligne ; la carte affiche la probabilité de dépasser
// la ligne, la cote équitable et la distribution complète (0, 1, 2, 3+…).
// Données : public/data/predictions_latest.json, produit chaque matin par predict_daily.py.
import React, { useState } from 'react';
import usePredictions, { trouverPrediction } from '../hooks/usePredictions';

const ORANGE = '#f97316';
const R_TIRS_DEFAUT = 12.5; // dispersion des tirs si le JSON ne la fournit pas

const STATS = [
  { cle: 'points', label: 'Points', unite: ['point', 'points'], lignes: [0.5, 1.5, 2.5], defaut: 0.5, max: 3 },
  { cle: 'tirs', label: 'Tirs', unite: ['tir', 'tirs'], lignes: [1.5, 2.5, 3.5, 4.5], defaut: 2.5, max: 6 },
  { cle: 'buts', label: 'Buts', unite: ['but', 'buts'], lignes: [0.5], defaut: 0.5, max: 2 },
  { cle: 'passes', label: 'Passes', unite: ['passe', 'passes'], lignes: [0.5, 1.5], defaut: 0.5, max: 2 },
  { cle: 'points_an', label: 'Points AN', unite: ['point en AN', 'points en AN'], lignes: [0.5], defaut: 0.5, max: 2 },
];

// Probabilité de chaque valeur 0..max-1, puis « max ou plus » dans la dernière case.
function distribution(moyenne, loi, r, max) {
  const p = [];
  if (loi === 'binomiale_negative') {
    const q = r / (r + moyenne);
    p[0] = Math.pow(q, r);
    for (let k = 1; k < max; k++) p[k] = p[k - 1] * ((k - 1 + r) / k) * (1 - q);
  } else {
    p[0] = Math.exp(-moyenne);
    for (let k = 1; k < max; k++) p[k] = (p[k - 1] * moyenne) / k;
  }
  const somme = p.reduce((a, b) => a + b, 0);
  p[max] = Math.max(0, 1 - somme);
  return p;
}

const couleurProba = (p) => (p >= 0.5 ? '#22c55e' : p >= 0.35 ? '#eab308' : '#888');
const pct = (p) => `${Math.round(p * 100)}%`;
const fr = (x, d = 1) => x.toLocaleString('fr-CA', { minimumFractionDigits: d, maximumFractionDigits: d });
function coteAmericaine(p) {
  const q = Math.min(Math.max(p, 0.001), 0.999);
  return q >= 0.5 ? `-${Math.round((100 * q) / (1 - q))}` : `+${Math.round((100 * (1 - q)) / q)}`;
}
function coteDecimale(p) {
  const q = Math.min(Math.max(p, 0.001), 0.999);
  return (1 / q).toLocaleString('fr-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const sTitre = { color: '#666', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '12px' };
const sMessage = { color: '#666', fontSize: '12px', margin: 0 };
const sPuce = (actif) => ({
  backgroundColor: actif ? ORANGE : '#1a1a1a',
  color: actif ? 'white' : '#888',
  border: `1px solid ${actif ? ORANGE : '#222'}`,
  borderRadius: '8px',
  padding: '5px 10px',
  fontSize: '11px',
  fontWeight: '700',
  cursor: 'pointer',
});

export default function CarteProbabilites({ playerId, playerName, team, opp, dateMatch, pad = '20px' }) {
  const { data, loading, error } = usePredictions();
  const [statCle, setStatCle] = useState('points');
  const [lignes, setLignes] = useState(() => Object.fromEntries(STATS.map((s) => [s.cle, s.defaut])));
  const [info, setInfo] = useState(null); // 'plus' | 'moins' | null : explication ouverte

  const pred = trouverPrediction(data, { playerId, name: playerName, team, opp, date: dateMatch });
  const datesDispo = data?.dates || (data?.date ? [data.date] : []);
  const autreJour = dateMatch && datesDispo.length > 0 && !datesDispo.includes(dateMatch);
  const projectionVeille = pred?.date && data?.date && pred.date > data.date; // match de demain

  const stat = STATS.find((s) => s.cle === statCle);
  const ligne = lignes[statCle];
  const seuil = Math.ceil(ligne); // « plus de 2,5 » = 3 ou plus

  let contenu = null;
  if (pred) {
    const moyenne = pred.attendus[statCle];
    const loi = statCle === 'tirs' ? 'binomiale_negative' : 'poisson';
    const r = data?.modele?.lois?.tirs?.r || R_TIRS_DEFAUT;
    const dist = distribution(moyenne, loi, r, stat.max);
    const pPlus = dist.slice(seuil).reduce((a, b) => a + b, 0);
    const pMoins = 1 - pPlus;
    const pMax = Math.max(...dist);
    const unite = stat.unite[ligne < 1 ? 0 : 1];
    const tuiles = [
      { cle: 'plus', titre: `PLUS DE ${fr(ligne)} ${unite.toUpperCase()}`, texte: `plus de ${fr(ligne)} ${unite}`, p: pPlus, accent: true },
      { cle: 'moins', titre: `MOINS DE ${fr(ligne)} ${unite.toUpperCase()}`, texte: `moins de ${fr(ligne)} ${unite}`, p: pMoins, accent: false },
    ];
    const tInfo = tuiles.find((t) => t.cle === info);

    contenu = (
      <>
        {/* Plus / Moins */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '8px' }}>
          {tuiles.map((c) => (
            <div key={c.titre} style={{ position: 'relative', textAlign: 'center', padding: '12px 6px', backgroundColor: '#1a1a1a', borderRadius: '10px' }}>
              <span
                role="button"
                tabIndex={0}
                aria-label="Explication"
                title="Explication"
                onClick={() => setInfo(info === c.cle ? null : c.cle)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setInfo(info === c.cle ? null : c.cle)}
                style={{
                  position: 'absolute',
                  top: '8px',
                  right: '8px',
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  border: `1px solid ${info === c.cle ? ORANGE : '#444'}`,
                  color: info === c.cle ? ORANGE : '#777',
                  fontSize: '10px',
                  fontWeight: 'bold',
                  fontStyle: 'italic',
                  fontFamily: 'Georgia, serif',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
              >
                i
              </span>
              <div style={{ fontSize: '9px', color: '#666', fontWeight: 'bold', letterSpacing: '0.5px' }}>{c.titre}</div>
              <div style={{ fontSize: '28px', fontWeight: '900', color: c.accent ? couleurProba(c.p) : '#aaa', transition: 'color 0.3s ease' }}>
                {pct(c.p)}
              </div>
              <div style={{ fontSize: '10px', color: '#555' }}>Rentable à {coteAmericaine(c.p)} ou plus ({coteDecimale(c.p)})</div>
            </div>
          ))}
        </div>

        {/* Explication (ouverte par le bouton i) */}
        {tInfo && (
          <div style={{ backgroundColor: '#1a1a1a', border: '1px solid #333', borderRadius: '8px', padding: '10px 12px', fontSize: '11px', color: '#aaa', lineHeight: 1.5, marginBottom: '8px' }}>
            Selon notre modèle, ce joueur a <b style={{ color: 'white' }}>{pct(tInfo.p)}</b> de chances de faire {tInfo.texte}.
            Si votre sportsbook paie <b style={{ color: 'white' }}>{coteAmericaine(tInfo.p)} ({coteDecimale(tInfo.p)})</b> ou plus,
            le pari est rentable à long terme ; en dessous, il ne l'est pas. Cette cote est calculée sans la marge du sportsbook.
          </div>
        )}

        {/* Barre Plus / Moins */}
        <div style={{ height: '6px', backgroundColor: '#1a1a1a', borderRadius: '3px', overflow: 'hidden', marginBottom: '16px' }}>
          <div style={{ width: `${pPlus * 100}%`, height: '100%', backgroundColor: couleurProba(pPlus), transition: 'width 0.4s ease' }} />
        </div>

        {/* Distribution */}
        <div style={{ color: '#666', fontSize: '9px', fontWeight: 'bold', letterSpacing: '0.5px', marginBottom: '6px' }}>
          DISTRIBUTION · {fr(moyenne, 2)} {stat.unite[moyenne >= 2 ? 1 : 0]} attendu{moyenne >= 2 ? 's' : ''}
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '96px', marginBottom: '4px' }}>
          {dist.map((p, k) => {
            const auDessus = k >= seuil;
            return (
              <div key={k} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                <div style={{ fontSize: '9px', color: auDessus ? 'white' : '#666', marginBottom: '3px' }}>{pct(p)}</div>
                <div
                  style={{
                    width: '100%',
                    height: `${Math.max(2, (p / pMax) * 70)}px`,
                    backgroundColor: auDessus ? ORANGE : '#2a2a2a',
                    borderRadius: '4px 4px 0 0',
                    transition: 'height 0.4s ease, background-color 0.3s ease',
                  }}
                />
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: '6px', marginBottom: '10px' }}>
          {dist.map((_, k) => (
            <div key={k} style={{ flex: 1, textAlign: 'center', fontSize: '10px', color: k >= seuil ? ORANGE : '#555', fontWeight: '700' }}>
              {k === stat.max ? `${k}+` : k}
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <div style={{ backgroundColor: '#111', borderRadius: '14px', border: '1px solid #222', padding: pad, marginBottom: '12px' }}>
      <div style={sTitre}>PROBABILITÉS DU MATCH</div>

      {loading ? (
        <p style={sMessage}>Chargement...</p>
      ) : autreJour ? (
        <p style={sMessage}>Les probabilités de ce match seront disponibles la veille du match, en matinée.</p>
      ) : error || !pred ? (
        <p style={sMessage}>Aucune projection : joueur absent de l'alignement ou pas encore assez de matchs joués.</p>
      ) : (
        <>
          {projectionVeille && (
            <p style={{ ...sMessage, marginBottom: '10px' }}>Projection de la veille : mise à jour le matin du match.</p>
          )}
          {/* Choix de la statistique */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
            {STATS.map((s) => (
              <button key={s.cle} onClick={() => setStatCle(s.cle)} style={sPuce(s.cle === statCle)}>
                {s.label}
              </button>
            ))}
          </div>

          {/* Choix de la ligne */}
          {stat.lignes.length > 1 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', marginBottom: '14px' }}>
              <span style={{ color: '#555', fontSize: '10px', fontWeight: 'bold', marginRight: '2px' }}>LIGNE</span>
              {stat.lignes.map((l) => (
                <button key={l} onClick={() => setLignes({ ...lignes, [statCle]: l })} style={sPuce(l === ligne)}>
                  {fr(l)}
                </button>
              ))}
            </div>
          )}
          {stat.lignes.length === 1 && <div style={{ height: '6px' }} />}

          {contenu}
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
