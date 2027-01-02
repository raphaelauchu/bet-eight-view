import React, { useState, useEffect, useRef, useMemo } from 'react';
import CarteProbabilites from './components/CarteProbabilites';
import { ResponsiveContainer, Tooltip as RechartsTooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, ReferenceLine } from 'recharts';
import { getUrl, getSOGParPeriode, calcSOGPeriode, getGameLogJoueur, calcStatsPeriode, getHitsBlocksParMatch, getShotChartData } from './nhlApi';
import { useSaisonCourante, construireSaisonReg, construireSaisonPO, formatSaisonLabel, formatAnneeCourte, seasonIdDepuisDate } from './season';
import { supabase } from './supabase';
import { getT } from './i18n';
import { USE_LICENSED_NHL_ASSETS } from './brandAssetsConfig';
import { playerAvatarUri, teamCrestUri, TeamJersey, TeamAbbrevText, PlayerHelmet, GoalieMask } from './BrandAssets';
import { useRosterNumber } from './rosterNumbers';
import { useIsMobile, useIsDesktopWide } from './useIsMobile';
import { DropdownPill } from './DropdownPill';
import { BottomSheet } from './BottomSheet';
import usePredictions, { trouverPrediction } from './hooks/usePredictions';

// ===================== Photos de joueurs et logos d'equipe (voir src/brandAssetsConfig.js) ===
// Tant que USE_LICENSED_NHL_ASSETS est a false (aucune licence LNH/NHLPA), aucune URL ne pointe
// vers assets.nhle.com : playerPhotoUrl() et LOGOS_NHL (plus bas) retombent sur des casques /
// badges dessines par Betrics (src/BrandAssets.js). L'ancien code (URLs reelles) reste
// present dans les deux branches, jamais supprime.
export function playerPhotoUrl(seasonId, teamAbbrev, playerId, { goalie } = {}) {
  if (USE_LICENSED_NHL_ASSETS) return `https://assets.nhle.com/mugs/nhl/${seasonId}/${teamAbbrev || 'current'}/${playerId}.png`;
  return playerAvatarUri(teamAbbrev, { goalie });
}

const NHL_ABBREV_TO_SLUG = {
  'ANA': 'anaheim-ducks', 'BOS': 'boston-bruins', 'BUF': 'buffalo-sabres',
  'CGY': 'calgary-flames', 'CAR': 'carolina-hurricanes', 'CHI': 'chicago-blackhawks',
  'COL': 'colorado-avalanche', 'CBJ': 'columbus-blue-jackets', 'DAL': 'dallas-stars',
  'DET': 'detroit-red-wings', 'EDM': 'edmonton-oilers', 'FLA': 'florida-panthers',
  'LAK': 'los-angeles-kings', 'MIN': 'minnesota-wild', 'MTL': 'montreal-canadiens',
  'NSH': 'nashville-predators', 'NJD': 'new-jersey-devils', 'NYI': 'new-york-islanders',
  'NYR': 'new-york-rangers', 'OTT': 'ottawa-senators', 'PHI': 'philadelphia-flyers',
  'PIT': 'pittsburgh-penguins', 'SJS': 'san-jose-sharks', 'SEA': 'seattle-kraken',
  'STL': 'st-louis-blues', 'TBL': 'tampa-bay-lightning', 'TOR': 'toronto-maple-leafs',
  'UTA': 'utah-mammoth', 'VAN': 'vancouver-canucks', 'VGK': 'vegas-golden-knights',
  'WSH': 'washington-capitals', 'WPG': 'winnipeg-jets',
};

function useLineupsDailyFaceoff() {
  const [lineups, setLineups] = useState(null);
  useEffect(() => {
    fetch('https://raw.githubusercontent.com/raphaelauchu/bet-eight-view/main/nhl_lineups.json')
      .then(r => r.json())
      .then(data => setLineups(data.teams))
      .catch(err => console.error('Lineups fetch error:', err));
  }, []);
  return lineups;
}

// Matchs d'aujourd'hui (un seul fetch, independant du calendrier semaine-par-semaine
// d'AnalyseCalendarDefault) -- utilise par WatchlistPanel pour savoir si un favori joue ce
// soir. null = pas encore charge (voir trouverMatchDuSoirFavori, AnalyseCalendarDefault.js).
function useMatchsAujourdhui() {
  const [matchs, setMatchs] = useState(null);
  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const res = await fetch(getUrl(`schedule/${getDateStr(new Date())}`));
        const data = await res.json();
        if (!annule) setMatchs(data.gameWeek?.[0]?.games || []);
      } catch { if (!annule) setMatchs([]); }
    })();
    return () => { annule = true; };
  }, []);
  return matchs;
}
// Vraies URLs de logos LNH, conservees telles quelles -- utilisees uniquement si
// USE_LICENSED_NHL_ASSETS repasse a true (voir derivation de LOGOS_NHL plus bas).
const LOGOS_NHL_REAL = {
  'BOS': 'https://assets.nhle.com/logos/nhl/svg/BOS_light.svg',
  'BUF': 'https://assets.nhle.com/logos/nhl/svg/BUF_light.svg',
  'DET': 'https://assets.nhle.com/logos/nhl/svg/DET_light.svg',
  'FLA': 'https://assets.nhle.com/logos/nhl/svg/FLA_light.svg',
  'MTL': 'https://assets.nhle.com/logos/nhl/svg/MTL_light.svg',
  'OTT': 'https://assets.nhle.com/logos/nhl/svg/OTT_light.svg',
  'TBL': 'https://assets.nhle.com/logos/nhl/svg/TBL_light.svg',
  'TOR': 'https://assets.nhle.com/logos/nhl/svg/TOR_light.svg',
  'CAR': 'https://assets.nhle.com/logos/nhl/svg/CAR_light.svg',
  'CBJ': 'https://assets.nhle.com/logos/nhl/svg/CBJ_light.svg',
  'NJD': 'https://assets.nhle.com/logos/nhl/svg/NJD_light.svg',
  'NYI': 'https://assets.nhle.com/logos/nhl/svg/NYI_light.svg',
  'NYR': 'https://assets.nhle.com/logos/nhl/svg/NYR_light.svg',
  'PHI': 'https://assets.nhle.com/logos/nhl/svg/PHI_light.svg',
  'WSH': 'https://assets.nhle.com/logos/nhl/svg/WSH_light.svg',
  'CHI': 'https://assets.nhle.com/logos/nhl/svg/CHI_light.svg',
  'COL': 'https://assets.nhle.com/logos/nhl/svg/COL_light.svg',
  'DAL': 'https://assets.nhle.com/logos/nhl/svg/DAL_light.svg',
  'MIN': 'https://assets.nhle.com/logos/nhl/svg/MIN_light.svg',
  'NSH': 'https://assets.nhle.com/logos/nhl/svg/NSH_light.svg',
  'STL': 'https://assets.nhle.com/logos/nhl/svg/STL_light.svg',
  'WPG': 'https://assets.nhle.com/logos/nhl/svg/WPG_light.svg',
  'ANA': 'https://assets.nhle.com/logos/nhl/svg/ANA_light.svg',
  'CGY': 'https://assets.nhle.com/logos/nhl/svg/CGY_light.svg',
  'EDM': 'https://assets.nhle.com/logos/nhl/svg/EDM_light.svg',
  'LAK': 'https://assets.nhle.com/logos/nhl/svg/LAK_light.svg',
  'SJS': 'https://assets.nhle.com/logos/nhl/svg/SJS_light.svg',
  'SEA': 'https://assets.nhle.com/logos/nhl/svg/SEA_light.svg',
  'VGK': 'https://assets.nhle.com/logos/nhl/svg/VGK_light.svg',
  'VAN': 'https://assets.nhle.com/logos/nhl/svg/VAN_light.svg',
  'UTA': 'https://assets.nhle.com/logos/nhl/svg/UTA_light.svg',
  'PIT': 'https://assets.nhle.com/logos/nhl/svg/PIT_light.svg',
};

// Badges d'equipe neutres (voir src/BrandAssets.js) tant qu'aucune licence n'existe -- meme
// forme (objet abbrev -> URL d'image) que LOGOS_NHL_REAL, donc chaque usage existant de
// LOGOS_NHL[abbrev] (dizaines d'endroits : matchups, classements, calendrier, recherche...)
// devient automatiquement sans image LNH, sans modifier ces usages un par un.
const LOGOS_NHL = USE_LICENSED_NHL_ASSETS
  ? LOGOS_NHL_REAL
  : Object.fromEntries(Object.keys(LOGOS_NHL_REAL).map(abbrev => [abbrev, teamCrestUri(abbrev)]));

const LIGUES = [
  { id: 'nhl', label: 'NHL', disponible: true, logo: 'https://assets.nhle.com/logos/nhl/svg/NHL_light.svg', description: 'Ligue nationale de hockey' },
  { id: 'nfl', label: 'NFL', disponible: false, logo: 'https://static.www.nfl.com/image/upload/v1554321393/league/nvfr7ogywskqrfaiu38m.svg', description: 'Ligue nationale de football' },
];

// Source de verite de la saison NHL courante : voir ./season.js (useSaisonCourante,
// chargerSaisonCourante, construireSaisonReg/PO, formatSaisonLabel). Plus aucun seasonId ni
// saison de secours ecrits en dur ici.

// Premier match non termine (gameState != OFF/FINAL) au calendrier d'une equipe pour une saison donnee.
async function trouverProchainMatchEquipe(abbrev, saisonId) {
  try {
    const res = await fetch(getUrl(`club-schedule-season/${abbrev}/${saisonId}`));
    const data = await res.json();
    return (data.games || []).find(g => g.gameState !== 'OFF' && g.gameState !== 'FINAL') || null;
  } catch { return null; }
}

// Genere les N derniers seasonId NHL (format AAAAAAAA) a partir d'une saison de depart, la plus recente en premier.
function getSeasonsRecentes(seasonId, count = 3) {
  const anneeDebut = parseInt(seasonId.slice(0, 4), 10);
  return Array.from({ length: count }, (_, i) => {
    const annee = anneeDebut - i;
    return `${annee}${annee + 1}`;
  });
}

// Les stats "featuredStats" de player/landing ne reflètent pas forcement la saison choisie.
// On va plutot chercher dans seasonTotals l'entree qui correspond au seasonId + gameType choisis.
function extraireStatsSaisonJoueur(data, seasonId, gameType) {
  const entries = data.seasonTotals || [];
  return entries.find(s => String(s.season) === String(seasonId) && s.gameTypeId === gameType) || null;
}

const ABBREV_TO_TEAM_ID = {
  'ANA': 24, 'BOS': 6, 'BUF': 7, 'CGY': 20, 'CAR': 12, 'CHI': 16, 'COL': 21, 'CBJ': 29,
  'DAL': 25, 'DET': 17, 'EDM': 22, 'FLA': 13, 'LAK': 26, 'MIN': 30, 'MTL': 8, 'NSH': 18,
  'NJD': 1, 'NYI': 2, 'NYR': 3, 'OTT': 9, 'PHI': 4, 'PIT': 5, 'SJS': 28, 'SEA': 55,
  'STL': 19, 'TBL': 14, 'TOR': 10, 'UTA': 68, 'VAN': 23, 'VGK': 54, 'WSH': 15, 'WPG': 52,
};

// Couleur principale de chaque equipe (approximative, usage decoratif uniquement -- barres de
// comparaison du panneau matchup), memes 32 abbreviations que ABBREV_TO_TEAM_ID ci-dessus.
const COULEURS_EQUIPES = {
  'ANA': '#F47A38', 'BOS': '#FFB81C', 'BUF': '#002654', 'CGY': '#D2001C', 'CAR': '#CC0000',
  'CHI': '#CF0A2C', 'COL': '#6F263D', 'CBJ': '#002654', 'DAL': '#006847', 'DET': '#CE1126',
  'EDM': '#FF4C00', 'FLA': '#C8102E', 'LAK': '#A2AAAD', 'MIN': '#154734', 'MTL': '#AF1E2D',
  'NSH': '#FFB81C', 'NJD': '#CE1126', 'NYI': '#00539B', 'NYR': '#0038A8', 'OTT': '#C52032',
  'PHI': '#F74902', 'PIT': '#FCB514', 'SJS': '#006D75', 'SEA': '#99D9D9', 'STL': '#002F87',
  'TBL': '#002868', 'TOR': '#00205B', 'UTA': '#71AFE5', 'VAN': '#00205B', 'VGK': '#B4975A',
  'WSH': '#C8102E', 'WPG': '#041E42',
};

function couleurEquipe(abbrev, repli) {
  return COULEURS_EQUIPES[abbrev] || repli;
}

// Statuts de blessure Daily Faceoff (voir lineups.py / scrape_team_injuries) : IR, DTD, OUT, GTD.
const STATUT_BLESSURE_CLES = { IR: 'analyse_injury_status_ir', DTD: 'analyse_injury_status_dtd', OUT: 'analyse_injury_status_out', GTD: 'analyse_injury_status_gtd' };
function libelleStatutBlessure(t, code) {
  if (!code) return '';
  const cle = STATUT_BLESSURE_CLES[code];
  return cle ? t(cle) : code;
}

function getStatsRestUrl(fullUrl) {
  const estEnProduction = window.location.hostname !== 'localhost' && !window.location.hostname.includes('github.dev');
  if (estEnProduction) return `/api/nhl?path=${encodeURIComponent(fullUrl)}`;
  return `https://corsproxy.io/?${encodeURIComponent(fullUrl)}`;
}

function buildCayenneExp({ seasonId = seasonIdDepuisDate(), gameType, teamAbbrev, positionCode }) {
  let exp = `seasonId=${seasonId} and gameTypeId=${gameType}`;
  if (teamAbbrev && teamAbbrev !== 'ALL') exp += ` and teamId=${ABBREV_TO_TEAM_ID[teamAbbrev]}`;
  if (positionCode && positionCode !== 'ALL') exp += ` and positionCode="${positionCode}"`;
  return exp;
}

function SelecteurSaisonDiscret({ saison, onChange }) {
  // Options derivees du seasonId courant plutot que d'une liste figee : l'annee suit automatiquement
  // la saison detectee (voir useSaisonCourante), seul le choix reg./playoffs reste manuel.
  const options = [construireSaisonReg(saison.seasonId), construireSaisonPO(saison.seasonId)];
  return (
    <div style={{ display: 'flex', gap: '6px', marginBottom: '14px' }}>
      {options.map(s => (
        <button
          key={s.gameType}
          onClick={() => onChange(s)}
          style={{ padding: '6px 12px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: saison.gameType === s.gameType ? '#f97316' : 'var(--c-1a1a1a)', color: saison.gameType === s.gameType ? 'white' : 'var(--c-888)', fontSize: '11px', fontWeight: saison.gameType === s.gameType ? 'bold' : 'normal' }}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
 
function getDateStr(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
 
function PointsIndicateur({ total, actif }) {
  return (
    <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginTop: '16px' }}>
      {Array(total).fill(null).map((_, i) => (
        <div key={i} style={{ width: i === actif ? '24px' : '8px', height: '8px', borderRadius: '4px', backgroundColor: i === actif ? '#f97316' : 'var(--c-333)', transition: 'all 0.3s' }} />
      ))}
    </div>
  );
}
 
function CarrouselDivisions({ classement }) {
  const [indexActif, setIndexActif] = useState(0);
  const [visible, setVisible] = useState(true);
  const divisions = {};
  classement.forEach(e => {
    const div = e.divisionName || 'Autre';
    if (!divisions[div]) divisions[div] = [];
    divisions[div].push(e);
  });
  const listeDivisions = Object.entries(divisions);
  useEffect(() => {
    if (listeDivisions.length === 0) return;
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => { setIndexActif(prev => (prev + 1) % listeDivisions.length); setVisible(true); }, 300);
    }, 5000);
    return () => clearInterval(interval);
  }, [listeDivisions.length]);
  if (listeDivisions.length === 0) return <div style={{ height: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><p style={{ color: 'var(--c-666)' }}>Chargement...</p></div>;
  const [nomDiv, equipes] = listeDivisions[indexActif];
  return (
    <div>
      <div style={{ opacity: visible ? 1 : 0, transition: 'opacity 0.3s' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '900', color: '#f97316' }}>Division {nomDiv}</h3>
          <span style={{ color: 'var(--c-666)', fontSize: '12px' }}>{indexActif + 1} / {listeDivisions.length}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
          {equipes.slice(0, 10).map((e, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: i === 0 ? 'rgba(249,115,22,0.1)' : 'var(--c-1a1a1a)', borderRadius: '8px', padding: '5px 12px', border: i === 0 ? '1px solid rgba(249,115,22,0.3)' : '1px solid transparent' }}>
              <span style={{ color: i < 3 ? '#f97316' : 'var(--c-555)', fontWeight: 'bold', fontSize: '13px', width: '18px', textAlign: 'center' }}>{i + 1}</span>
              <TeamAbbrevText teamAbbrev={e.teamAbbrev?.default} style={{ fontSize: '13px' }} />
              <span style={{ flex: 1, fontWeight: 'bold', fontSize: '13px' }}>{e.teamAbbrev?.default}</span>
              <span style={{ fontSize: '16px', fontWeight: '900', color: '#f97316' }}>{e.points} pts</span>
            </div>
          ))}
        </div>
      </div>
      <PointsIndicateur total={listeDivisions.length} actif={indexActif} />
    </div>
  );
}
 
function CarrouselMeneurs({ meneurs }) {
  const [indexActif, setIndexActif] = useState(0);
  const [visible, setVisible] = useState(true);
  const categories = [
   { label: 'Top 10 Goals', data: meneurs.buts?.slice(0, 10) || [] },
    { label: 'Top 10 Assists', data: meneurs.passes?.slice(0, 10) || [] },
    { label: 'Top 10 Points', data: meneurs.points?.slice(0, 10) || [] },
  ];
  useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => { setIndexActif(prev => (prev + 1) % 3); setVisible(true); }, 300);
    }, 5000);
    return () => clearInterval(interval);
  }, []);
  const cat = categories[indexActif];
  return (
    <div>
      <div style={{ opacity: visible ? 1 : 0, transition: 'opacity 0.3s' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '900', color: '#f97316' }}>{cat.label}</h3>
          <span style={{ color: 'var(--c-666)', fontSize: '12px' }}>{indexActif + 1} / 3</span>
        </div>
        {cat.data.length === 0 ? <p style={{ color: 'var(--c-666)' }}>Chargement...</p> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {cat.data.map((j, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: i === 0 ? 'rgba(249,115,22,0.1)' : 'var(--c-1a1a1a)', borderRadius: '8px', padding: '5px 12px', border: i === 0 ? '1px solid rgba(249,115,22,0.3)' : '1px solid transparent' }}>
                <span style={{ color: i === 0 ? '#f97316' : 'var(--c-555)', fontWeight: 'bold', fontSize: '13px', width: '18px', textAlign: 'center' }}>{i + 1}</span>
                <TeamAbbrevText teamAbbrev={j.equipe} style={{ fontSize: '14px' }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold', fontSize: '13px' }}>{j.nom}</div>
                  <div style={{ color: 'var(--c-666)', fontSize: '11px' }}>{j.equipe} · {j.position}</div>
                </div>
                <span style={{ fontSize: '14px', fontWeight: '900', color: '#f97316' }}>{j.valeur}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <PointsIndicateur total={3} actif={indexActif} />
    </div>
  );
}
 
function CarteJoueurLigne({ joueur, onSelect, estChaud, isMobile }) {
  const taille = isMobile ? 40 : 48;
  return (
    <div
      onClick={() => onSelect(joueur)}
      style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', border: estChaud ? '1px solid #f97316' : '1px solid var(--c-222)', padding: isMobile ? '8px 4px' : '10px 8px', textAlign: 'center', cursor: 'pointer', position: 'relative', flex: 1, minWidth: isMobile ? '60px' : '80px' }}
      onMouseEnter={e => e.currentTarget.style.borderColor = '#f97316'}
      onMouseLeave={e => e.currentTarget.style.borderColor = estChaud ? '#f97316' : 'var(--c-222)'}
    >
      {estChaud && (
        <div style={{ position: 'absolute', top: '-7px', right: '-3px', backgroundColor: '#f97316', borderRadius: '8px', padding: '1px 5px', fontSize: '8px', fontWeight: 'bold', color: 'white' }}>HOT</div>
      )}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '4px' }}>
        <TeamJersey teamAbbrev={joueur.equipe} name={joueur.nom} number={joueur.numero} size={taille} alt={joueur.nom} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-around' }}>
        <div>
          <div style={{ fontSize: '11px', fontWeight: '900', color: joueur.goals != null ? '#f97316' : 'var(--c-444)' }}>{joueur.goals ?? '-'}</div>
          <div style={{ fontSize: '8px', color: 'var(--c-555)' }}>B</div>
        </div>
        <div>
          <div style={{ fontSize: '11px', fontWeight: '900', color: joueur.assists != null ? 'var(--color-text)' : 'var(--c-444)' }}>{joueur.assists ?? '-'}</div>
          <div style={{ fontSize: '8px', color: 'var(--c-555)' }}>A</div>
        </div>
        <div>
          <div style={{ fontSize: '11px', fontWeight: '900', color: joueur.points != null ? 'var(--color-text)' : 'var(--c-444)' }}>{joueur.points ?? '-'}</div>
          <div style={{ fontSize: '8px', color: 'var(--c-555)' }}>PTS</div>
        </div>
      </div>
    </div>
  );
}
 
function SectionGardien({ gardien, onSelect }) {
  if (!gardien) return null;
  return (
    <div onClick={() => onSelect(gardien)} style={{ backgroundColor: 'rgba(249,115,22,0.05)', borderRadius: '12px', border: '1px solid rgba(249,115,22,0.2)', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }}>
      <TeamJersey teamAbbrev={gardien.equipe} name={gardien.nom} number={gardien.numero} size={44} alt={gardien.nom} />
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: '10px', color: '#f97316', fontWeight: 'bold', marginBottom: '2px', textTransform: 'uppercase', letterSpacing: '1px' }}>Gardien partant</div>
        <div style={{ fontSize: '15px', fontWeight: '900', color: 'var(--c-white)', marginBottom: '2px' }}>{gardien.nom}</div>
        <div style={{ fontSize: '11px', color: 'var(--c-666)' }}>#{gardien.numero}</div>
      </div>
      <div style={{ display: 'flex', gap: '16px' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '18px', fontWeight: '900', color: '#f97316' }}>{gardien.gaa ?? '-'}</div>
          <div style={{ fontSize: '10px', color: 'var(--c-666)' }}>GAA</div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '18px', fontWeight: '900', color: 'var(--c-white)' }}>{gardien.svp ?? '-'}</div>
          <div style={{ fontSize: '10px', color: 'var(--c-666)' }}>SV%</div>
        </div>
      </div>
      <span style={{ color: '#f97316', fontSize: '12px' }}>→</span>
    </div>
  );
}
 
function trouverJoueurParNomDF(joueurs, nomDF) {
  if (!nomDF) return null;
  const nomLower = nomDF.toLowerCase();
  const parties = nomLower.split(' ');
  const prenomDF = parties[0];
  const nomFamilleDF = parties[parties.length - 1];
  let trouve = joueurs.find(j => j.nom.toLowerCase() === nomLower);
  if (trouve) return trouve;
  trouve = joueurs.find(j => j.nom.toLowerCase().includes(nomFamilleDF));
  if (trouve) return trouve;
  if (prenomDF.length > 4) {
    trouve = joueurs.find(j => j.nom.toLowerCase().includes(prenomDF));
    if (trouve) return trouve;
  }
  return null;
}

// Patineurs presents dans l'alignement Daily Faceoff de l'equipe (trios + paires de defenseurs).
// Retourne null si l'alignement n'est pas disponible ou si trop peu de noms ont ete reconnus :
// on affiche alors tout le roster, comme avant.
function patineursAlignesDF(joueurs, abbrev, lineupDF) {
  const dfData = lineupDF?.[NHL_ABBREV_TO_SLUG[abbrev]];
  if (!dfData?.forwards && !dfData?.defence) return null;
  const noms = [
    ...Object.values(dfData.forwards || {}).flatMap(l => [l.LW, l.C, l.RW]),
    ...Object.values(dfData.defence || {}).flatMap(p => [p.LD, p.RD]),
  ].filter(Boolean);
  const patineurs = joueurs.filter(j => j.position !== 'G');
  const ids = new Set(noms.map(n => trouverJoueurParNomDF(patineurs, n)?.id).filter(Boolean));
  return ids.size >= 10 ? patineurs.filter(j => ids.has(j.id)) : null;
}

// Determine le gardien partant a partir des lineups Daily Faceoff (si disponibles), sinon
// retombe sur le premier gardien du roster/boxscore.
function trouverGardienPartant(joueurs, abbrev, lineupDF) {
  const gardienRoster = joueurs.find(j => j.position === 'G') || null;
  const nomDF = lineupDF?.[NHL_ABBREV_TO_SLUG[abbrev]]?.goalies?.[0];
  if (!nomDF) return gardienRoster;
  return trouverJoueurParNomDF(joueurs, nomDF) || gardienRoster;
}

// Categories de "lignes maison" : uniquement les stats pour lesquelles getGameLogJoueur (nhlApi.js)
// expose de vraies valeurs par match dans la reponse NHL (goals/assists/points/shots). hits et
// blockedShots ne sont PAS retournes par cet endpoint (toujours 0) : ces categories sont donc
// volontairement absentes, faute de donnees historiques par match fiables.
const CATEGORIES_LIGNES_MAISON = [
  { cle: 'SOG', label: 'Tirs', champ: 'shots', couleur: '#3b82f6' },
  { cle: 'GOAL', label: 'Buts', champ: 'goals', couleur: '#22c55e' },
  { cle: 'AST', label: 'Passes', champ: 'assists', couleur: '#a78bfa' },
  { cle: 'PTS', label: 'Points', champ: 'points', couleur: '#f97316' },
];

// Ligne "maison" calculee a partir des vraies stats du joueur (pas une cote de bookmaker) : moyenne
// du champ sur les L10 derniers matchs, arrondie a la demi-unite la plus proche (= le "edge" affiche
// en badge), plus les moyennes reelles L5/L10/Szn (Szn = tout le game log recu, deja limite a la
// saison en cours par l'API) et un mini historique pour la sparkline. Necessite au moins 5 matchs.
function calcLigneMaison(gameLog, champ) {
  if (!gameLog || gameLog.length < 5) return null;
  const l10 = gameLog.slice(0, Math.min(10, gameLog.length));
  const l5 = gameLog.slice(0, 5);
  const moyenne = matchs => matchs.reduce((s, g) => s + (g[champ] || 0), 0) / matchs.length;
  const moyenneL5 = moyenne(l5);
  const moyenneL10 = moyenne(l10);
  const moyenneSzn = moyenne(gameLog);
  const ligne = Math.round(moyenneL10 * 2) / 2;
  const tauxAtteinte = matchs => matchs.filter(g => (g[champ] || 0) > ligne).length / matchs.length;
  const r5 = tauxAtteinte(l5);
  const r10 = tauxAtteinte(l10);
  const historique = l10.map(g => g[champ] || 0).reverse();
  return { ligne, moyenneL5, moyenneL10, moyenneSzn, r5, r10, score: (r5 + r10) / 2, historique };
}

// Compare une moyenne de periode a sa reference (moyenne saison) pour en deduire une tendance :
// vert si nettement au-dessus (>=15%), rouge si nettement en-dessous (<=15%), gris sinon. Meme
// logique de seuil "relatif" que couleurTendance (taux d'atteinte) ailleurs dans l'app.
// Compare une moyenne a la ligne maison calculee (o[ligne]) : vert si elle l'atteint ou la depasse,
// rouge sinon. Utilisee pour L5, L10 et Szn.
function couleurVsLigne(valeur, ligne) {
  return valeur >= ligne ? 'var(--color-positive)' : 'var(--color-negative)';
}

// Mini sparkline (derniers matchs de la periode, du plus ancien au plus recent) : pas d'axes ni de
// legende, juste la tendance visuelle, dans le meme esprit que les graphiques de tendance (recharts)
// deja utilises ailleurs dans l'app mais compacte pour tenir dans une ligne de liste.
function MiniSparkline({ valeurs, couleur = '#f97316', largeur = 56, hauteur = 22 }) {
  if (!valeurs || valeurs.length < 2) return <div style={{ width: largeur, height: hauteur, flexShrink: 0 }} />;
  const max = Math.max(...valeurs, 1);
  const min = Math.min(...valeurs, 0);
  const ecart = max - min || 1;
  const pas = largeur / (valeurs.length - 1);
  const points = valeurs.map((v, i) => `${(i * pas).toFixed(1)},${(hauteur - ((v - min) / ecart) * hauteur).toFixed(1)}`).join(' ');
  return (
    <svg width={largeur} height={hauteur} viewBox={`0 0 ${largeur} ${hauteur}`} style={{ flexShrink: 0 }}>
      <polyline points={points} fill="none" stroke={couleur} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// Ligne joueur "ligne maison" : badge "edge" calcule (o[ligne]) + sparkline des derniers matchs +
// moyennes reelles L5/L10/Szn colorees selon la tendance vs la moyenne saison. Libelle explicite
// pour ne jamais laisser croire a une vraie cote de bookmaker.
function CarteLigneMaison({ joueur, ligneMaison, couleurCategorie, onSelect, isMobile, isFavorite, onToggleFavorite }) {
  return (
    <div
      onClick={() => onSelect(joueur)}
      style={{ backgroundColor: 'var(--c-111)', borderRadius: '10px', border: '1px solid var(--c-222)', padding: '10px 12px', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', marginBottom: '6px' }}
      onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(249,115,22,0.4)'}
      onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--c-222)'}
    >
      {onToggleFavorite && (
        <button
          onClick={e => { e.stopPropagation(); onToggleFavorite('player', String(joueur.id)); }}
          aria-label={isFavorite ? 'Retirer de la liste de suivi' : 'Ajouter a la liste de suivi'}
          title={isFavorite ? 'Retirer de la liste de suivi' : 'Ajouter a la liste de suivi'}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px', flexShrink: 0, minWidth: '28px', minHeight: '28px' }}
        >
          <IconStarSmall filled={!!isFavorite} size={14} />
        </button>
      )}
      <span style={{ backgroundColor: 'rgba(34,197,94,0.15)', color: 'var(--color-positive)', border: '1px solid rgba(34,197,94,0.4)', borderRadius: '999px', padding: '3px 7px', fontSize: '10px', fontWeight: '900', flexShrink: 0 }}>o{ligneMaison.ligne}</span>
      {joueur.position === 'G'
        ? <GoalieMask teamAbbrev={joueur.equipe} size={isMobile ? 32 : 38} alt={joueur.nom} />
        : <PlayerHelmet teamAbbrev={joueur.equipe} size={isMobile ? 32 : 38} alt={joueur.nom} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: isMobile ? '11px' : '12px', fontWeight: 'bold', color: 'var(--c-white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{joueur.nom}</div>
        <div style={{ fontSize: '10px', color: 'var(--c-666)' }}>#{joueur.numero}</div>
      </div>
      <MiniSparkline valeurs={ligneMaison.historique} couleur={couleurCategorie} />
      <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
        <div style={{ textAlign: 'center', width: '22px' }}>
          <div style={{ fontSize: '11px', fontWeight: '900', color: couleurVsLigne(ligneMaison.moyenneL5, ligneMaison.ligne) }}>{ligneMaison.moyenneL5.toFixed(1)}</div>
          <div style={{ fontSize: '8px', color: 'var(--c-555)' }}>L5</div>
        </div>
        <div style={{ textAlign: 'center', width: '22px' }}>
          <div style={{ fontSize: '11px', fontWeight: '900', color: couleurVsLigne(ligneMaison.moyenneL10, ligneMaison.ligne) }}>{ligneMaison.moyenneL10.toFixed(1)}</div>
          <div style={{ fontSize: '8px', color: 'var(--c-555)' }}>L10</div>
        </div>
        <div style={{ textAlign: 'center', width: '22px' }}>
          <div style={{ fontSize: '11px', fontWeight: '900', color: couleurVsLigne(ligneMaison.moyenneSzn, ligneMaison.ligne) }}>{ligneMaison.moyenneSzn.toFixed(1)}</div>
          <div style={{ fontSize: '8px', color: 'var(--c-555)' }}>Szn</div>
        </div>
      </div>
    </div>
  );
}

// Lignes calculees maison (Tirs/Buts/Passes/Points), en deux colonnes (une par equipe). A partir du
// vrai game log de chaque joueur (getGameLogJoueur), calcule une ligne de reference par categorie et
// la met en cache par categorie pour eviter de refetcher a chaque changement d'onglet.
function SectionLignesMaison({ roster1, roster2, abbrev1, abbrev2, nom1, nom2, onSelect, isMobile, lineupDF, filtrerAlignement, watchlist, onToggleFavorite }) {
  const seasonId = useSaisonCourante();
  const [categorieActive, setCategorieActive] = useState('SOG');
  const [cache, setCache] = useState({});
  const [enChargement, setEnChargement] = useState({});

  // Avant le match : seulement les joueurs de l'alignement Daily Faceoff (blesses et reservistes exclus).
  const alignes1 = filtrerAlignement ? patineursAlignesDF(roster1, abbrev1, lineupDF) : null;
  const alignes2 = filtrerAlignement ? patineursAlignesDF(roster2, abbrev2, lineupDF) : null;
  const patineurs1 = alignes1 || roster1.filter(j => j.position !== 'G');
  const patineurs2 = alignes2 || roster2.filter(j => j.position !== 'G');

  useEffect(() => {
    if (cache[categorieActive] || enChargement[categorieActive]) return;
    if (patineurs1.length === 0 && patineurs2.length === 0) return;
    const categorie = CATEGORIES_LIGNES_MAISON.find(c => c.cle === categorieActive);
    setEnChargement(prev => ({ ...prev, [categorieActive]: true }));
    (async () => {
      const tousJoueurs = [...patineurs1, ...patineurs2];
      const resultats = {};
      for (let i = 0; i < tousJoueurs.length; i += 5) {
        const batch = tousJoueurs.slice(i, i + 5);
        const batchRes = await Promise.all(batch.map(async (j) => {
          try {
            const gameLog = await getGameLogJoueur(j.id, 2, seasonId);
            const ligneMaison = calcLigneMaison(gameLog, categorie.champ);
            return ligneMaison ? { id: j.id, ligneMaison } : null;
          } catch { return null; }
        }));
        batchRes.filter(Boolean).forEach(({ id, ligneMaison }) => { resultats[id] = ligneMaison; });
      }
      setCache(prev => ({ ...prev, [categorieActive]: resultats }));
      setEnChargement(prev => ({ ...prev, [categorieActive]: false }));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categorieActive, roster1, roster2, seasonId]);

  const lignesCategorie = cache[categorieActive] || null;
  const chargementCategorie = !!enChargement[categorieActive];
  const couleurCategorieActive = CATEGORIES_LIGNES_MAISON.find(c => c.cle === categorieActive)?.couleur;

  const colonneEquipe = (patineurs, abbrev, nom) => {
    const avecLigne = lignesCategorie ? patineurs.filter(j => lignesCategorie[j.id]).sort((a, b) => {
      const la = lignesCategorie[a.id], lb = lignesCategorie[b.id];
      return (lb.moyenneL5 - la.moyenneL5) || (lb.moyenneL10 - la.moyenneL10) || (lb.moyenneSzn - la.moyenneSzn);
    }) : [];
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', paddingBottom: '6px', borderBottom: '2px solid #f97316' }}>
          <TeamAbbrevText teamAbbrev={abbrev} style={{ fontSize: '12px' }} />
          <h3 style={{ margin: 0, fontSize: '13px', fontWeight: '900', color: 'var(--c-white)' }}>{nom}</h3>
        </div>
        {avecLigne.length === 0 ? (
          <p style={{ color: 'var(--c-555)', fontSize: '11px', textAlign: 'center', padding: '10px 0' }}>Aucune donnée disponible.</p>
        ) : avecLigne.map(j => (
          <CarteLigneMaison
            key={j.id} joueur={j} ligneMaison={lignesCategorie[j.id]} couleurCategorie={couleurCategorieActive}
            onSelect={onSelect} isMobile={isMobile}
            isFavorite={(watchlist || []).some(w => w.kind === 'player' && w.ref_id === String(j.id))}
            onToggleFavorite={onToggleFavorite}
          />
        ))}
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: '4px', marginBottom: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
        {CATEGORIES_LIGNES_MAISON.map(cat => (
          <button key={cat.cle} onClick={() => setCategorieActive(cat.cle)} style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: categorieActive === cat.cle ? cat.couleur : 'var(--c-0d0d0d)', color: categorieActive === cat.cle ? 'white' : 'var(--c-666)', fontSize: '11px', fontWeight: '700' }}>{cat.label}</button>
        ))}
      </div>
      <div style={{ fontSize: '10px', color: 'var(--c-555)', marginBottom: '14px' }}>
        Lignes maison calculées à partir de la moyenne des 10 derniers matchs (données réelles, pas des cotes de bookmaker).
        {filtrerAlignement && (alignes1 && alignes2
          ? ' Joueurs de l\'alignement prévu (Daily Faceoff).'
          : ' Alignement non confirmé pour une équipe : tout son roster est affiché.')}
      </div>
      {chargementCategorie ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '20px 0' }}>Calcul des tendances...</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '20px' }}>
          {colonneEquipe(patineurs1, abbrev1, nom1)}
          {colonneEquipe(patineurs2, abbrev2, nom2)}
        </div>
      )}
    </div>
  );
}

// Vue "aperçu du matchup" (tête-à-tête) : logos + cotes + comparaison des gardiens partants +
// cartes joueurs condensées des deux équipes, cliquables vers FicheJoueur.
function ApercuMatchup({ match, lineupDF, onSelectJoueur, onBack, watchlist, onToggleFavorite, showBackButton = true }) {
  const isMobile = useIsMobile();
  const [roster1, setRoster1] = useState([]);
  const [roster2, setRoster2] = useState([]);
  const [chargement, setChargement] = useState(true);
  const chargementLance = useRef(false);

  const abbrev1 = match.awayTeam?.abbrev;
  const abbrev2 = match.homeTeam?.abbrev;
  const nom1 = match.awayTeam?.commonName?.default || abbrev1;
  const nom2 = match.homeTeam?.commonName?.default || abbrev2;

  async function chargerStatsEnBatch(joueurs, setRoster) {
    const batchSize = 5;
    const result = [...joueurs];
    for (let i = 0; i < joueurs.length; i += batchSize) {
      const batch = joueurs.slice(i, i + batchSize);
      const stats = await Promise.all(batch.map(async (j) => {
        try {
          const res = await fetch(getUrl(`player/${j.id}/landing`));
          const data = await res.json();
          const saisonJoueur = data.featuredStats?.regularSeason?.subSeason;
          const isGardien = j.position === 'G';
          return { ...j, goals: isGardien ? null : (saisonJoueur?.goals ?? 0), assists: isGardien ? null : (saisonJoueur?.assists ?? 0), points: isGardien ? null : (saisonJoueur?.points ?? 0), gaa: isGardien ? (saisonJoueur?.goalsAgainstAvg?.toFixed(2) ?? '-') : null, svp: isGardien ? (saisonJoueur?.savePctg ? (saisonJoueur.savePctg * 100).toFixed(1) + '%' : '-') : null };
        } catch { return j; }
      }));
      stats.forEach((s, idx) => { result[i + idx] = s; });
      setRoster([...result]);
    }
  }

  async function chargerDepuisRoster() {
    const [r1, r2] = await Promise.all([fetch(getUrl(`roster/${abbrev1}/current`)), fetch(getUrl(`roster/${abbrev2}/current`))]);
    const [d1, d2] = await Promise.all([r1.json(), r2.json()]);
    const fmt = (data, equipe) => [...(data.forwards || []), ...(data.defensemen || []), ...(data.goalies || [])].map(j => ({ id: j.id, nom: `${j.firstName?.default || ''} ${j.lastName?.default || ''}`.trim(), numero: j.sweaterNumber || '', position: j.positionCode || '', equipe, ligne: null, goals: null, assists: null, points: null, gaa: null, svp: null }));
    return { j1: fmt(d1, abbrev1), j2: fmt(d2, abbrev2) };
  }

  async function chargerRosters() {
    setChargement(true);
    try {
      const gameId = match.id;
      let joueurs1 = [], joueurs2 = [];
      try {
        const res = await fetch(getUrl(`gamecenter/${gameId}/boxscore`));
        const data = await res.json();
        const awayRaw = [...(data.playerByGameStats?.awayTeam?.forwards || []), ...(data.playerByGameStats?.awayTeam?.defense || []), ...(data.playerByGameStats?.awayTeam?.goalies || [])];
        const homeRaw = [...(data.playerByGameStats?.homeTeam?.forwards || []), ...(data.playerByGameStats?.homeTeam?.defense || []), ...(data.playerByGameStats?.homeTeam?.goalies || [])];
        if (awayRaw.length > 0) {
          const fmt = (joueurs, equipe) => joueurs.map(j => ({ id: j.playerId || j.id, nom: j.name?.default || `${j.firstName?.default || j.firstName || ''} ${j.lastName?.default || j.lastName || ''}`.trim() || 'Joueur', numero: j.sweaterNumber || j.jerseyNumber || '', position: j.position || j.positionCode || '', equipe, ligne: j.lineNumber || null, goals: null, assists: null, points: null, gaa: null, svp: null })).filter(j => j.id && j.nom !== 'Joueur');
          joueurs1 = fmt(awayRaw, abbrev1);
          joueurs2 = fmt(homeRaw, abbrev2);
        }
      } catch (e) { }
      if (joueurs1.length === 0) { const fallback = await chargerDepuisRoster(); joueurs1 = fallback.j1; joueurs2 = fallback.j2; }
      setRoster1(joueurs1); setRoster2(joueurs2);
      setChargement(false);
      chargerStatsEnBatch(joueurs1, setRoster1);
      chargerStatsEnBatch(joueurs2, setRoster2);
    } catch (err) {
      console.error(err);
      try { const fallback = await chargerDepuisRoster(); setRoster1(fallback.j1); setRoster2(fallback.j2); chargerStatsEnBatch(fallback.j1, setRoster1); chargerStatsEnBatch(fallback.j2, setRoster2); } catch (e) { }
      setChargement(false);
    }
  }

  useEffect(() => {
    if (chargementLance.current) return;
    chargementLance.current = true;
    chargerRosters();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const gardien1 = trouverGardienPartant(roster1, abbrev1, lineupDF);
  const gardien2 = trouverGardienPartant(roster2, abbrev2, lineupDF);

  return (
    <div>
      {showBackButton && (
        <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#f97316', fontSize: '13px', fontWeight: 'bold', cursor: 'pointer', padding: 0, marginBottom: '18px' }}>← Retour</button>
      )}

      <div style={{ marginBottom: '20px' }}>
        <div style={{ fontSize: '10px', color: 'var(--c-666)', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>Gardiens partants</div>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px' }}>
          <SectionGardien gardien={gardien1} onSelect={onSelectJoueur} />
          <SectionGardien gardien={gardien2} onSelect={onSelectJoueur} />
        </div>
      </div>

      {chargement ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '20px 0' }}>Chargement des alignements...</p>
      ) : (
        <SectionLignesMaison roster1={roster1} roster2={roster2} abbrev1={abbrev1} abbrev2={abbrev2} nom1={nom1} nom2={nom2} onSelect={onSelectJoueur} isMobile={isMobile} lineupDF={lineupDF} filtrerAlignement={!['OFF', 'FINAL'].includes(match?.gameState)} watchlist={watchlist} onToggleFavorite={onToggleFavorite} />
      )}
    </div>
  );
}

function AlignementEquipe({ abbrev, nom, logo, joueurs, onSelect, isMobile, lineupDF }) {
  const forwards = joueurs.filter(j => ['L', 'C', 'R', 'LW', 'RW', 'F'].includes(j.position));
  const defenseurs = joueurs.filter(j => ['D', 'LD', 'RD'].includes(j.position));
  const gardiens = joueurs.filter(j => j.position === 'G');
  const gardienPartant = gardiens[0] || null;
  // Matching Daily Faceoff
  const slug = NHL_ABBREV_TO_SLUG[abbrev];
  const dfData = lineupDF?.[slug];

  const trouverJoueur = (nomDF) => {
  if (!nomDF) return null;
  const nomLower = nomDF.toLowerCase();
  const parties = nomDF.toLowerCase().split(' ');
  const prenomDF = parties[0];
  const nomFamilleDF = parties[parties.length - 1];
  
  // 1. Match exact complet
  let trouve = joueurs.find(j => j.nom.toLowerCase() === nomLower);
  if (trouve) return trouve;
  
  // 2. Match nom de famille seul d'abord
  trouve = joueurs.find(j => j.nom.toLowerCase().includes(nomFamilleDF));
  if (trouve) return trouve;

  // 3. Match prénom seul (si > 4 lettres)
  if (prenomDF.length > 4) {
    trouve = joueurs.find(j => j.nom.toLowerCase().includes(prenomDF));
    if (trouve) return trouve;
  }
  
  // 3. Match nom de famille seulement (si > 4 lettres)
  if (nomFamilleDF.length > 4) {
    trouve = joueurs.find(j => j.nom.toLowerCase().includes(nomFamilleDF));
    if (trouve) return trouve;
  }
  
  return null;
};

  const lignesDF = dfData?.forwards ?
    Object.entries(dfData.forwards).map(([key, line]) => [
      trouverJoueur(line.LW),
      trouverJoueur(line.C),
      trouverJoueur(line.RW),
    ].filter(Boolean)).filter(l => l.length > 0) : null;

  const gardienDF = dfData?.goalies?.[0] ?
    trouverJoueur(dfData.goalies[0]) || gardienPartant : gardienPartant;
 
  const lignes = [];
  if (forwards.some(j => j.ligne)) {
    const parLigne = {};
    forwards.forEach(j => { const l = j.ligne || 99; if (!parLigne[l]) parLigne[l] = []; parLigne[l].push(j); });
    Object.keys(parLigne).sort((a, b) => Number(a) - Number(b)).forEach(l => lignes.push(parLigne[l]));
  } else {
    for (let i = 0; i < Math.min(forwards.length, 12); i += 3) lignes.push(forwards.slice(i, i + 3));
  }
 const pairesDF = dfData?.defence ?
    Object.entries(dfData.defence).map(([key, pair]) => [
      trouverJoueur(pair.LD),
      trouverJoueur(pair.RD),
    ].filter(Boolean)).filter(p => p.length > 0) : null;
  const paires = [];
  if (defenseurs.some(j => j.ligne)) {
    const parPaire = {};
    defenseurs.forEach(j => { const l = j.ligne || 99; if (!parPaire[l]) parPaire[l] = []; parPaire[l].push(j); });
    Object.keys(parPaire).sort((a, b) => Number(a) - Number(b)).forEach(l => paires.push(parPaire[l]));
  } else {
    for (let i = 0; i < Math.min(defenseurs.length, 6); i += 2) paires.push(defenseurs.slice(i, i + 2));
  }
 
  const joueurChaud = forwards.reduce((max, j) => (j.points || 0) > (max?.points || 0) ? j : max, null);
 
  return (
    <div style={{ marginBottom: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '2px solid #f97316' }}>
        <TeamAbbrevText teamAbbrev={abbrev} style={{ fontSize: '20px' }} />
        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '900', color: 'var(--c-white)' }}>{nom}</h3>
      </div>
      <div style={{ marginBottom: '14px' }}>
        <SectionGardien gardien={gardienDF} onSelect={onSelect} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px', alignItems: 'stretch' }}>
        <div>
          <div style={{ fontSize: '10px', color: 'var(--c-666)', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>Attaquants</div>
          {(lignesDF || lignes).map((ligne, li) => (
            <div key={li} style={{ marginBottom: '8px' }}>
              <div style={{ fontSize: '9px', color: 'var(--c-555)', marginBottom: '4px' }}>Line {li + 1} · {ligne.reduce((s, j) => s + (j.points || 0), 0)} pts</div>
              <div style={{ display: 'flex', gap: '4px' }}>
                {ligne.map((j, i) => <CarteJoueurLigne key={i} joueur={j} onSelect={onSelect} estChaud={joueurChaud?.id === j.id && (j.points || 0) > 0} isMobile={isMobile} />)}
              </div>
            </div>
          ))}
        </div>
        <div>
          <div style={{ fontSize: '10px', color: 'var(--c-666)', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>Defenseurs</div>
          {(pairesDF || paires).map((paire, pi) => (
            <div key={pi} style={{ marginBottom: '8px' }}>
              <div style={{ fontSize: '9px', color: 'var(--c-555)', marginBottom: '4px' }}>Paire {pi + 1}</div>
              <div style={{ display: 'flex', gap: '4px' }}>
                {paire.map((j, i) => <CarteJoueurLigne key={i} joueur={j} onSelect={onSelect} estChaud={false} isMobile={isMobile} />)}
              </div>
            </div>
          ))}
          {forwards.length > 0 && (
            <div style={{ marginTop: '12px' }}>
              <div style={{ fontSize: '10px', color: 'var(--c-666)', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>Power Play</div>
              <div style={{ marginBottom: '10px' }}>
                <div style={{ fontSize: '9px', color: '#f97316', marginBottom: '4px' }}>PP1</div>
                <div style={{ display: 'flex', gap: '4px', marginBottom: '3px' }}>
                  {(dfData?.pp_units?.PP1?.slice(0,3) || forwards.slice(0, 3)).filter(Boolean).map((j, i) => { const joueur = typeof j === 'string' ? trouverJoueur(j) : j; return joueur ? <CarteJoueurLigne key={i} joueur={joueur} onSelect={onSelect} estChaud={false} isMobile={isMobile} /> : null; })}
                </div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(dfData?.pp_units?.PP1?.slice(3) || [defenseurs[0], defenseurs[1]]).filter(Boolean).map((j, i) => { const joueur = typeof j === 'string' ? trouverJoueur(j) : j; return joueur ? <CarteJoueurLigne key={i} joueur={joueur} onSelect={onSelect} estChaud={false} isMobile={isMobile} /> : null; })}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '9px', color: '#f97316', marginBottom: '4px' }}>PP2</div>
                <div style={{ display: 'flex', gap: '4px', marginBottom: '3px' }}>
                  {(dfData?.pp_units?.PP2?.slice(0,3) || forwards.slice(3, 6)).filter(Boolean).map((j, i) => { const joueur = typeof j === 'string' ? trouverJoueur(j) : j; return joueur ? <CarteJoueurLigne key={i} joueur={joueur} onSelect={onSelect} estChaud={false} isMobile={isMobile} /> : null; })}
                </div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(dfData?.pp_units?.PP2?.slice(3) || [defenseurs[2], defenseurs[3]]).filter(Boolean).map((j, i) => { const joueur = typeof j === 'string' ? trouverJoueur(j) : j; return joueur ? <CarteJoueurLigne key={i} joueur={joueur} onSelect={onSelect} estChaud={false} isMobile={isMobile} /> : null; })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
 
// Bloc compact "equipe" d'une carte de match riche (refonte accueil Analyse, 2 janvier 2027) :
// abreviation + fiche (classement, deja chargee globalement -- aucune requete) + pastilles V/D
// des 5 derniers matchs (formeSequence, sur le calendrier de saison mis en cache par equipe --
// voir AnalyseCalendarDefault). Chaque element manquant est simplement omis (jamais de "N/A").
function EquipeBlocCarte({ t, abbrev, record, forme, domicile }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
      <TeamAbbrevText teamAbbrev={abbrev} style={{ fontSize: '15px', color: 'var(--color-text)' }} title={domicile ? 'À domicile' : undefined} />
      {record && <span style={{ fontSize: '10px', color: 'var(--color-text-secondary)' }}>{record}</span>}
      {forme && forme.length > 0 && (
        <div style={{ display: 'flex', gap: '2px' }}>
          {forme.map((r, i) => (
            <span key={i} data-testid="analyse-forme-pastille" style={{ width: '13px', height: '13px', borderRadius: '50%', backgroundColor: r === 'W' ? 'var(--color-positive)' : 'var(--color-negative)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '7px', fontWeight: '900', color: 'white' }}>
              {r === 'W' ? t('analyse_form_win_letter') : t('analyse_form_loss_letter')}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// Ligne compacte "gardien partant" pour la carte de match (version condensee de SectionGardien,
// sans photo) : nom + GAA/SV% si connus (sinon juste le nom, jamais de tiret invente).
function MiniGardienCarte({ gardien }) {
  if (!gardien) return null;
  return (
    <div style={{ fontSize: '10.5px', color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
      <span style={{ fontWeight: '700', color: 'var(--color-text)' }}>{gardien.nom}</span>
      {gardien.gaa != null && <> · {gardien.gaa} <span style={{ fontSize: '9px' }}>GAA</span></>}
      {gardien.svp && <> · {gardien.svp} <span style={{ fontSize: '9px' }}>SV%</span></>}
    </div>
  );
}

// Carte de match riche (refonte accueil Analyse, 2 janvier 2027) : equipes + fiche + forme,
// statut (heure / score en direct / Final), gardiens partants (GAA/SV%) et total predit
// OVER/UNDER quand ces donnees sont disponibles, etoile si le match concerne la liste de suivi.
// Clic = selectionne (remplit le panneau d'apercu ou ouvre la feuille mobile, voir
// AnalyseCalendarDefault) ; double-clic/Entree = ouvre l'onglet d'analyse complet (comportement
// historique). Fleches haut/bas (onArrowNav) : navigation clavier entre les cartes affichees.
function CarteMatchJoueurs({
  t, match, onOpenMatchup, onSelect, selected, isMobile, innerRef, onArrowNav,
  recordAway, recordHome, formeAway, formeHome, gardienAway, gardienHome, totalPredit, overUnder, isFavori,
}) {
  const abbrev1 = match.awayTeam?.abbrev;
  const abbrev2 = match.homeTeam?.abbrev;
  const heure = new Date(match.startTimeUTC).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' });
  const enDirect = matchEnDirect(match);
  const termine = matchTermine(match);
  const scoreAway = match.awayTeam?.score;
  const scoreHome = match.homeTeam?.score;
  const tf = t || ((k) => k);
  const periode = enDirect ? libellePeriode(tf, match) : null;

  function choisir() { if (onSelect) onSelect(match); else onOpenMatchup(match); }

  function onKeyDown(e) {
    if (e.key === 'Enter') { e.preventDefault(); onOpenMatchup(match); }
    else if (e.key === 'ArrowDown' && onArrowNav) { e.preventDefault(); onArrowNav(1); }
    else if (e.key === 'ArrowUp' && onArrowNav) { e.preventDefault(); onArrowNav(-1); }
  }

  return (
    <div
      ref={innerRef}
      data-testid="analyse-carte-match"
      role="button"
      tabIndex={0}
      aria-pressed={!!selected}
      onClick={choisir}
      onDoubleClick={() => onOpenMatchup(match)}
      onKeyDown={onKeyDown}
      style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: selected ? '1px solid #f97316' : '1px solid var(--c-222)', overflow: 'hidden', marginBottom: '10px', padding: isMobile ? '12px 14px' : '14px 18px', cursor: 'pointer' }}
      onMouseEnter={e => { if (!selected) e.currentTarget.style.borderColor = '#f97316'; }}
      onMouseLeave={e => { if (!selected) e.currentTarget.style.borderColor = 'var(--c-222)'; }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '10px' : '16px', flex: 1, minWidth: 0 }}>
          <EquipeBlocCarte t={tf} abbrev={abbrev1} record={recordAway} forme={formeAway} />
          <span style={{ color: 'var(--c-444)', fontWeight: 'bold', fontSize: '12px' }}>@</span>
          <EquipeBlocCarte t={tf} abbrev={abbrev2} record={recordHome} forme={formeHome} domicile />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {isFavori && <span role="img" aria-label={tf('analyse_card_watchlist_badge')} title={tf('analyse_card_watchlist_badge')} style={{ fontSize: '13px' }}>⭐</span>}
          {enDirect ? (
            <div style={{ textAlign: 'right' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                <span style={{ backgroundColor: 'rgba(239,68,68,0.15)', color: 'var(--color-negative)', padding: '2px 8px', borderRadius: '20px', fontSize: '11px', fontWeight: 'bold' }}>LIVE</span>
                <span style={{ fontSize: '17px', fontWeight: '900', color: 'var(--color-text)', whiteSpace: 'nowrap' }}>{abbrev1} {scoreAway ?? 0} – {scoreHome ?? 0} {abbrev2}</span>
              </div>
              {periode && <div style={{ fontSize: '10.5px', color: 'var(--color-text-secondary)', marginTop: '2px' }}>{periode}</div>}
            </div>
          ) : termine ? (
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '14px', fontWeight: '800', color: 'var(--color-text)', whiteSpace: 'nowrap' }}>{abbrev1} {scoreAway ?? 0} – {scoreHome ?? 0} {abbrev2}</div>
              <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>{tf('analyse_card_final')}</div>
            </div>
          ) : (
            <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>{heure}</span>
          )}
        </div>
      </div>

      {(gardienAway || gardienHome || totalPredit != null) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--c-1a1a1a)', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <MiniGardienCarte gardien={gardienAway} />
            <MiniGardienCarte gardien={gardienHome} />
          </div>
          {totalPredit != null && (
            <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }} title={tf('analyse_predicted_total')}>
              {totalPredit.toFixed(1)} <span style={{ fontWeight: '800', color: overUnder === 'OVER' ? '#f97316' : 'var(--color-text-secondary)' }}>{overUnder}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
 
function FiltreSelect({ label, value, onChange, options, disabled }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: '10px', color: 'var(--c-666)', fontWeight: 'bold', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{label}</label>
      <DropdownPill label={label} value={value} onChange={onChange} options={options} disabled={disabled} />
    </div>
  );
}

const OPTIONS_EQUIPES = [{ value: 'ALL', label: 'All Franchises' }, ...Object.keys(LOGOS_NHL).sort().map(a => ({ value: a, label: a }))];
const OPTIONS_TYPE = [{ value: 'reg', label: 'Saison régulière' }, { value: 'playoffs', label: 'Playoffs' }];
const OPTIONS_POSITION = [{ value: 'ALL', label: 'Tous' }, { value: 'C', label: 'Centre' }, { value: 'L', label: 'Ailier gauche' }, { value: 'R', label: 'Ailier droit' }, { value: 'D', label: 'Défenseur' }];

function ListeMeneurs({ titre, joueurs, statKey, onSelectJoueur }) {
  if (!joueurs || joueurs.length === 0) return <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '20px 0' }}>Aucune donnee.</p>;
  const [premier, ...reste] = joueurs;
  return (
    <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: '16px', marginBottom: '14px' }}>
      <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: '900', color: '#f97316' }}>{titre}</h3>
      <div
        onClick={() => onSelectJoueur({ id: premier.id, nom: premier.nom, position: premier.position, equipe: premier.equipe, numero: '' })}
        style={{ display: 'flex', alignItems: 'center', gap: '14px', backgroundColor: 'rgba(249,115,22,0.08)', border: '1px solid rgba(249,115,22,0.3)', borderRadius: '10px', padding: '12px', cursor: 'pointer', marginBottom: '8px' }}
        onMouseEnter={e => e.currentTarget.style.borderColor = '#f97316'}
        onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(249,115,22,0.3)'}
      >
        <TeamAbbrevText teamAbbrev={premier.equipe} style={{ fontSize: '31px' }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: '900', fontSize: '15px', color: 'var(--c-white)' }}>{premier.nom}</div>
          <div style={{ color: 'var(--c-666)', fontSize: '12px' }}>{premier.equipe}</div>
        </div>
        <div style={{ fontSize: '24px', fontWeight: '900', color: '#f97316' }}>{premier[statKey]}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        {reste.map(j => (
          <div
            key={j.id}
            onClick={() => onSelectJoueur({ id: j.id, nom: j.nom, position: j.position, equipe: j.equipe, numero: '' })}
            style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 10px', borderRadius: '8px', cursor: 'pointer' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
          >
            <span style={{ width: '18px', color: 'var(--c-555)', fontSize: '12px', fontWeight: 'bold' }}>{j.rang}</span>
            <span style={{ flex: 1, fontSize: '13px', color: 'var(--c-white)' }}>{j.nom} <span style={{ color: 'var(--c-666)' }}>· {j.equipe}</span></span>
            <span style={{ fontWeight: '900', fontSize: '13px', color: '#f97316' }}>{j[statKey]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OngletHomeStats({ onSelectJoueur }) {
  const seasonId = useSaisonCourante();
  const [filtreType, setFiltreType] = useState('reg');
  const [filtreEquipe, setFiltreEquipe] = useState('ALL');
  const [chargement, setChargement] = useState(false);
  const [meneurs, setMeneurs] = useState({ points: [], goals: [], assists: [] });

  useEffect(() => { chargerMeneurs(); }, [seasonId]);

  async function chargerMeneurs() {
    setChargement(true);
    try {
      const gameType = filtreType === 'playoffs' ? 3 : 2;
      const cayenneExp = buildCayenneExp({ seasonId, gameType, teamAbbrev: filtreEquipe });
      const fetchCat = (sort) => fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/skater/summary?cayenneExp=${encodeURIComponent(cayenneExp)}&sort=${sort}&dir=DESC&start=0&limit=10`)).then(r => r.json());
      const [dPoints, dGoals, dAssists] = await Promise.all([fetchCat('points'), fetchCat('goals'), fetchCat('assists')]);
      const fmt = (d) => (d.data || []).map((j, i) => ({ rang: i + 1, id: j.playerId, nom: j.skaterFullName, equipe: j.teamAbbrevs, position: j.positionCode, points: j.points, goals: j.goals, assists: j.assists }));
      setMeneurs({ points: fmt(dPoints), goals: fmt(dGoals), assists: fmt(dAssists) });
    } catch (err) { console.error(err); }
    setChargement(false);
  }

  const labelAnnee = formatAnneeCourte(seasonId);

  return (
    <div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '18px' }}>
        <FiltreSelect label="Année" value={labelAnnee} onChange={() => {}} options={[{ value: labelAnnee, label: labelAnnee }]} disabled />
        <FiltreSelect label="Type" value={filtreType} onChange={setFiltreType} options={OPTIONS_TYPE} />
        <FiltreSelect label="Équipe" value={filtreEquipe} onChange={setFiltreEquipe} options={OPTIONS_EQUIPES} />
        <button onClick={chargerMeneurs} style={{ padding: '9px 18px', backgroundColor: '#f97316', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}>Get Stats</button>
      </div>
      {chargement ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p>
      ) : (
        <>
          <ListeMeneurs titre="Points" joueurs={meneurs.points} statKey="points" onSelectJoueur={onSelectJoueur} />
          <ListeMeneurs titre="Buts" joueurs={meneurs.goals} statKey="goals" onSelectJoueur={onSelectJoueur} />
          <ListeMeneurs titre="Passes" joueurs={meneurs.assists} statKey="assists" onSelectJoueur={onSelectJoueur} />
        </>
      )}
    </div>
  );
}

function OngletSkatersStats({ onSelectJoueur }) {
  const isMobile = useIsMobile();
  const seasonId = useSaisonCourante();
  const [filtreType, setFiltreType] = useState('reg');
  const [filtreEquipe, setFiltreEquipe] = useState('ALL');
  const [filtrePosition, setFiltrePosition] = useState('ALL');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [joueurs, setJoueurs] = useState([]);
  const [chargement, setChargement] = useState(false);

  useEffect(() => { chargerSkaters(0); }, [seasonId]);

  async function chargerSkaters(nouvellePage) {
    setChargement(true);
    try {
      const gameType = filtreType === 'playoffs' ? 3 : 2;
      const cayenneExp = buildCayenneExp({ seasonId, gameType, teamAbbrev: filtreEquipe, positionCode: filtrePosition });
      const start = nouvellePage * 50;
      const res = await fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/skater/summary?cayenneExp=${encodeURIComponent(cayenneExp)}&sort=points&dir=DESC&start=${start}&limit=50`));
      const data = await res.json();
      setJoueurs((data.data || []).map((j, i) => ({ rang: start + i + 1, id: j.playerId, nom: j.skaterFullName, equipe: j.teamAbbrevs, position: j.positionCode, gp: j.gamesPlayed, goals: j.goals, assists: j.assists, points: j.points })));
      setTotal(data.total || 0);
      setPage(nouvellePage);
    } catch (err) { console.error(err); }
    setChargement(false);
  }

  const colonnes = isMobile ? '30px 32px 1fr 40px 34px 34px' : '36px 36px 1fr 56px 56px 40px 40px 40px 48px';
  const labelAnnee = formatAnneeCourte(seasonId);

  return (
    <div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '18px' }}>
        <FiltreSelect label="Année" value={labelAnnee} onChange={() => {}} options={[{ value: labelAnnee, label: labelAnnee }]} disabled />
        <FiltreSelect label="Type" value={filtreType} onChange={setFiltreType} options={OPTIONS_TYPE} />
        <FiltreSelect label="Équipe" value={filtreEquipe} onChange={setFiltreEquipe} options={OPTIONS_EQUIPES} />
        <FiltreSelect label="Position" value={filtrePosition} onChange={setFiltrePosition} options={OPTIONS_POSITION} />
        <button onClick={() => chargerSkaters(0)} style={{ padding: '9px 18px', backgroundColor: '#f97316', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}>Get Stats</button>
      </div>
      {chargement ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p>
      ) : (
        <>
          <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '10px', border: '1px solid var(--c-222)', overflow: 'hidden' }}>
            <div style={{ display: 'grid', gridTemplateColumns: colonnes, gap: '6px', padding: '10px 12px', backgroundColor: 'var(--c-0d0d0d)', borderBottom: '1px solid var(--c-222)', fontSize: '10px', color: 'var(--c-666)', fontWeight: 'bold', textTransform: 'uppercase' }}>
              <span>#</span><span></span><span>Nom</span><span>Équipe</span>{!isMobile && <span>Pos</span>}<span>PJ</span><span>B</span><span>A</span><span>PTS</span>
            </div>
            {joueurs.map(j => (
              <div
                key={j.id}
                onClick={() => onSelectJoueur({ id: j.id, nom: j.nom, position: j.position, equipe: j.equipe, numero: '' })}
                style={{ display: 'grid', gridTemplateColumns: colonnes, gap: '6px', padding: '8px 12px', alignItems: 'center', borderBottom: '1px solid var(--c-1a1a1a)', cursor: 'pointer', fontSize: '12px' }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <span style={{ color: 'var(--c-555)' }}>{j.rang}</span>
                <TeamAbbrevText teamAbbrev={j.equipe} style={{ fontSize: '14px' }} />
                <span style={{ color: 'var(--c-white)', fontWeight: 'bold', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.nom}</span>
                <span style={{ color: 'var(--c-888)' }}>{j.equipe}</span>
                {!isMobile && <span style={{ color: 'var(--c-888)' }}>{j.position}</span>}
                <span style={{ color: 'var(--c-888)' }}>{j.gp}</span>
                <span style={{ color: 'var(--c-888)' }}>{j.goals}</span>
                <span style={{ color: 'var(--c-888)' }}>{j.assists}</span>
                <span style={{ color: '#f97316', fontWeight: '900' }}>{j.points}</span>
              </div>
            ))}
            {joueurs.length === 0 && <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '20px 0' }}>Aucune donnee.</p>}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px' }}>
            <button onClick={() => page > 0 && chargerSkaters(page - 1)} disabled={page === 0} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: page === 0 ? 'default' : 'pointer', backgroundColor: 'var(--c-1a1a1a)', color: page === 0 ? 'var(--c-444)' : 'white', fontSize: '12px' }}>Page précédente</button>
            <span style={{ color: 'var(--c-666)', fontSize: '12px' }}>{total > 0 ? `${page * 50 + 1}-${Math.min((page + 1) * 50, total)} / ${total}` : ''}</span>
            <button onClick={() => (page + 1) * 50 < total && chargerSkaters(page + 1)} disabled={(page + 1) * 50 >= total} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: (page + 1) * 50 >= total ? 'default' : 'pointer', backgroundColor: 'var(--c-1a1a1a)', color: (page + 1) * 50 >= total ? 'var(--c-444)' : 'white', fontSize: '12px' }}>Page suivante</button>
          </div>
        </>
      )}
    </div>
  );
}

function OngletGoaliesStats({ onSelectJoueur }) {
  const seasonId = useSaisonCourante();
  const [filtreType, setFiltreType] = useState('reg');
  const [filtreEquipe, setFiltreEquipe] = useState('ALL');
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [gardiens, setGardiens] = useState([]);
  const [chargement, setChargement] = useState(false);

  useEffect(() => { chargerGoalies(0); }, [seasonId]);

  async function chargerGoalies(nouvellePage) {
    setChargement(true);
    try {
      const gameType = filtreType === 'playoffs' ? 3 : 2;
      const cayenneExp = buildCayenneExp({ seasonId, gameType, teamAbbrev: filtreEquipe });
      const start = nouvellePage * 50;
      const res = await fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/goalie/summary?cayenneExp=${encodeURIComponent(cayenneExp)}&sort=goalsAgainstAverage&dir=ASC&start=${start}&limit=50`));
      const data = await res.json();
      setGardiens((data.data || []).map((j, i) => ({ rang: start + i + 1, id: j.playerId, nom: j.goalieFullName, equipe: j.teamAbbrevs, gp: j.gamesPlayed, gaa: j.goalsAgainstAverage?.toFixed(2), svp: j.savePct != null ? (j.savePct * 100).toFixed(1) + '%' : '-' })));
      setTotal(data.total || 0);
      setPage(nouvellePage);
    } catch (err) { console.error(err); }
    setChargement(false);
  }

  const colonnes = '36px 36px 1fr 56px 40px 56px 56px';
  const labelAnnee = formatAnneeCourte(seasonId);

  return (
    <div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: '18px' }}>
        <FiltreSelect label="Année" value={labelAnnee} onChange={() => {}} options={[{ value: labelAnnee, label: labelAnnee }]} disabled />
        <FiltreSelect label="Type" value={filtreType} onChange={setFiltreType} options={OPTIONS_TYPE} />
        <FiltreSelect label="Équipe" value={filtreEquipe} onChange={setFiltreEquipe} options={OPTIONS_EQUIPES} />
        <button onClick={() => chargerGoalies(0)} style={{ padding: '9px 18px', backgroundColor: '#f97316', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}>Get Stats</button>
      </div>
      {chargement ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p>
      ) : (
        <>
          <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '10px', border: '1px solid var(--c-222)', overflow: 'hidden' }}>
            <div style={{ display: 'grid', gridTemplateColumns: colonnes, gap: '6px', padding: '10px 12px', backgroundColor: 'var(--c-0d0d0d)', borderBottom: '1px solid var(--c-222)', fontSize: '10px', color: 'var(--c-666)', fontWeight: 'bold', textTransform: 'uppercase' }}>
              <span>#</span><span></span><span>Nom</span><span>Équipe</span><span>PJ</span><span>GAA</span><span>SV%</span>
            </div>
            {gardiens.map(j => (
              <div
                key={j.id}
                onClick={() => onSelectJoueur({ id: j.id, nom: j.nom, position: 'G', equipe: j.equipe, numero: '' })}
                style={{ display: 'grid', gridTemplateColumns: colonnes, gap: '6px', padding: '8px 12px', alignItems: 'center', borderBottom: '1px solid var(--c-1a1a1a)', cursor: 'pointer', fontSize: '12px' }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <span style={{ color: 'var(--c-555)' }}>{j.rang}</span>
                <TeamAbbrevText teamAbbrev={j.equipe} style={{ fontSize: '14px' }} />
                <span style={{ color: 'var(--c-white)', fontWeight: 'bold', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.nom}</span>
                <span style={{ color: 'var(--c-888)' }}>{j.equipe}</span>
                <span style={{ color: 'var(--c-888)' }}>{j.gp}</span>
                <span style={{ color: '#f97316', fontWeight: '900' }}>{j.gaa}</span>
                <span style={{ color: 'var(--c-888)' }}>{j.svp}</span>
              </div>
            ))}
            {gardiens.length === 0 && <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '20px 0' }}>Aucune donnee.</p>}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px' }}>
            <button onClick={() => page > 0 && chargerGoalies(page - 1)} disabled={page === 0} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: page === 0 ? 'default' : 'pointer', backgroundColor: 'var(--c-1a1a1a)', color: page === 0 ? 'var(--c-444)' : 'white', fontSize: '12px' }}>Page précédente</button>
            <span style={{ color: 'var(--c-666)', fontSize: '12px' }}>{total > 0 ? `${page * 50 + 1}-${Math.min((page + 1) * 50, total)} / ${total}` : ''}</span>
            <button onClick={() => (page + 1) * 50 < total && chargerGoalies(page + 1)} disabled={(page + 1) * 50 >= total} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', cursor: (page + 1) * 50 >= total ? 'default' : 'pointer', backgroundColor: 'var(--c-1a1a1a)', color: (page + 1) * 50 >= total ? 'var(--c-444)' : 'white', fontSize: '12px' }}>Page suivante</button>
          </div>
        </>
      )}
    </div>
  );
}

function PageStatsJoueurs({ onSelectJoueur }) {
  const seasonId = useSaisonCourante();
  const [matchsParJour, setMatchsParJour] = useState({});
  const [jourActif, setJourActif] = useState('');
  const [chargement, setChargement] = useState(true);
  const [filtre, setFiltre] = useState('');
  const [recherchJoueurs, setRechercheJoueurs] = useState([]);
  const lineupDF = useLineupsDailyFaceoff();
  const [ongletSaisonMorte, setOngletSaisonMorte] = useState('home');
  const [ongletJoueurs, setOngletJoueurs] = useState('lineups');
  const [props, setProps] = useState([]);
  const [chargementProps, setChargementProps] = useState(false);
  const [matchOuvert, setMatchOuvert] = useState(null);

  useEffect(() => { chargerSemaine(); }, []);

  useEffect(() => {
    if (ongletJoueurs === 'props' && Object.keys(matchsParJour).length > 0) chargerProps();
  }, [ongletJoueurs, matchsParJour, seasonId]);

  async function chargerSemaine() {
    setChargement(true);
    const aujourdhui = new Date();
    const jours = Array(7).fill(null).map((_, i) => { const d = new Date(aujourdhui); d.setDate(d.getDate() + i); return getDateStr(d); });
    const resultats = {};
    await Promise.all(jours.map(async (jour) => {
      try {
        const res = await fetch(getUrl(`schedule/${jour}`));
        const data = await res.json();
        const games = data.gameWeek?.[0]?.games || [];
        if (games.length > 0) resultats[jour] = games;
      } catch (err) { }
    }));
    setMatchsParJour(resultats);
    setJourActif(Object.keys(resultats).sort()[0] || jours[0]);
    setChargement(false);
  }

  async function chargerProps() {
    setChargementProps(true);
    try {
      const aujourd = getDateStr(new Date());
      const prochainJour = Object.keys(matchsParJour).sort().find(j => matchsParJour[j]?.length > 0) || aujourd;
      const matchsDuJour = matchsParJour[prochainJour] || [];
      if (matchsDuJour.length === 0) { setChargementProps(false); return; }
      const joueursDuJour = [];
      for (const match of matchsDuJour) {
        for (const abbrev of [match.awayTeam?.abbrev, match.homeTeam?.abbrev]) {
          if (!abbrev) continue;
          try {
            const res = await fetch(getUrl('roster/' + abbrev + '/' + seasonId));
            const data = await res.json();
            (data.forwards || []).forEach(j => joueursDuJour.push({ ...j, equipe: abbrev, position: 'F' }));
            (data.defensemen || []).forEach(j => joueursDuJour.push({ ...j, equipe: abbrev, position: 'D' }));
          } catch {}
        }
      }
      const resultats = [];
      for (let i = 0; i < Math.min(joueursDuJour.length, 80); i += 5) {
        const batch = joueursDuJour.slice(i, i + 5);
        const batchRes = await Promise.all(batch.map(async (j) => {
          try {
            const res = await fetch(getUrl('player/' + j.id + '/game-log/' + seasonId + '/2'));
            const data = await res.json();
            const log = (data.gameLog || []).slice(0, 20);
            if (log.length < 5) return null;
            const l5 = log.slice(0, 5);
            const l10 = log.slice(0, Math.min(10, log.length));
            const l20 = log.slice(0, Math.min(20, log.length));
            const hit = (games, stat, line) => games.filter(g => (g[stat] || 0) > line).length / games.length;
            const candidates = [];
            for (const line of [1.5, 2.5, 3.5]) {
              const r5=hit(l5,'shots',line), r10=hit(l10,'shots',line), r20=hit(l20,'shots',line);
              const prob = r5*0.45 + r10*0.33 + r20*0.22;
              if (prob >= 0.55) candidates.push({ stat: 'SOG', line, prob, r5, r10, r20 });
            }
            for (const line of [0.5, 1.5]) {
              const r5=hit(l5,'points',line), r10=hit(l10,'points',line), r20=hit(l20,'points',line);
              const prob = r5*0.45 + r10*0.33 + r20*0.22;
              if (prob >= 0.55) candidates.push({ stat: 'PTS', line, prob, r5, r10, r20 });
            }
            const r5g=hit(l5,'goals',0.5), r10g=hit(l10,'goals',0.5), r20g=hit(l20,'goals',0.5);
            const probG = r5g*0.45 + r10g*0.33 + r20g*0.22;
            if (probG >= 0.55) candidates.push({ stat: 'GOAL', line: 0.5, prob: probG, r5: r5g, r10: r10g, r20: r20g });
            if (candidates.length === 0) return null;
            const best = candidates.sort((a,b) => b.prob-a.prob)[0];
            const nom = ((j.firstName?.default||'') + ' ' + (j.lastName?.default||'')).trim();
            return { id: j.id, nom, equipe: j.equipe, position: j.position, ...best };
          } catch { return null; }
        }));
        resultats.push(...batchRes.filter(Boolean));
      }
      setProps(resultats.sort((a,b) => b.prob-a.prob));
    } catch (err) { console.error(err); }
    setChargementProps(false);
  }

  async function rechercherJoueur(query) {
    if (query.length < 2) { setRechercheJoueurs([]); return; }
    try {
      const res = await fetch(`https://search.d3.nhle.com/api/v1/search/player?culture=fr-CA&limit=10&q=${encodeURIComponent(query)}&active=true`);
      const data = await res.json();
      setRechercheJoueurs(data || []);
    } catch { setRechercheJoueurs([]); }
  }

  const jours = Object.keys(matchsParJour).sort();
  const aucunMatch = !chargement && jours.length === 0;

  if (matchOuvert) {
    return <ApercuMatchup match={matchOuvert} lineupDF={lineupDF} onSelectJoueur={onSelectJoueur} onBack={() => setMatchOuvert(null)} />;
  }

  return (
    <div>
      <div style={{ marginBottom: '14px', position: 'relative' }}>
        <input
          style={{ width: '100%', padding: '11px 14px', backgroundColor: 'var(--c-1a1a1a)', border: '1px solid var(--c-333)', borderRadius: '10px', color: 'var(--c-white)', fontSize: '14px', boxSizing: 'border-box', outline: 'none' }}
          placeholder="Search players..."
          value={filtre}
          onChange={e => { setFiltre(e.target.value); rechercherJoueur(e.target.value); }}
        />
        {recherchJoueurs.length > 0 && (
          <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', border: '1px solid var(--c-333)', marginTop: '4px', overflow: 'hidden', zIndex: 100 }}>
            {recherchJoueurs.map((j, i) => (
              <div key={i}
                onClick={() => { onSelectJoueur({ id: j.playerId, nom: j.name, position: j.positionCode, equipe: j.teamAbbrev || '', numero: j.sweaterNumber || '' }); setRechercheJoueurs([]); setFiltre(''); }}
                style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', cursor: 'pointer', borderBottom: i < recherchJoueurs.length - 1 ? '1px solid var(--c-222)' : 'none' }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-222)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <div>
                  <div style={{ fontWeight: 'bold', fontSize: '13px', color: 'var(--c-white)' }}>{j.name}</div>
                  <div style={{ fontSize: '11px', color: 'var(--c-666)' }}>{j.teamAbbrev} · {j.positionCode}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {chargement ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p>
      ) : aucunMatch ? (
        <>
          <div style={{ display: 'flex', gap: '4px', marginBottom: '16px', backgroundColor: 'var(--c-0d0d0d)', borderRadius: '10px', padding: '4px', border: '1px solid var(--c-161616)', width: 'fit-content' }}>
            <button onClick={() => setOngletSaisonMorte('home')} style={{ padding: '8px 18px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: ongletSaisonMorte === 'home' ? '#f97316' : 'transparent', color: ongletSaisonMorte === 'home' ? 'white' : 'var(--c-555)', fontSize: '13px', fontWeight: ongletSaisonMorte === 'home' ? '600' : 'normal' }}>Home</button>
            <button onClick={() => setOngletSaisonMorte('skaters')} style={{ padding: '8px 18px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: ongletSaisonMorte === 'skaters' ? '#f97316' : 'transparent', color: ongletSaisonMorte === 'skaters' ? 'white' : 'var(--c-555)', fontSize: '13px', fontWeight: ongletSaisonMorte === 'skaters' ? '600' : 'normal' }}>Skaters</button>
            <button onClick={() => setOngletSaisonMorte('goalies')} style={{ padding: '8px 18px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: ongletSaisonMorte === 'goalies' ? '#f97316' : 'transparent', color: ongletSaisonMorte === 'goalies' ? 'white' : 'var(--c-555)', fontSize: '13px', fontWeight: ongletSaisonMorte === 'goalies' ? '600' : 'normal' }}>Goalies</button>
          </div>
          {ongletSaisonMorte === 'home' && <OngletHomeStats onSelectJoueur={onSelectJoueur} />}
          {ongletSaisonMorte === 'skaters' && <OngletSkatersStats onSelectJoueur={onSelectJoueur} />}
          {ongletSaisonMorte === 'goalies' && <OngletGoaliesStats onSelectJoueur={onSelectJoueur} />}
        </>
      ) : (
        <>
          <div style={{ display: 'flex', gap: '4px', marginBottom: '10px', backgroundColor: 'var(--c-0d0d0d)', borderRadius: '10px', padding: '4px', border: '1px solid var(--c-161616)', width: 'fit-content' }}>
            <button onClick={() => setOngletJoueurs('props')} style={{ padding: '8px 18px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: ongletJoueurs === 'props' ? '#f97316' : 'transparent', color: ongletJoueurs === 'props' ? 'white' : 'var(--c-555)', fontSize: '13px', fontWeight: ongletJoueurs === 'props' ? '600' : 'normal' }}>Props</button>
            <button onClick={() => setOngletJoueurs('lineups')} style={{ padding: '8px 18px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: ongletJoueurs === 'lineups' ? '#f97316' : 'transparent', color: ongletJoueurs === 'lineups' ? 'white' : 'var(--c-555)', fontSize: '13px', fontWeight: ongletJoueurs === 'lineups' ? '600' : 'normal' }}>Lineups</button>
          </div>

          {ongletJoueurs === 'props' && (
            <div>
              {chargementProps ? (
                <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Calculating props...</p>
              ) : props.length === 0 ? (
                <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>No props available for today.</p>
              ) : props.map((p, i) => (
                <div key={p.id} onClick={() => onSelectJoueur({ id: p.id, nom: p.nom, position: p.position, equipe: p.equipe, numero: '' })}
                  style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '12px', padding: '14px 16px', border: '1px solid var(--c-161616)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(249,115,22,0.3)'}
                  onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--c-161616)'}
                >
                  <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--c-555)', minWidth: '28px' }}>#{i+1}</div>
                  {p.position === 'G'
                    ? <GoalieMask teamAbbrev={p.equipe} size={40} alt={p.nom} />
                    : <PlayerHelmet teamAbbrev={p.equipe} size={40} alt={p.nom} />}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--c-white)', marginBottom: '2px' }}>{p.nom}</div>
                    <div style={{ fontSize: '12px', color: 'var(--c-555)' }}>{p.equipe} · {p.position}</div>
                  </div>
                  <div style={{ textAlign: 'center', backgroundColor: 'var(--c-111)', borderRadius: '8px', padding: '8px 14px' }}>
                    <div style={{ fontSize: '11px', color: 'var(--c-555)', marginBottom: '2px' }}>Over {p.line} {p.stat}</div>
                    <div style={{ fontSize: '20px', fontWeight: '900', color: p.prob >= 0.75 ? 'var(--color-positive)' : p.prob >= 0.65 ? '#f97316' : 'var(--c-888)', letterSpacing: '-0.5px' }}>{Math.round(p.prob * 100)}%</div>
                    <div style={{ fontSize: '10px', color: 'var(--c-444)', marginTop: '2px' }}>L5:{Math.round(p.r5*100)}% L10:{Math.round(p.r10*100)}% L20:{Math.round(p.r20*100)}%</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {ongletJoueurs === 'lineups' && (
            <>
              <div style={{ display: 'flex', gap: '5px', marginBottom: '14px', overflowX: 'auto', paddingBottom: '4px' }}>
                {jours.map(jour => {
                  const d = new Date(jour + 'T12:00:00');
                  const estAujourdhui = jour === getDateStr(new Date());
                  const label = estAujourdhui ? "Today" : d.toLocaleDateString('en-CA', { weekday: 'short', day: 'numeric' });
                  const nb = matchsParJour[jour]?.length || 0;
                  return (
                    <button key={jour} onClick={() => setJourActif(jour)} style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: jourActif === jour ? '#f97316' : 'var(--c-1a1a1a)', color: jourActif === jour ? 'white' : 'var(--c-888)', fontSize: '12px', fontWeight: jourActif === jour ? 'bold' : 'normal' }}>
                      {label}
                      <span style={{ display: 'block', fontSize: '10px', color: jourActif === jour ? 'rgba(255,255,255,0.8)' : 'var(--c-555)' }}>{nb}G</span>
                    </button>
                  );
                })}
              </div>
              {(matchsParJour[jourActif] || []).map((match, i) => <CarteMatchJoueurs key={`${jourActif}-${i}`} match={match} onOpenMatchup={setMatchOuvert} />)}
            </>
          )}
        </>
      )}
    </div>
  );
}

// Detecte automatiquement si les matchs disponibles sont en saison reguliere (gameType 2) ou en playoffs (gameType 3),
// pour le seasonId courant (voir useSaisonCourante).
function detecterSaisonMatchs(matchsParJour, seasonId = seasonIdDepuisDate()) {
  const premierMatch = Object.values(matchsParJour).flat()[0];
  return premierMatch?.gameType === 3 ? construireSaisonPO(seasonId) : construireSaisonReg(seasonId);
}

// Cherche, semaine par semaine (blocs de 7 jours) a partir d'aujourd'hui et jusqu'a maxJours en avant,
// la premiere semaine du calendrier NHL contenant au moins un match. Renvoie les matchs de cette semaine
// (indexes par date) une fois trouves, ou un objet vide si rien n'est trouve dans la fenetre de recherche.
async function chargerProchaineSemaineAvecMatchs(maxJours = 60) {
  const aujourdhui = new Date();
  for (let debut = 0; debut < maxJours; debut += 7) {
    const jours = Array(7).fill(null).map((_, i) => {
      const d = new Date(aujourdhui);
      d.setDate(d.getDate() + debut + i);
      return getDateStr(d);
    });
    const resultats = {};
    await Promise.all(jours.map(async (jour) => {
      try {
        const res = await fetch(getUrl(`schedule/${jour}`));
        const data = await res.json();
        const games = data.gameWeek?.[0]?.games || [];
        if (games.length > 0) resultats[jour] = games;
      } catch (err) { }
    }));
    if (Object.keys(resultats).length > 0) return resultats;
  }
  return {};
}

// Formate "Semaine du 7 septembre 2026" a partir de la premiere date (YYYY-MM-DD) trouvee avec des matchs.
function formatSemaineDe(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T12:00:00');
  return `Semaine du ${d.toLocaleDateString('fr-CA', { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

// Version de PageStatsJoueurs dediee a l'onglet Analyses : vue Matchups uniquement,
// pas de fallback Home/Skaters/Goalies (les onglets jours/matchs restent affiches meme vides en morte-saison).
function PageStatsJoueursAnalyses({ onSelectJoueur }) {
  const [matchsParJour, setMatchsParJour] = useState({});
  const [jourActif, setJourActif] = useState('');
  const [chargement, setChargement] = useState(true);
  const [filtre, setFiltre] = useState('');
  const [recherchJoueurs, setRechercheJoueurs] = useState([]);
  const [tousLesJoueurs, setTousLesJoueurs] = useState([]);
  const [matchOuvert, setMatchOuvert] = useState(null);
  const lineupDF = useLineupsDailyFaceoff();

  useEffect(() => { chargerSemaine(); }, []);
  useEffect(() => { chargerListeJoueurs(); }, []);

  async function chargerListeJoueurs() {
    try {
      const res = await fetch(getUrl('skater-stats-leaders/current?categories=points&limit=100'));
      const data = await res.json();
      const liste = (data.points || []).map(j => ({
        playerId: j.playerId || j.id || '',
        name: `${j.firstName?.default || ''} ${j.lastName?.default || ''}`.trim(),
        positionCode: j.position || '',
        teamAbbrev: j.teamAbbrevs || j.teamAbbrev || '',
        sweaterNumber: j.sweaterNumber || '',
      }));
      setTousLesJoueurs(liste);
    } catch (err) { console.error(err); }
  }

  async function chargerSemaine() {
    setChargement(true);
    const resultats = await chargerProchaineSemaineAvecMatchs();
    setMatchsParJour(resultats);
    setJourActif(Object.keys(resultats).sort()[0] || '');
    setChargement(false);
  }

  function rechercherJoueur(query) {
    if (query.length < 2) { setRechercheJoueurs([]); return; }
    const q = query.toLowerCase();
    setRechercheJoueurs(tousLesJoueurs.filter(j => j.name.toLowerCase().includes(q)).slice(0, 10));
  }

  if (matchOuvert) {
    return <ApercuMatchup match={matchOuvert} lineupDF={lineupDF} onSelectJoueur={onSelectJoueur} onBack={() => setMatchOuvert(null)} />;
  }

  return (
    <div>
      <div style={{ marginBottom: '14px', position: 'relative' }}>
        <input
          style={{ width: '100%', padding: '11px 14px', backgroundColor: 'var(--c-1a1a1a)', border: '1px solid var(--c-333)', borderRadius: '10px', color: 'var(--c-white)', fontSize: '14px', boxSizing: 'border-box', outline: 'none' }}
          placeholder="Search players..."
          value={filtre}
          onChange={e => { setFiltre(e.target.value); rechercherJoueur(e.target.value); }}
        />
        {recherchJoueurs.length > 0 && (
          <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', border: '1px solid var(--c-333)', marginTop: '4px', overflow: 'hidden', zIndex: 100 }}>
            {recherchJoueurs.map((j, i) => (
              <div key={i}
                onClick={() => { onSelectJoueur({ id: j.playerId, nom: j.name, position: j.positionCode, equipe: j.teamAbbrev || '', numero: j.sweaterNumber || '' }); setRechercheJoueurs([]); setFiltre(''); }}
                style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', cursor: 'pointer', borderBottom: i < recherchJoueurs.length - 1 ? '1px solid var(--c-222)' : 'none' }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-222)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <div>
                  <div style={{ fontWeight: 'bold', fontSize: '13px', color: 'var(--c-white)' }}>{j.name}</div>
                  <div style={{ fontSize: '11px', color: 'var(--c-666)' }}>{j.teamAbbrev} · {j.positionCode}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {chargement ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p>
      ) : Object.keys(matchsParJour).length === 0 ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Aucun match à venir pour le moment</p>
      ) : (
        <>
          <div style={{ color: 'var(--c-666)', fontSize: '12px', fontWeight: '600', marginBottom: '10px' }}>{formatSemaineDe(Object.keys(matchsParJour).sort()[0])}</div>
          <div style={{ display: 'flex', gap: '5px', marginBottom: '14px', overflowX: 'auto', paddingBottom: '4px' }}>
            {Object.keys(matchsParJour).sort().map(jour => {
              const d = new Date(jour + 'T12:00:00');
              const estAujourdhui = jour === getDateStr(new Date());
              const label = estAujourdhui ? "Today" : d.toLocaleDateString('en-CA', { weekday: 'short', day: 'numeric' });
              const nb = matchsParJour[jour]?.length || 0;
              return (
                <button key={jour} onClick={() => setJourActif(jour)} style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: jourActif === jour ? '#f97316' : 'var(--c-1a1a1a)', color: jourActif === jour ? 'white' : 'var(--c-888)', fontSize: '12px', fontWeight: jourActif === jour ? 'bold' : 'normal' }}>
                  {label}
                  <span style={{ display: 'block', fontSize: '10px', color: jourActif === jour ? 'rgba(255,255,255,0.8)' : 'var(--c-555)' }}>{nb}G</span>
                </button>
              );
            })}
          </div>
          {(matchsParJour[jourActif] || []).map((match, i) => <CarteMatchJoueurs key={`${jourActif}-${i}`} match={match} onOpenMatchup={setMatchOuvert} />)}
        </>
      )}
    </div>
  );
}

function EquipesParDivision({ classement, onSelectEquipe }) {
  const divisions = {};
  classement.forEach(e => {
    const div = e.divisionName || 'Autre';
    if (!divisions[div]) divisions[div] = [];
    divisions[div].push(e);
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {Object.entries(divisions).map(([nomDiv, equipes]) => (
        <div key={nomDiv}>
          <h3 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: '900', color: '#f97316' }}>Division {nomDiv}</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {equipes.map((e, i) => (
              <div
                key={i}
                onClick={() => onSelectEquipe(e)}
                style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'var(--c-111)', borderRadius: '8px', padding: '8px 12px', border: '1px solid var(--c-222)', cursor: 'pointer' }}
                onMouseEnter={ev => ev.currentTarget.style.borderColor = '#f97316'}
                onMouseLeave={ev => ev.currentTarget.style.borderColor = 'var(--c-222)'}
              >
                <TeamAbbrevText teamAbbrev={e.teamAbbrev?.default} style={{ fontSize: '15px' }} />
                <span style={{ flex: 1, fontWeight: 'bold', fontSize: '13px' }}>{e.teamAbbrev?.default}</span>
                <span style={{ fontSize: '13px', fontWeight: '900', color: '#f97316' }}>{e.points} pts</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function PageStatsEquipes({ classement, onSelectJoueur, lineupDF }) {
  const isMobile = useIsMobile();
  const [matchsParJour, setMatchsParJour] = useState({});
  const [jourActif, setJourActif] = useState('');
  const [chargement, setChargement] = useState(true);
  const [filtre, setFiltre] = useState('');
  const [recherchJoueurs, setRechercheJoueurs] = useState([]);
const [chargementRecherche, setChargementRecherche] = useState(false);

async function rechercherJoueur(query) {
  if (query.length < 2) { setRechercheJoueurs([]); return; }
  setChargementRecherche(true);
  try {
    const res = await fetch(`https://search.d3.nhle.com/api/v1/search/player?culture=fr-CA&limit=10&q=${encodeURIComponent(query)}&active=true`);
    const data = await res.json();
    setRechercheJoueurs(data || []);
  } catch { setRechercheJoueurs([]); }
  setChargementRecherche(false);
}
  const [equipeSelectionnee, setEquipeSelectionnee] = useState(null);
  const [gameTypeEquipes, setGameTypeEquipes] = useState(2);
  const saisonCourante = useSaisonCourante();
  // L'annee (seasonId) suit toujours la saison detectee automatiquement ; seul le choix reg./playoffs est manuel.
  const saisonEquipes = gameTypeEquipes === 3 ? construireSaisonPO(saisonCourante) : construireSaisonReg(saisonCourante);

  useEffect(() => { chargerSemaine(); }, []);

  async function chargerSemaine() {
    setChargement(true);
    const aujourdhui = new Date();
    const jours = Array(7).fill(null).map((_, i) => {
      const d = new Date(aujourdhui);
      d.setDate(d.getDate() + i);
      return getDateStr(d);
    });
    const resultats = {};
    await Promise.all(jours.map(async (jour) => {
      try {
        const res = await fetch(getUrl(`schedule/${jour}`));
        const data = await res.json();
        const games = data.gameWeek?.[0]?.games || [];
        if (games.length > 0) resultats[jour] = games;
      } catch (err) { }
    }));
    setMatchsParJour(resultats);
    setJourActif(Object.keys(resultats).sort()[0] || jours[0]);
    setChargement(false);
  }

  if (equipeSelectionnee) {
    const matchActif = Object.values(matchsParJour).flat().find(m =>
      m.awayTeam?.abbrev === equipeSelectionnee?.teamAbbrev?.default ||
      m.homeTeam?.abbrev === equipeSelectionnee?.teamAbbrev?.default
    );
    const abbrevEq = equipeSelectionnee?.teamAbbrev?.default;
    const equipeAdverse = matchActif
      ? classement.find(e => e.teamAbbrev?.default === (matchActif.awayTeam?.abbrev === abbrevEq ? matchActif.homeTeam?.abbrev : matchActif.awayTeam?.abbrev))
      : null;
    return <FicheEquipe equipe={equipeSelectionnee} equipeAdverse={equipeAdverse} classement={classement} onBack={() => setEquipeSelectionnee(null)} onSelectJoueur={onSelectJoueur} lineupDF={lineupDF} saison={saisonEquipes} />;
  }

  const jours = Object.keys(matchsParJour).sort();
  const aucunMatch = !chargement && jours.length === 0;
  const matchsFiltres = filtre.length >= 2
    ? (matchsParJour[jourActif] || []).filter(m =>
      m.awayTeam?.abbrev?.toLowerCase().includes(filtre.toLowerCase()) ||
      m.homeTeam?.abbrev?.toLowerCase().includes(filtre.toLowerCase()) ||
      m.awayTeam?.commonName?.default?.toLowerCase().includes(filtre.toLowerCase()) ||
      m.homeTeam?.commonName?.default?.toLowerCase().includes(filtre.toLowerCase())
    )
    : (matchsParJour[jourActif] || []);

  return (
    <div>
      <div style={{ marginBottom: '14px' }}>
        <input
          style={{ width: '100%', padding: '11px 14px', backgroundColor: 'var(--c-1a1a1a)', border: '1px solid var(--c-333)', borderRadius: '10px', color: 'var(--c-white)', fontSize: '14px', boxSizing: 'border-box', outline: 'none' }}
          placeholder="Search a team..."
          value={filtre}
          onChange={e => setFiltre(e.target.value)}
        />
      </div>
      {chargement ? <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p> : aucunMatch ? (
        <>
          <SelecteurSaisonDiscret saison={saisonEquipes} onChange={s => setGameTypeEquipes(s.gameType)} />
          <EquipesParDivision classement={classement} onSelectEquipe={setEquipeSelectionnee} />
        </>
      ) : (
        <>
          <div style={{ display: 'flex', gap: '5px', marginBottom: '14px', overflowX: 'auto', paddingBottom: '4px' }}>
            {jours.map(jour => {
              const d = new Date(jour + 'T12:00:00');
              const estAujourdhui = jour === getDateStr(new Date());
              const label = estAujourdhui ? "Today" : d.toLocaleDateString('en-CA', { weekday: 'short', day: 'numeric' });
              const nb = matchsParJour[jour]?.length || 0;
              return (
                <button key={jour} onClick={() => setJourActif(jour)} style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: jourActif === jour ? '#f97316' : 'var(--c-1a1a1a)', color: jourActif === jour ? 'white' : 'var(--c-888)', fontSize: '12px', fontWeight: jourActif === jour ? 'bold' : 'normal' }}>
                  {label}
                  <span style={{ display: 'block', fontSize: '10px', color: jourActif === jour ? 'rgba(255,255,255,0.8)' : 'var(--c-555)' }}>{nb}G</span>
                </button>
              );
            })}
          </div>
          {matchsFiltres.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', backgroundColor: 'var(--c-111)', borderRadius: '16px' }}>
              <p style={{ color: 'var(--c-666)' }}>Aucun match trouve.</p>
            </div>
          ) : matchsFiltres.map((match, i) => (
            <CarteMatchEquipesDetaille key={i} match={match} classement={classement} onSelectEquipe={setEquipeSelectionnee} />
          ))}
        </>
      )}
    </div>
  );
}

// Version de PageStatsEquipes dediee a l'onglet Analyses : detection auto saison/playoffs (pas de selecteur manuel),
// pas de fallback intersaison (les onglets jours/matchs restent affiches meme vides).
function PageStatsEquipesAnalyses({ classement, onSelectJoueur, lineupDF }) {
  const [matchsParJour, setMatchsParJour] = useState({});
  const [jourActif, setJourActif] = useState('');
  const [chargement, setChargement] = useState(true);
  const [filtre, setFiltre] = useState('');
  const [equipeSelectionnee, setEquipeSelectionnee] = useState(null);
  const saisonCourante = useSaisonCourante();

  useEffect(() => { chargerSemaine(); }, []);

  async function chargerSemaine() {
    setChargement(true);
    const resultats = await chargerProchaineSemaineAvecMatchs();
    setMatchsParJour(resultats);
    setJourActif(Object.keys(resultats).sort()[0] || '');
    setChargement(false);
  }

  const saisonDetectee = detecterSaisonMatchs(matchsParJour, saisonCourante);

  if (equipeSelectionnee) {
    const matchActif = Object.values(matchsParJour).flat().find(m =>
      m.awayTeam?.abbrev === equipeSelectionnee?.teamAbbrev?.default ||
      m.homeTeam?.abbrev === equipeSelectionnee?.teamAbbrev?.default
    );
    const abbrevEq = equipeSelectionnee?.teamAbbrev?.default;
    const equipeAdverse = matchActif
      ? classement.find(e => e.teamAbbrev?.default === (matchActif.awayTeam?.abbrev === abbrevEq ? matchActif.homeTeam?.abbrev : matchActif.awayTeam?.abbrev))
      : null;
    return <FicheEquipe equipe={equipeSelectionnee} equipeAdverse={equipeAdverse} classement={classement} onBack={() => setEquipeSelectionnee(null)} onSelectJoueur={onSelectJoueur} lineupDF={lineupDF} saison={saisonDetectee} />;
  }

  const jours = Object.keys(matchsParJour).sort();
  const matchsFiltres = filtre.length >= 2
    ? (matchsParJour[jourActif] || []).filter(m =>
      m.awayTeam?.abbrev?.toLowerCase().includes(filtre.toLowerCase()) ||
      m.homeTeam?.abbrev?.toLowerCase().includes(filtre.toLowerCase()) ||
      m.awayTeam?.commonName?.default?.toLowerCase().includes(filtre.toLowerCase()) ||
      m.homeTeam?.commonName?.default?.toLowerCase().includes(filtre.toLowerCase())
    )
    : (matchsParJour[jourActif] || []);

  return (
    <div>
      <div style={{ marginBottom: '14px' }}>
        <input
          style={{ width: '100%', padding: '11px 14px', backgroundColor: 'var(--c-1a1a1a)', border: '1px solid var(--c-333)', borderRadius: '10px', color: 'var(--c-white)', fontSize: '14px', boxSizing: 'border-box', outline: 'none' }}
          placeholder="Search a team..."
          value={filtre}
          onChange={e => setFiltre(e.target.value)}
        />
      </div>
      {chargement ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p>
      ) : jours.length === 0 ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Aucun match à venir pour le moment</p>
      ) : (
        <>
          <div style={{ color: 'var(--c-666)', fontSize: '12px', fontWeight: '600', marginBottom: '10px' }}>{formatSemaineDe(jours[0])}</div>
          <div style={{ display: 'flex', gap: '5px', marginBottom: '14px', overflowX: 'auto', paddingBottom: '4px' }}>
            {jours.map(jour => {
              const d = new Date(jour + 'T12:00:00');
              const estAujourdhui = jour === getDateStr(new Date());
              const label = estAujourdhui ? "Today" : d.toLocaleDateString('en-CA', { weekday: 'short', day: 'numeric' });
              const nb = matchsParJour[jour]?.length || 0;
              return (
                <button key={jour} onClick={() => setJourActif(jour)} style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: jourActif === jour ? '#f97316' : 'var(--c-1a1a1a)', color: jourActif === jour ? 'white' : 'var(--c-888)', fontSize: '12px', fontWeight: jourActif === jour ? 'bold' : 'normal' }}>
                  {label}
                  <span style={{ display: 'block', fontSize: '10px', color: jourActif === jour ? 'rgba(255,255,255,0.8)' : 'var(--c-555)' }}>{nb}G</span>
                </button>
              );
            })}
          </div>
          {matchsFiltres.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', backgroundColor: 'var(--c-111)', borderRadius: '16px' }}>
              <p style={{ color: 'var(--c-666)' }}>Aucun match trouve.</p>
            </div>
          ) : matchsFiltres.map((match, i) => (
            <CarteMatchEquipesDetaille key={i} match={match} classement={classement} onSelectEquipe={setEquipeSelectionnee} />
          ))}
        </>
      )}
    </div>
  );
}

// Probabilite de victoire away/home a partir des points au classement (100% si l'adversaire en a 0).
function calculerProbaVictoire(ptsAway, ptsHome) {
  const total = ptsAway + ptsHome;
  const probAway = total > 0 ? Math.round((ptsAway / total) * 100) : 50;
  return { probAway, probHome: 100 - probAway };
}

// Favori d'un match et sa probabilite de victoire, a partir du classement (points) - meme logique que
// CarteMatchEquipesDetaille. Utilise notamment par Modeles.js pour reperer le "top pick" de la semaine.
function calculerFavoriMatch(match, classement) {
  const abbrevAway = match.awayTeam?.abbrev;
  const abbrevHome = match.homeTeam?.abbrev;
  const eAway = classement.find(e => e.teamAbbrev?.default === abbrevAway);
  const eHome = classement.find(e => e.teamAbbrev?.default === abbrevHome);
  const { probAway, probHome } = calculerProbaVictoire(eAway?.points || 0, eHome?.points || 0);
  const favoriAbbrev = probAway > probHome ? abbrevAway : abbrevHome;
  return { abbrevAway, abbrevHome, probAway, probHome, favoriAbbrev, probFavori: Math.max(probAway, probHome) };
}

function CarteMatchEquipesDetaille({ match, classement, onSelectEquipe }) {
  const isMobile = useIsMobile();
  const [ouvert, setOuvert] = useState(false);

  const abbrev1 = match.awayTeam?.abbrev;
  const abbrev2 = match.homeTeam?.abbrev;
  const nom1 = match.awayTeam?.commonName?.default || abbrev1;
  const nom2 = match.homeTeam?.commonName?.default || abbrev2;
  const heure = new Date(match.startTimeUTC).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' });
  const etat = match.gameState;

  const e1 = classement.find(e => e.teamAbbrev?.default === abbrev1);
  const e2 = classement.find(e => e.teamAbbrev?.default === abbrev2);

  const pts1 = e1?.points || 0; const pts2 = e2?.points || 0;
  const wins1 = e1?.wins || 0; const wins2 = e2?.wins || 0;
  const losses1 = e1?.losses || 0; const losses2 = e2?.losses || 0;
  const otl1 = e1?.otLosses || 0; const otl2 = e2?.otLosses || 0;
  const gf1 = e1 ? e1.goalFor / (e1.gamesPlayed || 1) : 3;
  const ga1 = e1 ? e1.goalAgainst / (e1.gamesPlayed || 1) : 3;
  const gf2 = e2 ? e2.goalFor / (e2.gamesPlayed || 1) : 3;
  const ga2 = e2 ? e2.goalAgainst / (e2.gamesPlayed || 1) : 3;
  const { probAway: prob1, probHome: prob2 } = calculerProbaVictoire(pts1, pts2);
  const favori = prob1 > prob2 ? abbrev1 : abbrev2;
  const total_buts = ((gf1 + ga2 + gf2 + ga1) / 2).toFixed(1);
  const overUnder = parseFloat(total_buts) > 5.5 ? 'OVER' : 'UNDER';
  const genT = (w) => Array(5).fill(null).map(() => Math.random() * 100 < w ? 'W' : 'L');
  const win1 = Math.round((wins1 / (wins1 + losses1 + otl1 || 1)) * 100);
  const win2 = Math.round((wins2 / (wins2 + losses2 + otl2 || 1)) * 100);
 
  return (
    <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', overflow: 'hidden', marginBottom: '10px' }}>
      <div onClick={() => setOuvert(!ouvert)} style={{ padding: isMobile ? '12px 14px' : '16px 20px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '8px' : '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <TeamAbbrevText teamAbbrev={abbrev1} style={{ fontSize: '17px', cursor: 'pointer' }} onClick={e => { e.stopPropagation(); onSelectEquipe(e1); }} />
            <div>
              <div style={{ fontWeight: 'bold', fontSize: isMobile ? '13px' : '14px' }}>{isMobile ? abbrev1 : nom1}</div>
              <div style={{ color: 'var(--c-666)', fontSize: '10px' }}>{wins1}W-{losses1}L-{otl1}OT</div>
            </div>
          </div>
          <span style={{ color: 'var(--c-444)', fontWeight: 'bold', fontSize: '13px' }}>VS</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <div>
              <div style={{ fontWeight: 'bold', fontSize: isMobile ? '13px' : '14px' }}>{isMobile ? abbrev2 : nom2}</div>
              <div style={{ color: 'var(--c-666)', fontSize: '10px' }}>{wins2}W-{losses2}L-{otl2}OT</div>
            </div>
            <TeamAbbrevText teamAbbrev={abbrev2} style={{ fontSize: '17px', cursor: 'pointer' }} onClick={e => { e.stopPropagation(); onSelectEquipe(e2); }} />
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {etat === 'LIVE' || etat === 'CRIT'
              ? <span style={{ backgroundColor: 'rgba(239,68,68,0.15)', color: 'var(--color-negative)', padding: '2px 8px', borderRadius: '20px', fontSize: '11px', fontWeight: 'bold' }}>LIVE</span>
              : <span style={{ color: 'var(--c-666)', fontSize: '12px' }}>{heure}</span>}
          </div>
          <div style={{ color: '#f97316', fontSize: '11px' }}>{favori} {Math.max(prob1, prob2)}% · {overUnder}</div>
          <span style={{ color: ouvert ? '#f97316' : 'var(--c-444)', fontSize: '11px' }}>{ouvert ? '▲' : '▼'}</span>
        </div>
      </div>
 
      <div style={{ padding: '0 14px 8px' }}>
        <span style={{ fontSize: '10px', color: 'var(--c-444)' }}>Click on a logo to view the team stats</span>
      </div>
 
      {ouvert && (
        <div style={{ borderTop: '1px solid var(--c-222)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1px 1fr' }}>
            <div onClick={e => { e.stopPropagation(); if (e1) onSelectEquipe(e1); }} style={{ padding: isMobile ? '14px' : '20px', cursor: 'pointer', backgroundColor: 'var(--c-111)' }} onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'var(--c-111)'}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <TeamAbbrevText teamAbbrev={abbrev1} style={{ fontSize: '26px' }} />
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 'bold', fontSize: '14px', color: 'var(--c-white)' }}>{isMobile ? abbrev1 : nom1}</div>
                  <div style={{ color: 'var(--c-666)', fontSize: '11px' }}>{wins1}V · {losses1}D · {otl1}DP</div>
                </div>
              </div>
              {[['Points', pts1, '#f97316'], ['Win%', `${win1}%`, 'var(--color-text)'], ['Goals/G', gf1.toFixed(2), 'var(--color-text)'], ['GA/G', ga1.toFixed(2), 'var(--color-text)']].map(([l, v, c], i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
                  <span style={{ color: 'var(--c-666)', fontSize: '11px' }}>{l}</span>
                  <span style={{ fontWeight: 'bold', color: c, fontSize: '12px' }}>{v}</span>
                </div>
              ))}
              <div style={{ marginTop: '10px' }}>
                <div style={{ color: 'var(--c-666)', fontSize: '9px', marginBottom: '4px' }}>Form</div>
                <div style={{ display: 'flex', gap: '3px' }}>
                  {genT(win1).map((r, i) => <div key={i} style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: r === 'W' ? '#f97316' : 'var(--c-333)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '8px', fontWeight: 'bold', color: 'var(--c-white)' }}>{r}</div>)}
                </div>
              </div>
              <div style={{ marginTop: '12px', textAlign: 'center' }}><span style={{ fontSize: '10px', color: '#f97316' }}>View stats →</span></div>
            </div>
 
            <div style={{ backgroundColor: 'var(--c-222)', width: '1px' }} />
 
            <div onClick={e => { e.stopPropagation(); if (e2) onSelectEquipe(e2); }} style={{ padding: isMobile ? '14px' : '20px', cursor: 'pointer', backgroundColor: 'var(--c-111)' }} onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'var(--c-111)'}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
                <TeamAbbrevText teamAbbrev={abbrev2} style={{ fontSize: '26px' }} />
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 'bold', fontSize: '14px', color: 'var(--c-white)' }}>{isMobile ? abbrev2 : nom2}</div>
                  <div style={{ color: 'var(--c-666)', fontSize: '11px' }}>{wins2}V · {losses2}D · {otl2}DP</div>
                </div>
              </div>
              {[['Points', pts2, '#f97316'], ['Win%', `${win2}%`, 'var(--color-text)'], ['Goals/G', gf2.toFixed(2), 'var(--color-text)'], ['GA/G', ga2.toFixed(2), 'var(--color-text)']].map(([l, v, c], i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
                  <span style={{ color: 'var(--c-666)', fontSize: '11px' }}>{l}</span>
                  <span style={{ fontWeight: 'bold', color: c, fontSize: '12px' }}>{v}</span>
                </div>
              ))}
              <div style={{ marginTop: '10px' }}>
                <div style={{ color: 'var(--c-666)', fontSize: '9px', marginBottom: '4px' }}>Form</div>
                <div style={{ display: 'flex', gap: '3px' }}>
                  {genT(win2).map((r, i) => <div key={i} style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: r === 'W' ? '#f97316' : 'var(--c-333)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '8px', fontWeight: 'bold', color: 'var(--c-white)' }}>{r}</div>)}
                </div>
              </div>
              <div style={{ marginTop: '12px', textAlign: 'center' }}><span style={{ fontSize: '10px', color: '#f97316' }}>View stats →</span></div>
            </div>
          </div>
 
          <div style={{ padding: isMobile ? '10px 14px' : '12px 20px', borderTop: '1px solid var(--c-222)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
              <span style={{ color: '#f97316', fontWeight: 'bold', fontSize: '11px' }}>{abbrev1} {prob1}%</span>
              <span style={{ color: 'var(--c-white)', fontWeight: 'bold', fontSize: '11px' }}>{prob2}% {abbrev2}</span>
            </div>
            <div style={{ display: 'flex', borderRadius: '6px', overflow: 'hidden', height: '22px' }}>
              <div style={{ width: `${prob1}%`, background: '#f97316', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '11px', color: 'var(--c-white)' }}>{prob1}%</div>
              <div style={{ width: `${prob2}%`, background: 'var(--c-333)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '11px', color: 'var(--c-white)' }}>{prob2}%</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px', marginTop: '10px' }}>
              <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '8px', padding: '8px', textAlign: 'center' }}>
                <div style={{ color: 'var(--c-666)', fontSize: '9px', marginBottom: '2px' }}>Favorite</div>
                <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#f97316' }}>{favori} {Math.max(prob1, prob2)}%</div>
              </div>
              <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '8px', padding: '8px', textAlign: 'center' }}>
                <div style={{ color: 'var(--c-666)', fontSize: '9px', marginBottom: '2px' }}>Predicted Total</div>
                <div style={{ fontSize: '12px', fontWeight: 'bold', color: 'var(--c-white)' }}>{total_buts} buts</div>
              </div>
              <div style={{ backgroundColor: overUnder === 'OVER' ? 'rgba(249,115,22,0.15)' : 'var(--c-1a1a1a)', border: overUnder === 'OVER' ? '1px solid rgba(249,115,22,0.4)' : '1px solid var(--c-222)', borderRadius: '8px', padding: '8px', textAlign: 'center' }}>
                <div style={{ color: 'var(--c-666)', fontSize: '9px', marginBottom: '2px' }}>Rec.</div>
                <div style={{ fontSize: '12px', fontWeight: 'bold', color: overUnder === 'OVER' ? '#f97316' : 'var(--color-text)' }}>{overUnder}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
 
// Couleur du shot chart EDGE basee sur le nombre brut de tirs (pas un pourcentage).
function orangeParTirs(val) {
  const v = Number(val) || 0;
  if (v === 0) return '#FFFFFF';
  if (v <= 20) return '#FFCC80';
  if (v <= 40) return '#FF8C00';
  return '#E65100';
}

function FicheEquipe({ equipe, equipeAdverse, classement, onBack, onSelectJoueur, lineupDF, saison = construireSaisonReg(seasonIdDepuisDate()), isFavorite, onToggleFavorite }) {
  const isMobile = useIsMobile();
  const [ongletPeriode, setOngletPeriode] = useState('SZN');
  const [ongletShot, setOngletShot] = useState('SZN');
  const [typeShot, setTypeShot] = useState('POUR');
  const [chargement, setChargement] = useState(true);
  const [statsEquipe, setStatsEquipe] = useState(null);
  const [statsAdverse, setStatsAdverse] = useState(null);
  const [gameLog, setGameLog] = useState([]);
  const [ongletFiche, setOngletFiche] = useState('stats');
  const [rosterEquipe, setRosterEquipe] = useState([]);
  const [chargementRoster, setChargementRoster] = useState(false);
  const [prochainMatch, setProchainMatch] = useState(null);
 
  const abbrev = equipe?.teamAbbrev?.default || '';
  const abbrevAdv = equipeAdverse?.teamAbbrev?.default || '';
  const nom = equipe?.teamName?.default || equipe?.teamCommonName?.default || abbrev;
  const division = equipe?.divisionName || '';
  const pts = equipe?.points || 0;
  const wins = equipe?.wins || 0;
  const losses = equipe?.losses || 0;
  const otl = equipe?.otLosses || 0;
  const gp = equipe?.gamesPlayed || 1;
  const gf = equipe?.goalFor || 0;
  const ga = equipe?.goalAgainst || 0;
  const rang = equipe?.leagueSequence || (classement.findIndex(e => e.teamAbbrev?.default === abbrev) + 1);
 
  useEffect(() => { chargerStats(); }, [abbrev, saison]);

  useEffect(() => {
    if (ongletFiche === 'lineup') chargerRoster();
  }, [ongletFiche, saison]);

  // "Prochain match" : meme helper que FicheJoueur (trouverProchainMatchEquipe), avec le meme
  // repli hors-saison (premiere journee de la saison suivante si le calendrier courant est
  // termine). equipeAdverse (optionnel, derive d'un match du jour deja charge par l'appelant)
  // sert pour le contexte de matchup ; ce bloc fonctionne independamment, pour toute equipe
  // ouverte directement depuis la recherche, sans match du jour connu a l'avance.
  useEffect(() => {
    let annule = false;
    setProchainMatch(null);
    (async () => {
      try {
        let prochain = await trouverProchainMatchEquipe(abbrev, saison.seasonId);
        if (!prochain) {
          const anneeDebut = parseInt(saison.seasonId.slice(0, 4), 10);
          prochain = await trouverProchainMatchEquipe(abbrev, `${anneeDebut + 1}${anneeDebut + 2}`);
        }
        if (annule || !prochain) return;
        const domicile = prochain.homeTeam?.abbrev === abbrev;
        setProchainMatch({ abbrev: domicile ? prochain.awayTeam?.abbrev : prochain.homeTeam?.abbrev, gameDate: prochain.gameDate, domicile });
      } catch { if (!annule) setProchainMatch(null); }
    })();
    return () => { annule = true; };
  }, [abbrev, saison]);

  async function chargerRoster() {
    setChargementRoster(true);
    try {
      const res = await fetch(getUrl('roster/' + abbrev + '/' + saison.seasonId));
      const data = await res.json();
      const fmt = (joueurs, pos) => (joueurs || []).map(j => ({
        id: j.id,
        nom: ((j.firstName && j.firstName.default) || '') + ' ' + ((j.lastName && j.lastName.default) || ''),
        numero: j.sweaterNumber || '',
        position: j.positionCode || pos,
        equipe: abbrev,
        ligne: null, goals: null, assists: null, points: null,
      }));
      const tous = [...fmt(data.forwards, 'F'), ...fmt(data.defensemen, 'D'), ...fmt(data.goalies, 'G')];
      setRosterEquipe(tous);
      // Charger stats en batch
      const batchSize = 5;
      const result = [...tous];
      for (let i = 0; i < tous.length; i += batchSize) {
        const batch = tous.slice(i, i + batchSize);
        const stats = await Promise.all(batch.map(async (j) => {
          try {
            const r = await fetch(getUrl('player/' + j.id + '/landing'));
            const d = await r.json();
            const s = extraireStatsSaisonJoueur(d, saison.seasonId, saison.gameType);
            const isG = j.position === 'G';
            if (isG) {
              return { ...j, gaa: s?.goalsAgainstAvg?.toFixed(2) ?? '-', svp: s?.savePctg ? (s.savePctg * 100).toFixed(1) + '%' : '-' };
            }
            return { ...j, goals: s?.goals ?? 0, assists: s?.assists ?? 0, points: s?.points ?? 0 };
          } catch { return j; }
        }));
        stats.forEach((s, idx) => { result[i + idx] = s; });
        setRosterEquipe([...result]);
      }
    } catch (err) { console.error(err); }
    setChargementRoster(false);
  }

  async function chargerStats() {
    setChargement(true);
    try {
      const estEnProduction = window.location.hostname !== 'localhost' && !window.location.hostname.includes('github.dev');
      const statsPath = `https://api.nhle.com/stats/rest/en/team/summary?cayenneExp=seasonId%3D${saison.seasonId}%20and%20gameTypeId%3D${saison.gameType}`;
      const urlStats = estEnProduction ? `/api/nhl?path=${encodeURIComponent(statsPath)}` : statsPath;
      const resStats = await fetch(urlStats);
      const dataStats = await resStats.json();
      const teamStats = dataStats.data?.find(t =>
        t.teamFullName?.toLowerCase().includes(nom.split(' ').pop().toLowerCase()) ||
        t.teamFullName?.toLowerCase().includes((equipe?.placeName?.default || '').toLowerCase())
      );
      setStatsEquipe(teamStats || null);

      if (abbrevAdv) {
        const nomAdv = equipeAdverse?.teamName?.default || equipeAdverse?.teamCommonName?.default || abbrevAdv;
        const teamStatsAdv = dataStats.data?.find(t =>
          t.teamFullName?.toLowerCase().includes(nomAdv.split(' ').pop().toLowerCase()) ||
          t.teamFullName?.toLowerCase().includes((equipeAdverse?.placeName?.default || '').toLowerCase())
        );
        setStatsAdverse(teamStatsAdv || null);
      }

      const res2 = await fetch(getUrl(`club-schedule-season/${abbrev}/${saison.seasonId}`));
      const data2 = await res2.json();
      const matchsJoues = (data2.games || []).filter(g => (g.gameState === 'OFF' || g.gameState === 'FINAL') && g.gameType === saison.gameType).slice(-20);
      const matchsAvecSog = await getSOGParPeriode(matchsJoues, abbrev);
      setGameLog(matchsAvecSog);
    } catch (err) { console.error(err); }
    setChargement(false);
  }
 
  const getMatchsPeriode = (periode) => {
    switch (periode) {
      case 'L5': return gameLog.slice(-5);
      case 'L10': return gameLog.slice(-10);
      case 'L20': return gameLog.slice(-20);
      default: return null;
    }
  };
 
  const matchsPeriode = getMatchsPeriode(ongletPeriode);
 
  const getStatsPeriode = (matchs) => {
    if (!matchs || matchs.length === 0) return null;
    const nb = matchs.length;
    const bp = matchs.reduce((s, m) => { const dom = m.homeTeam?.abbrev === abbrev; return s + (dom ? (m.homeTeam?.score || 0) : (m.awayTeam?.score || 0)); }, 0);
    const bc = matchs.reduce((s, m) => { const dom = m.homeTeam?.abbrev === abbrev; return s + (dom ? (m.awayTeam?.score || 0) : (m.homeTeam?.score || 0)); }, 0);
    const victoires = matchs.filter(m => { const dom = m.homeTeam?.abbrev === abbrev; return (dom ? m.homeTeam?.score : m.awayTeam?.score) > (dom ? m.awayTeam?.score : m.homeTeam?.score); }).length;
    return { bp, bc, bpMoy: (bp / nb).toFixed(2), bcMoy: (bc / nb).toFixed(2), victoires, nb };
  };
 
  const statsPeriode = getStatsPeriode(matchsPeriode);
 
  const ppPct = statsEquipe?.powerPlayPct ? (statsEquipe.powerPlayPct * 100).toFixed(1) : '-';
  const pkPct = statsEquipe?.penaltyKillPct ? (statsEquipe.penaltyKillPct * 100).toFixed(1) : '-';
  const sogPour = statsEquipe?.shotsForPerGame?.toFixed(1) ?? '-';
  const sogContre = statsEquipe?.shotsAgainstPerGame?.toFixed(1) ?? '-';
  const sogPourNum = statsEquipe?.shotsForPerGame ?? 0;
  const sogContreNum = statsEquipe?.shotsAgainstPerGame ?? 0;
  const faceoffPct = statsEquipe?.faceoffWinPct ? (statsEquipe.faceoffWinPct * 100).toFixed(1) : '-';
  const ptsPct = statsEquipe?.pointPct ? (statsEquipe.pointPct * 100).toFixed(1) : ((pts / (gp * 2)) * 100).toFixed(1);
 
  const toutesEquipesSorted = [...classement].sort((a, b) => (b.goalFor / (b.gamesPlayed || 1)) - (a.goalFor / (a.gamesPlayed || 1)));
  const rangOff = toutesEquipesSorted.findIndex(e => e.teamAbbrev?.default === abbrev) + 1;
  const toutesEquipesDefSorted = [...classement].sort((a, b) => (a.goalAgainst / (a.gamesPlayed || 1)) - (b.goalAgainst / (b.gamesPlayed || 1)));
  const rangDef = toutesEquipesDefSorted.findIndex(e => e.teamAbbrev?.default === abbrev) + 1;
 
  const streak = equipe?.streakCode && equipe?.streakCount ? `${equipe.streakCode}${equipe.streakCount}` : '-';
  const l10Wins = equipe?.l10Wins || 0;
  const l10Losses = equipe?.l10Losses || 0;
  const l10Gf = equipe?.l10GoalsFor || 0;
  const l10Ga = equipe?.l10GoalsAgainst || 0;
 
  const getMatchsShotPeriode = () => {
    if (ongletShot === 'SZN') return null;
    switch (ongletShot) {
      case 'L5': return gameLog.slice(-5);
      case 'L10': return gameLog.slice(-10);
      case 'L20': return gameLog.slice(-20);
      default: return null;
    }
  };
 
  const matchsShotPeriode = getMatchsShotPeriode();
  const sogPourPeriode = matchsShotPeriode ? calcSOGPeriode(matchsShotPeriode, 'POUR') : sogPour;
  const sogContrePeriode = matchsShotPeriode ? calcSOGPeriode(matchsShotPeriode, 'CONTRE') : sogContre;
  const sogBase = typeShot === 'POUR' ? parseFloat(sogPourPeriode) || sogPourNum : parseFloat(sogContrePeriode) || sogContreNum;
 
  // Repartition approximative des tirs de l'equipe par zone EDGE (idx 0-15, meme ordre que ZONE_KEYS dans FicheJoueur).
  const ZONE_PCTS_EQUIPE = [0.14, 0.10, 0.12, 0.08, 0.08, 0.05, 0.04, 0.05, 0.04, 0.06, 0.06, 0.08, 0.03, 0.03, 0.02, 0.02];
  const zonesEquipeVal = ZONE_PCTS_EQUIPE.map(pct => Math.max(0, Math.round(sogBase * pct)));
  const getValeurZoneEquipe = (idx) => zonesEquipeVal[idx] ?? 0;

  // Zones du shot chart copiees telles quelles du code NHL EDGE (viewBox 0 0 204 214), identique a FicheJoueur.
  const EDGE_ZONES = [
    { idx: 12, tx: 2,   ty: 33,  lx: 25,  ly: 75,
      d: 'M9.40101 1.57176C9.55325 1.27053 9.73045 0.982587 9.93075 0.710938H32.3784C32.4446 0.975807 32.5108 1.30689 32.577 1.57176C36.2857 14.6735 43.7983 26.3803 54.1638 35.2101C54.6935 35.6737 55.2895 36.1372 55.8854 36.6007C56.1413 36.7829 56.3846 36.982 56.6138 37.1967L26.9486 76.927L0.726569 112.022V33.8196C0.721648 22.4932 3.71446 11.3672 9.40101 1.57176Z' },
    { idx: 5, tx: 34, ty: 34, lx: 58, ly: 52,
      d: 'M0.931572 0.930176H51.8242L24.8811 36.3554C24.8811 36.3554 17.3968 31.366 10.4116 20.8881C3.42631 10.4102 0.931572 0.930176 0.931572 0.930176Z' },
    { idx: 0, tx: 59, ty: 33, lx: 101, ly: 69,
      d: 'M57.7579 0.932373H28.8189L0.378906 38.3534C2.10057 39.6116 3.87154 42.345 10.3579 45.3387C16.8442 48.3324 33.8084 53.8208 46.781 52.8229C59.7537 51.825 69.2945 48.2524 75.72 44.3408C82.1454 40.4292 82.8163 39.8126 84.701 38.3534L57.7579 0.932373Z' },
    { idx: 1, tx: 85, ty: 33, lx: 101, ly: 44,
      d: 'M1.89018 0.909912C1.83305 1.26 1.81087 1.61491 1.82396 1.96939V3.02887C2.08446 6.65021 3.71573 10.036 6.38546 12.4966C9.05519 14.9572 12.5626 16.3075 16.1931 16.2723C17.3087 16.2749 18.4206 16.1414 19.5039 15.875C22.4491 15.2211 25.1117 13.6517 27.1101 11.3916C29.1084 9.13151 30.3401 6.29681 30.6284 3.29374C30.6284 2.89643 30.6946 2.56535 30.6946 2.16804V1.96939C30.7036 1.61497 30.6814 1.26045 30.6284 0.909912 Z' },
    { idx: 7, tx: 117, ty: 33, lx: 145, ly: 52,
      d: 'M51.6466 0.930176H0.753906L27.6971 36.3554C27.6971 36.3554 35.1813 31.366 42.1665 20.8881C49.1518 10.4102 51.6466 0.930176 51.6466 0.930176Z' },
    { idx: 13, tx: 145, ty: 34, lx: 180, ly: 75,
      d: 'M47.2385 1.8369C47.1061 1.57203 46.9074 1.30716 46.775 0.976074H24.7247C24.6585 1.24094 24.5923 1.57203 24.526 1.8369C20.8929 14.8168 13.4966 26.4297 3.27034 35.2104C2.74061 35.6739 2.14465 36.1375 1.5487 36.601C1.28383 36.7996 1.08518 36.9983 0.820312 37.1969L29.9559 76.5962L55.7143 111.36V33.8198C55.7227 22.6026 52.801 11.5778 47.2385 1.8369Z' },
    { idx: 3, tx: 27, ty: 72, lx: 57, ly: 105,
      d: 'M54.3228 11.6458L37.7023 62.6331L37.4374 63.4277C23.5318 58.7263 11.1492 50.4491 0.488281 40.9138L31.2793 0.190186C38.2132 5.35669 46.0181 9.23673 54.3228 11.6458Z' },
    { idx: 2, tx: 65, ty: 82, lx: 101, ly: 116,
      d: 'M74.7334 51.3679C62.8805 55.8045 49.1735 57.3937 35.7314 57.3937C23.7477 57.4086 11.8443 55.4396 0.503721 51.5666H0.4375L17.0581 0.645453C23.2847 2.40487 29.7245 3.29618 36.1949 3.29414C43.3121 3.29822 50.3889 2.22665 57.1858 0.115723L74.7334 51.3679Z' },
    { idx: 4, tx: 122, ty: 70, lx: 145, ly: 105,
      d: 'M0.246094 11.8293L15.9465 61.8497L16.2124 62.7219C30.118 58.0205 41.2368 50.9193 51.8977 41.4503L21.1068 0.925293C14.182 6.07599 8.55463 9.49463 0.246094 11.8293Z' },
    { idx: 9, tx: 2, ty: 114, lx: 30, ly: 155,
      d: 'M63.2888 21.6135L60.1104 31.4137L59.8456 32.1421L47.7419 68.5814L47.6095 68.9125H2.51622C1.65541 68.3166 0.860811 67.7206 0 67.1247V36.4661L22.1592 6.49746L22.2254 6.43124L26.7281 0.47168C31.7535 4.21383 38.9179 9.74545 42.9095 12.2402C46.9011 14.7349 56.8503 19.8388 63.2888 21.6135Z' },
    { idx: 11, tx: 50, ty: 133, lx: 101, ly: 165,
      d: 'M106.178 48.6473L89.7131 0.223145C89.7131 0.223145 75.2436 7.20841 52.7909 7.20841C30.3383 7.20841 16.8667 1.71999 16.8667 1.71999L0.900391 48.6473H106.178Z' },
    { idx: 10, tx: 138, ty: 113, lx: 170, ly: 155,
      d: 'M0.711205 21.6155L3.88959 31.4157L4.15445 32.144L16.2581 68.5834L16.3905 68.9145H61.4838C62.3446 68.3185 63.1392 67.7226 64 67.1266V36.468L41.8408 6.49941L41.7746 6.43319L37.2719 0.473633C32.2465 4.21578 25.0821 9.74741 21.0905 12.2421C17.0989 14.7369 7.14973 19.8408 0.711205 21.6155Z' },
    { idx: 14, tx: 3, ty: 180, lx: 101, ly: 201,
      d: 'M199.578 0.846191V30.7102L0.0664062 31.0413V0.846191H199.578Z' },
    { idx: 6, tx: 13, ty: 3, lx: 44.95, ly: 20.5,
      d: 'M49.713 29.9225V0.19458C39.0746 0.871745 28.7801 4.22718 19.7861 9.94905C14.1774 13.5278 9.16226 17.9608 4.92212 23.0877C4.32491 23.8177 3.79406 24.4812 3.2632 25.2112C2.40709 26.3187 1.6097 27.4705 0.874357 28.6617C0.60893 29.1262 0.277146 29.5244 0.0117188 29.9889H49.713V29.9225Z' },
    { idx: 8, tx: 141, ty: 3, lx: 159.05, ly: 20.5,
      d: 'M0.332031 29.9894H49.5314C49.2679 29.5331 48.9806 29.091 48.6705 28.665C47.9367 27.4763 47.1411 26.327 46.2867 25.2217C45.7719 24.4873 45.2194 23.78 44.6313 23.1028C40.4477 17.9899 35.4872 13.5657 29.9311 9.99175C21.0524 4.28415 10.8653 0.934027 0.332031 0.257812V29.9894Z' },
  ];
  const BEHIND_NET_D = 'M63.38,2.13 L140.33,2.13 L140.33,33.98 L63.38,33.98 Z';
  const EDGE_BORDER_PATHS = [
    'M201.243 181.978H2.32703',
    'M2.06226 77.0239V212.041L201.574 211.71V147.612L201.243 147.214L174.756 111.788C174.663 111.896 174.551 111.986 174.425 112.053L172.637 113.642C169.399 116.471 165.994 119.102 162.44 121.522C161.712 121.985 160.983 122.515 160.321 122.979L158.136 124.369C157.407 124.833 156.679 125.23 155.951 125.694C155.222 126.091 154.494 126.554 153.766 126.952C152.044 127.879 150.322 128.806 148.534 129.667C148.269 129.799 148.071 129.865 147.806 129.998C147.409 130.196 147.011 130.395 146.548 130.594C145.753 130.991 144.959 131.322 144.164 131.653C142.972 132.183 141.846 132.646 140.655 133.11C138.712 133.722 139.674 133.589 139.21 133.722M139.463 134.368V134.434L144.628 150.393L154.825 181.647L154.891 181.846L154.957 181.978V182.045',
    'M2.06226 148.141L28.4163 112.781C39.233 122.483 51.8876 129.914 65.6299 134.633',
    'M50.3319 182.045L65.6282 134.633C89.5741 142.84 115.628 142.465 139.328 133.573',
    'M201.574 73.5144V147.612L174.69 111.788',
    'M65.6269 134.699C51.8845 129.98 39.2297 122.549 28.4129 112.848L59.2038 71.7267C71.3582 80.9416 86.1977 85.9192 101.45 85.8972C116.977 85.8948 132.066 80.7487 144.359 71.2632L174.753 111.854C164.445 121.315 151.805 128.293 138.711 133.223M65.6269 134.699L82.1811 83.381M65.6269 134.699C89.5726 142.906 115.012 142.115 138.711 133.223M138.711 133.223L123.103 83.3147',
    'M63.3829 33.9166H33.7177C33.7839 34.1814 33.8501 34.5125 33.9163 34.7774C37.7986 48.4321 45.7152 60.5955 56.6288 69.6739L58.4166 71.0645C58.6815 71.2631 58.8802 71.3955 59.145 71.5942L87.4198 33.8503H63.3829',
    'M140.323 33.9165H116.352L144.296 71.1968L145.091 70.6009C145.687 70.1374 146.283 69.6738 146.879 69.1441C157.498 60.1377 165.197 48.1742 168.995 34.7773C169.061 34.5125 169.127 34.1814 169.194 33.9165H140.323Z',
    'M174.695 111.788L144.302 71.1968L145.096 70.6009C145.692 70.1374 146.288 69.6738 146.884 69.1441C157.504 60.1377 165.203 48.1742 169.001 34.7773C169.067 34.5125 169.133 34.1814 169.199 33.9165H192.177C192.375 34.1814 192.508 34.5125 192.706 34.7773C198.528 44.7915 201.59 56.1703 201.579 67.7535V73.5144',
    'M11.3983 33.9164H63.3788V2.13208C51.9534 2.90187 40.9278 6.64555 31.3959 12.9917C25.7999 16.7484 20.7999 21.3243 16.5633 26.5663C15.9673 27.2947 15.3713 28.0893 14.8416 28.8176C13.9808 30.0096 13.12 31.2677 12.3254 32.5258L11.3983 33.9164Z',
    'M140.329 33.9166H192.177C191.912 33.4531 191.581 32.9896 191.316 32.5261C190.522 31.2679 189.661 30.0098 188.8 28.8179C188.204 28.0233 187.674 27.2949 187.012 26.5665C182.618 21.101 177.389 16.3633 171.517 12.5284C162.188 6.43841 151.446 2.85769 140.329 2.13232V33.9166Z',
    'M140.327 2.13219C139.467 2.06597 138.539 1.99976 137.679 1.99976H65.9642C65.1034 1.99976 64.2426 2.06597 63.3817 2.13219V33.9827H87.4852',
    'M2.06228 77.024V67.7535C2.05214 56.1703 5.1139 44.7915 10.9354 34.7773L11.4651 33.9165H33.7803C33.8465 34.1814 33.9127 34.5125 33.9789 34.7773C37.8613 48.432 45.7779 60.5955 56.6914 69.6738L58.4793 71.0644C58.7441 71.2631 58.9428 71.3955 59.2077 71.5941L28.4167 112.715',
    'M63.38 2.13 L63.38 33.98',
    'M140.33 2.13 L140.33 33.98',
  ];

  const getAnalyseMatchup = () => {
    if (!abbrevAdv || !equipeAdverse) return null;
    const gfEq = gf / gp; const gaEq = ga / gp;
    const gfAdv = equipeAdverse.goalFor / (equipeAdverse.gamesPlayed || 1);
    const gaAdv = equipeAdverse.goalAgainst / (equipeAdverse.gamesPlayed || 1);
    const sogEq = sogPourNum; const sogContreEq = sogContreNum;
    const sogEqAdv = statsAdverse?.shotsForPerGame ?? 0;
    const sogContreAdv = statsAdverse?.shotsAgainstPerGame ?? 0;
    const ppEq = statsEquipe?.powerPlayPct ?? 0; const pkEq = statsEquipe?.penaltyKillPct ?? 0;
    const ppAdv = statsAdverse?.powerPlayPct ?? 0; const pkAdv = statsAdverse?.penaltyKillPct ?? 0;
    let scoreEq = 0, scoreAdv = 0, raisonsEq = [], raisonsAdv = [];
    if (gfEq > gaAdv + 0.2) { scoreEq += 2; raisonsEq.push(`efficient offense (${gfEq.toFixed(2)} B/m) vs weak defense (${gaAdv.toFixed(2)} GA/G)`); }
    else if (gaAdv < gfEq - 0.2) { scoreAdv += 2; raisonsAdv.push(`defense solide (${gaAdv.toFixed(2)} GA/G)`); }
    else { scoreEq += 1; scoreAdv += 1; }
    if (gaEq < gfAdv - 0.2) { scoreEq += 2; raisonsEq.push(`defense forte (${gaEq.toFixed(2)} GA/G)`); }
    else if (gfAdv > gaEq + 0.2) { scoreAdv += 2; raisonsAdv.push(`attaque dangereuse (${gfAdv.toFixed(2)} B/m)`); }
    else { scoreEq += 1; scoreAdv += 1; }
    if (sogEq > 0 && sogContreAdv > 0) {
      if (sogEq > sogContreAdv + 1) { scoreEq += 1; raisonsEq.push(`plus de tirs (${sogEq.toFixed(1)}/m)`); }
      else if (sogContreAdv > sogEq + 1) { scoreAdv += 1; raisonsAdv.push(`accorde peu de tirs (${sogContreAdv.toFixed(1)}/m)`); }
    }
    if (sogContreEq > 0 && sogEqAdv > 0) {
      if (sogContreEq < sogEqAdv - 1) { scoreEq += 1; raisonsEq.push(`defense solide en tirs (${sogContreEq.toFixed(1)}/m)`); }
      else if (sogEqAdv > sogContreEq + 1) { scoreAdv += 1; raisonsAdv.push(`genere plus de tirs (${sogEqAdv.toFixed(1)}/m)`); }
    }
    if (ppEq > 0.22 && pkAdv < 0.80) { scoreEq += 1; raisonsEq.push(`PP puissant (${(ppEq * 100).toFixed(1)}%)`); }
    if (ppAdv > 0.22 && pkEq < 0.80) { scoreAdv += 1; raisonsAdv.push(`PP adverse efficace (${(ppAdv * 100).toFixed(1)}%)`); }
    const favorable = scoreEq >= scoreAdv;
    const marge = Math.abs(scoreEq - scoreAdv);
    let niveau = marge >= 4 ? 'tres favorable' : marge >= 2 ? 'favorable' : 'legerement favorable';
    if (marge === 0) niveau = 'equilibre';
    const equipeGagnante = scoreEq > scoreAdv ? abbrev : scoreAdv > scoreEq ? abbrevAdv : null;
    const raisonsFinales = favorable ? raisonsEq : raisonsAdv;
    const conclusion = equipeGagnante
      ? `Matchup ${niveau} pour ${equipeGagnante} — ${raisonsFinales.slice(0, 2).join(', et ')}.`
      : `Matchup equilibre entre ${abbrev} et ${abbrevAdv}.`;
    return { conclusion, favorable, scoreEq, scoreAdv, equipeGagnante };
  };
 
  const analyseMatchup = getAnalyseMatchup();
  const matchsGraphe = matchsPeriode || gameLog.slice(-10);
  const maxButs = Math.max(...(matchsGraphe.length > 0 ? matchsGraphe.map(m => { const dom = m.homeTeam?.abbrev === abbrev; return Math.max(dom ? (m.homeTeam?.score || 0) : (m.awayTeam?.score || 0), dom ? (m.awayTeam?.score || 0) : (m.homeTeam?.score || 0)); }) : [1]), 1);
  const pad = isMobile ? '14px' : '20px';
 
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <button onClick={onBack} style={{ backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-333)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px' }}>Back</button>
        {onToggleFavorite && (
          <button
            onClick={() => onToggleFavorite('team', abbrev)}
            aria-label={isFavorite ? 'Retirer de la liste de suivi' : 'Ajouter a la liste de suivi'}
            title={isFavorite ? 'Retirer de la liste de suivi' : 'Ajouter a la liste de suivi'}
            style={{ backgroundColor: 'transparent', color: isFavorite ? '#f97316' : 'var(--c-666)', border: `1px solid ${isFavorite ? '#f97316' : 'var(--c-333)'}`, padding: '7px 12px', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', minWidth: '44px', minHeight: '44px' }}
          >{isFavorite ? '★' : '☆'}</button>
        )}
      </div>
      <div style={{ display: 'flex', gap: '4px', marginBottom: '16px', backgroundColor: 'var(--c-0d0d0d)', borderRadius: '10px', padding: '4px', border: '1px solid var(--c-161616)', width: 'fit-content' }}>
        <button onClick={() => setOngletFiche('stats')} style={{ padding: '8px 18px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: ongletFiche === 'stats' ? '#f97316' : 'transparent', color: ongletFiche === 'stats' ? 'white' : 'var(--c-555)', fontSize: '13px', fontWeight: ongletFiche === 'stats' ? '600' : 'normal' }}>Stats</button>
        <button onClick={() => setOngletFiche('lineup')} style={{ padding: '8px 18px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: ongletFiche === 'lineup' ? '#f97316' : 'transparent', color: ongletFiche === 'lineup' ? 'white' : 'var(--c-555)', fontSize: '13px', fontWeight: ongletFiche === 'lineup' ? '600' : 'normal' }}>Lineup</button>
      </div>
 
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '16px', backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: '16px' }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <h2 style={{ margin: 0, fontSize: isMobile ? '18px' : '22px', fontWeight: '900', color: 'var(--c-white)' }}>{nom}</h2>
            <TeamAbbrevText teamAbbrev={abbrev} style={{ fontSize: '13px' }} />
          </div>
          <div style={{ color: 'var(--c-666)', fontSize: '12px', marginBottom: '6px' }}>Division {division}</div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ color: '#f97316', fontWeight: 'bold', fontSize: '14px' }}>{pts} pts</span>
            <span style={{ color: 'var(--c-888)', fontSize: '13px' }}>{wins}W · {losses}L · {otl}OT</span>
            <span style={{ backgroundColor: equipe?.streakCode === 'W' ? 'rgba(249,115,22,0.15)' : 'rgba(239,68,68,0.15)', color: equipe?.streakCode === 'W' ? '#f97316' : 'var(--color-negative)', fontSize: '11px', padding: '2px 8px', borderRadius: '20px', fontWeight: 'bold' }}>{streak}</span>
          </div>
        </div>
        <div style={{ textAlign: 'center', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '10px 14px', border: '1px solid var(--c-222)' }}>
          <div style={{ color: 'var(--c-666)', fontSize: '9px', fontWeight: 'bold', marginBottom: '2px' }}>RANK</div>
          <div style={{ color: '#f97316', fontSize: '22px', fontWeight: '900' }}>#{rang}</div>
          <div style={{ color: 'var(--c-555)', fontSize: '9px' }}>classement</div>
        </div>
        <div style={{ textAlign: 'center', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '8px 12px', border: '1px solid var(--c-222)', minWidth: '64px' }}>
          <div style={{ color: 'var(--c-666)', fontSize: '9px', fontWeight: 'bold', marginBottom: '2px' }}>PROCHAIN</div>
          {prochainMatch ? (
            <>
              <div style={{ color: '#f97316', fontSize: '13px', fontWeight: '900' }}>
                VS <TeamAbbrevText teamAbbrev={prochainMatch.abbrev} style={{ fontSize: '13px' }} title={!prochainMatch.domicile ? 'À domicile' : undefined} />
              </div>
              <div style={{ color: 'var(--c-555)', fontSize: '8px', marginTop: '1px' }}>{new Date(prochainMatch.gameDate + 'T12:00:00').toLocaleDateString('fr-CA', { month: 'short', day: 'numeric' })}</div>
            </>
          ) : (
            <div style={{ color: 'var(--c-555)', fontSize: '11px', padding: '10px 0' }}>-</div>
          )}
        </div>
      </div>
 
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px', marginBottom: '16px' }}>
        {['SZN', 'L5', 'L10', 'L20'].map(p => (
          <button key={p} onClick={() => setOngletPeriode(p)} style={{ padding: '9px', borderRadius: '8px', border: '1px solid var(--c-222)', cursor: 'pointer', backgroundColor: ongletPeriode === p ? '#f97316' : 'var(--c-111)', color: ongletPeriode === p ? 'white' : 'var(--c-666)', fontSize: '13px', fontWeight: ongletPeriode === p ? 'bold' : 'normal' }}>{p}</button>
        ))}
      </div>
 
      {ongletFiche === 'lineup' ? (
        <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: '20px' }}>
          {chargementRoster ? (
            <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Loading lineup...</p>
          ) : (
            <AlignementEquipe abbrev={abbrev} nom={nom} logo={LOGOS_NHL[abbrev]} joueurs={rosterEquipe} onSelect={onSelectJoueur || (() => {})} isMobile={isMobile} lineupDF={lineupDF} />
          )}
        </div>
      ) : chargement ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p>
      ) : (
        <>
          <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '14px' }}>
            <div style={{ color: 'var(--c-555)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '10px' }}>SOMMAIRE {ongletPeriode}</div>
            {ongletPeriode === 'SZN' ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', marginBottom: '8px' }}>
                  {[['Pts%', `${ptsPct}%`, '#f97316'], ['Goals/G', (gf / gp).toFixed(2), 'var(--color-text)'], ['GA/G', (ga / gp).toFixed(2), 'var(--color-text)'], ['Diff.', gf - ga > 0 ? `+${gf - ga}` : `${gf - ga}`, gf - ga >= 0 ? '#f97316' : 'var(--color-negative)']].map(([l, v, c], i) => (
                    <div key={i} style={{ textAlign: 'center', padding: '10px 4px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '8px' }}>
                      <div style={{ fontSize: '16px', fontWeight: '900', color: c }}>{v}</div>
                      <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '2px' }}>{l}</div>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                  {[['Face-off%', `${faceoffPct}%`, 'var(--color-text)'], ['Home', `${equipe?.homeWins || 0}W-${equipe?.homeLosses || 0}L`, 'var(--color-text)'], ['Away', `${equipe?.roadWins || 0}W-${equipe?.roadLosses || 0}L`, 'var(--color-text)']].map(([l, v, c], i) => (
                    <div key={i} style={{ textAlign: 'center', padding: '10px 4px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '8px' }}>
                      <div style={{ fontSize: '14px', fontWeight: '900', color: c }}>{v}</div>
                      <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '2px' }}>{l}</div>
                    </div>
                  ))}
                </div>
              </>
            ) : ongletPeriode === 'L10' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                {[[`${l10Wins}V-${l10Losses}D`, 'L10 Record', '#f97316'], [(l10Gf / 10).toFixed(2), 'Goals/G', 'var(--color-text)'], [(l10Ga / 10).toFixed(2), 'GA/G', 'var(--color-text)'], [l10Gf - l10Ga > 0 ? `+${l10Gf - l10Ga}` : `${l10Gf - l10Ga}`, 'Diff', l10Gf - l10Ga >= 0 ? '#f97316' : 'var(--color-negative)']].map(([v, l, c], i) => (
                  <div key={i} style={{ textAlign: 'center', padding: '10px 4px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '8px' }}>
                    <div style={{ fontSize: '15px', fontWeight: '900', color: c }}>{v}</div>
                    <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '2px' }}>{l}</div>
                  </div>
                ))}
              </div>
            ) : statsPeriode ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                {[[`${statsPeriode.victoires}/${statsPeriode.nb}`, 'Wins', '#f97316'], [statsPeriode.bpMoy, 'Goals/G', 'var(--color-text)'], [statsPeriode.bcMoy, 'GA/G', 'var(--color-text)'], [statsPeriode.bp - statsPeriode.bc > 0 ? `+${statsPeriode.bp - statsPeriode.bc}` : `${statsPeriode.bp - statsPeriode.bc}`, 'Diff', statsPeriode.bp - statsPeriode.bc >= 0 ? '#f97316' : 'var(--color-negative)']].map(([v, l, c], i) => (
                  <div key={i} style={{ textAlign: 'center', padding: '10px 4px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '8px' }}>
                    <div style={{ fontSize: '15px', fontWeight: '900', color: c }}>{v}</div>
                    <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '2px' }}>{l}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
 
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
            <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad }}>
              <div style={{ color: 'var(--c-555)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '8px' }}>POWER PLAY</div>
              <div style={{ fontSize: '28px', fontWeight: '900', color: '#f97316', marginBottom: '4px' }}>{ppPct}%</div>
              <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '6px', height: '6px', overflow: 'hidden' }}>
                <div style={{ width: `${ppPct !== '-' ? Math.min(parseFloat(ppPct), 30) / 30 * 100 : 0}%`, height: '100%', backgroundColor: '#f97316', borderRadius: '6px' }} />
              </div>
            </div>
            <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad }}>
              <div style={{ color: 'var(--c-555)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '8px' }}>PENALTY KILL</div>
              <div style={{ fontSize: '28px', fontWeight: '900', color: 'var(--c-white)', marginBottom: '4px' }}>{pkPct}%</div>
              <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '6px', height: '6px', overflow: 'hidden' }}>
                <div style={{ width: `${pkPct !== '-' ? Math.min(parseFloat(pkPct), 100) / 100 * 100 : 0}%`, height: '100%', backgroundColor: 'var(--c-888)', borderRadius: '6px' }} />
              </div>
            </div>
          </div>
 
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '14px' }}>
            <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, textAlign: 'center' }}>
              <div style={{ color: 'var(--c-555)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '8px' }}>OFFENSIVE RANK</div>
              <div style={{ fontSize: '36px', fontWeight: '900', color: '#f97316' }}>#{rangOff}</div>
              <div style={{ color: 'var(--c-666)', fontSize: '11px', marginTop: '4px' }}>{(gf / gp).toFixed(2)} goals/G</div>
            </div>
            <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, textAlign: 'center' }}>
              <div style={{ color: 'var(--c-555)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '8px' }}>DEFENSIVE RANK</div>
              <div style={{ fontSize: '36px', fontWeight: '900', color: 'var(--c-white)' }}>#{rangDef}</div>
              <div style={{ color: 'var(--c-666)', fontSize: '11px', marginTop: '4px' }}>{(ga / gp).toFixed(2)} GA/G</div>
            </div>
          </div>
 
          {matchsGraphe.length > 0 && (
            <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '14px' }}>
              <div style={{ color: 'var(--c-555)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '12px' }}>RECENT RESULTS</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '90px', marginBottom: '4px' }}>
                {matchsGraphe.map((m, i) => {
                  const dom = m.homeTeam?.abbrev === abbrev;
                  const bp = dom ? (m.homeTeam?.score || 0) : (m.awayTeam?.score || 0);
                  const bc = dom ? (m.awayTeam?.score || 0) : (m.homeTeam?.score || 0);
                  const v = bp > bc;
                  const h = Math.max((bp / maxButs) * 70, 4);
                  return (
                    <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px', height: '90px', justifyContent: 'flex-end' }}>
                      <span style={{ fontSize: '8px', color: v ? '#f97316' : 'var(--color-negative)', fontWeight: 'bold' }}>{bp}-{bc}</span>
                      <div style={{ width: '100%', height: `${h}px`, backgroundColor: v ? '#f97316' : 'var(--color-negative)', borderRadius: '2px 2px 0 0', opacity: 0.85 }} />
                      <div style={{ fontSize: '7px', color: 'var(--c-555)', marginTop: '2px' }}>{m.homeTeam?.abbrev === abbrev ? m.awayTeam?.abbrev : m.homeTeam?.abbrev}</div>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: '3px', justifyContent: 'center', marginTop: '6px' }}>
                {matchsGraphe.map((m, i) => {
                  const dom = m.homeTeam?.abbrev === abbrev;
                  const bp = dom ? (m.homeTeam?.score || 0) : (m.awayTeam?.score || 0);
                  const bc = dom ? (m.awayTeam?.score || 0) : (m.homeTeam?.score || 0);
                  const v = bp > bc;
                  return <div key={i} style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: v ? '#f97316' : 'var(--c-333)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '8px', fontWeight: 'bold', color: 'var(--c-white)' }}>{v ? 'W' : 'L'}</div>;
                })}
              </div>
            </div>
          )}
 
          <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '14px' }}>
            <h3 style={{ margin: '0 0 14px', fontSize: '14px', fontWeight: '900', color: 'var(--c-white)' }}>Shots on Goal</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '14px' }}>
              <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '8px', padding: '12px', textAlign: 'center' }}>
                <div style={{ color: 'var(--c-555)', fontSize: '9px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '4px' }}>SHOTS FOR / GAME</div>
                <div style={{ fontSize: '28px', fontWeight: '900', color: '#f97316' }}>{sogPourPeriode}</div>
                <div style={{ color: 'var(--c-666)', fontSize: '10px', marginTop: '2px' }}>{ongletShot !== 'SZN' ? ongletShot : 'Season'}</div>
              </div>
              <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '8px', padding: '12px', textAlign: 'center' }}>
                <div style={{ color: 'var(--c-555)', fontSize: '9px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '4px' }}>SHOTS AGAINST / GAME</div>
                <div style={{ fontSize: '28px', fontWeight: '900', color: 'var(--c-white)' }}>{sogContrePeriode}</div>
                <div style={{ color: 'var(--c-666)', fontSize: '10px', marginTop: '2px' }}>{ongletShot !== 'SZN' ? ongletShot : 'Season'}</div>
              </div>
            </div>
 
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px', marginBottom: '8px' }}>
              {['SZN', 'L5', 'L10', 'L20'].map(p => (
                <button key={p} onClick={() => setOngletShot(p)} style={{ padding: '7px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: ongletShot === p ? '#f97316' : 'var(--c-1a1a1a)', color: 'var(--c-white)', fontSize: '11px', fontWeight: ongletShot === p ? 'bold' : 'normal' }}>{p}</button>
              ))}
            </div>
 
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginBottom: '14px' }}>
              {[['POUR', 'Shots For'], ['CONTRE', 'Shots Against']].map(([t, label]) => (
                <button key={t} onClick={() => setTypeShot(t)} style={{ padding: '8px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: typeShot === t ? '#f97316' : 'var(--c-1a1a1a)', color: 'var(--c-white)', fontSize: '12px', fontWeight: typeShot === t ? 'bold' : 'normal' }}>{label}</button>
              ))}
            </div>
 
            <div style={{ backgroundColor: '#0a0f1a', borderRadius: '10px', overflow: 'hidden', marginBottom: '14px' }}>
              <svg viewBox="0 0 204 214" style={{ width: '100%', display: 'block' }}>
                <defs>
                  <radialGradient id="iceGradientEq" cx="50%" cy="8%" r="95%">
                    <stop offset="0%" stopColor="var(--c-white)" />
                    <stop offset="100%" stopColor="#e9f1f8" />
                  </radialGradient>
                </defs>
                <rect x="0" y="0" width="204" height="214" fill="url(#iceGradientEq)" />
                {EDGE_ZONES.map((z) => {
                  const val = getValeurZoneEquipe(z.idx);
                  return (
                    <g key={z.idx} transform={`translate(${z.tx},${z.ty})`}>
                      <path d={z.d} fill={orangeParTirs(val)} stroke="none" />
                    </g>
                  );
                })}
                <path d={BEHIND_NET_D} fill={orangeParTirs(getValeurZoneEquipe(15))} stroke="none" />
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 33 4" width="33" height="4" x="85" y="32">
                  <path d="M0.823242 0.435547L32.7559 0.435547V3.42923H0.823242V0.435547Z" fill="black" />
                </svg>
                {EDGE_BORDER_PATHS.map((d, i) => (
                  <path key={`border-eq-${i}`} d={d} fill="none" stroke="black" strokeWidth="2.99369" strokeMiterlimit="10" />
                ))}
                {EDGE_ZONES.map((z) => (
                  <text key={`label-eq-${z.idx}`} x={z.lx} y={z.ly + 3} textAnchor="middle" fill="#3a1208" fontSize="10" fontWeight="900">{getValeurZoneEquipe(z.idx)}</text>
                ))}
                <text x={101.86} y={21} textAnchor="middle" fill="#3a1208" fontSize="10" fontWeight="900">{getValeurZoneEquipe(15)}</text>
              </svg>
            </div>
 
            {analyseMatchup && abbrevAdv && (
              <div style={{ backgroundColor: analyseMatchup.favorable ? 'rgba(249,115,22,0.08)' : 'rgba(239,68,68,0.08)', border: `1px solid ${analyseMatchup.favorable ? 'rgba(249,115,22,0.3)' : 'rgba(239,68,68,0.3)'}`, borderRadius: '10px', padding: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: analyseMatchup.favorable ? '#f97316' : 'var(--color-negative)', flexShrink: 0 }} />
                  <span style={{ fontSize: '11px', fontWeight: 'bold', color: analyseMatchup.favorable ? '#f97316' : 'var(--color-negative)', textTransform: 'uppercase' }}>Matchup Analysis vs {abbrevAdv}</span>
                  <span style={{ marginLeft: 'auto', fontSize: '11px', color: 'var(--c-666)' }}>{abbrev} {analyseMatchup.scoreEq} — {analyseMatchup.scoreAdv} {abbrevAdv}</span>
                </div>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--c-ccc)', lineHeight: '1.6' }}>{analyseMatchup.conclusion}</p>
              </div>
            )}
          </div>
 
          <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad }}>
            <div style={{ color: 'var(--c-555)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '10px' }}>HOME VS AWAY</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {[
                { label: 'Home', w: equipe?.homeWins || 0, l: (equipe?.homeLosses || 0) + (equipe?.homeOtLosses || 0), gf: equipe?.homeGoalsFor || 0, ga: equipe?.homeGoalsAgainst || 0 },
                { label: 'Away', w: equipe?.roadWins || 0, l: (equipe?.roadLosses || 0) + (equipe?.roadOtLosses || 0), gf: equipe?.roadGoalsFor || 0, ga: equipe?.roadGoalsAgainst || 0 },
              ].map((eq, i) => (
                <div key={i} style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '8px', padding: '12px' }}>
                  <div style={{ color: 'var(--c-666)', fontSize: '10px', marginBottom: '8px', fontWeight: 'bold' }}>{eq.label}</div>
                  <div style={{ fontSize: '16px', fontWeight: '900', color: 'var(--c-white)', marginBottom: '4px' }}>{eq.w}V · {eq.l}D</div>
                  <div style={{ color: 'var(--c-666)', fontSize: '11px' }}>{eq.gf} BP · {eq.ga} BC</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function FicheJoueur({ joueur, onBack, onSelectTeam, isFavorite, onToggleFavorite }) {
  const isMobile = useIsMobile();
  const [statsAvancees, setStatsAvancees] = useState(null);
  const [dernierMatchs, setDernierMatchs] = useState([]);
  const [ongletStat, setOngletStat] = useState(joueur.position === 'G' ? 'GAA' : 'PTS');
  const [ongletPeriode, setOngletPeriode] = useState('L10');
  const ongletChart = 'SZN';
  const [shotChartData, setShotChartData] = useState(null);
  const [chargementShotChart, setChargementShotChart] = useState(false);
  const [typeChart, setTypeChart] = useState('SOG');
  const [chargement, setChargement] = useState(true);
  const [edgeValue, setEdgeValue] = useState('');
  const [modeStats, setModeStats] = useState('regular');
  const [prochainAdversaire, setProchainAdversaire] = useState(null);
  const [matchupOuvert, setMatchupOuvert] = useState(false);
  const [analyseAvanceeOuverte, setAnalyseAvanceeOuverte] = useState(false);
  const [numeroLanding, setNumeroLanding] = useState('');
  const seasonId = useSaisonCourante();

  useEffect(() => {
    setShotChartData(null);
    setChargementShotChart(true);
    getShotChartData(joueur.id, null, ongletChart, modeStats).then(data => {
      setShotChartData({ [ongletChart]: data });
      setChargementShotChart(false);
    });
  }, [ongletChart, modeStats]);

  useEffect(() => { chargerStats(); }, [joueur.id, modeStats, seasonId]);
  useEffect(() => { chargerProchainAdversaire(); }, [joueur.equipe, seasonId]);
  // Bogue connu (gardiens) : l'onglet de stat par defaut etait fige a 'PTS', une categorie qui
  // n'existe pas dans ongletsDef pour un gardien (['GAA','SVP']) -- aucun onglet ne s'affichait
  // actif et le graphique restait vide jusqu'a ce que l'utilisateur clique manuellement sur
  // GAA/SV%. Remis a jour explicitement a chaque changement de joueur (pas seulement a l'etat
  // initial), au cas ou cette fiche serait un jour reutilisee sans remonter entre deux joueurs
  // (ex. onglets d'analyse qui reutiliseraient la meme instance).
  useEffect(() => { setOngletStat(joueur.position === 'G' ? 'GAA' : 'PTS'); }, [joueur.id, joueur.position]);

  async function chargerProchainAdversaire() {
    setProchainAdversaire(null);
    try {
      let prochain = await trouverProchainMatchEquipe(joueur.equipe, seasonId);
      if (!prochain) {
        // Hors-saison (calendrier courant termine) : on regarde le premier match de la saison suivante.
        const anneeDebut = parseInt(seasonId.slice(0, 4), 10);
        const seasonSuivante = `${anneeDebut + 1}${anneeDebut + 2}`;
        prochain = await trouverProchainMatchEquipe(joueur.equipe, seasonSuivante);
      }
      if (prochain) {
        const domicile = prochain.homeTeam?.abbrev === joueur.equipe;
        const abbrevAdv = domicile ? prochain.awayTeam?.abbrev : prochain.homeTeam?.abbrev;
        setProchainAdversaire({ abbrev: abbrevAdv, gameDate: prochain.gameDate, gameId: prochain.id, domicile });
      }
    } catch (err) { console.error(err); }
  }

  async function chargerStats() {
    setChargement(true);
    try {
      const gameType = modeStats === 'playoffs' ? 3 : 2;
      const res = await fetch(getUrl(`player/${joueur.id}/landing`));
      const data = await res.json();
      setNumeroLanding(data.sweaterNumber || '');
      const statsSaison = extraireStatsSaisonJoueur(data, seasonId, gameType);
      const isGardien = joueur.position === 'G';

      if (isGardien) {
        setStatsAvancees({
          gp: statsSaison?.gamesPlayed ?? 0,
          gaa: statsSaison?.goalsAgainstAvg?.toFixed(2) ?? '-',
          svp: statsSaison?.savePctg ? (statsSaison.savePctg * 100).toFixed(1) + '%' : '-',
          wins: statsSaison?.wins ?? 0,
          losses: statsSaison?.losses ?? 0,
          shutouts: statsSaison?.shutouts ?? 0,
          gamesStarted: statsSaison?.gamesStarted ?? 0,
        });
      } else {
        const statsBase = {
          gp: statsSaison?.gamesPlayed ?? 0,
          goals: statsSaison?.goals ?? 0,
          assists: statsSaison?.assists ?? 0,
          points: statsSaison?.points ?? 0,
          plusMinus: statsSaison?.plusMinus ?? 0,
          ppp: statsSaison?.powerPlayPoints ?? 0,
          sog: statsSaison?.shots ?? 0,
          toi: statsSaison?.avgToi ?? '-',
          hits: 0,
          blocks: 0,
        };

        try {
          const estEnProduction = window.location.hostname !== 'localhost' && !window.location.hostname.includes('github.dev');
          const realtimePath = `https://api.nhle.com/stats/rest/en/skater/realtime?cayenneExp=playerId%3D${joueur.id}%20and%20seasonId%3D${seasonId}%20and%20gameTypeId%3D${gameType}`;
          const urlRealtime = estEnProduction ? `/api/nhl?path=${encodeURIComponent(realtimePath)}` : realtimePath;
          const resRealtime = await fetch(urlRealtime);
          const dataRealtime = await resRealtime.json();
          const rt = dataRealtime.data?.[0];
          statsBase.hits = rt?.hits ?? 0;
          statsBase.blocks = rt?.blockedShots ?? 0;
        } catch { }

        setStatsAvancees({ ...statsBase });
      }

      const log = await getGameLogJoueur(joueur.id, gameType, seasonId);
      const logAvecHits = await getHitsBlocksParMatch(joueur.id, log);
      setDernierMatchs(logAvecHits);

      if (log.length > 0) {
        const toiEnSecondes = log.map(m => {
          const parts = (m.toi || '0:00').split(':');
          return parseInt(parts[0]) * 60 + parseInt(parts[1] || 0);
        });
        const moyenneSecondes = Math.round(toiEnSecondes.reduce((a, b) => a + b, 0) / toiEnSecondes.length);
        const minutes = Math.floor(moyenneSecondes / 60);
        const secondes = String(moyenneSecondes % 60).padStart(2, '0');
        setStatsAvancees(prev => ({ ...prev, toi: `${minutes}:${secondes}` }));
      }

      

    } catch (err) { console.error(err); }
    setChargement(false);
  }

  const isGardien = joueur.position === 'G';
  // Repli numero : certains joueurs (ex. recrues) n'ont pas de sweaterNumber sur /landing --
  // meme source que la formation du pool (roster/{equipe}/current), jamais invente.
  const numeroRoster = useRosterNumber(joueur.equipe, joueur.id);
  const numeroAffiche = numeroLanding || numeroRoster || joueur.numero || '';
  const gp = statsAvancees?.gp || 1;
  const sogSaison = statsAvancees?.sog || 0;

const getMatchsChart = () => {
  switch (ongletChart) {
    case 'L5': return dernierMatchs.slice(0, 5);
    case 'L10': return dernierMatchs.slice(0, 10);
    case 'L20': return dernierMatchs.slice(0, 20);
    default: return null;
  }
}
 
  const ongletsDef = isGardien
    ? [{ id: 'GAA', label: 'GAA' }, { id: 'SVP', label: 'SV%' }]
    : [{ id: 'SOG', label: 'SOG' }, { id: 'GOAL', label: 'GOAL' }, { id: 'AST', label: 'AST' }, { id: 'PTS', label: 'PTS' }, { id: 'PPP', label: 'PPP' }, { id: 'BLK', label: 'BLK' }, { id: 'HITS', label: 'HITS' }, { id: 'TOI', label: 'TOI' }];
 
  const getValeurMatch = (m, stat) => {
    switch (stat) {
      case 'PTS': return m.points ?? ((m.goals || 0) + (m.assists || 0));
      case 'SOG': return m.shots ?? m.sog ?? 0;
      case 'GOAL': return m.goals ?? 0;
      case 'AST': return m.assists ?? 0;
      case 'PPP': return m.powerPlayPoints ?? 0;
     case 'TOI': {
  const parts = (m.toi || '0:00').split(':');
  return parseFloat((parseInt(parts[0]) + parseInt(parts[1] || 0) / 60).toFixed(2));
}
      case 'BLK': return m.blockedShots ?? 0;
      case 'HITS': return m.hits ?? 0;
      default: return 0;
    }
  };
 
  const getMoyenneSaison = (stat) => {
    if (!statsAvancees || gp === 0) return 0;
    switch (stat) {
      case 'PTS': return parseFloat((statsAvancees.points / gp).toFixed(1));
      case 'SOG': return parseFloat((statsAvancees.sog / gp).toFixed(1));
      case 'GOAL': return parseFloat((statsAvancees.goals / gp).toFixed(1));
      case 'AST': return parseFloat((statsAvancees.assists / gp).toFixed(1));
      case 'PPP': return parseFloat((statsAvancees.ppp / gp).toFixed(1));
      case 'TOI': {
  const parts = (statsAvancees.toi || '0:00').split(':');
  return parseFloat((parseInt(parts[0]) + parseInt(parts[1] || 0) / 60).toFixed(2));
}
      case 'BLK': return parseFloat((statsAvancees.blocks / gp).toFixed(1));
      case 'HITS': return parseFloat((statsAvancees.hits / gp).toFixed(1));
      default: return 0;
    }
  };
 
  const getPeriodeMatchs = () => {
    switch (ongletPeriode) {
      case 'L5': return dernierMatchs.slice(0, 5);
      case 'L10': return dernierMatchs.slice(0, 10);
      case 'L20': return dernierMatchs.slice(0, 20);
      default: return dernierMatchs.slice(0, 10);
    }
  };
 
  const matchsFiltres = getPeriodeMatchs();
  const moyenne = getMoyenneSaison(ongletStat);
  const valeurs = matchsFiltres.map(m => getValeurMatch(m, ongletStat));
  const maxVal = Math.max(...valeurs, moyenne * 1.5, 1);
  const getPctAuDessus = () => valeurs.length === 0 ? 0 : Math.round((valeurs.filter(v => v >= moyenne).length / valeurs.length) * 100);
  const getPctAuDessusEdge = () => {
    if (!edgeValue || valeurs.length === 0) return 0;
    const edge = parseFloat(edgeValue);
    return Math.round((valeurs.filter(v => v > edge).length / valeurs.length) * 100);
  };
 
  const matchsChart = getMatchsChart();
  const currentShotData = shotChartData?.[ongletChart] || shotChartData?.['SZN'];
 const sog = currentShotData?.totals?.all?.shotsOnGoal
  ?? (matchsChart && matchsChart.length > 0
    ? matchsChart.reduce((s, m) => s + (m.shots || 0), 0)
    : sogSaison);

  const ZONE_KEYS = [
    'LOW SLOT', 'CREASE', 'HIGH SLOT',
    'L CIRCLE', 'R CIRCLE',
    'L NET SIDE', 'L CORNER',
    'R NET SIDE', 'R CORNER',
    'L POINT', 'R POINT', 'C POINT',
    'OUTSIDE L', 'OUTSIDE R', 'NEUTRAL ZONE',
    'BEHIND NET',
  ];
  const zones = currentShotData
  ? ZONE_KEYS.map(label => ({
      label,
      sog:      currentShotData.zones[label]     ?? 0,
      goals:    currentShotData.goals[label]     ?? 0,
      sogPct:   currentShotData.sogPct?.[label]  ?? 0,
      goalsPct: currentShotData.goalsPct?.[label] ?? 0,
    }))
  : ZONE_KEYS.map(label => ({ label, sog: 0, goals: 0, sogPct: 0, goalsPct: 0 }));
 
  const totalShotsChart = zones.reduce((s, z) => s + z.sog, 0);
  const getValeurZone = (z) => {
    if (typeChart === 'SOG')   return z.sog;
    if (typeChart === 'Goals') return z.goals;
    return totalShotsChart > 0 ? `${Math.round((z.sog / totalShotsChart) * 100)}%` : '0%';
  };
  const getTendanceZone = (z) => {
  const pct = typeChart === 'Goals' ? z.goalsPct : z.sogPct;
  if (pct >= 0.80) return 'haut';
  if (pct <= 0.40) return 'bas';
  return 'neutre';
};
 
  // Zones du shot chart copiées telles quelles du code NHL EDGE (viewBox 0 0 204 214).
  // tx/ty = offset du <svg> local EDGE (translate), d = path local exact, lx/ly = position du label.
  const EDGE_ZONES = [
    { idx: 12, tx: 2,   ty: 33,  lx: 25,  ly: 75,
      d: 'M9.40101 1.57176C9.55325 1.27053 9.73045 0.982587 9.93075 0.710938H32.3784C32.4446 0.975807 32.5108 1.30689 32.577 1.57176C36.2857 14.6735 43.7983 26.3803 54.1638 35.2101C54.6935 35.6737 55.2895 36.1372 55.8854 36.6007C56.1413 36.7829 56.3846 36.982 56.6138 37.1967L26.9486 76.927L0.726569 112.022V33.8196C0.721648 22.4932 3.71446 11.3672 9.40101 1.57176Z' },
    { idx: 5, tx: 34, ty: 34, lx: 58, ly: 52,
      d: 'M0.931572 0.930176H51.8242L24.8811 36.3554C24.8811 36.3554 17.3968 31.366 10.4116 20.8881C3.42631 10.4102 0.931572 0.930176 0.931572 0.930176Z' },
    { idx: 0, tx: 59, ty: 33, lx: 101, ly: 69,
      d: 'M57.7579 0.932373H28.8189L0.378906 38.3534C2.10057 39.6116 3.87154 42.345 10.3579 45.3387C16.8442 48.3324 33.8084 53.8208 46.781 52.8229C59.7537 51.825 69.2945 48.2524 75.72 44.3408C82.1454 40.4292 82.8163 39.8126 84.701 38.3534L57.7579 0.932373Z' },
    { idx: 1, tx: 85, ty: 33, lx: 101, ly: 44,
      d: 'M1.89018 0.909912C1.83305 1.26 1.81087 1.61491 1.82396 1.96939V3.02887C2.08446 6.65021 3.71573 10.036 6.38546 12.4966C9.05519 14.9572 12.5626 16.3075 16.1931 16.2723C17.3087 16.2749 18.4206 16.1414 19.5039 15.875C22.4491 15.2211 25.1117 13.6517 27.1101 11.3916C29.1084 9.13151 30.3401 6.29681 30.6284 3.29374C30.6284 2.89643 30.6946 2.56535 30.6946 2.16804V1.96939C30.7036 1.61497 30.6814 1.26045 30.6284 0.909912 Z' },
    { idx: 7, tx: 117, ty: 33, lx: 145, ly: 52,
      d: 'M51.6466 0.930176H0.753906L27.6971 36.3554C27.6971 36.3554 35.1813 31.366 42.1665 20.8881C49.1518 10.4102 51.6466 0.930176 51.6466 0.930176Z' },
    { idx: 13, tx: 145, ty: 34, lx: 180, ly: 75,
      d: 'M47.2385 1.8369C47.1061 1.57203 46.9074 1.30716 46.775 0.976074H24.7247C24.6585 1.24094 24.5923 1.57203 24.526 1.8369C20.8929 14.8168 13.4966 26.4297 3.27034 35.2104C2.74061 35.6739 2.14465 36.1375 1.5487 36.601C1.28383 36.7996 1.08518 36.9983 0.820312 37.1969L29.9559 76.5962L55.7143 111.36V33.8198C55.7227 22.6026 52.801 11.5778 47.2385 1.8369Z' },
    { idx: 3, tx: 27, ty: 72, lx: 57, ly: 105,
      d: 'M54.3228 11.6458L37.7023 62.6331L37.4374 63.4277C23.5318 58.7263 11.1492 50.4491 0.488281 40.9138L31.2793 0.190186C38.2132 5.35669 46.0181 9.23673 54.3228 11.6458Z' },
    { idx: 2, tx: 65, ty: 82, lx: 101, ly: 116,
      d: 'M74.7334 51.3679C62.8805 55.8045 49.1735 57.3937 35.7314 57.3937C23.7477 57.4086 11.8443 55.4396 0.503721 51.5666H0.4375L17.0581 0.645453C23.2847 2.40487 29.7245 3.29618 36.1949 3.29414C43.3121 3.29822 50.3889 2.22665 57.1858 0.115723L74.7334 51.3679Z' },
    { idx: 4, tx: 122, ty: 70, lx: 145, ly: 105,
      d: 'M0.246094 11.8293L15.9465 61.8497L16.2124 62.7219C30.118 58.0205 41.2368 50.9193 51.8977 41.4503L21.1068 0.925293C14.182 6.07599 8.55463 9.49463 0.246094 11.8293Z' },
    { idx: 9, tx: 2, ty: 114, lx: 30, ly: 155,
      d: 'M63.2888 21.6135L60.1104 31.4137L59.8456 32.1421L47.7419 68.5814L47.6095 68.9125H2.51622C1.65541 68.3166 0.860811 67.7206 0 67.1247V36.4661L22.1592 6.49746L22.2254 6.43124L26.7281 0.47168C31.7535 4.21383 38.9179 9.74545 42.9095 12.2402C46.9011 14.7349 56.8503 19.8388 63.2888 21.6135Z' },
    { idx: 11, tx: 50, ty: 133, lx: 101, ly: 165,
      d: 'M106.178 48.6473L89.7131 0.223145C89.7131 0.223145 75.2436 7.20841 52.7909 7.20841C30.3383 7.20841 16.8667 1.71999 16.8667 1.71999L0.900391 48.6473H106.178Z' },
    { idx: 10, tx: 138, ty: 113, lx: 170, ly: 155,
      d: 'M0.711205 21.6155L3.88959 31.4157L4.15445 32.144L16.2581 68.5834L16.3905 68.9145H61.4838C62.3446 68.3185 63.1392 67.7226 64 67.1266V36.468L41.8408 6.49941L41.7746 6.43319L37.2719 0.473633C32.2465 4.21578 25.0821 9.74741 21.0905 12.2421C17.0989 14.7369 7.14973 19.8408 0.711205 21.6155Z' },
    { idx: 14, tx: 3, ty: 180, lx: 101, ly: 201,
      d: 'M199.578 0.846191V30.7102L0.0664062 31.0413V0.846191H199.578Z' },
    { idx: 6, tx: 13, ty: 3, lx: 44.95, ly: 20.5,
      d: 'M49.713 29.9225V0.19458C39.0746 0.871745 28.7801 4.22718 19.7861 9.94905C14.1774 13.5278 9.16226 17.9608 4.92212 23.0877C4.32491 23.8177 3.79406 24.4812 3.2632 25.2112C2.40709 26.3187 1.6097 27.4705 0.874357 28.6617C0.60893 29.1262 0.277146 29.5244 0.0117188 29.9889H49.713V29.9225Z' },
    { idx: 8, tx: 141, ty: 3, lx: 159.05, ly: 20.5,
      d: 'M0.332031 29.9894H49.5314C49.2679 29.5331 48.9806 29.091 48.6705 28.665C47.9367 27.4763 47.1411 26.327 46.2867 25.2217C45.7719 24.4873 45.2194 23.78 44.6313 23.1028C40.4477 17.9899 35.4872 13.5657 29.9311 9.99175C21.0524 4.28415 10.8653 0.934027 0.332031 0.257812V29.9894Z' },
];
  // Zone "Behind the Net" : décorative, hachurée, sans stat associée (absente de nhlApi.js).
  const BEHIND_NET_D = 'M63.38,2.13 L140.33,2.13 L140.33,33.98 L63.38,33.98 Z';
  // Lignes de séparation exactes du code NHL EDGE, tracées par-dessus les zones colorées (sans stroke propre).
  const EDGE_BORDER_PATHS = [
    'M201.243 181.978H2.32703',
    'M2.06226 77.0239V212.041L201.574 211.71V147.612L201.243 147.214L174.756 111.788C174.663 111.896 174.551 111.986 174.425 112.053L172.637 113.642C169.399 116.471 165.994 119.102 162.44 121.522C161.712 121.985 160.983 122.515 160.321 122.979L158.136 124.369C157.407 124.833 156.679 125.23 155.951 125.694C155.222 126.091 154.494 126.554 153.766 126.952C152.044 127.879 150.322 128.806 148.534 129.667C148.269 129.799 148.071 129.865 147.806 129.998C147.409 130.196 147.011 130.395 146.548 130.594C145.753 130.991 144.959 131.322 144.164 131.653C142.972 132.183 141.846 132.646 140.655 133.11C138.712 133.722 139.674 133.589 139.21 133.722M139.463 134.368V134.434L144.628 150.393L154.825 181.647L154.891 181.846L154.957 181.978V182.045',
    'M2.06226 148.141L28.4163 112.781C39.233 122.483 51.8876 129.914 65.6299 134.633',
    'M50.3319 182.045L65.6282 134.633C89.5741 142.84 115.628 142.465 139.328 133.573',
    'M201.574 73.5144V147.612L174.69 111.788',
    'M65.6269 134.699C51.8845 129.98 39.2297 122.549 28.4129 112.848L59.2038 71.7267C71.3582 80.9416 86.1977 85.9192 101.45 85.8972C116.977 85.8948 132.066 80.7487 144.359 71.2632L174.753 111.854C164.445 121.315 151.805 128.293 138.711 133.223M65.6269 134.699L82.1811 83.381M65.6269 134.699C89.5726 142.906 115.012 142.115 138.711 133.223M138.711 133.223L123.103 83.3147',
    'M63.3829 33.9166H33.7177C33.7839 34.1814 33.8501 34.5125 33.9163 34.7774C37.7986 48.4321 45.7152 60.5955 56.6288 69.6739L58.4166 71.0645C58.6815 71.2631 58.8802 71.3955 59.145 71.5942L87.4198 33.8503H63.3829',
    'M140.323 33.9165H116.352L144.296 71.1968L145.091 70.6009C145.687 70.1374 146.283 69.6738 146.879 69.1441C157.498 60.1377 165.197 48.1742 168.995 34.7773C169.061 34.5125 169.127 34.1814 169.194 33.9165H140.323Z',
    'M174.695 111.788L144.302 71.1968L145.096 70.6009C145.692 70.1374 146.288 69.6738 146.884 69.1441C157.504 60.1377 165.203 48.1742 169.001 34.7773C169.067 34.5125 169.133 34.1814 169.199 33.9165H192.177C192.375 34.1814 192.508 34.5125 192.706 34.7773C198.528 44.7915 201.59 56.1703 201.579 67.7535V73.5144',
    'M11.3983 33.9164H63.3788V2.13208C51.9534 2.90187 40.9278 6.64555 31.3959 12.9917C25.7999 16.7484 20.7999 21.3243 16.5633 26.5663C15.9673 27.2947 15.3713 28.0893 14.8416 28.8176C13.9808 30.0096 13.12 31.2677 12.3254 32.5258L11.3983 33.9164Z',
    'M140.329 33.9166H192.177C191.912 33.4531 191.581 32.9896 191.316 32.5261C190.522 31.2679 189.661 30.0098 188.8 28.8179C188.204 28.0233 187.674 27.2949 187.012 26.5665C182.618 21.101 177.389 16.3633 171.517 12.5284C162.188 6.43841 151.446 2.85769 140.329 2.13232V33.9166Z',
    'M140.327 2.13219C139.467 2.06597 138.539 1.99976 137.679 1.99976H65.9642C65.1034 1.99976 64.2426 2.06597 63.3817 2.13219V33.9827H87.4852',
    'M2.06228 77.024V67.7535C2.05214 56.1703 5.1139 44.7915 10.9354 34.7773L11.4651 33.9165H33.7803C33.8465 34.1814 33.9127 34.5125 33.9789 34.7773C37.8613 48.432 45.7779 60.5955 56.6914 69.6738L58.4793 71.0644C58.7441 71.2631 58.9428 71.3955 59.2077 71.5941L28.4167 112.715',
    'M63.38 2.13 L63.38 33.98',
    'M140.33 2.13 L140.33 33.98',
  ];

  const pad = isMobile ? '14px' : '20px';

  if (matchupOuvert && prochainAdversaire) {
    return (
      <FicheMatchup
        joueur={joueur}
        adversaireAbbrev={prochainAdversaire.abbrev}
        prochainMatch={prochainAdversaire}
        moyennePtsSaison={getMoyenneSaison('PTS')}
        onBack={() => setMatchupOuvert(false)}
      />
    );
  }

  if (analyseAvanceeOuverte && prochainAdversaire) {
    return (
      <FicheAnalyseAvancee
        joueur={joueur}
        adversaireAbbrev={prochainAdversaire.abbrev}
        prochainMatch={prochainAdversaire}
        moyennePtsSaison={getMoyenneSaison('PTS')}
        onBack={() => setAnalyseAvanceeOuverte(false)}
      />
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <button onClick={onBack} style={{ backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-333)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px' }}>Back</button>
        {onToggleFavorite && (
          <button
            onClick={() => onToggleFavorite('player', String(joueur.id))}
            aria-label={isFavorite ? 'Retirer de la liste de suivi' : 'Ajouter a la liste de suivi'}
            title={isFavorite ? 'Retirer de la liste de suivi' : 'Ajouter a la liste de suivi'}
            style={{ backgroundColor: 'transparent', color: isFavorite ? '#f97316' : 'var(--c-666)', border: `1px solid ${isFavorite ? '#f97316' : 'var(--c-333)'}`, padding: '7px 12px', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', minWidth: '44px', minHeight: '44px' }}
          >{isFavorite ? '★' : '☆'}</button>
        )}
        {!isGardien && (
          <button
            onClick={() => prochainAdversaire && setAnalyseAvanceeOuverte(true)}
            disabled={!prochainAdversaire}
            style={{ backgroundColor: 'transparent', color: '#f97316', border: '1px solid #f97316', padding: '7px 14px', borderRadius: '8px', cursor: prochainAdversaire ? 'pointer' : 'default', fontSize: '12px', fontWeight: '700', opacity: prochainAdversaire ? 1 : 0.5 }}
          >Analyse avancée</button>
        )}
      </div>
 <div style={{ display: 'flex', gap: '6px', marginBottom: '16px' }}>
  <button onClick={() => setModeStats('regular')} style={{ padding: '7px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer', backgroundColor: modeStats === 'regular' ? '#f97316' : 'var(--c-1a1a1a)', color: 'var(--c-white)', fontSize: '12px', fontWeight: modeStats === 'regular' ? 'bold' : 'normal' }}>Saison régulière</button>
  <button onClick={() => setModeStats('playoffs')} style={{ padding: '7px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer', backgroundColor: modeStats === 'playoffs' ? '#f97316' : 'var(--c-1a1a1a)', color: 'var(--c-white)', fontSize: '12px', fontWeight: modeStats === 'playoffs' ? 'bold' : 'normal' }}>Playoffs</button>
</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px', backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: '14px' }}>
        {isGardien
          ? <GoalieMask teamAbbrev={joueur.equipe} size={isMobile ? 70 : 86} alt={joueur.nom} />
          : <PlayerHelmet teamAbbrev={joueur.equipe} size={isMobile ? 70 : 86} alt={joueur.nom} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ margin: '0 0 3px', fontSize: isMobile ? '18px' : '22px', fontWeight: '900', color: 'var(--c-white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{joueur.nom}</h2>
          <div
            onClick={onSelectTeam ? () => onSelectTeam(joueur.equipe) : undefined}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', marginBottom: '6px', cursor: onSelectTeam ? 'pointer' : 'default', minHeight: onSelectTeam ? '28px' : 'auto', fontSize: '12px', color: 'var(--c-666)' }}
          >
            {joueur.position && <span>{joueur.position}</span>}
            {joueur.position && <span>·</span>}
            <TeamAbbrevText teamAbbrev={joueur.equipe} style={{ fontSize: '12px' }} />
            {numeroAffiche && <span>·</span>}
            {numeroAffiche && <span>#{numeroAffiche}</span>}
          </div>
        </div>
        {!isGardien && (
          <div
            onClick={() => prochainAdversaire && setMatchupOuvert(true)}
            style={{ textAlign: 'center', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '8px 12px', border: '1px solid var(--c-222)', flexShrink: 0, cursor: prochainAdversaire ? 'pointer' : 'default', minWidth: '64px', transition: 'border-color 0.15s' }}
            onMouseEnter={e => { if (prochainAdversaire) e.currentTarget.style.borderColor = '#f97316'; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--c-222)'; }}
          >
            <div style={{ color: 'var(--c-666)', fontSize: '9px', fontWeight: 'bold', letterSpacing: '0.5px', marginBottom: '2px' }}>MATCHUP</div>
            {prochainAdversaire ? (
              <>
                <div style={{ color: '#f97316', fontSize: '13px', fontWeight: '900' }}>
                  VS <TeamAbbrevText teamAbbrev={prochainAdversaire.abbrev} style={{ fontSize: '13px' }} title={!prochainAdversaire.domicile ? 'À domicile' : undefined} />
                </div>
                <div style={{ color: 'var(--c-555)', fontSize: '8px', marginTop: '1px' }}>{new Date(prochainAdversaire.gameDate + 'T12:00:00').toLocaleDateString('fr-CA', { month: 'short', day: 'numeric' })}</div>
              </>
            ) : (
              <div style={{ color: 'var(--c-555)', fontSize: '11px', padding: '10px 0' }}>-</div>
            )}
          </div>
        )}
      </div>
 
      {chargement ? (
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p>
      ) : (
        <>
          {statsAvancees?.gp === 0 && (
            <p style={{ color: 'var(--c-666)', fontSize: '12px', margin: '0 0 12px' }}>
              Aucun match cette saison ({modeStats === 'playoffs' ? 'Séries' : 'Saison'} {formatAnneeCourte(seasonId)}).
            </p>
          )}
          {/* 1. STATS SAISON COMPLÈTE EN PREMIER */}
          {!isGardien && statsAvancees && (
            <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '14px' }}>
             <div style={{ color: 'var(--c-555)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '8px' }}>{(modeStats === 'playoffs' ? 'PLAYOFFS' : 'REGULAR SEASON') + ' · ' + formatAnneeCourte(seasonId)}</div>
           <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', marginBottom: '6px' }}>
                {[['GOALS', statsAvancees.goals, '#f97316'], ['AST', statsAvancees.assists, 'var(--color-text)'], ['PTS', statsAvancees.points, 'var(--color-text)'], ['+/-', (statsAvancees.plusMinus ?? 0) >= 0 ? `+${statsAvancees.plusMinus}` : statsAvancees.plusMinus, (statsAvancees.plusMinus ?? 0) >= 0 ? '#f97316' : 'var(--color-negative)']].map(([l, v, c], i) => (
                  <div key={i} style={{ textAlign: 'center', padding: '8px 4px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '7px' }}>
                    <div style={{ fontSize: '18px', fontWeight: '900', color: c }}>{v ?? '-'}</div>
                    <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '2px' }}>{l}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', marginBottom: '6px' }}>
                {[['PPP', statsAvancees.ppp], ['SOG', statsAvancees.sog], ['HITS', statsAvancees.hits], ['BLK', statsAvancees.blocks]].map(([l, v], i) => (
                  <div key={i} style={{ textAlign: 'center', padding: '8px 4px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '7px' }}>
                    <div style={{ fontSize: '18px', fontWeight: '900', color: 'var(--c-white)' }}>{v ?? '-'}</div>
                    <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '2px' }}>{l}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px' }}>
                {[['TOI/G', statsAvancees.toi], ['GAMES', statsAvancees.gp]].map(([l, v], i) => (
                  <div key={i} style={{ textAlign: 'center', padding: '8px 4px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '7px' }}>
                    <div style={{ fontSize: '18px', fontWeight: '900', color: 'var(--c-white)' }}>{v ?? '-'}</div>
                    <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '2px' }}>{l}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
 
          {isGardien && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '14px' }}>
              {[['GAA', statsAvancees?.gaa, '#f97316'], ['SV%', statsAvancees?.svp, '#f97316'], ['Wins', statsAvancees?.wins, 'var(--color-text)'], ['Losses', statsAvancees?.losses, 'var(--color-text)'], ['Shutouts', statsAvancees?.shutouts, 'var(--color-text)'], ['GP', statsAvancees?.gamesStarted, 'var(--c-666)']].map(([l, v, c], i) => (
                <div key={i} style={{ backgroundColor: 'var(--c-111)', borderRadius: '10px', border: '1px solid var(--c-222)', padding: '12px', textAlign: 'center' }}>
                  <div style={{ fontSize: '20px', fontWeight: '900', color: c }}>{v ?? '-'}</div>
                  <div style={{ fontSize: '10px', color: 'var(--c-666)', marginTop: '3px' }}>{l}</div>
                </div>
              ))}
            </div>
          )}
 
          {/* 2. ONGLETS STATS PAR PÉRIODE */}
          {!isGardien && (
            <div style={{ display: 'flex', gap: '3px', marginBottom: '14px', overflowX: 'auto', paddingBottom: '4px' }}>
              {ongletsDef.map(o => (
                <button key={o.id} onClick={() => setOngletStat(o.id)} style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: ongletStat === o.id ? '#f97316' : 'var(--c-111)', color: ongletStat === o.id ? 'white' : 'var(--c-666)', fontSize: '12px', fontWeight: ongletStat === o.id ? 'bold' : 'normal' }}>{o.label}</button>
              ))}
            </div>
          )}
 
          {/* 3. GRAPHIQUE DERNIERS MATCHS */}
          {!isGardien && (
            <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div style={{ display: 'flex', gap: '5px' }}>
                  {['L5', 'L10', 'L20'].map(p => (
                    <button key={p} onClick={() => setOngletPeriode(p)} style={{ padding: '5px 10px', borderRadius: '6px', border: 'none', cursor: 'pointer', backgroundColor: ongletPeriode === p ? '#f97316' : 'var(--c-1a1a1a)', color: ongletPeriode === p ? 'white' : 'var(--c-666)', fontSize: '11px', fontWeight: ongletPeriode === p ? 'bold' : 'normal' }}>{p}</button>
                  ))}
                </div>
                <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '6px', padding: '3px 8px' }}>
                  <span style={{ color: '#f97316', fontSize: '12px', fontWeight: 'bold' }}>{getPctAuDessus()}%</span>
                  <span style={{ color: 'var(--c-555)', fontSize: '10px' }}> over avg. season</span>
                </div>
              </div>
 
              {matchsFiltres.length === 0 ? (
                <p style={{ color: 'var(--c-555)', textAlign: 'center', fontSize: '12px' }}>Donnees non disponibles</p>
              ) : (
                <div style={{ position: 'relative' }}>
                  <div style={{ position: 'absolute', left: 0, top: 0, bottom: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '22px' }}>
                    <span style={{ color: 'var(--c-555)', fontSize: '9px' }}>{Math.ceil(maxVal)}</span>
                    <span style={{ color: 'var(--c-888)', fontSize: '9px' }}>
  {ongletStat === 'TOI' ? (() => {
    const min = Math.floor(moyenne);
    const sec = String(Math.round((moyenne - min) * 60)).padStart(2, '0');
    return `${min}:${sec}`;
  })() : moyenne}
</span>
                    <span style={{ color: 'var(--c-555)', fontSize: '9px' }}>0</span>
                  </div>
                  <div style={{ marginLeft: '26px', position: 'relative' }}>
                    <div style={{ position: 'absolute', left: 0, right: 0, bottom: `${24 + (moyenne / maxVal) * 110}px`, height: '1px', backgroundColor: 'var(--c-444)', zIndex: 1 }} />
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: '134px' }}>
                      {matchsFiltres.map((m, i) => {
                        const val = getValeurMatch(m, ongletStat);
                        const h = maxVal > 0 ? Math.max((val / maxVal) * 110, val > 0 ? 7 : 3) : 3;
                        const estAuDessus = val >= moyenne;
                        return (
                          <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px', height: '134px', justifyContent: 'flex-end' }}>
                           <span style={{ fontSize: '8px', color: estAuDessus ? '#f97316' : 'var(--color-negative)', fontWeight: 'bold' }}>
  {ongletStat === 'TOI' ? (() => {
    const min = Math.floor(val);
    const sec = String(Math.round((val - min) * 60)).padStart(2, '0');
    return `${min}:${sec}`;
  })() : val}
</span>
                            <div style={{ width: '100%', height: `${h}px`, backgroundColor: estAuDessus ? '#f97316' : 'var(--color-negative)', borderRadius: '2px 2px 0 0', opacity: 0.85 }} />
                            <div style={{ width: '100%', height: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                              <span style={{ fontSize: '7px', color: 'var(--c-555)' }}>{m.gameDate ? m.gameDate.slice(5) : ''}</span>
                              <span style={{ fontSize: '7px', color: 'var(--c-444)' }}>{m.opponentAbbrev || ''}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
 
             <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--c-1a1a1a)' }}>
                {ongletStat === 'TOI' ? (
  <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '14px', textAlign: 'center' }}>
    <div style={{ fontSize: '9px', color: 'var(--c-666)', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '6px' }}>TOI AVG. · {ongletPeriode === 'L5' ? 'LAST 5' : ongletPeriode === 'L10' ? 'LAST 10' : 'LAST 20'}</div>
    <div style={{ fontSize: '28px', fontWeight: '900', color: 'var(--c-white)' }}>{valeurs.length > 0 ? (() => {
      const avgMin = valeurs.reduce((a, b) => a + b, 0) / valeurs.length;
      const minutes = Math.floor(avgMin);
      const secondes = String(Math.round((avgMin - minutes) * 60)).padStart(2, '0');
      return `${minutes}:${secondes}`;
    })() : '-'}</div>
    <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '4px' }}>per game</div>
  </div>
) : ongletStat === 'HITS' ? (
  <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '14px', textAlign: 'center' }}>
    <div style={{ fontSize: '9px', color: 'var(--c-666)', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '6px' }}>HITS AVG. · {ongletPeriode === 'L5' ? 'LAST 5' : ongletPeriode === 'L10' ? 'LAST 10' : 'LAST 20'}</div>
    <div style={{ fontSize: '28px', fontWeight: '900', color: 'var(--c-white)' }}>{valeurs.length > 0 ? (valeurs.reduce((a, b) => a + b, 0) / valeurs.length).toFixed(1) : '-'}</div>
    <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '4px' }}>per game</div>
  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                    <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '10px', textAlign: 'center' }}>
                      <div style={{ fontSize: '9px', color: '#f97316', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '6px' }}>EDGE ({ongletStat})</div>
                      <input type="number" step="0.5" placeholder="ex: 1.5" value={edgeValue} onChange={e => setEdgeValue(e.target.value)} style={{ width: '80px', backgroundColor: 'var(--c-111)', border: '1px solid #f97316', borderRadius: '6px', color: 'var(--c-white)', fontSize: '16px', fontWeight: '900', textAlign: 'center', padding: '4px', outline: 'none' }} />
                      <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '4px' }}>Betting line</div>
                    </div>
                    <div style={{ backgroundColor: edgeValue && getPctAuDessusEdge() >= 70 ? 'rgba(249,115,22,0.15)' : 'var(--c-1a1a1a)', border: edgeValue && getPctAuDessusEdge() >= 70 ? '1px solid rgba(249,115,22,0.4)' : '1px solid transparent', borderRadius: '10px', padding: '10px', textAlign: 'center' }}>
                      <div style={{ fontSize: '9px', color: 'var(--c-666)', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '6px' }}>OVER EDGE</div>
                      <div style={{ fontSize: '24px', fontWeight: '900', color: edgeValue ? (getPctAuDessusEdge() >= 70 ? '#f97316' : getPctAuDessusEdge() >= 50 ? 'var(--color-text)' : 'var(--color-negative)') : 'var(--c-444)' }}>{edgeValue ? `${getPctAuDessusEdge()}%` : '-'}</div>
                      <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '4px' }}>{ongletPeriode === 'L5' ? 'LAST 5' : ongletPeriode === 'L10' ? 'LAST 10' : 'LAST 20'}</div>
                    </div>
                    <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '10px', textAlign: 'center' }}>
                      <div style={{ fontSize: '9px', color: 'var(--c-666)', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '6px' }}>CUMUL. {ongletPeriode === 'L5' ? 'LAST 5' : ongletPeriode === 'L10' ? 'LAST 10' : 'LAST 20'}</div>
                      <div style={{ fontSize: '24px', fontWeight: '900', color: 'var(--c-white)' }}>{valeurs.reduce((a, b) => a + b, 0)}</div>
                      <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '4px' }}>{ongletStat} total</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
 
          {/* 4. SHOT CHART */}
          {!isGardien && (
            <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: '900', color: 'var(--c-white)' }}>Shot Chart</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginBottom: '10px' }}>
                {[['SOG', 'Shots on Goal'], ['Goals', 'Goals']].map(([t, label]) => (
                  <button key={t} onClick={() => setTypeChart(t)} style={{ padding: '7px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: typeChart === t ? '#f97316' : 'var(--c-1a1a1a)', color: 'var(--c-white)', fontSize: '11px', fontWeight: typeChart === t ? 'bold' : 'normal' }}>{label}</button>
                ))}
              </div>
              <div style={{ backgroundColor: '#0a0f1a', borderRadius: '10px', overflow: 'hidden' }}>
                <svg viewBox="0 0 204 214" style={{ width: '100%', display: 'block' }}>
                  <defs>
                    <radialGradient id="iceGradientP" cx="50%" cy="8%" r="95%">
                      <stop offset="0%" stopColor="var(--c-white)" />
                      <stop offset="100%" stopColor="#e9f1f8" />
                    </radialGradient>
                  </defs>
<rect x="0" y="0" width="204" height="214" fill="url(#iceGradientP)" />
                  {EDGE_ZONES.map((z) => {
                    const data = zones[z.idx];
                    const val = getValeurZone(data);
                    return (
                      <g key={z.idx} transform={`translate(${z.tx},${z.ty})`}>
                        <path d={z.d} fill={orangeParTirs(val)} stroke="none" />
                      </g>
                    );
                  })}
                  <path d={BEHIND_NET_D} fill={orangeParTirs(getValeurZone(zones[15]))} stroke="none" />
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 33 4" width="33" height="4" x="85" y="32">
                    <path d="M0.823242 0.435547L32.7559 0.435547V3.42923H0.823242V0.435547Z" fill="black" />
                  </svg>
                  {EDGE_BORDER_PATHS.map((d, i) => (
                    <path key={`border-${i}`} d={d} fill="none" stroke="black" strokeWidth="2.99369" strokeMiterlimit="10" />
                  ))}
                  {EDGE_ZONES.map((z) => {
                    const data = zones[z.idx];
                    const val = getValeurZone(data);
                    return (
                      <text key={`label-${z.idx}`} x={z.lx} y={z.ly + 3} textAnchor="middle" fill="#3a1208" fontSize="10" fontWeight="900">{val}</text>
                    );
                  })}
                  <text x={101.86} y={21} textAnchor="middle" fill="#3a1208" fontSize="10" fontWeight="900">{getValeurZone(zones[15])}</text>
                </svg>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Vue "Matchup" : historique du joueur face a son prochain adversaire, sur les saisons recentes.
// --- Helpers pour la section Projection de FicheMatchup (modele de regression ponderee, mock statistique) ---

// Approximation Abramowitz-Stegun de la fonction d'erreur (precision suffisante pour une UI, pas un usage scientifique).
function erf(x) {
  const signe = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const t = 1 / (1 + p * x);
  const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return signe * y;
}

// Probabilite qu'une variable ~ Normale(moyenne, ecartType) depasse strictement un seuil donne.
function probabiliteDepassement(moyenne, ecartType, seuil) {
  if (ecartType <= 0) return moyenne > seuil ? 100 : 0;
  const z = (seuil - moyenne) / (ecartType * Math.SQRT2);
  const p = 1 - 0.5 * (1 + erf(z));
  return Math.round(Math.max(0, Math.min(1, p)) * 100);
}

// Detecte le style defensif dominant d'une equipe (un seul badge, ordre de priorite du signal le plus
// determinant au moins determinant) a partir de ses stats courantes (tirs accordes/match, PK%, rang hits/match).
function detecterStyleDefensif(stats) {
  if (!stats) return null;
  if (stats.shotsAgainstPerGame > 32) return { id: 'poreuse', label: 'Défense poreuse', favorable: true, detail: `${stats.shotsAgainstPerGame.toFixed(1)} tirs accordés/match (plus de 32)`, test: s => s.shotsAgainstPerGame > 32 };
  if (stats.rangHits <= 10) return { id: 'physique', label: 'Défense physique', favorable: false, detail: `${stats.hitsPerGame.toFixed(1)} mises en échec/match · classée ${stats.rangHits}e de la ligue`, test: s => s.rangHits <= 10 };
  if (stats.penaltyKillPct > 0.82) return { id: 'zone', label: 'Défense de zone', favorable: false, detail: `${(stats.penaltyKillPct * 100).toFixed(1)}% en désavantage numérique (plus de 82%)`, test: s => s.penaltyKillPct > 0.82 };
  if (stats.shotsAgainstPerGame < 27) return { id: 'serree', label: 'Défense serrée', favorable: false, detail: `${stats.shotsAgainstPerGame.toFixed(1)} tirs accordés/match (moins de 27)`, test: s => s.shotsAgainstPerGame < 27 };
  return { id: 'standard', label: 'Défense standard', favorable: null, detail: `${stats.shotsAgainstPerGame.toFixed(1)} tirs accordés/match`, test: () => false };
}

const CATEGORIES_TIRS_ACCORDES = [
  { id: 'tres_serree', label: 'Défense très serrée', courte: '< 20 tirs/m', favorable: false, test: s => s.shotsAgainstPerGame < 20 },
  { id: 'moyenne', label: 'Défense moyenne', courte: '20-25 tirs/m', favorable: null, test: s => s.shotsAgainstPerGame >= 20 && s.shotsAgainstPerGame < 25 },
  { id: 'poreuse_tirs', label: 'Défense poreuse', courte: '25+ tirs/m', favorable: true, test: s => s.shotsAgainstPerGame >= 25 },
];

const LABELS_STAT = { shots: 'tirs', goals: 'buts', points: 'points' };

// --- Agregation / derives (partages entre FicheMatchup et FicheAnalyseAvancee) ---
const moyenneCle = (matchs, cle) => matchs.length > 0 ? parseFloat((matchs.reduce((s, m) => s + (m[cle] || 0), 0) / matchs.length).toFixed(2)) : 0;
const ecartTypeCle = (matchs, cle) => {
  if (matchs.length < 2) return 0;
  const m = moyenneCle(matchs, cle);
  const variance = matchs.reduce((s, x) => s + Math.pow((x[cle] || 0) - m, 2), 0) / matchs.length;
  return Math.sqrt(variance);
};
const aggregerMatchs = (matchs, moyennePtsSaison) => ({
  nb: matchs.length,
  matchs,
  goals: matchs.reduce((s, m) => s + (m.goals || 0), 0),
  assists: matchs.reduce((s, m) => s + (m.assists || 0), 0),
  points: matchs.reduce((s, m) => s + (m.points || 0), 0),
  shots: matchs.reduce((s, m) => s + (m.shots || 0), 0),
  moy: { goals: moyenneCle(matchs, 'goals'), assists: moyenneCle(matchs, 'assists'), points: moyenneCle(matchs, 'points'), shots: moyenneCle(matchs, 'shots') },
  pctAuDessus: matchs.length > 0 && moyennePtsSaison > 0 ? Math.round((matchs.filter(m => (m.points || 0) >= moyennePtsSaison).length / matchs.length) * 100) : 0,
});

// Categories de filtre pour l'historique face-a-face de FicheMatchup. Seules des categories avec de
// vraies donnees par match sont proposees : shots/goals/assists/points/powerPlayPoints et toi viennent
// directement de getGameLogJoueur, blockedShots/hits sont deja enrichis via getHitsBlocksParMatch dans
// useHistoriqueVsAdversaire (l.3079). TOI/BLK/HITS ne sont pas pertinents "vs ce gardien" (stats
// d'equipe/individuelles independantes du gardien affronte) donc reserves a la vue "vs cette equipe".
const CATEGORIES_MATCHUP = [
  { cle: 'SOG', label: 'Tirs', champ: 'shots', disponiblePour: ['equipe', 'gardien'] },
  { cle: 'GOAL', label: 'Buts', champ: 'goals', disponiblePour: ['equipe', 'gardien'] },
  { cle: 'AST', label: 'Passes', champ: 'assists', disponiblePour: ['equipe', 'gardien'] },
  { cle: 'PTS', label: 'Points', champ: 'points', disponiblePour: ['equipe', 'gardien'] },
  { cle: 'PPP', label: 'PPP', champ: 'powerPlayPoints', disponiblePour: ['equipe', 'gardien'] },
  { cle: 'TOI', label: 'TOI', champ: 'toi', disponiblePour: ['equipe'], estToi: true },
  { cle: 'BLK', label: 'BLK', champ: 'blockedShots', disponiblePour: ['equipe'] },
  { cle: 'HITS', label: 'Hits', champ: 'hits', disponiblePour: ['equipe'] },
];
const CATEGORIE_PTS_DEFAUT = CATEGORIES_MATCHUP.find(c => c.cle === 'PTS');

function valeurCategorieMatch(m, categorie) {
  if (categorie.estToi) {
    const [min, sec] = (m.toi || '0:00').split(':');
    return parseFloat((parseInt(min || 0, 10) + parseInt(sec || 0, 10) / 60).toFixed(2));
  }
  return m[categorie.champ] || 0;
}

// Agregation generique pour une categorie de filtre donnee : moyenne/total sur les matchs, et un taux
// de "% au-dessus de la moyenne" (vs la moyenne saison en points pour PTS comme avant, vs la moyenne du
// sous-ensemble affiche pour les autres categories, faute de moyenne saison disponible pour celles-ci).
function aggregerMatchsCategorie(matchs, categorie, moyennePtsSaison) {
  const valeurs = matchs.map(m => valeurCategorieMatch(m, categorie));
  const moyenne = valeurs.length > 0 ? parseFloat((valeurs.reduce((s, v) => s + v, 0) / valeurs.length).toFixed(2)) : 0;
  const total = parseFloat(valeurs.reduce((s, v) => s + v, 0).toFixed(2));
  const seuil = categorie.cle === 'PTS' && moyennePtsSaison > 0 ? moyennePtsSaison : moyenne;
  const pctAuDessus = matchs.length > 0 ? Math.round((valeurs.filter(v => v >= seuil).length / matchs.length) * 100) : 0;
  return { nb: matchs.length, matchs, moyenne, total, pctAuDessus };
}

// Charge l'historique du joueur (3 dernieres saisons), isole les matchs contre l'adversaire et les enrichit
// (score final, mises en echec/blocages, gardien adverse ayant debute). Partage entre FicheMatchup (H2H)
// et FicheAnalyseAvancee (projections).
function useHistoriqueVsAdversaire(joueurId, adversaireAbbrev, seasonId) {
  const saisons = getSeasonsRecentes(seasonId, 3);
  const [chargement, setChargement] = useState(true);
  const [chargementDetails, setChargementDetails] = useState(true);
  const [historiqueComplet, setHistoriqueComplet] = useState([]);
  const [matchsVsAdversaire, setMatchsVsAdversaire] = useState([]);
  const detailsChargesRef = useRef(false);

  useEffect(() => {
    detailsChargesRef.current = false;
    chargerHistorique();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joueurId, adversaireAbbrev, seasonId]);

  useEffect(() => {
    if (matchsVsAdversaire.length > 0 && !detailsChargesRef.current) {
      detailsChargesRef.current = true;
      chargerDetailsMatchs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchsVsAdversaire]);

  async function chargerHistorique() {
    setChargement(true);
    try {
      const logsParSaison = await Promise.all(
        saisons.map(s => getGameLogJoueur(joueurId, 2, s).then(log => log.map(m => ({ ...m, seasonId: s }))))
      );
      const tous = logsParSaison.flat().sort((a, b) => (a.gameDate < b.gameDate ? 1 : -1));
      setHistoriqueComplet(tous);
      const vsAdv = tous.filter(m => m.opponentAbbrev === adversaireAbbrev);
      setMatchsVsAdversaire(vsAdv);
      if (vsAdv.length === 0) setChargementDetails(false);
    } catch (err) { console.error(err); }
    setChargement(false);
  }

  async function chargerDetailsMatchs() {
    setChargementDetails(true);
    try {
      const avecHits = await getHitsBlocksParMatch(joueurId, matchsVsAdversaire);
      const resultat = [...avecHits];
      for (let i = 0; i < resultat.length; i += 5) {
        const batch = resultat.slice(i, i + 5);
        const enrichis = await Promise.all(batch.map(async (m) => {
          try {
            const r = await fetch(getUrl(`gamecenter/${m.gameId}/boxscore`));
            const d = await r.json();
            const domicile = m.homeRoadFlag === 'H';
            const scoreEquipe = domicile ? d.homeTeam?.score : d.awayTeam?.score;
            const scoreAdverse = domicile ? d.awayTeam?.score : d.homeTeam?.score;
            const goaliesAdversaire = domicile ? d.playerByGameStats?.awayTeam?.goalies : d.playerByGameStats?.homeTeam?.goalies;
            const starter = (goaliesAdversaire || []).find(g => g.starter);
            return {
              ...m,
              scoreEquipe, scoreAdverse,
              resultatMatch: scoreEquipe != null && scoreAdverse != null ? (scoreEquipe > scoreAdverse ? 'V' : scoreEquipe < scoreAdverse ? 'D' : 'N') : null,
              gardienAdversaireId: starter?.playerId ?? null,
              gardienAdversaireNom: starter?.name?.default ?? null,
            };
          } catch { return m; }
        }));
        enrichis.forEach((m, idx) => { resultat[i + idx] = m; });
      }
      setMatchsVsAdversaire(resultat);
    } catch (err) { console.error(err); }
    setChargementDetails(false);
  }

  return { chargement, chargementDetails, historiqueComplet, matchsVsAdversaire };
}

// Stats defensives de toutes les equipes (tirs accordes/match, PK%, mises en echec/match + rang) pour
// detecter automatiquement le style defensif d'une equipe. Utilise par FicheAnalyseAvancee.
function useStatsDefenseLigue(seasonId) {
  const [chargementDefense, setChargementDefense] = useState(true);
  const [statsToutesEquipes, setStatsToutesEquipes] = useState([]);

  useEffect(() => {
    chargerStatsDefense();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seasonId]);

  async function chargerStatsDefense() {
    setChargementDefense(true);
    try {
      const cayenneExp = `seasonId=${seasonId} and gameTypeId=2`;
      const [resSummary, resRealtime] = await Promise.all([
        fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/team/summary?cayenneExp=${encodeURIComponent(cayenneExp)}`)),
        fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/team/realtime?cayenneExp=${encodeURIComponent(cayenneExp)}`)),
      ]);
      const [dataSummary, dataRealtime] = await Promise.all([resSummary.json(), resRealtime.json()]);
      const parEquipe = {};
      (dataSummary.data || []).forEach(t => { parEquipe[t.teamId] = { ...parEquipe[t.teamId], ...t }; });
      (dataRealtime.data || []).forEach(t => { parEquipe[t.teamId] = { ...parEquipe[t.teamId], ...t }; });
      const equipes = Object.values(parEquipe).map(t => ({
        teamId: t.teamId,
        nom: t.teamFullName,
        shotsAgainstPerGame: t.shotsAgainstPerGame || 0,
        penaltyKillPct: t.penaltyKillPct || 0,
        hitsPerGame: t.gamesPlayed ? (t.hits || 0) / t.gamesPlayed : 0,
      }));
      equipes.sort((a, b) => b.hitsPerGame - a.hitsPerGame);
      equipes.forEach((e, i) => { e.rangHits = i + 1; });
      setStatsToutesEquipes(equipes);
    } catch (err) { console.error(err); }
    setChargementDefense(false);
  }

  return { chargementDefense, statsToutesEquipes };
}

// Gardien partant probable : reutilise exactement trouverGardienPartant(joueurs, abbrev, lineupDF),
// la meme fonction (memes parametres) qu'ApercuMatchup et AlignementEquipe, appliquee au roster complet
// de l'equipe (roster/{abbrev}/current) pour identifier le meme partant partout dans l'app. Les stats
// (GAA/SV%/departs) du partant trouve sont ensuite completees via club-stats/{abbrev}/now.
// Matchs du joueur ou ce gardien etait le PARTANT adverse, quelle que soit l'equipe du gardien a ce moment
// (un gardien echange ou rappele compte aussi contre ses anciennes equipes). On croise le game log du gardien
// (3 dernieres saisons, departs seulement) avec celui du joueur par gameId ; homeRoadFlag oppose = ils etaient
// face a face (meme flag = coequipiers, exclu).
function useMatchsVsGardien(historiqueComplet, gardienId, seasonId) {
  const [etat, setEtat] = useState({ chargement: true, matchs: [] });

  useEffect(() => {
    if (!gardienId) { setEtat({ chargement: false, matchs: [] }); return undefined; }
    let annule = false;
    setEtat(e => ({ ...e, chargement: true }));
    Promise.all(getSeasonsRecentes(seasonId, 3).map(s =>
      fetch(getUrl(`player/${gardienId}/game-log/${s}/2`)).then(r => r.json()).then(d => d.gameLog || []).catch(() => [])
    )).then(logs => {
      if (annule) return;
      const departs = new Map();
      logs.flat().forEach(g => { if (g.gamesStarted) departs.set(g.gameId, g.homeRoadFlag); });
      const matchs = historiqueComplet.filter(m => departs.has(m.gameId) && departs.get(m.gameId) !== m.homeRoadFlag);
      setEtat({ chargement: false, matchs });
    });
    return () => { annule = true; };
  }, [gardienId, seasonId, historiqueComplet]);

  return etat;
}

function useGardienPartant(adversaireAbbrev, seasonId) {
  const [chargementGardien, setChargementGardien] = useState(true);
  const [gardienPartant, setGardienPartant] = useState(null);
  const lineupDF = useLineupsDailyFaceoff();

  useEffect(() => {
    chargerGardienPartant();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adversaireAbbrev, seasonId, lineupDF]);

  async function chargerGardienPartant() {
    setChargementGardien(true);
    try {
      const [resRoster, resStats] = await Promise.all([
        fetch(getUrl(`roster/${adversaireAbbrev}/current`)),
        fetch(getUrl(`club-stats/${adversaireAbbrev}/now`)),
      ]);
      const [dataRoster, dataStats] = await Promise.all([resRoster.json(), resStats.json()]);
      const roster = [...(dataRoster.forwards || []), ...(dataRoster.defensemen || []), ...(dataRoster.goalies || [])]
        .map(j => ({ id: j.id, nom: `${j.firstName?.default || ''} ${j.lastName?.default || ''}`.trim(), position: j.positionCode || '', headshot: j.headshot, numero: j.sweaterNumber || '' }));
      const starter = trouverGardienPartant(roster, adversaireAbbrev, lineupDF);
      if (!starter) { setGardienPartant(null); setChargementGardien(false); return; }
      const statsStarter = (dataStats.goalies || []).find(g => g.playerId === starter.id) || null;
      setGardienPartant({
        id: starter.id,
        nom: starter.nom,
        numero: starter.numero,
        gaa: statsStarter?.goalsAgainstAverage != null ? statsStarter.goalsAgainstAverage.toFixed(2) : '-',
        svp: statsStarter?.savePercentage != null ? (statsStarter.savePercentage * 100).toFixed(1) + '%' : '-',
        photo: playerPhotoUrl(seasonId, adversaireAbbrev, starter.id, { goalie: true }),
        gamesStarted: statsStarter?.gamesStarted || 0,
      });
    } catch (err) { console.error(err); setGardienPartant(null); }
    setChargementGardien(false);
  }

  return { chargementGardien, gardienPartant };
}

// Vue "Matchup" : face-a-face historique du joueur contre son prochain adversaire et contre le gardien
// partant adverse, sur les 3 dernieres saisons. Le style defensif/tirs accordes et les projections vivent
// dans FicheAnalyseAvancee (accessible depuis un bouton dedie sur FicheJoueur).
// Couleur du score de matchup (donut) : rouge/orange < 40%, jaune 40-60%, vert > 60%.
function couleurScoreMatchup(pct) {
  if (pct >= 60) return 'var(--color-positive)';
  if (pct >= 40) return '#eab308';
  return '#f97316';
}

// Anneau SVG affichant un pourcentage au centre (score de matchup).
function AnneauMatchup({ pourcentage, taille = 120, epaisseur = 10 }) {
  const rayon = (taille - epaisseur) / 2;
  const circonference = 2 * Math.PI * rayon;
  const offset = circonference * (1 - pourcentage / 100);
  const couleur = couleurScoreMatchup(pourcentage);
  return (
    <div style={{ position: 'relative', width: taille, height: taille }}>
      <svg width={taille} height={taille} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={taille / 2} cy={taille / 2} r={rayon} fill="none" stroke="var(--c-1a1a1a)" strokeWidth={epaisseur} />
        <circle
          cx={taille / 2} cy={taille / 2} r={rayon} fill="none" stroke={couleur} strokeWidth={epaisseur}
          strokeDasharray={circonference} strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.4s ease' }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontSize: '26px', fontWeight: '900', color: 'var(--color-text)' }}>{Math.round(pourcentage)}%</div>
      </div>
    </div>
  );
}

// Comparaison face-a-face vs moyenne : une ligne par stat (Tirs, Buts, Passes, Points, PPP).
// Barre = moyenne par match contre l'adversaire (ou le gardien) sur les 3 dernieres saisons (peu de matchs),
// trait vertical = moyenne du joueur contre toute la ligue sur les 2 dernieres saisons. Couleur de barre =
// couleur de la stat (memes couleurs que les onglets des lignes maison) ; l'ecart en % est vert au-dessus,
// orange en dessous. Sous 5 matchs, barres attenuees. Chaque ligne a sa propre echelle (tirs ~3, buts ~0,3).
const STATS_COMPARAISON = [
  { champ: 'shots', label: 'Tirs', couleur: '#3b82f6', echelle: 6 },
  { champ: 'goals', label: 'Buts', couleur: '#22c55e', echelle: 1 },
  { champ: 'assists', label: 'Passes', couleur: '#a78bfa', echelle: 1.5 },
  { champ: 'points', label: 'Points', couleur: '#f97316', echelle: 2 },
  { champ: 'powerPlayPoints', label: 'PPP', couleur: '#eab308', echelle: 1 },
];
// echelle = valeur par match qui remplit la ligne (fixe par stat) : le trait de sa moyenne et la barre se
// placent sur la meme echelle, donc le trait bouge d'un joueur et d'une stat a l'autre.
const SAISONS_REFERENCE_COMPARAISON = 2;
const MIN_MATCHS_COMPARAISON = 5;

function ComparaisonMoyenne({ chargement, matchs, reference, titre, messageVide }) {
  if (chargement) return <p style={{ color: 'var(--c-666)', fontSize: '12px', margin: 0 }}>Chargement...</p>;
  if (matchs.length === 0) return <p style={{ color: 'var(--c-666)', fontSize: '12px', margin: 0 }}>{messageVide}</p>;
  const moy = (liste, champ) => (liste.length ? liste.reduce((s, m) => s + (m[champ] || 0), 0) / liste.length : 0);
  const petit = matchs.length < MIN_MATCHS_COMPARAISON;
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '14px', gap: '8px' }}>
        <div style={{ color: 'var(--c-white)', fontSize: '14px', fontWeight: '800' }}>{titre}</div>
        <div style={{ color: 'var(--c-666)', fontSize: '11px', whiteSpace: 'nowrap' }}>{matchs.length} MJ</div>
      </div>
      {STATS_COMPARAISON.map(({ champ, label, couleur: couleurStat, echelle }) => {
        const v = moy(matchs, champ);
        const m = moy(reference, champ);
        const largeur = Math.min(v / echelle, 1) * 100;
        const posTrait = Math.min(m / echelle, 1) * 100;
        const dessus = v >= m;
        const ecart = m > 0 ? Math.round(((v - m) / m) * 100) : null;
        return (
          <div key={champ} style={{ display: 'grid', gridTemplateColumns: '52px 1fr 96px', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
            <span style={{ color: 'var(--c-888)', fontSize: '12px' }}>{label}</span>
            <div style={{ position: 'relative', height: '16px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '4px' }}>
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${largeur}%`, backgroundColor: couleurStat, borderRadius: '4px', transition: 'width 0.3s ease' }} />
              <div title={`Sa moyenne : ${m.toFixed(2)}`} style={{ position: 'absolute', left: `${posTrait}%`, top: '-4px', bottom: '-4px', width: '2px', backgroundColor: 'var(--c-white)' }} />
            </div>
            <span style={{ textAlign: 'right', fontSize: '12px', whiteSpace: 'nowrap' }}>
              <b style={{ color: 'var(--c-white)' }}>{v.toFixed(2)}</b>
              {ecart != null && (
                <span style={{ color: petit ? 'var(--c-666)' : dessus ? '#22c55e' : '#f97316', marginLeft: '6px' }}>{ecart > 0 ? '+' : ''}{ecart} %</span>
              )}
            </span>
          </div>
        );
      })}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '4px', fontSize: '10px', color: 'var(--c-666)' }}>
        <span><span style={{ display: 'inline-block', width: '2px', height: '10px', backgroundColor: 'var(--c-white)', verticalAlign: '-1px', marginRight: '5px' }} />sa moyenne vs toute la ligue ({reference.length} MJ, {SAISONS_REFERENCE_COMPARAISON} dernières saisons)</span>
        <span>barre = moyenne par match face à face (3 dernières saisons)</span>
      </div>
      {petit && (
        <div style={{ marginTop: '10px', fontSize: '11px', color: 'var(--c-666)' }}>
          Petit échantillon (moins de {MIN_MATCHS_COMPARAISON} matchs) : à prendre comme indication seulement.
        </div>
      )}
    </div>
  );
}

function FicheMatchup({ joueur, adversaireAbbrev, prochainMatch, moyennePtsSaison, onBack }) {
  const isMobile = useIsMobile();
  const seasonId = useSaisonCourante();
  const pad = isMobile ? '14px' : '20px';

  const [ongletHistorique, setOngletHistorique] = useState('equipe');
  const [gardienSelectionne, setGardienSelectionne] = useState(null);
  const [donutScores, setDonutScores] = useState(null);

  useEffect(() => {
    let annule = false;
    fetch('/data/donut_scores.json')
      .then(res => { if (!res.ok) throw new Error('JSON introuvable'); return res.json(); })
      .then(data => { if (!annule) setDonutScores(data.scores || {}); })
      .catch(() => { if (!annule) setDonutScores({}); });
    return () => { annule = true; };
  }, []);

  const donutInfo = donutScores ? donutScores[String(joueur.id)] : null;

  const { data: predictionsData } = usePredictions();
  const matchupModele = trouverPrediction(predictionsData, { playerId: joueur.id, name: joueur.nom, team: joueur.equipe, opp: adversaireAbbrev, date: prochainMatch?.gameDate })?.matchup || null;

  const { chargement, historiqueComplet, matchsVsAdversaire } = useHistoriqueVsAdversaire(joueur.id, adversaireAbbrev, seasonId);
  const { chargementGardien, gardienPartant } = useGardienPartant(adversaireAbbrev, seasonId);
  const { chargement: chargementVsGardien, matchs: matchsVsGardien } = useMatchsVsGardien(historiqueComplet, gardienPartant?.id, seasonId);

  // Reference du graphique de comparaison : tous ses matchs (toute la ligue) des 2 dernieres saisons.
  const saisonsReference = getSeasonsRecentes(seasonId, SAISONS_REFERENCE_COMPARAISON);
  const matchsReference = historiqueComplet.filter(m => saisonsReference.includes(m.seasonId));

  const chargementGoalieH2H = chargement || chargementGardien || chargementVsGardien;
  // Navigation interne (apres tous les hooks, meme pattern que FicheJoueur pour matchupOuvert).
  if (gardienSelectionne) {
    return <FicheJoueur joueur={gardienSelectionne} onBack={() => setGardienSelectionne(null)} />;
  }
  const selectionnerGardien = () => {
    if (!gardienPartant) return;
    setGardienSelectionne({ id: gardienPartant.id, nom: gardienPartant.nom, equipe: adversaireAbbrev, position: 'G', numero: '' });
  };

  return (
    <div>
      <button onClick={onBack} style={{ backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-333)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', marginBottom: '16px' }}>Back</button>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: isMobile ? '14px' : '24px', marginBottom: '14px', backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: '18px' }}>
        <div style={{ textAlign: 'center' }}>
          {joueur.position === 'G'
            ? <GoalieMask teamAbbrev={joueur.equipe} size={56} alt={joueur.nom} />
            : <PlayerHelmet teamAbbrev={joueur.equipe} size={56} alt={joueur.nom} />}
          <div style={{ color: 'var(--c-white)', fontSize: '12px', fontWeight: '700', marginTop: '6px', maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{joueur.nom}</div>
          <div style={{ color: 'var(--c-666)', fontSize: '10px' }}>{joueur.equipe}</div>
        </div>
        <div style={{ color: 'var(--c-444)', fontSize: '13px', fontWeight: '900' }}>VS</div>
        <div style={{ textAlign: 'center', cursor: gardienPartant ? 'pointer' : 'default' }} onClick={selectionnerGardien}>
          <TeamAbbrevText teamAbbrev={adversaireAbbrev} style={{ fontSize: '31px' }} title={!prochainMatch?.domicile ? 'À domicile' : undefined} />
          <div style={{ color: 'var(--c-white)', fontSize: '12px', fontWeight: '700', marginTop: '6px' }}>{adversaireAbbrev}</div>
          <div style={{ color: 'var(--c-666)', fontSize: '10px' }}>
            {prochainMatch?.gameDate ? new Date(prochainMatch.gameDate + 'T12:00:00').toLocaleDateString('fr-CA', { month: 'short', day: 'numeric' }) : ''}
          </div>
        </div>
      </div>

      <div style={{ backgroundColor: '#111', borderRadius: '14px', border: '1px solid #222', padding: pad, marginBottom: '12px' }}>
        <div style={{ color: '#666', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '12px' }}>QUALITÉ DU MATCHUP</div>
        {matchupModele ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px' }}>
              <AnneauMatchup pourcentage={matchupModele.score} />
            </div>
            <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--c-aaa)' }}>
              {matchupModele.effet > 0.01 ? 'Matchup favorable' : matchupModele.effet < -0.01 ? 'Matchup difficile' : 'Matchup neutre'}
              {' : '}
              <b style={{ color: 'var(--color-text)' }}>{matchupModele.effet >= 0 ? '+' : ''}{Math.round(matchupModele.effet * 100)} %</b> de production attendue
            </div>
            <div style={{ textAlign: 'center', fontSize: '10px', color: 'var(--c-555)', marginTop: '4px' }}>
              {matchupModele.historique ? `par rapport à ses matchs contre les autres équipes` : `par rapport à un adversaire moyen de la ligue`}
            </div>
          </>
        ) : (
          <p style={{ color: '#666', fontSize: '12px', margin: 0 }}>La qualité du matchup est calculée le matin du match.</p>
        )}
      </div>

      <CarteProbabilites playerId={joueur.id} playerName={joueur.nom} team={joueur.equipe} opp={adversaireAbbrev} dateMatch={prochainMatch?.gameDate} pad={pad} />

      <div
        onClick={selectionnerGardien}
        style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '12px', cursor: gardienPartant ? 'pointer' : 'default', transition: 'border-color 0.2s ease' }}
        onMouseEnter={e => gardienPartant && (e.currentTarget.style.borderColor = '#f97316')}
        onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--c-222)'}
      >
        <div style={{ color: 'var(--c-666)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '10px' }}>GARDIEN PARTANT PROBABLE</div>
        {chargementGardien ? (
          <p style={{ color: 'var(--c-666)', fontSize: '12px', margin: 0 }}>Chargement...</p>
        ) : !gardienPartant ? (
          <p style={{ color: 'var(--c-666)', fontSize: '12px', margin: 0 }}>Gardien partant indisponible.</p>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              <GoalieMask teamAbbrev={adversaireAbbrev} size={48} alt={gardienPartant.nom} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: 'var(--c-white)', fontSize: '15px', fontWeight: '900' }}>{gardienPartant.nom}</div>
                <div style={{ color: 'var(--c-666)', fontSize: '11px' }}>{adversaireAbbrev} · {gardienPartant.gamesStarted} départs cette saison</div>
              </div>
              <span style={{ color: '#f97316', fontSize: '14px' }}>→</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px' }}>
              <div style={{ textAlign: 'center', padding: '8px 4px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '7px' }}>
                <div style={{ fontSize: '16px', fontWeight: '900', color: '#f97316' }}>{gardienPartant.gaa}</div>
                <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '2px' }}>GAA</div>
              </div>
              <div style={{ textAlign: 'center', padding: '8px 4px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '7px' }}>
                <div style={{ fontSize: '16px', fontWeight: '900', color: '#f97316' }}>{gardienPartant.svp}</div>
                <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '2px' }}>SV%</div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Face a face vs moyenne : toutes les stats d'un coup, vs cette equipe ou vs ce gardien */}
      <div style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-1a1a1a)', padding: pad }}>
        <div style={{ display: 'flex', gap: '5px', marginBottom: '16px', overflowX: 'auto', paddingBottom: '2px' }}>
          {[['equipe', 'vs Cette Équipe'], ['gardien', 'vs Ce Gardien']].map(([id, label]) => (
            <button key={id} onClick={() => setOngletHistorique(id)} style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: ongletHistorique === id ? '#3b82f6' : 'var(--c-161616)', color: ongletHistorique === id ? 'white' : 'var(--c-888)', fontSize: '12px', fontWeight: ongletHistorique === id ? 'bold' : 'normal', transition: 'background-color 0.2s ease' }}>{label}</button>
          ))}
        </div>

        {ongletHistorique === 'equipe' && (
          <ComparaisonMoyenne
            chargement={chargement}
            matchs={matchsVsAdversaire}
            reference={matchsReference}
            titre={`Face à ${adversaireAbbrev}`}
            messageVide="Aucun affrontement contre cette équipe lors des 3 dernières saisons."
          />
        )}
        {ongletHistorique === 'gardien' && (
          <ComparaisonMoyenne
            chargement={chargementGoalieH2H}
            matchs={matchsVsGardien}
            reference={matchsReference}
            titre={gardienPartant ? `Face à ${gardienPartant.nom}` : 'Face à ce gardien'}
            messageVide="Premier affrontement contre ce gardien lors des 3 dernières saisons."
          />
        )}
      </div>
    </div>
  );
}

// Vue "Analyse avancée" : style defensif et tirs accordes de l'adversaire du prochain match, et projections
// du joueur (tirs/buts/points) basees sur son historique reel (forme recente, vs style adverse, vs gardien,
// domicile/exterieur). Accessible depuis un bouton dedie sur FicheJoueur.
function FicheAnalyseAvancee({ joueur, adversaireAbbrev, prochainMatch, moyennePtsSaison, onBack }) {
  const isMobile = useIsMobile();
  const seasonId = useSaisonCourante();
  const pad = isMobile ? '14px' : '20px';

  const [ongletPrincipal, setOngletPrincipal] = useState('defense');
  const [ongletHistoriqueDef, setOngletHistoriqueDef] = useState('style');
  const [matchDetailSelectionne, setMatchDetailSelectionne] = useState(null);
  const [lignesEdge, setLignesEdge] = useState({ shots: '', goals: '', points: '' });
  const [editionLigne, setEditionLigne] = useState(null);

  const { chargement, chargementDetails, historiqueComplet, matchsVsAdversaire } = useHistoriqueVsAdversaire(joueur.id, adversaireAbbrev, seasonId);
  const { chargementDefense, statsToutesEquipes } = useStatsDefenseLigue(seasonId);
  const { chargementGardien, gardienPartant } = useGardienPartant(adversaireAbbrev, seasonId);

  const chargementGoalieH2H = chargementDetails || chargementGardien;
  const chargementComplet = chargement || chargementDefense || chargementGoalieH2H;

  const teamIdAdversaire = ABBREV_TO_TEAM_ID[adversaireAbbrev];
  const statsAdversaire = statsToutesEquipes.find(e => e.teamId === teamIdAdversaire) || null;
  const styleActif = detecterStyleDefensif(statsAdversaire);
  const categorieAdversaireTirs = statsAdversaire ? CATEGORIES_TIRS_ACCORDES.find(c => c.test(statsAdversaire)) : null;

  const matchsVsFiltreEquipe = (test) => historiqueComplet.filter(m => {
    const s = statsToutesEquipes.find(e => e.teamId === ABBREV_TO_TEAM_ID[m.opponentAbbrev]);
    return s && test(s);
  });

  const matchsVsGardien = gardienPartant ? matchsVsAdversaire.filter(m => m.gardienAdversaireId === gardienPartant.id) : [];
  const statsVsGardien = aggregerMatchs(matchsVsGardien, moyennePtsSaison);
  const statsVsStyle = styleActif && styleActif.id !== 'standard' ? aggregerMatchs(matchsVsFiltreEquipe(styleActif.test), moyennePtsSaison) : aggregerMatchs([], moyennePtsSaison);
  const statsParCategorieTirs = CATEGORIES_TIRS_ACCORDES.map(cat => ({ ...cat, stats: aggregerMatchs(matchsVsFiltreEquipe(cat.test), moyennePtsSaison) }));

  const l5 = aggregerMatchs(historiqueComplet.slice(0, 5), moyennePtsSaison);
  const l10 = aggregerMatchs(historiqueComplet.slice(0, 10), moyennePtsSaison);
  const l20 = aggregerMatchs(historiqueComplet.slice(0, 20), moyennePtsSaison);
  const matchsDomicile = historiqueComplet.filter(m => m.homeRoadFlag === 'H');
  const matchsExterieur = historiqueComplet.filter(m => m.homeRoadFlag !== 'H');
  const statsDomExt = aggregerMatchs(prochainMatch?.domicile ? matchsDomicile : matchsExterieur, moyennePtsSaison);

  const blendRecent = (cle) => {
    const composantes = [{ p: 0.45, f: l5 }, { p: 0.33, f: l10 }, { p: 0.22, f: l20 }].filter(c => c.f.nb > 0);
    if (composantes.length === 0) return { valeur: null, nb: 0 };
    const poidsTotal = composantes.reduce((s, c) => s + c.p, 0);
    const valeur = composantes.reduce((s, c) => s + c.p * c.f.moy[cle], 0) / poidsTotal;
    return { valeur: parseFloat(valeur.toFixed(2)), nb: l20.nb };
  };

  const projeterStat = (cle) => {
    const recent = blendRecent(cle);
    const composantes = [
      { id: 'recent', poids: 0.40, valeur: recent.valeur, nb: recent.nb, label: 'Forme récente (L5/L10/L20)' },
      { id: 'style', poids: 0.25, valeur: statsVsStyle.nb > 0 ? statsVsStyle.moy[cle] : null, nb: statsVsStyle.nb, label: styleActif && styleActif.id !== 'standard' ? `Vs ${styleActif.label}` : 'Vs ce style défensif' },
      { id: 'gardien', poids: 0.15, valeur: statsVsGardien.nb > 0 ? statsVsGardien.moy[cle] : null, nb: statsVsGardien.nb, label: 'Vs ce gardien' },
      { id: 'domext', poids: 0.10, valeur: statsDomExt.nb > 0 ? statsDomExt.moy[cle] : null, nb: statsDomExt.nb, label: prochainMatch?.domicile ? 'À domicile' : 'À l\'extérieur' },
      { id: 'streak', poids: 0.10, valeur: l5.nb > 0 ? l5.moy[cle] : null, nb: l5.nb, label: 'Tendance récente (streak L5)' },
    ];
    const dispo = composantes.filter(c => c.valeur != null);
    if (dispo.length === 0) return null;
    const poidsTotal = dispo.reduce((s, c) => s + c.poids, 0);
    const valeur = dispo.reduce((s, c) => s + (c.poids / poidsTotal) * c.valeur, 0);
    const matchsRef = l10.nb >= 3 ? l10.matchs : l20.matchs;
    const ecartType = ecartTypeCle(matchsRef, cle) || Math.max(valeur * 0.35, 0.5);
    const ligneDefaut = Math.max(0.5, Math.floor(valeur) + 0.5);
    const fiabilite = l20.nb >= 15 ? 'Élevée' : l20.nb >= 6 ? 'Moyenne' : 'Faible';
    return {
      cle,
      valeur: parseFloat(valeur.toFixed(2)),
      ecartType: parseFloat(ecartType.toFixed(2)),
      intervalleBas: Math.max(0, parseFloat((valeur - ecartType).toFixed(1))),
      intervalleHaut: parseFloat((valeur + ecartType).toFixed(1)),
      ligneDefaut,
      fiabilite,
      totalDonnees: l20.nb,
      matchsGraph: [...(l10.nb >= 5 ? l10.matchs : l20.matchs)].reverse(),
      composantes: composantes.map(c => ({ ...c, poidsEffectif: c.valeur != null ? Math.round((c.poids / poidsTotal) * 100) : 0 })),
    };
  };

  const projections = { shots: projeterStat('shots'), goals: projeterStat('goals'), points: projeterStat('points') };

  if (matchDetailSelectionne) {
    return <DetailMatchHistorique match={matchDetailSelectionne} joueurNom={joueur.nom} onBack={() => setMatchDetailSelectionne(null)} />;
  }

  return (
    <div>
      <button onClick={onBack} style={{ backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-333)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', marginBottom: '16px' }}>Back</button>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: isMobile ? '14px' : '24px', marginBottom: '14px', backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: '18px' }}>
        <div style={{ textAlign: 'center' }}>
          {joueur.position === 'G'
            ? <GoalieMask teamAbbrev={joueur.equipe} size={56} alt={joueur.nom} />
            : <PlayerHelmet teamAbbrev={joueur.equipe} size={56} alt={joueur.nom} />}
          <div style={{ color: 'var(--c-white)', fontSize: '12px', fontWeight: '700', marginTop: '6px', maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{joueur.nom}</div>
          <div style={{ color: 'var(--c-666)', fontSize: '10px' }}>{joueur.equipe}</div>
        </div>
        <div style={{ color: 'var(--c-444)', fontSize: '13px', fontWeight: '900' }}>VS</div>
        <div style={{ textAlign: 'center' }}>
          <TeamAbbrevText teamAbbrev={adversaireAbbrev} style={{ fontSize: '31px' }} title={!prochainMatch?.domicile ? 'À domicile' : undefined} />
          <div style={{ color: 'var(--c-white)', fontSize: '12px', fontWeight: '700', marginTop: '6px' }}>{adversaireAbbrev}</div>
          <div style={{ color: 'var(--c-666)', fontSize: '10px' }}>
            {prochainMatch?.gameDate ? new Date(prochainMatch.gameDate + 'T12:00:00').toLocaleDateString('fr-CA', { month: 'short', day: 'numeric' }) : ''}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '6px', marginBottom: '16px', backgroundColor: 'var(--c-0a0a0a)', borderRadius: '12px', padding: '4px', border: '1px solid var(--c-1a1a1a)' }}>
        {[['defense', 'Défense Adverse'], ['projection', 'Projections']].map(([id, label]) => (
          <button key={id} onClick={() => setOngletPrincipal(id)} style={{ flex: 1, padding: '10px 6px', borderRadius: '9px', border: 'none', cursor: 'pointer', backgroundColor: ongletPrincipal === id ? '#f97316' : 'transparent', color: ongletPrincipal === id ? 'white' : 'var(--c-888)', fontSize: '13px', fontWeight: ongletPrincipal === id ? '700' : '500', transition: 'background-color 0.2s ease, color 0.2s ease' }}>{label}</button>
        ))}
      </div>

      {/* ================= SECTION 1 : DÉFENSE ADVERSE (fond var(--c-111), accents orange) ================= */}
      {ongletPrincipal === 'defense' && (
        <div>
          <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '12px' }}>
            <div style={{ color: 'var(--c-666)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '10px' }}>STYLE DÉFENSIF ADVERSE</div>
            {chargementDefense ? (
              <p style={{ color: 'var(--c-666)', fontSize: '12px', margin: 0 }}>Chargement...</p>
            ) : !styleActif ? (
              <p style={{ color: 'var(--c-666)', fontSize: '12px', margin: 0 }}>Statistiques indisponibles.</p>
            ) : (
              <>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', borderRadius: '20px', backgroundColor: 'rgba(249,115,22,0.12)', border: '1px solid rgba(249,115,22,0.4)', marginBottom: '10px' }}>
                  <span style={{ color: '#f97316', fontSize: '13px', fontWeight: '900' }}>{styleActif.label}</span>
                </div>
                <div style={{ color: 'var(--c-888)', fontSize: '12px', lineHeight: '1.5' }}>{styleActif.detail}</div>
                <div style={{ marginTop: '10px', fontSize: '11px', color: styleActif.favorable === true ? '#f97316' : 'var(--c-888)' }}>
                  {styleActif.favorable === true ? '↑ Favorable au joueur' : styleActif.favorable === false ? '↓ Plutôt défavorable au joueur' : 'Impact neutre'}
                </div>
              </>
            )}
          </div>

          <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '12px' }}>
            <div style={{ color: 'var(--c-666)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '10px' }}>TIRS ACCORDÉS</div>
            {chargementDefense ? (
              <p style={{ color: 'var(--c-666)', fontSize: '12px', margin: 0 }}>Chargement...</p>
            ) : !statsAdversaire ? (
              <p style={{ color: 'var(--c-666)', fontSize: '12px', margin: 0 }}>Statistiques indisponibles.</p>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ textAlign: 'center', flexShrink: 0 }}>
                  <div style={{ fontSize: '26px', fontWeight: '900', color: '#f97316' }}>{statsAdversaire.shotsAgainstPerGame.toFixed(1)}</div>
                  <div style={{ fontSize: '9px', color: 'var(--c-555)' }}>TIRS/MATCH ACCORDÉS</div>
                </div>
                <div>
                  <div style={{ color: 'var(--c-white)', fontWeight: '700', fontSize: '13px', marginBottom: '2px' }}>{categorieAdversaireTirs?.label}</div>
                  <div style={{ color: 'var(--c-666)', fontSize: '11px' }}>{adversaireAbbrev} classée parmi les équipes « {categorieAdversaireTirs?.label.toLowerCase()} »</div>
                </div>
              </div>
            )}
          </div>

          <div style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-1a1a1a)', padding: pad }}>
            <div style={{ display: 'flex', gap: '5px', marginBottom: '16px', overflowX: 'auto', paddingBottom: '2px' }}>
              {[['style', 'vs Ce Style Défensif'], ['tirs', 'vs Ces Tirs Accordés']].map(([id, label]) => (
                <button key={id} onClick={() => setOngletHistoriqueDef(id)} style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: ongletHistoriqueDef === id ? '#3b82f6' : 'var(--c-161616)', color: ongletHistoriqueDef === id ? 'white' : 'var(--c-888)', fontSize: '12px', fontWeight: ongletHistoriqueDef === id ? 'bold' : 'normal', transition: 'background-color 0.2s ease' }}>{label}</button>
              ))}
            </div>

            {ongletHistoriqueDef === 'style' && (
              <CategorieHistorique
                chargement={chargementDefense}
                matchs={statsVsStyle.matchs}
                categorie={CATEGORIE_PTS_DEFAUT}
                moyennePtsSaison={moyennePtsSaison}
                titre={styleActif && styleActif.id !== 'standard' ? `Face aux défenses « ${styleActif.label} »` : 'Aucun style distinctif détecté'}
                messageVide="Aucun match disputé contre ce type de défense sur les 3 dernières saisons."
                onSelectMatch={setMatchDetailSelectionne}
              />
            )}
            {ongletHistoriqueDef === 'tirs' && (
              <CategorieHistorique
                chargement={chargementDefense}
                matchs={categorieAdversaireTirs ? statsParCategorieTirs.find(c => c.id === categorieAdversaireTirs.id).stats.matchs : []}
                categorie={CATEGORIE_PTS_DEFAUT}
                moyennePtsSaison={moyennePtsSaison}
                titre={categorieAdversaireTirs ? `Face aux défenses « ${categorieAdversaireTirs.label} »` : 'Catégorie indisponible'}
                messageVide="Aucun match disputé contre ce type de défense sur les 3 dernières saisons."
                onSelectMatch={setMatchDetailSelectionne}
              />
            )}
          </div>
        </div>
      )}

      {/* ================= SECTION 2 : PROJECTION & PROBABILITÉ (fond var(--c-111), vert/rouge) ================= */}
      {ongletPrincipal === 'projection' && (
        <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad }}>
          <div style={{ color: 'var(--c-666)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '4px' }}>MODÈLE DE PROJECTION</div>
          <p style={{ color: 'var(--c-555)', fontSize: '11px', margin: '0 0 16px', lineHeight: '1.5' }}>
            Moyenne pondérée : forme récente L5/L10/L20 (40%) · style défensif (25%) · vs ce gardien (15%) · domicile/extérieur (10%) · tendance L5 (10%).
          </p>
          {chargementComplet ? (
            <p style={{ color: 'var(--c-666)', textAlign: 'center', fontSize: '12px', padding: '20px 0' }}>Calcul de la projection...</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {['shots', 'goals', 'points'].map(cle => (
                <LigneProjectionStat
                  key={cle}
                  cle={cle}
                  projection={projections[cle]}
                  ligneEdge={lignesEdge[cle]}
                  enEdition={editionLigne === cle}
                  onEditer={() => setEditionLigne(cle)}
                  onValiderLigne={(valeur) => { setLignesEdge(prev => ({ ...prev, [cle]: valeur })); setEditionLigne(null); }}
                  onAnnulerEdition={() => setEditionLigne(null)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Onglet de la section "Historique" : stats agregees + graphique 10 derniers matchs + liste cliquable,
// pour la categorie de filtre selectionnee (Tirs/Buts/Passes/Points/PPP/TOI/BLK/Hits).
function CategorieHistorique({ chargement, matchs, categorie, moyennePtsSaison, titre, messageVide, onSelectMatch }) {
  const isMobile = useIsMobile();
  if (chargement) {
    return <p style={{ color: 'var(--c-666)', textAlign: 'center', fontSize: '12px', padding: '30px 0' }}>Chargement...</p>;
  }
  if (!matchs || matchs.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '30px 0' }}>
        <div style={{ fontSize: '26px', marginBottom: '6px' }}>🆕</div>
        <div style={{ color: 'var(--c-888)', fontSize: '12px' }}>{messageVide}</div>
      </div>
    );
  }
  const stats = aggregerMatchsCategorie(matchs, categorie, moyennePtsSaison);
  const derniers10 = [...matchs].slice(0, 10).reverse();
  const colonnesBase = [
    { l: 'B', champ: 'goals', v: m => m.goals || 0 },
    { l: 'A', champ: 'assists', v: m => m.assists || 0 },
    { l: 'PTS', champ: 'points', v: m => m.points || 0 },
  ];
  const colonneCategorie = colonnesBase.some(c => c.champ === categorie.champ)
    ? null
    : { l: categorie.label.toUpperCase(), champ: categorie.champ, v: m => valeurCategorieMatch(m, categorie) };
  return (
    <>
      <div style={{ color: 'var(--c-white)', fontWeight: '700', fontSize: '13px', marginBottom: '10px' }}>{titre}</div>
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: '6px', marginBottom: '14px' }}>
        {[['PJ', stats.nb], [`${categorie.label.toUpperCase()}/M`, stats.moyenne], [`TOTAL ${categorie.label.toUpperCase()}`, stats.total], ['%>MOY', stats.pctAuDessus + '%']].map(([l, v], i) => (
          <div key={i} style={{ textAlign: 'center', padding: '8px 4px', backgroundColor: 'var(--c-161616)', borderRadius: '8px', border: '1px solid var(--c-1f1f1f)' }}>
            <div style={{ fontSize: '14px', fontWeight: '900', color: '#3b82f6' }}>{v}</div>
            <div style={{ fontSize: '8px', color: 'var(--c-555)', marginTop: '2px' }}>{l}</div>
          </div>
        ))}
      </div>
      <div style={{ width: '100%', height: 150, marginBottom: '14px' }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={derniers10.map(m => ({ label: m.gameDate ? m.gameDate.slice(5) : '', valeur: valeurCategorieMatch(m, categorie) }))} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--c-1a1a1a)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: 'var(--c-555)', fontSize: 9 }} axisLine={{ stroke: 'var(--c-222)' }} tickLine={false} />
            <YAxis tick={{ fill: 'var(--c-555)', fontSize: 10 }} axisLine={false} tickLine={false} width={26} allowDecimals={false} />
            <RechartsTooltip contentStyle={{ backgroundColor: 'var(--c-161616)', border: '1px solid var(--c-333)', borderRadius: '8px', fontSize: '11px' }} labelStyle={{ color: 'var(--c-888)' }} formatter={v => [`${v} ${categorie.label.toLowerCase()}`, '']} />
            <Bar dataKey="valeur" fill="#f97316" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {matchs.slice(0, 10).map((m, i) => (
          <div key={i} onClick={() => onSelectMatch(m)} style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'var(--c-161616)', borderRadius: '10px', padding: '10px 12px', cursor: 'pointer', transition: 'background-color 0.15s ease' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = '#1c1c1c'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = 'var(--c-161616)'}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '12px', color: 'var(--c-white)', fontWeight: '600' }}>
                VS <span title={m.homeRoadFlag === 'H' ? undefined : 'À domicile'}>{m.opponentAbbrev}</span>
                {m.resultatMatch && (
                  <span style={{ color: m.resultatMatch === 'V' ? 'var(--color-positive)' : m.resultatMatch === 'D' ? 'var(--color-negative)' : 'var(--c-888)', fontWeight: '900', marginLeft: '6px' }}>
                    {m.resultatMatch} {m.scoreEquipe}-{m.scoreAdverse}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '10px', color: 'var(--c-555)' }}>{m.gameDate ? new Date(m.gameDate + 'T12:00:00').toLocaleDateString('fr-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}</div>
            </div>
            <div style={{ display: 'flex', gap: '8px', fontSize: '11px', color: 'var(--c-aaa)', textAlign: 'center' }}>
              {colonnesBase.map(c => (
                <div key={c.champ}>
                  <div style={{ color: 'var(--c-666)', fontSize: '9px' }}>{c.l}</div>
                  <div style={{ color: c.champ === categorie.champ ? '#f97316' : (c.champ === 'points' ? '#3b82f6' : 'var(--color-text)'), fontWeight: 'bold' }}>{c.v(m)}</div>
                </div>
              ))}
              {colonneCategorie && (
                <div>
                  <div style={{ color: 'var(--c-666)', fontSize: '9px' }}>{colonneCategorie.l}</div>
                  <div style={{ color: '#f97316', fontWeight: 'bold' }}>{colonneCategorie.v(m)}</div>
                </div>
              )}
            </div>
            <span style={{ color: '#3b82f6', fontSize: '12px' }}>→</span>
          </div>
        ))}
      </div>
    </>
  );
}

// Detail d'un match de l'historique (ouvert au clic depuis la section Historique).
function DetailMatchHistorique({ match, joueurNom, onBack }) {
  const dateStr = match.gameDate ? new Date(match.gameDate + 'T12:00:00').toLocaleDateString('fr-CA', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : '';
  return (
    <div>
      <button onClick={onBack} style={{ backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-333)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', marginBottom: '16px' }}>Back</button>
      <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: '20px', marginBottom: '14px', textAlign: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px', marginBottom: '10px' }}>
          <TeamAbbrevText teamAbbrev={match.opponentAbbrev} style={{ fontSize: '26px' }} title={match.homeRoadFlag === 'H' ? undefined : 'À domicile'} />
          <div>
            <div style={{ color: 'var(--c-white)', fontSize: '16px', fontWeight: '900' }}>VS {match.opponentAbbrev}</div>
            <div style={{ color: 'var(--c-666)', fontSize: '11px', textTransform: 'capitalize' }}>{dateStr}</div>
          </div>
        </div>
        {match.resultatMatch && (
          <div style={{ display: 'inline-block', padding: '4px 14px', borderRadius: '20px', backgroundColor: match.resultatMatch === 'V' ? 'rgba(34,197,94,0.12)' : match.resultatMatch === 'D' ? 'rgba(239,68,68,0.12)' : 'var(--c-1a1a1a)', color: match.resultatMatch === 'V' ? 'var(--color-positive)' : match.resultatMatch === 'D' ? 'var(--color-negative)' : 'var(--c-888)', fontSize: '13px', fontWeight: '900' }}>
            {match.resultatMatch === 'V' ? 'Victoire' : match.resultatMatch === 'D' ? 'Défaite' : 'Nul'} {match.scoreEquipe}-{match.scoreAdverse}
          </div>
        )}
      </div>
      <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: '20px', marginBottom: '14px' }}>
        <div style={{ color: 'var(--c-555)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '12px' }}>PERFORMANCE DE {(joueurNom || '').toUpperCase()}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
          {[['BUTS', match.goals, '#f97316'], ['PASSES', match.assists, 'var(--color-text)'], ['POINTS', match.points, '#f97316'], ['TIRS', match.shots, 'var(--color-text)'], ['MISES EN ÉCHEC', match.hits ?? '-', 'var(--color-text)'], ['BLOQUÉS', match.blockedShots ?? '-', 'var(--color-text)']].map(([l, v, c], i) => (
            <div key={i} style={{ textAlign: 'center', padding: '10px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px' }}>
              <div style={{ fontSize: '18px', fontWeight: '900', color: c }}>{v}</div>
              <div style={{ fontSize: '9px', color: 'var(--c-555)', marginTop: '3px' }}>{l}</div>
            </div>
          ))}
        </div>
      </div>
      {match.gardienAdversaireNom && (
        <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: '20px' }}>
          <div style={{ color: 'var(--c-555)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '8px' }}>GARDIEN ADVERSE</div>
          <div style={{ color: 'var(--c-white)', fontSize: '14px', fontWeight: '700' }}>{match.gardienAdversaireNom}</div>
        </div>
      )}
    </div>
  );
}

// Une ligne de la section Projection (tirs, buts ou points) : valeur projetee, probabilite vs ligne
// Edge (mockee ou saisie), intervalle de confiance, fiabilite et graphique de regression.
function LigneProjectionStat({ cle, projection, ligneEdge, enEdition, onEditer, onValiderLigne, onAnnulerEdition }) {
  const [valeurSaisie, setValeurSaisie] = useState(ligneEdge || '');
  const label = LABELS_STAT[cle];

  if (!projection) {
    return (
      <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '14px', textAlign: 'center' }}>
        <div style={{ color: 'var(--c-666)', fontSize: '12px' }}>Données insuffisantes pour projeter les {label}.</div>
      </div>
    );
  }

  const ligneActive = ligneEdge !== '' && ligneEdge != null ? parseFloat(ligneEdge) : projection.ligneDefaut;
  const probabilite = probabiliteDepassement(projection.valeur, projection.ecartType, ligneActive);
  const couleurFiabilite = projection.fiabilite === 'Élevée' ? 'var(--color-positive)' : projection.fiabilite === 'Moyenne' ? '#f97316' : 'var(--color-negative)';
  const couleurProb = probabilite >= 55 ? 'var(--color-positive)' : probabilite <= 45 ? 'var(--color-negative)' : 'var(--c-888)';
  // Bordure translucide en rgba (pas de suffixe alpha hex concatene a couleurProb : c'est
  // desormais une reference var(--color-...), pas un hex, donc `${couleurProb}55` serait invalide).
  const bordureProb = probabilite >= 55 ? 'rgba(34,197,94,0.35)' : probabilite <= 45 ? 'rgba(239,68,68,0.35)' : 'rgba(136,136,136,0.35)';

  return (
    <div style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '12px', padding: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px', gap: '10px' }}>
        <div>
          <div style={{ color: 'var(--c-white)', fontSize: '14px', fontWeight: '900', textTransform: 'capitalize' }}>{label}</div>
          <div style={{ fontSize: '9px', fontWeight: 'bold', color: couleurFiabilite, marginTop: '2px' }}>FIABILITÉ {projection.fiabilite.toUpperCase()} · {projection.totalDonnees} MATCHS</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '22px', fontWeight: '900', color: '#f97316' }}>{projection.valeur}</div>
          <div style={{ fontSize: '9px', color: 'var(--c-666)' }}>PROJECTION</div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'var(--c-111)', borderRadius: '8px', padding: '10px 12px', marginBottom: '10px', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ fontSize: '11px', color: 'var(--c-888)' }}>
          Ligne {ligneEdge ? 'Edge' : 'suggérée'} : <span style={{ color: 'var(--c-white)', fontWeight: 'bold' }}>{ligneActive}</span>
        </div>
        {enEdition ? (
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <input
              type="number" step="0.5" autoFocus value={valeurSaisie}
              onChange={e => setValeurSaisie(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && valeurSaisie !== '') onValiderLigne(valeurSaisie); if (e.key === 'Escape') onAnnulerEdition(); }}
              style={{ width: '70px', padding: '6px 8px', backgroundColor: 'var(--c-1a1a1a)', border: '1px solid var(--c-333)', borderRadius: '6px', color: 'var(--c-white)', fontSize: '12px' }}
            />
            <button onClick={() => valeurSaisie !== '' && onValiderLigne(valeurSaisie)} style={{ padding: '6px 10px', borderRadius: '6px', border: 'none', backgroundColor: '#f97316', color: 'white', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer' }}>OK</button>
          </div>
        ) : (
          <button onClick={onEditer} style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid var(--c-333)', backgroundColor: 'transparent', color: 'var(--c-888)', fontSize: '11px', cursor: 'pointer' }}>
            {ligneEdge ? 'Modifier la ligne Edge' : 'Entrer la ligne Edge'}
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px' }}>
        <div style={{ textAlign: 'center', padding: '10px', backgroundColor: probabilite >= 50 ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)', border: `1px solid ${bordureProb}`, borderRadius: '8px' }}>
          <div style={{ fontSize: '20px', fontWeight: '900', color: couleurProb }}>{probabilite}%</div>
          <div style={{ fontSize: '9px', color: 'var(--c-888)', marginTop: '2px' }}>DE DÉPASSER {ligneActive} {label.toUpperCase()}</div>
        </div>
        <div style={{ textAlign: 'center', padding: '10px', backgroundColor: 'var(--c-111)', borderRadius: '8px' }}>
          <div style={{ fontSize: '14px', fontWeight: '900', color: 'var(--c-white)' }}>{projection.intervalleBas} – {projection.intervalleHaut}</div>
          <div style={{ fontSize: '9px', color: 'var(--c-888)', marginTop: '2px' }}>INTERVALLE DE CONFIANCE</div>
        </div>
      </div>

      <GraphiqueProjection matchs={projection.matchsGraph} cle={cle} projection={projection} />

      <div style={{ marginTop: '10px' }}>
        <div style={{ color: 'var(--c-666)', fontSize: '9px', fontWeight: 'bold', letterSpacing: '0.5px', marginBottom: '6px' }}>COMPOSANTES DU MODÈLE</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {projection.composantes.map(c => (
            <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', opacity: c.valeur != null ? 1 : 0.35 }}>
              <span style={{ color: 'var(--c-888)' }}>{c.label}</span>
              <span style={{ color: 'var(--c-white)' }}>{c.valeur != null ? `${c.valeur} (${c.poidsEffectif}%)` : 'Non disponible'}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Graphique de regression : derniers matchs (barres) + ligne de tendance (projection) + intervalle de confiance.
function GraphiqueProjection({ matchs, cle, projection }) {
  if (!matchs || matchs.length === 0) {
    return <div style={{ textAlign: 'center', padding: '16px 0', color: 'var(--c-555)', fontSize: '11px' }}>Pas assez de matchs récents pour un graphique.</div>;
  }
  const data = matchs.map(m => ({ label: m.gameDate ? m.gameDate.slice(5) : '', valeur: m[cle] || 0 }));
  return (
    <div style={{ width: '100%', height: 130 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--c-222)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: 'var(--c-555)', fontSize: 8 }} axisLine={{ stroke: 'var(--c-222)' }} tickLine={false} />
          <YAxis tick={{ fill: 'var(--c-555)', fontSize: 9 }} axisLine={false} tickLine={false} width={22} allowDecimals={false} />
          <RechartsTooltip contentStyle={{ backgroundColor: 'var(--c-111)', border: '1px solid var(--c-333)', borderRadius: '8px', fontSize: '11px' }} labelStyle={{ color: 'var(--c-888)' }} />
          <ReferenceLine y={projection.intervalleHaut} stroke="var(--c-444)" strokeDasharray="4 4" />
          <ReferenceLine y={projection.intervalleBas} stroke="var(--c-444)" strokeDasharray="4 4" />
          <ReferenceLine y={projection.valeur} stroke="#f97316" strokeWidth={2} label={{ value: 'Projection', position: 'insideTopRight', fill: '#f97316', fontSize: 9 }} />
          <Bar dataKey="valeur" fill="#3a3a3a" radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function formatTaille(pouces) {
  if (!pouces) return '-';
  const pieds = Math.floor(pouces / 12);
  const reste = pouces % 12;
  return `${pieds}'${reste}"`;
}

function formatDateNaissance(dateStr) {
  if (!dateStr) return '-';
  try {
    return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch { return dateStr; }
}

function calculerAge(dateStr) {
  if (!dateStr) return null;
  const naissance = new Date(dateStr + 'T12:00:00');
  const aujourdhui = new Date();
  let age = aujourdhui.getFullYear() - naissance.getFullYear();
  const m = aujourdhui.getMonth() - naissance.getMonth();
  if (m < 0 || (m === 0 && aujourdhui.getDate() < naissance.getDate())) age--;
  return age;
}

function formatSaison(season) {
  const s = String(season);
  return `${s.slice(0, 4)}-${s.slice(6, 8)}`;
}

function formatDraft(draftDetails) {
  if (!draftDetails) return 'Non repêché';
  return `${draftDetails.year} · Ronde ${draftDetails.round}, ${draftDetails.overallPick}e au total (${draftDetails.teamAbbrev})`;
}

// Libelle clair (jamais une lettre isolee comme "D"/"G", incomprehensible hors contexte --
// a ne pas confondre avec la position C/D/G/LW/RW) ; absent/inconnu -> null, l'appelant
// n'affiche alors rien du tout (pas de tiret orphelin).
function formatMain(shootsCatches) {
  if (shootsCatches === 'L') return 'Gaucher';
  if (shootsCatches === 'R') return 'Droitier';
  return null;
}

// Fiche joueur pour l'onglet Search : infos bio, stats saison, carriere par saison, derniers matchs.
// Pas de shot chart ni de graphique L5/L10/L20 (voir FicheJoueur pour l'onglet Analyses).
function FicheJoueurStats({ joueur, onBack, onAnalyser }) {
  const isMobile = useIsMobile();
  const [chargement, setChargement] = useState(true);
  const [infos, setInfos] = useState(null);
  const [statsAvancees, setStatsAvancees] = useState(null);
  const [carriere, setCarriere] = useState([]);
  const [dernierMatchs, setDernierMatchs] = useState([]);
  const [aucunMatchSaison, setAucunMatchSaison] = useState(false);
  const [vue, setVue] = useState('saison'); // 'saison' | 'carriere'
  const seasonId = useSaisonCourante();
  // Repli numero : certains joueurs (ex. recrues) n'ont pas de sweaterNumber sur /landing --
  // meme source que la formation du pool (roster/{equipe}/current), jamais invente.
  const numeroRoster = useRosterNumber(infos?.equipe, joueur.id);
  const numeroAffiche = infos?.numero || numeroRoster || joueur.numero || '';
  const mainLabel = formatMain(infos?.main);

  useEffect(() => { chargerStats(); }, [joueur.id, seasonId]);

  async function chargerJournalMatchs() {
    try {
      const res = await fetch(getUrl(`player/${joueur.id}/game-log/${seasonId}/2`));
      const data = await res.json();
      return (data.gameLog || []).map(m => ({
        gameId: m.gameId,
        gameDate: m.gameDate,
        opponentAbbrev: m.opponentAbbrev,
        homeRoadFlag: m.homeRoadFlag,
        goals: m.goals ?? 0,
        assists: m.assists ?? 0,
        points: m.points ?? 0,
        shots: m.shots ?? 0,
        toi: m.toi ?? '-',
        decision: m.decision ?? '',
        goalsAgainst: m.goalsAgainst ?? 0,
        savePctg: m.savePctg,
        shotsAgainst: m.shotsAgainst ?? 0,
      }));
    } catch { return []; }
  }

  async function chargerScoresMatchs(matchs) {
    const resultat = [...matchs];
    for (let i = 0; i < matchs.length; i += 5) {
      const batch = matchs.slice(i, i + 5);
      const enrichis = await Promise.all(batch.map(async (m) => {
        try {
          const r = await fetch(getUrl(`gamecenter/${m.gameId}/boxscore`));
          const d = await r.json();
          const domicile = m.homeRoadFlag === 'H';
          const scoreEquipe = domicile ? d.homeTeam?.score : d.awayTeam?.score;
          const scoreAdverse = domicile ? d.awayTeam?.score : d.homeTeam?.score;
          const resultatMatch = scoreEquipe > scoreAdverse ? 'V' : scoreEquipe < scoreAdverse ? 'D' : 'N';
          return { ...m, scoreEquipe, scoreAdverse, resultatMatch };
        } catch { return m; }
      }));
      enrichis.forEach((e, idx) => { resultat[i + idx] = e; });
    }
    return resultat;
  }

  async function chargerStats() {
    setChargement(true);
    try {
      const res = await fetch(getUrl(`player/${joueur.id}/landing`));
      const data = await res.json();
      const isGardien = (data.position || joueur.position) === 'G';
      const eqActuelle = data.currentTeamAbbrev || joueur.equipe;

      setInfos({
        equipe: eqActuelle,
        nomComplet: `${data.firstName?.default || ''} ${data.lastName?.default || ''}`.trim() || joueur.nom,
        position: data.position || joueur.position,
        numero: data.sweaterNumber || '',
        taille: data.heightInInches,
        poids: data.weightInPounds,
        naissance: data.birthDate,
        villeNaissance: data.birthCity?.default || '',
        paysNaissance: data.birthCountry || '',
        repechage: data.draftDetails,
        main: data.shootsCatches || '',
        nomEquipeComplet: data.fullTeamName?.default || '',
      });

      const statsSaison = extraireStatsSaisonJoueur(data, seasonId, 2);
      setAucunMatchSaison(statsSaison == null);

      if (isGardien) {
        setStatsAvancees({
          gardien: true,
          gp: statsSaison?.gamesPlayed ?? 0,
          wins: statsSaison?.wins ?? 0,
          losses: statsSaison?.losses ?? 0,
          gaa: statsSaison?.goalsAgainstAvg?.toFixed(2) ?? '-',
          svp: statsSaison?.savePctg ? (statsSaison.savePctg * 100).toFixed(1) + '%' : '-',
          shutouts: statsSaison?.shutouts ?? 0,
        });
      } else {
        const statsBase = {
          gardien: false,
          gp: statsSaison?.gamesPlayed ?? 0,
          goals: statsSaison?.goals ?? 0,
          assists: statsSaison?.assists ?? 0,
          points: statsSaison?.points ?? 0,
          plusMinus: statsSaison?.plusMinus ?? 0,
          ppp: statsSaison?.powerPlayPoints ?? 0,
          sog: statsSaison?.shots ?? 0,
          fowPct: statsSaison?.faceoffWinningPctg != null ? (statsSaison.faceoffWinningPctg * 100).toFixed(1) + '%' : '-',
          toi: statsSaison?.avgToi ?? '-',
          hits: 0,
          blocks: 0,
        };
        try {
          const estEnProduction = window.location.hostname !== 'localhost' && !window.location.hostname.includes('github.dev');
          const realtimePath = `https://api.nhle.com/stats/rest/en/skater/realtime?cayenneExp=playerId%3D${joueur.id}%20and%20seasonId%3D${seasonId}%20and%20gameTypeId%3D2`;
          const urlRealtime = estEnProduction ? `/api/nhl?path=${encodeURIComponent(realtimePath)}` : realtimePath;
          const resRealtime = await fetch(urlRealtime);
          const dataRealtime = await resRealtime.json();
          const rt = dataRealtime.data?.[0];
          statsBase.hits = rt?.hits ?? 0;
          statsBase.blocks = rt?.blockedShots ?? 0;
        } catch { }
        setStatsAvancees(statsBase);
      }

      const carriereNHL = (data.seasonTotals || [])
        .filter(s => s.leagueAbbrev === 'NHL' && s.gameTypeId === 2)
        .sort((a, b) => b.season - a.season);
      setCarriere(carriereNHL);

      const journal = await chargerJournalMatchs();
      const recents = journal.slice(0, 10);
      const avecScore = await chargerScoresMatchs(recents);
      setDernierMatchs(avecScore);
    } catch (err) { console.error(err); }
    setChargement(false);
  }

  const pad = isMobile ? '14px' : '20px';

  if (chargement && !infos) {
    return (
      <div>
        <button onClick={onBack} style={{ backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-333)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', marginBottom: '16px' }}>Back</button>
        <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '60px 0' }}>Chargement...</p>
      </div>
    );
  }

  const age = calculerAge(infos?.naissance);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '16px' }}>
        <button onClick={onBack} style={{ backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-333)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px' }}>Back</button>
        {onAnalyser && (
          <button onClick={() => onAnalyser(joueur)} style={{ backgroundColor: '#f97316', color: 'white', border: 'none', padding: '7px 16px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: '700' }}>Analyser</button>
        )}
      </div>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '16px', backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: '14px' }}>
        {infos?.position === 'G'
          ? <GoalieMask teamAbbrev={infos?.equipe} size={isMobile ? 70 : 86} alt={infos?.nomComplet} />
          : <PlayerHelmet teamAbbrev={infos?.equipe} size={isMobile ? 70 : 86} alt={infos?.nomComplet} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ margin: '0 0 3px', fontSize: isMobile ? '18px' : '22px', fontWeight: '900', color: 'var(--c-white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{infos?.nomComplet}</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--c-666)' }}>
            {infos?.position && <span>{infos.position}</span>}
            {infos?.position && <span>·</span>}
            <TeamAbbrevText teamAbbrev={infos?.equipe} style={{ fontSize: '12px' }} />
            {numeroAffiche && <span>·</span>}
            {numeroAffiche && <span>#{numeroAffiche}</span>}
            {mainLabel && <span>·</span>}
            {mainLabel && <span>{mainLabel}</span>}
          </div>
        </div>
      </div>

      {/* Infos biographiques */}
      <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '16px' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: '900', color: 'var(--c-white)' }}>Bio</h3>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', gap: '10px' }}>
          {[
            ['Taille', formatTaille(infos?.taille)],
            ['Poids', infos?.poids ? `${infos.poids} lb` : '-'],
            ['Âge', age != null ? `${age} ans` : '-'],
            ['Naissance', formatDateNaissance(infos?.naissance)],
            ['Lieu', [infos?.villeNaissance, infos?.paysNaissance].filter(Boolean).join(', ') || '-'],
            ['Nationalité', infos?.paysNaissance || '-'],
            ['Repêchage', formatDraft(infos?.repechage)],
          ].map(([label, valeur]) => (
            <div key={label} style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '10px 12px' }}>
              <div style={{ fontSize: '9px', color: 'var(--c-666)', fontWeight: 'bold', letterSpacing: '0.5px', marginBottom: '3px', textTransform: 'uppercase' }}>{label}</div>
              <div style={{ fontSize: '13px', color: 'var(--c-white)', fontWeight: '600' }}>{valeur}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Selecteur Saison / Carriere */}
      <div style={{ display: 'flex', gap: '6px', marginBottom: '16px' }}>
        {[['saison', 'Saison'], ['carriere', 'Carrière']].map(([id, label]) => (
          <button key={id} onClick={() => setVue(id)} style={{ padding: '8px 18px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: vue === id ? '#f97316' : 'var(--c-1a1a1a)', color: vue === id ? 'white' : 'var(--c-666)', fontSize: '13px', fontWeight: vue === id ? '700' : '500' }}>{label}</button>
        ))}
      </div>

      {/* Stats saison complete */}
      {vue === 'saison' && (
      <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '16px' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: '14px', fontWeight: '900', color: 'var(--c-white)' }}>{formatSaisonLabel(seasonId)}</h3>
        {aucunMatchSaison && (
          <p style={{ margin: '0 0 12px', fontSize: '12px', color: 'var(--c-666)' }}>Aucun match cette saison.</p>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(3, 1fr)' : 'repeat(5, 1fr)', gap: '8px', marginTop: aucunMatchSaison ? 0 : '12px' }}>
          {(statsAvancees?.gardien
            ? [['GP', statsAvancees?.gp], ['W', statsAvancees?.wins], ['L', statsAvancees?.losses], ['GAA', statsAvancees?.gaa], ['SV%', statsAvancees?.svp], ['SO', statsAvancees?.shutouts]]
            : [['G', statsAvancees?.goals], ['A', statsAvancees?.assists], ['PTS', statsAvancees?.points], ['+/-', statsAvancees?.plusMinus], ['PPP', statsAvancees?.ppp], ['SOG', statsAvancees?.sog], ['HITS', statsAvancees?.hits], ['BLK', statsAvancees?.blocks], ['FOW%', statsAvancees?.fowPct], ['TOI', statsAvancees?.toi]]
          ).map(([label, valeur]) => (
            <div key={label} style={{ backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '10px', textAlign: 'center' }}>
              <div style={{ fontSize: '9px', color: 'var(--c-666)', fontWeight: 'bold', letterSpacing: '0.5px', marginBottom: '4px' }}>{label}</div>
              <div style={{ fontSize: '18px', color: 'var(--c-white)', fontWeight: '900' }}>{valeur ?? '-'}</div>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* Stats de carriere, saison par saison */}
      {vue === 'carriere' && (
      <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad, marginBottom: '16px' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: '900', color: 'var(--c-white)' }}>Statistiques de carrière</h3>
        {carriere.length === 0 ? (
          <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '20px 0' }}>Aucune donnée disponible.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--c-222)' }}>
                  {(statsAvancees?.gardien ? ['Saison', 'Équipe', 'PJ', 'V', 'MOY', '%ARR', 'BL'] : ['Saison', 'Équipe', 'PJ', 'B', 'A', 'PTS', '+/-', 'PUN']).map(h => (
                    <th key={h} style={{ textAlign: h === 'Équipe' ? 'left' : 'center', padding: '8px 6px', color: 'var(--c-666)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {carriere.map((s, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--c-1a1a1a)' }}>
                    <td style={{ padding: '8px 6px', color: 'var(--c-white)', fontWeight: '600', whiteSpace: 'nowrap' }}>{formatSaison(s.season)}</td>
                    <td style={{ padding: '8px 6px', color: 'var(--c-aaa)', whiteSpace: 'nowrap' }}>{s.teamCommonName?.default || s.teamName?.default || '-'}</td>
                    <td style={{ padding: '8px 6px', color: 'var(--c-aaa)', textAlign: 'center' }}>{s.gamesPlayed ?? 0}</td>
                    {statsAvancees?.gardien ? (
                      <>
                        <td style={{ padding: '8px 6px', color: 'var(--c-aaa)', textAlign: 'center' }}>{s.wins ?? 0}</td>
                        <td style={{ padding: '8px 6px', color: 'var(--c-aaa)', textAlign: 'center' }}>{s.goalsAgainstAvg != null ? s.goalsAgainstAvg.toFixed(2) : '-'}</td>
                        <td style={{ padding: '8px 6px', color: 'var(--c-aaa)', textAlign: 'center' }}>{s.savePctg != null ? (s.savePctg * 100).toFixed(1) : '-'}</td>
                        <td style={{ padding: '8px 6px', color: '#f97316', fontWeight: '900', textAlign: 'center' }}>{s.shutouts ?? 0}</td>
                      </>
                    ) : (
                      <>
                        <td style={{ padding: '8px 6px', color: 'var(--c-aaa)', textAlign: 'center' }}>{s.goals ?? 0}</td>
                        <td style={{ padding: '8px 6px', color: 'var(--c-aaa)', textAlign: 'center' }}>{s.assists ?? 0}</td>
                        <td style={{ padding: '8px 6px', color: '#f97316', fontWeight: '900', textAlign: 'center' }}>{s.points ?? 0}</td>
                        <td style={{ padding: '8px 6px', color: 'var(--c-aaa)', textAlign: 'center' }}>{s.plusMinus ?? 0}</td>
                        <td style={{ padding: '8px 6px', color: 'var(--c-aaa)', textAlign: 'center' }}>{s.pim ?? 0}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Derniers matchs */}
      <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', padding: pad }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: '900', color: 'var(--c-white)' }}>Derniers matchs</h3>
        {dernierMatchs.length === 0 ? (
          <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '20px 0' }}>Aucun match disponible.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {dernierMatchs.map((m, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '10px', padding: '10px 12px' }}>
                <TeamAbbrevText teamAbbrev={m.opponentAbbrev} style={{ fontSize: '15px' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '12px', color: 'var(--c-white)', fontWeight: '600' }}>
                    VS <span title={m.homeRoadFlag === 'H' ? undefined : 'À domicile'}>{m.opponentAbbrev}</span>
                    {m.scoreEquipe != null && (
                      <span style={{ color: m.resultatMatch === 'V' ? 'var(--color-positive)' : m.resultatMatch === 'D' ? 'var(--color-negative)' : 'var(--c-888)', fontWeight: '900', marginLeft: '6px' }}>
                        {m.resultatMatch} {m.scoreEquipe}-{m.scoreAdverse}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '10px', color: 'var(--c-555)' }}>{m.gameDate ? new Date(m.gameDate + 'T12:00:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : ''}</div>
                </div>
                <div style={{ display: 'flex', gap: '10px', fontSize: '11px', color: 'var(--c-aaa)', textAlign: 'center' }}>
                  {statsAvancees?.gardien ? (
                    <>
                      <div><div style={{ color: 'var(--c-666)', fontSize: '9px' }}>SA</div><div style={{ color: 'var(--c-white)', fontWeight: 'bold' }}>{m.shotsAgainst}</div></div>
                      <div><div style={{ color: 'var(--c-666)', fontSize: '9px' }}>GA</div><div style={{ color: 'var(--c-white)', fontWeight: 'bold' }}>{m.goalsAgainst}</div></div>
                      <div><div style={{ color: 'var(--c-666)', fontSize: '9px' }}>SV%</div><div style={{ color: 'var(--c-white)', fontWeight: 'bold' }}>{m.savePctg != null ? (m.savePctg * 100).toFixed(1) : '-'}</div></div>
                    </>
                  ) : (
                    <>
                      <div><div style={{ color: 'var(--c-666)', fontSize: '9px' }}>G</div><div style={{ color: 'var(--c-white)', fontWeight: 'bold' }}>{m.goals}</div></div>
                      <div><div style={{ color: 'var(--c-666)', fontSize: '9px' }}>A</div><div style={{ color: 'var(--c-white)', fontWeight: 'bold' }}>{m.assists}</div></div>
                      <div><div style={{ color: 'var(--c-666)', fontSize: '9px' }}>PTS</div><div style={{ color: 'var(--c-white)', fontWeight: 'bold' }}>{m.points}</div></div>
                      <div><div style={{ color: 'var(--c-666)', fontSize: '9px' }}>SOG</div><div style={{ color: 'var(--c-white)', fontWeight: 'bold' }}>{m.shots}</div></div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function BracketPlayoffs({ bracket }) {
  const [indexConf, setIndexConf] = useState(0);
  const [visible, setVisible] = useState(true);
  const [rondeActive, setRondeActive] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => { setIndexConf(prev => (prev + 1) % 2); setVisible(true); }, 300);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  if (!bracket) return <div style={{ color: 'var(--c-666)', textAlign: 'center', padding: '20px' }}>Chargement...</div>;
  
  const rounds = bracket.rounds || [];
  const r1 = rounds.find(r => r.roundNumber === 1)?.series || [];
  const r2 = rounds.find(r => r.roundNumber === 2)?.series || [];
  const r3 = rounds.find(r => r.roundNumber === 3)?.series || [];
  const r4 = rounds.find(r => r.roundNumber === 4)?.series || [];

  const rondes = [
    { label: 'R1', est: r1.filter(s => ['A','B','C','D'].includes(s.seriesLetter)), ouest: r1.filter(s => ['E','F','G','H'].includes(s.seriesLetter)) },
    { label: 'R2', est: r2.filter(s => ['I','J'].includes(s.seriesLetter)), ouest: r2.filter(s => ['K','L'].includes(s.seriesLetter)) },
    { label: 'CF', est: r3.filter(s => s.seriesLetter === 'M'), ouest: r3.filter(s => s.seriesLetter === 'N') },
    { label: 'SCF', est: r4, ouest: [] },
  ].filter(r => r.est.length > 0 || r.ouest.length > 0);

  const ronde = rondes[rondeActive];
  const series = rondeActive === rondes.length - 1 && ronde?.label === 'SCF' 
    ? ronde.est 
    : indexConf === 0 ? ronde?.est : ronde?.ouest;

  const SerieItem = ({ serie }) => {
    if (!serie) return null;
    const top = serie.topSeed;
    const bot = serie.bottomSeed;
    const gagne = serie.winningTeamId;
    return (
      <div style={{ backgroundColor: 'var(--c-111)', borderRadius: '8px', padding: '8px 12px', border: '1px solid var(--c-333)', marginBottom: '5px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', opacity: gagne && gagne !== top?.id ? 0.4 : 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <TeamAbbrevText teamAbbrev={top?.abbrev} style={{ fontSize: '11px' }} />
            <span style={{ fontWeight: 'bold', fontSize: '13px', color: gagne === top?.id ? '#f97316' : 'var(--color-text)' }}>{top?.abbrev}</span>
          </div>
          <span style={{ fontWeight: '900', fontSize: '16px', color: gagne === top?.id ? '#f97316' : 'var(--color-text)' }}>{top?.wins}</span>
        </div>
        <div style={{ height: '1px', backgroundColor: 'var(--c-222)', marginBottom: '4px' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', opacity: gagne && gagne !== bot?.id ? 0.4 : 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <TeamAbbrevText teamAbbrev={bot?.abbrev} style={{ fontSize: '11px' }} />
            <span style={{ fontWeight: 'bold', fontSize: '13px', color: gagne === bot?.id ? '#f97316' : 'var(--color-text)' }}>{bot?.abbrev}</span>
          </div>
          <span style={{ fontWeight: '900', fontSize: '16px', color: gagne === bot?.id ? '#f97316' : 'var(--color-text)' }}>{bot?.wins}</span>
        </div>
        {gagne && <div style={{ textAlign: 'center', fontSize: '9px', color: '#f97316', marginTop: '4px' }}>✓ {gagne === top?.id ? top?.abbrev : bot?.abbrev} wins</div>}
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: '5px', marginBottom: '12px' }}>
        {rondes.map((r, i) => (
          <button key={i} onClick={() => { setRondeActive(i); setIndexConf(0); }} style={{ padding: '5px 10px', borderRadius: '6px', border: 'none', cursor: 'pointer', backgroundColor: rondeActive === i ? '#f97316' : 'var(--c-1a1a1a)', color: 'var(--c-white)', fontSize: '11px', fontWeight: rondeActive === i ? 'bold' : 'normal' }}>{r.label}</button>
        ))}
      </div>
      <div style={{ opacity: visible ? 1 : 0, transition: 'opacity 0.3s' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '900', color: '#f97316' }}>
            {ronde?.label === 'SCF' ? '🏆 Stanley Cup Final' : indexConf === 0 ? 'Eastern Conference' : 'Western Conference'}
          </h3>
          {ronde?.label !== 'SCF' && <span style={{ color: 'var(--c-666)', fontSize: '12px' }}>{indexConf + 1} / 2</span>}
        </div>
        {(series || []).map((s, i) => <SerieItem key={i} serie={s} />)}
      </div>
      {ronde?.label !== 'SCF' && <PointsIndicateur total={2} actif={indexConf} />}
    </div>
  );
}
// ===================== ONGLET STATS — REDESIGN STYLE WEALTHSIMPLE =====================

// positive/negative : chaines var(--color-...) (voir src/index.css) plutot qu'un hex resolu par
// mode -- se recalibrent tout seuls si les variables CSS changent, jamais un second endroit a
// synchroniser. Valides partout ou ce champ est utilise comme valeur CSS color/backgroundColor.
const WS_THEME = {
  dark: {
    bg: '#0a0a0a', panelBg: '#0a0a0a', card: '#111111', cardBorder: '#1a1a1a', cardHover: '#181818',
    text: '#ffffff', textMuted: '#8a8a8a', textFaint: '#555555', accent: '#f97316', accentSoft: 'rgba(249,115,22,0.12)',
    inputBg: '#111111', inputBorder: '#1e1e1e', divider: '#1a1a1a',
    positive: 'var(--color-positive)', negative: 'var(--color-negative)',
  },
  light: {
    bg: '#f5f5f5', panelBg: '#ffffff', card: '#ffffff', cardBorder: '#e8e8e8', cardHover: '#f0f0f0',
    text: '#1a1a1a', textMuted: '#666666', textFaint: '#9a9a9a', accent: '#f97316', accentSoft: 'rgba(249,115,22,0.10)',
    inputBg: '#f5f5f5', inputBorder: '#e2e2e2', divider: '#ececec',
    positive: 'var(--color-positive)', negative: 'var(--color-negative)',
  },
};

// Theme app-wide (dark/light/system), pilote via data-theme sur <html> (voir src/App.js).
// pref ('dark'|'light'|'system', persistee dans localStorage, 'dark' par defaut) est le choix
// brut de l'utilisateur ; mode ('dark'|'light' uniquement) est la valeur resolue -- 'system'
// suit prefers-color-scheme en direct (ecoute les changements). Retourne [mode, toggleTheme,
// pref, setPref] : les deux premiers elements gardent la forme historique (bascule binaire
// dark/light) pour ne pas casser les appelants existants (StatsHub/WSSidebar) qui ignorent les
// deux derniers ; le nouveau menu Apparence (src/App.js, ProfileMenuButton) utilise pref/setPref
// pour le choix explicite a 3 valeurs.
function useWSTheme() {
  // "Systeme" par defaut depuis le 22 decembre 2026 (demande explicite) -- un nouvel
  // utilisateur (rien en localStorage) suit prefers-color-scheme plutot que de forcer le sombre.
  const [pref, setPref] = useState(() => {
    try { return localStorage.getItem('betrics_stats_theme') || 'system'; } catch { return 'system'; }
  });
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => {
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch { return true; }
  });
  useEffect(() => { try { localStorage.setItem('betrics_stats_theme', pref); } catch {} }, [pref]);
  useEffect(() => {
    let mql;
    try { mql = window.matchMedia('(prefers-color-scheme: dark)'); } catch { return undefined; }
    const onChange = (e) => setSystemPrefersDark(e.matches);
    if (mql.addEventListener) mql.addEventListener('change', onChange); else mql.addListener(onChange);
    return () => { if (mql.removeEventListener) mql.removeEventListener('change', onChange); else mql.removeListener(onChange); };
  }, []);
  const mode = pref === 'system' ? (systemPrefersDark ? 'dark' : 'light') : pref;
  const toggleTheme = () => setPref(m => (m === 'dark' ? 'light' : 'dark'));
  return [mode, toggleTheme, pref, setPref];
}

function WSIconSearch({ color = 'currentColor', size = 16 }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.35-4.35" /></svg>);
}
function WSIconSun({ color = 'currentColor', size = 18 }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>);
}
function WSIconMoon({ color = 'currentColor', size = 18 }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>);
}
function WSIconBack({ color = 'currentColor', size = 16 }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>);
}
function WSIconSkater({ color = 'currentColor', size = 18 }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="5" r="2.5" /><path d="M12 8v6l-4 7M12 14l4 7M8 11h8" /></svg>);
}
function WSIconShield({ color = 'currentColor', size = 18 }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6Z" /></svg>);
}
function WSIconMask({ color = 'currentColor', size = 18 }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12c0-4.5 3.5-8 8-8s8 3.5 8 8-3 8-8 8-8-3.5-8-8Z" /><path d="M4 12h16M9 9v.01M15 9v.01M9 15c1 1 4 1 6 0" /></svg>);
}
function WSIconTrophy({ color = 'currentColor', size = 18 }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0Z" /><path d="M8 5H5a3 3 0 0 0 3 4M16 5h3a3 3 0 0 1-3 4" /><path d="M12 13v3M9 20h6M10 20v-2.5h4V20" /></svg>);
}

const STATS_SECTIONS = [
  { id: 'attaquants', label: 'Attaquants', Icon: WSIconSkater },
  { id: 'defenseurs', label: 'Défenseurs', Icon: WSIconShield },
  { id: 'gardiens', label: 'Gardiens', Icon: WSIconMask },
  { id: 'equipes', label: 'Équipes', Icon: WSIconTrophy },
];

function WSLoading({ theme }) {
  return (
    <div style={{ padding: '50px 0', textAlign: 'center' }}>
      <div style={{ width: '30px', height: '30px', border: `3px solid ${theme.cardBorder}`, borderTop: `3px solid ${theme.accent}`, borderRadius: '50%', margin: '0 auto', animation: 'wsspin 0.8s linear infinite' }} />
    </div>
  );
}

function WSEmpty({ theme, texte = 'Aucune donnée' }) {
  return <div style={{ padding: '40px 0', textAlign: 'center', color: theme.textFaint, fontSize: '13px' }}>{texte}</div>;
}

function WSBackButton({ theme, onClick }) {
  return (
    <button onClick={onClick} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: 'transparent', color: theme.textMuted, border: `1px solid ${theme.cardBorder}`, padding: '8px 14px', borderRadius: '10px', cursor: 'pointer', fontSize: '12.5px', fontWeight: '600', marginBottom: '16px' }}>
      <WSIconBack color={theme.textMuted} /> Retour
    </button>
  );
}

function WSCard({ theme, title, subtitle, children }) {
  return (
    <div style={{ backgroundColor: theme.card, border: `1px solid ${theme.cardBorder}`, borderRadius: '18px', padding: '8px', marginBottom: '20px' }}>
      {title && (
        <div style={{ padding: '14px 16px 6px' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: theme.text, letterSpacing: '-0.3px' }}>{title}</h3>
          {subtitle && <p style={{ margin: '3px 0 0', fontSize: '12px', color: theme.textMuted }}>{subtitle}</p>}
        </div>
      )}
      <div>{children}</div>
    </div>
  );
}

function WSPlayerRow({ theme, rang, joueur, valeur, label, sousLabel, onClick, goalie }) {
  return (
    <div
      onClick={onClick}
      style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '12px 16px', borderRadius: '14px', cursor: 'pointer', transition: 'background-color 0.15s' }}
      onMouseEnter={e => { e.currentTarget.style.backgroundColor = theme.cardHover; }}
      onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; }}
    >
      <span style={{ width: '20px', textAlign: 'center', fontSize: '13px', fontWeight: '700', color: rang <= 3 ? theme.accent : theme.textFaint }}>{rang}</span>
      {goalie || joueur.position === 'G'
        ? <GoalieMask teamAbbrev={joueur.equipe} size={42} alt={joueur.nom} />
        : <PlayerHelmet teamAbbrev={joueur.equipe} size={42} alt={joueur.nom} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '14px', fontWeight: '700', color: theme.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{joueur.nom}</div>
        <div style={{ fontSize: '11.5px', color: theme.textMuted }}>{joueur.equipe}{sousLabel ? ` · ${sousLabel}` : ''}</div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div style={{ fontSize: '20px', fontWeight: '900', color: theme.text, letterSpacing: '-0.5px' }}>{valeur}</div>
        {label && <div style={{ fontSize: '9.5px', color: theme.textFaint, fontWeight: '700', letterSpacing: '0.5px', textTransform: 'uppercase' }}>{label}</div>}
      </div>
    </div>
  );
}

function WSSearchBar({ theme, skaters, goalies, classement, onSelectPlayer, onSelectTeam }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function onClickOutside(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const q = query.trim().toLowerCase();
  let results = [];
  if (q.length >= 1) {
    const joueurs = [
      ...skaters.map(j => ({ type: 'player', id: j.playerId, nom: j.skaterFullName, equipe: (j.teamAbbrevs || '').split(',')[0].trim(), sousTitre: j.positionCode })),
      ...goalies.map(j => ({ type: 'player', id: j.playerId, nom: j.goalieFullName, equipe: (j.teamAbbrevs || '').split(',')[0].trim(), sousTitre: 'G' })),
    ].filter(j => j.nom.toLowerCase().includes(q));
    const equipes = classement.filter(e =>
      (e.teamAbbrev?.default || '').toLowerCase().includes(q) ||
      (e.teamName?.default || '').toLowerCase().includes(q) ||
      (e.teamCommonName?.default || '').toLowerCase().includes(q)
    ).map(e => ({ type: 'team', id: e.teamAbbrev?.default, nom: e.teamName?.default || e.teamAbbrev?.default, equipe: e.teamAbbrev?.default, sousTitre: e.divisionName, data: e }));
    results = [...joueurs.slice(0, 6), ...equipes.slice(0, 4)].slice(0, 8);
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: theme.inputBg, border: `1px solid ${theme.inputBorder}`, borderRadius: '12px', padding: '10px 14px' }}>
        <WSIconSearch color={theme.textFaint} />
        <input
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Rechercher un joueur ou une équipe"
          style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: theme.text, fontSize: '13px' }}
        />
      </div>
      {open && q.length >= 1 && (
        <div style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, backgroundColor: theme.card, border: `1px solid ${theme.cardBorder}`, borderRadius: '12px', boxShadow: '0 12px 40px rgba(0,0,0,0.35)', zIndex: 60, overflow: 'hidden', maxHeight: '360px', overflowY: 'auto' }}>
          {results.length === 0 ? (
            <div style={{ padding: '16px', color: theme.textFaint, fontSize: '12px', textAlign: 'center' }}>Aucun résultat</div>
          ) : results.map((r, i) => (
            <div
              key={r.type + r.id + i}
              onClick={() => { if (r.type === 'player') onSelectPlayer(r); else onSelectTeam(r.data); setQuery(''); setOpen(false); }}
              style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', cursor: 'pointer', borderBottom: i < results.length - 1 ? `1px solid ${theme.divider}` : 'none' }}
              onMouseEnter={e => { e.currentTarget.style.backgroundColor = theme.cardHover; }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '13px', fontWeight: '600', color: theme.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.nom}</div>
                <div style={{ fontSize: '11px', color: theme.textFaint }}>{r.type === 'player' ? `${r.sousTitre} · ${r.equipe}` : r.sousTitre}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function WSSidebar({ theme, mode, onToggleTheme, section, setSection, skaters, goalies, classement, onSelectPlayer, onSelectTeam }) {
  return (
    <div style={{ width: '280px', flexShrink: 0, borderRight: `1px solid ${theme.divider}`, padding: '24px 18px', backgroundColor: theme.panelBg, display: 'flex', flexDirection: 'column', gap: '22px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '18px', fontWeight: '900', color: theme.accent, letterSpacing: '-0.5px' }}>Stats</span>
        <button onClick={onToggleTheme} aria-label="Changer de thème" style={{ width: '34px', height: '34px', borderRadius: '10px', border: `1px solid ${theme.cardBorder}`, backgroundColor: theme.card, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {mode === 'dark' ? <WSIconSun color={theme.textMuted} /> : <WSIconMoon color={theme.textMuted} />}
        </button>
      </div>
      <WSSearchBar theme={theme} skaters={skaters} goalies={goalies} classement={classement} onSelectPlayer={onSelectPlayer} onSelectTeam={onSelectTeam} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {STATS_SECTIONS.map(s => {
          const actif = section === s.id;
          return (
            <button
              key={s.id}
              onClick={() => setSection(s.id)}
              style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '11px 14px', borderRadius: '10px', border: 'none', cursor: 'pointer', backgroundColor: actif ? theme.accentSoft : 'transparent', textAlign: 'left', transition: 'background-color 0.15s' }}
              onMouseEnter={e => { if (!actif) e.currentTarget.style.backgroundColor = theme.cardHover; }}
              onMouseLeave={e => { if (!actif) e.currentTarget.style.backgroundColor = 'transparent'; }}
            >
              <s.Icon color={actif ? theme.accent : theme.textMuted} size={18} />
              <span style={{ fontSize: '14px', fontWeight: actif ? '700' : '500', color: actif ? theme.accent : theme.text }}>{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WSMobileNav({ theme, mode, onToggleTheme, section, setSection, skaters, goalies, classement, onSelectPlayer, onSelectTeam }) {
  return (
    <div style={{ backgroundColor: theme.panelBg, borderBottom: `1px solid ${theme.divider}`, padding: '14px 16px 0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <WSSearchBar theme={theme} skaters={skaters} goalies={goalies} classement={classement} onSelectPlayer={onSelectPlayer} onSelectTeam={onSelectTeam} />
        </div>
        <button onClick={onToggleTheme} aria-label="Changer de thème" style={{ width: '38px', height: '38px', borderRadius: '10px', border: `1px solid ${theme.cardBorder}`, backgroundColor: theme.card, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {mode === 'dark' ? <WSIconSun color={theme.textMuted} /> : <WSIconMoon color={theme.textMuted} />}
        </button>
      </div>
      <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '12px', scrollbarWidth: 'none' }}>
        {STATS_SECTIONS.map(s => {
          const actif = section === s.id;
          return (
            <button key={s.id} onClick={() => setSection(s.id)} style={{ display: 'flex', alignItems: 'center', gap: '7px', padding: '9px 16px', borderRadius: '100px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: actif ? theme.accent : theme.card, flexShrink: 0 }}>
              <s.Icon color={actif ? 'white' : theme.textMuted} size={15} />
              <span style={{ fontSize: '12.5px', fontWeight: '700', color: actif ? 'white' : theme.text }}>{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SectionSkaters({ theme, titre, sousTitre, joueurs, onSelect, chargement }) {
  return (
    <WSCard theme={theme} title={titre} subtitle={sousTitre}>
      {chargement ? <WSLoading theme={theme} /> : joueurs.length === 0 ? <WSEmpty theme={theme} /> : (
        <div>
          {joueurs.map((j, i) => (
            <WSPlayerRow key={j.id} theme={theme} rang={i + 1} joueur={j} valeur={j.points} label="PTS" sousLabel={`${j.goals}B ${j.assists}P`} onClick={() => onSelect(j)} />
          ))}
        </div>
      )}
    </WSCard>
  );
}

function SectionGardiens({ theme, parGAA, parSVP, onSelect, chargement }) {
  const seasonId = useSaisonCourante();
  const [tri, setTri] = useState('gaa');
  const liste = tri === 'gaa' ? parGAA : parSVP;
  return (
    <WSCard theme={theme} title="Gardiens" subtitle={`Top 10 · saison régulière ${formatAnneeCourte(seasonId)}`}>
      <div style={{ display: 'flex', gap: '8px', padding: '0 16px 12px' }}>
        {[['gaa', 'GAA'], ['svp', 'SV%']].map(([id, label]) => (
          <button key={id} onClick={() => setTri(id)} style={{ padding: '6px 14px', borderRadius: '100px', border: 'none', cursor: 'pointer', backgroundColor: tri === id ? theme.accent : theme.cardHover, color: tri === id ? 'white' : theme.textMuted, fontSize: '11.5px', fontWeight: '700' }}>{label}</button>
        ))}
      </div>
      {chargement ? <WSLoading theme={theme} /> : liste.length === 0 ? <WSEmpty theme={theme} /> : (
        <div>
          {liste.map((g, i) => (
            <WSPlayerRow key={g.id} theme={theme} rang={i + 1} joueur={g} goalie valeur={tri === 'gaa' ? g.gaa : g.svp} label={tri === 'gaa' ? 'GAA' : 'SV%'} sousLabel={`${g.wins}V ${g.gp}PJ`} onClick={() => onSelect(g)} />
          ))}
        </div>
      )}
    </WSCard>
  );
}

function SectionEquipes({ theme, classement, onSelect, chargement }) {
  if (chargement) return <WSCard theme={theme} title="Équipes"><WSLoading theme={theme} /></WSCard>;
  const divisions = {};
  classement.forEach(e => {
    const d = e.divisionName || 'Autre';
    if (!divisions[d]) divisions[d] = [];
    divisions[d].push(e);
  });
  Object.values(divisions).forEach(arr => arr.sort((a, b) => (b.points || 0) - (a.points || 0)));
  return (
    <div>
      {Object.entries(divisions).map(([nom, equipes]) => (
        <WSCard key={nom} theme={theme} title={`Division ${nom}`}>
          <div>
            {equipes.map((e, i) => {
              const abbrev = e.teamAbbrev?.default;
              return (
                <div
                  key={abbrev || i}
                  onClick={() => onSelect(e)}
                  style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '12px 16px', borderRadius: '14px', cursor: 'pointer' }}
                  onMouseEnter={ev => { ev.currentTarget.style.backgroundColor = theme.cardHover; }}
                  onMouseLeave={ev => { ev.currentTarget.style.backgroundColor = 'transparent'; }}
                >
                  <span style={{ width: '20px', textAlign: 'center', fontSize: '13px', fontWeight: '700', color: i < 3 ? theme.accent : theme.textFaint }}>{i + 1}</span>
                  <TeamAbbrevText teamAbbrev={abbrev} style={{ fontSize: '19px' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: '700', color: theme.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.teamName?.default || abbrev}</div>
                    <div style={{ fontSize: '11.5px', color: theme.textMuted }}>{e.wins ?? 0}-{e.losses ?? 0}-{e.otLosses ?? 0}</div>
                  </div>
                  <div style={{ fontSize: '20px', fontWeight: '900', color: theme.text }}>{e.points ?? 0}</div>
                </div>
              );
            })}
          </div>
        </WSCard>
      ))}
    </div>
  );
}

function FicheJoueurWS({ theme, joueur, onBack }) {
  const isMobile = useIsMobile();
  const [chargement, setChargement] = useState(true);
  const [infos, setInfos] = useState(null);
  const [stats, setStats] = useState(null);
  const [carriere, setCarriere] = useState([]);
  const [derniers, setDerniers] = useState([]);
  const seasonId = useSaisonCourante();
  // Repli numero : certains joueurs (ex. recrues) n'ont pas de sweaterNumber sur /landing --
  // meme source que la formation du pool (roster/{equipe}/current), jamais invente.
  const numeroRoster = useRosterNumber(infos?.equipe, joueur.id);
  const numeroAffiche = infos?.numero || numeroRoster || joueur.numero || '';

  useEffect(() => { chargerStats(); }, [joueur.id, seasonId]);

  async function chargerStats() {
    setChargement(true);
    try {
      const res = await fetch(getUrl(`player/${joueur.id}/landing`));
      const data = await res.json();
      const isGardien = (data.position || joueur.position) === 'G';
      const eqActuelle = data.currentTeamAbbrev || joueur.equipe;

      setInfos({
        equipe: eqActuelle,
        nomComplet: `${data.firstName?.default || ''} ${data.lastName?.default || ''}`.trim() || joueur.nom,
        position: data.position || joueur.position,
        numero: data.sweaterNumber || '',
        naissance: data.birthDate,
      });

      const statsSaison = extraireStatsSaisonJoueur(data, seasonId, 2);

      if (isGardien) {
        setStats({
          gardien: true,
          gp: statsSaison?.gamesPlayed ?? 0,
          wins: statsSaison?.wins ?? 0,
          losses: statsSaison?.losses ?? 0,
          otl: statsSaison?.otLosses ?? 0,
          gaa: statsSaison?.goalsAgainstAvg != null ? statsSaison.goalsAgainstAvg.toFixed(2) : '-',
          svp: statsSaison?.savePctg != null ? (statsSaison.savePctg * 100).toFixed(1) + '%' : '-',
          shutouts: statsSaison?.shutouts ?? 0,
        });
      } else {
        const base = {
          gardien: false,
          gp: statsSaison?.gamesPlayed ?? 0,
          goals: statsSaison?.goals ?? 0,
          assists: statsSaison?.assists ?? 0,
          points: statsSaison?.points ?? 0,
          plusMinus: statsSaison?.plusMinus ?? 0,
          ppp: statsSaison?.powerPlayPoints ?? 0,
          sog: statsSaison?.shots ?? 0,
          shPct: statsSaison?.shootingPctg != null ? (statsSaison.shootingPctg * 100).toFixed(1) + '%' : '-',
          fowPct: statsSaison?.faceoffWinningPctg != null ? (statsSaison.faceoffWinningPctg * 100).toFixed(1) + '%' : '-',
          toi: statsSaison?.avgToi ?? '-',
          hits: 0,
          blocks: 0,
        };
        try {
          const cayenne = encodeURIComponent(`playerId=${joueur.id} and seasonId=${seasonId} and gameTypeId=2`);
          const rtRes = await fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/skater/realtime?cayenneExp=${cayenne}`));
          const rtData = await rtRes.json();
          const rt = rtData.data?.[0];
          base.hits = rt?.hits ?? 0;
          base.blocks = rt?.blockedShots ?? 0;
        } catch {}
        setStats(base);
      }

      setCarriere((data.seasonTotals || []).filter(s => s.leagueAbbrev === 'NHL' && s.gameTypeId === 2).sort((a, b) => b.season - a.season));

      try {
        const logRes = await fetch(getUrl(`player/${joueur.id}/game-log/${seasonId}/2`));
        const logData = await logRes.json();
        setDerniers((logData.gameLog || []).slice(0, 5).map(m => ({
          gameDate: m.gameDate, opponentAbbrev: m.opponentAbbrev, homeRoadFlag: m.homeRoadFlag,
          goals: m.goals ?? 0, assists: m.assists ?? 0, points: m.points ?? 0,
          goalsAgainst: m.goalsAgainst ?? 0, savePctg: m.savePctg, shotsAgainst: m.shotsAgainst ?? 0,
        })));
      } catch {}
    } catch (err) { console.error(err); }
    setChargement(false);
  }

  if (chargement && !infos) {
    return (
      <div>
        <WSBackButton theme={theme} onClick={onBack} />
        <WSLoading theme={theme} />
      </div>
    );
  }

  const age = calculerAge(infos?.naissance);
  const chartData = [...derniers].reverse().map(m => ({
    nom: m.gameDate ? new Date(m.gameDate + 'T12:00:00').toLocaleDateString('fr-CA', { month: 'short', day: 'numeric' }) : '',
    valeur: stats?.gardien ? (m.savePctg != null ? Math.round(m.savePctg * 100) : 0) : m.points,
  }));

  return (
    <div>
      <WSBackButton theme={theme} onClick={onBack} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '18px', backgroundColor: theme.card, border: `1px solid ${theme.cardBorder}`, borderRadius: '20px', padding: '20px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {infos?.position === 'G'
          ? <GoalieMask teamAbbrev={infos?.equipe} size={isMobile ? 76 : 96} alt={infos?.nomComplet} />
          : <PlayerHelmet teamAbbrev={infos?.equipe} size={isMobile ? 76 : 96} alt={infos?.nomComplet} />}
        <div style={{ flex: 1, minWidth: '180px' }}>
          <h2 style={{ margin: '0 0 4px', fontSize: isMobile ? '20px' : '26px', fontWeight: '900', color: theme.text, letterSpacing: '-0.5px' }}>{infos?.nomComplet}</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '13px', fontWeight: '600', color: theme.textMuted }}>
            {infos?.position && <span>{infos.position}</span>}
            {infos?.position && <span>·</span>}
            <TeamAbbrevText teamAbbrev={infos?.equipe} style={{ fontSize: '13px' }} />
            {numeroAffiche && <span>·</span>}
            {numeroAffiche && <span>#{numeroAffiche}</span>}
            {age != null && <span>·</span>}
            {age != null && <span>{age} ans</span>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          {(stats?.gardien ? [['W', stats?.wins], ['GAA', stats?.gaa], ['SV%', stats?.svp]] : [['PTS', stats?.points], ['B', stats?.goals], ['A', stats?.assists]]).map(([l, v]) => (
            <div key={l} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '26px', fontWeight: '900', color: theme.accent, letterSpacing: '-1px' }}>{v ?? '-'}</div>
              <div style={{ fontSize: '9.5px', color: theme.textFaint, fontWeight: '700', letterSpacing: '0.5px' }}>{l}</div>
            </div>
          ))}
        </div>
      </div>

      <WSCard theme={theme} title={formatSaisonLabel(seasonId)} subtitle="Statistiques de base et avancées">
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(3, 1fr)' : 'repeat(5, 1fr)', gap: '10px', padding: '4px 16px 16px' }}>
          {(stats?.gardien
            ? [['PJ', stats?.gp], ['V', stats?.wins], ['D', stats?.losses], ['DP', stats?.otl], ['BL', stats?.shutouts], ['GAA', stats?.gaa], ['SV%', stats?.svp]]
            : [['PJ', stats?.gp], ['B', stats?.goals], ['A', stats?.assists], ['PTS', stats?.points], ['+/-', stats?.plusMinus], ['PPP', stats?.ppp], ['TIRS', stats?.sog], ['TIR%', stats?.shPct], ['FOW%', stats?.fowPct], ['HITS', stats?.hits], ['BLK', stats?.blocks], ['TOI', stats?.toi]]
          ).map(([label, valeur]) => (
            <div key={label} style={{ backgroundColor: theme.cardHover, borderRadius: '12px', padding: '12px 8px', textAlign: 'center' }}>
              <div style={{ fontSize: '18px', fontWeight: '900', color: theme.text }}>{valeur ?? '-'}</div>
              <div style={{ fontSize: '9px', color: theme.textFaint, fontWeight: '700', letterSpacing: '0.5px', marginTop: '3px' }}>{label}</div>
            </div>
          ))}
        </div>
      </WSCard>

      {chartData.length > 0 && (
        <WSCard theme={theme} title="Tendance" subtitle={stats?.gardien ? 'SV% — 5 derniers matchs' : 'Points — 5 derniers matchs'}>
          <div style={{ padding: '4px 12px 16px', height: '140px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="nom" tick={{ fontSize: 10, fill: theme.textFaint }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <RechartsTooltip contentStyle={{ backgroundColor: theme.card, border: `1px solid ${theme.cardBorder}`, borderRadius: '8px', fontSize: '12px' }} labelStyle={{ color: theme.textMuted }} />
                <Bar dataKey="valeur" radius={[6, 6, 0, 0]} fill={theme.accent} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </WSCard>
      )}

      <WSCard theme={theme} title="Carrière NHL">
        {carriere.length === 0 ? <WSEmpty theme={theme} /> : (
          <div style={{ overflowX: 'auto', padding: '0 16px 16px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${theme.divider}` }}>
                  {(stats?.gardien ? ['Saison', 'Équipe', 'PJ', 'V', 'D', 'GAA'] : ['Saison', 'Équipe', 'PJ', 'B', 'A', 'PTS']).map(h => (
                    <th key={h} style={{ textAlign: h === 'Équipe' ? 'left' : 'center', padding: '10px 6px', color: theme.textFaint, fontSize: '10px', fontWeight: '700', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {carriere.map((s, i) => (
                  <tr key={i} style={{ borderBottom: `1px solid ${theme.divider}` }}>
                    <td style={{ padding: '9px 6px', color: theme.text, fontWeight: '600', whiteSpace: 'nowrap' }}>{formatSaison(s.season)}</td>
                    <td style={{ padding: '9px 6px', color: theme.textMuted, whiteSpace: 'nowrap' }}>{s.teamCommonName?.default || s.teamName?.default || '-'}</td>
                    <td style={{ padding: '9px 6px', color: theme.textMuted, textAlign: 'center' }}>{s.gamesPlayed ?? 0}</td>
                    {stats?.gardien ? (
                      <>
                        <td style={{ padding: '9px 6px', color: theme.textMuted, textAlign: 'center' }}>{s.wins ?? 0}</td>
                        <td style={{ padding: '9px 6px', color: theme.textMuted, textAlign: 'center' }}>{s.losses ?? 0}</td>
                        <td style={{ padding: '9px 6px', color: theme.accent, fontWeight: '900', textAlign: 'center' }}>{s.goalsAgainstAvg != null ? s.goalsAgainstAvg.toFixed(2) : '-'}</td>
                      </>
                    ) : (
                      <>
                        <td style={{ padding: '9px 6px', color: theme.textMuted, textAlign: 'center' }}>{s.goals ?? 0}</td>
                        <td style={{ padding: '9px 6px', color: theme.textMuted, textAlign: 'center' }}>{s.assists ?? 0}</td>
                        <td style={{ padding: '9px 6px', color: theme.accent, fontWeight: '900', textAlign: 'center' }}>{s.points ?? 0}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </WSCard>

      <WSCard theme={theme} title="Derniers matchs">
        {derniers.length === 0 ? <WSEmpty theme={theme} /> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '4px 16px 16px' }}>
            {derniers.map((m, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '12px', backgroundColor: theme.cardHover, borderRadius: '12px', padding: '10px 14px' }}>
                <TeamAbbrevText teamAbbrev={m.opponentAbbrev} style={{ fontSize: '14px' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '12.5px', color: theme.text, fontWeight: '600' }}>VS <span title={m.homeRoadFlag === 'H' ? undefined : 'À domicile'}>{m.opponentAbbrev}</span></div>
                  <div style={{ fontSize: '10.5px', color: theme.textFaint }}>{m.gameDate ? new Date(m.gameDate + 'T12:00:00').toLocaleDateString('fr-CA', { month: 'short', day: 'numeric' }) : ''}</div>
                </div>
                <div style={{ display: 'flex', gap: '12px', fontSize: '11.5px', color: theme.textMuted, textAlign: 'center' }}>
                  {stats?.gardien ? (
                    <>
                      <div><div style={{ fontSize: '9px', color: theme.textFaint }}>SA</div><div style={{ color: theme.text, fontWeight: '700' }}>{m.shotsAgainst}</div></div>
                      <div><div style={{ fontSize: '9px', color: theme.textFaint }}>SV%</div><div style={{ color: theme.text, fontWeight: '700' }}>{m.savePctg != null ? (m.savePctg * 100).toFixed(1) : '-'}</div></div>
                    </>
                  ) : (
                    <>
                      <div><div style={{ fontSize: '9px', color: theme.textFaint }}>B</div><div style={{ color: theme.text, fontWeight: '700' }}>{m.goals}</div></div>
                      <div><div style={{ fontSize: '9px', color: theme.textFaint }}>A</div><div style={{ color: theme.text, fontWeight: '700' }}>{m.assists}</div></div>
                      <div><div style={{ fontSize: '9px', color: theme.textFaint }}>PTS</div><div style={{ color: theme.text, fontWeight: '700' }}>{m.points}</div></div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </WSCard>
    </div>
  );
}

function FicheEquipeWS({ theme, equipe, skaters, onBack, onSelectPlayer }) {
  const isMobile = useIsMobile();
  const seasonId = useSaisonCourante();
  const [avance, setAvance] = useState(null);
  const [chargement, setChargement] = useState(true);
  const abbrev = equipe?.teamAbbrev?.default || '';
  const nom = equipe?.teamName?.default || equipe?.teamCommonName?.default || abbrev;

  useEffect(() => { chargerAvance(); }, [abbrev, seasonId]);

  async function chargerAvance() {
    setChargement(true);
    try {
      const cayenne = encodeURIComponent(`seasonId=${seasonId} and gameTypeId=2`);
      const res = await fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/team/summary?cayenneExp=${cayenne}`));
      const data = await res.json();
      const found = (data.data || []).find(t =>
        t.teamFullName?.toLowerCase().includes(nom.split(' ').pop().toLowerCase()) ||
        t.teamFullName?.toLowerCase().includes((equipe?.placeName?.default || '').toLowerCase())
      );
      setAvance(found || null);
    } catch (err) { console.error(err); }
    setChargement(false);
  }

  const leaders = skaters
    .filter(j => (j.teamAbbrevs || '').split(',').map(s => s.trim()).includes(abbrev))
    .sort((a, b) => (b.points || 0) - (a.points || 0))
    .slice(0, 5);

  return (
    <div>
      <WSBackButton theme={theme} onClick={onBack} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '18px', backgroundColor: theme.card, border: `1px solid ${theme.cardBorder}`, borderRadius: '20px', padding: '20px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '180px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <h2 style={{ margin: 0, fontSize: isMobile ? '20px' : '26px', fontWeight: '900', color: theme.text, letterSpacing: '-0.5px' }}>{nom}</h2>
            <TeamAbbrevText teamAbbrev={abbrev} style={{ fontSize: '14px' }} />
          </div>
          <span style={{ color: theme.textMuted, fontSize: '13px', fontWeight: '600' }}>Division {equipe?.divisionName} · {equipe?.conferenceName}</span>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          {[['PTS', equipe?.points], ['FA', `${equipe?.wins ?? 0}-${equipe?.losses ?? 0}-${equipe?.otLosses ?? 0}`]].map(([l, v]) => (
            <div key={l} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '24px', fontWeight: '900', color: theme.accent, letterSpacing: '-1px' }}>{v ?? '-'}</div>
              <div style={{ fontSize: '9.5px', color: theme.textFaint, fontWeight: '700', letterSpacing: '0.5px' }}>{l}</div>
            </div>
          ))}
        </div>
      </div>

      <WSCard theme={theme} title="Statistiques d'équipe" subtitle={`Saison régulière ${formatAnneeCourte(seasonId)} · avancées`}>
        {chargement ? <WSLoading theme={theme} /> : (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(3, 1fr)' : 'repeat(4, 1fr)', gap: '10px', padding: '4px 16px 16px' }}>
            {[
              ['GF/M', avance?.goalsForPerGame != null ? avance.goalsForPerGame.toFixed(2) : '-'],
              ['GA/M', avance?.goalsAgainstPerGame != null ? avance.goalsAgainstPerGame.toFixed(2) : '-'],
              ['AVANTAGE %', avance?.powerPlayPct != null ? (avance.powerPlayPct * 100).toFixed(1) + '%' : '-'],
              ['DÉSAVANTAGE %', avance?.penaltyKillPct != null ? (avance.penaltyKillPct * 100).toFixed(1) + '%' : '-'],
              ['TIRS/M', avance?.shotsForPerGame != null ? avance.shotsForPerGame.toFixed(1) : '-'],
              ['TIRS C./M', avance?.shotsAgainstPerGame != null ? avance.shotsAgainstPerGame.toFixed(1) : '-'],
              ['MISES EN JEU %', avance?.faceoffWinPct != null ? (avance.faceoffWinPct * 100).toFixed(1) + '%' : '-'],
              ['POINT %', avance?.pointPct != null ? (avance.pointPct * 100).toFixed(1) + '%' : '-'],
            ].map(([label, valeur]) => (
              <div key={label} style={{ backgroundColor: theme.cardHover, borderRadius: '12px', padding: '12px 8px', textAlign: 'center' }}>
                <div style={{ fontSize: '17px', fontWeight: '900', color: theme.text }}>{valeur}</div>
                <div style={{ fontSize: '8.5px', color: theme.textFaint, fontWeight: '700', letterSpacing: '0.4px', marginTop: '3px' }}>{label}</div>
              </div>
            ))}
          </div>
        )}
      </WSCard>

      <WSCard theme={theme} title="Meneurs de l'équipe" subtitle="Top 5 pointeurs">
        {leaders.length === 0 ? <WSEmpty theme={theme} /> : leaders.map((j, i) => (
          <WSPlayerRow
            key={j.playerId}
            theme={theme}
            rang={i + 1}
            joueur={{ nom: j.skaterFullName, equipe: abbrev, photo: playerPhotoUrl(seasonIdDepuisDate(), abbrev, j.playerId) }}
            valeur={j.points}
            label="PTS"
            sousLabel={`${j.goals}B ${j.assists}P`}
            onClick={() => onSelectPlayer({ id: j.playerId, nom: j.skaterFullName, position: j.positionCode, equipe: abbrev })}
          />
        ))}
      </WSCard>
    </div>
  );
}

function StatsHub({ onLigueChange }) {
  const isMobile = useIsMobile();
  const seasonId = useSaisonCourante();
  const [mode, toggleTheme] = useWSTheme();
  const theme = WS_THEME[mode];
  const [section, setSection] = useState('attaquants');
  const [chargement, setChargement] = useState(true);
  const [skaters, setSkaters] = useState([]);
  const [goalies, setGoalies] = useState([]);
  const [classement, setClassement] = useState([]);
  const [joueurSelectionne, setJoueurSelectionne] = useState(null);
  const [equipeSelectionnee, setEquipeSelectionnee] = useState(null);

  useEffect(() => { if (onLigueChange) onLigueChange('nhl'); }, []);
  useEffect(() => { chargerDonnees(); }, [seasonId]);

  async function chargerDonnees() {
    setChargement(true);
    try {
      const cayenne = encodeURIComponent(`seasonId=${seasonId} and gameTypeId=2`);
      const [p1, p2, p3, rGoalies, rStandings] = await Promise.all([
        fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/skater/summary?cayenneExp=${cayenne}&sort=points&dir=DESC&start=0&limit=100`)),
        fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/skater/summary?cayenneExp=${cayenne}&sort=points&dir=DESC&start=100&limit=100`)),
        fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/skater/summary?cayenneExp=${cayenne}&sort=points&dir=DESC&start=200&limit=100`)),
        fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/goalie/summary?cayenneExp=${cayenne}&sort=gamesPlayed&dir=DESC&start=0&limit=100`)),
        fetch(getUrl('standings/now')),
      ]);
      const [d1, d2, d3, dGoalies, dStandings] = await Promise.all([p1.json(), p2.json(), p3.json(), rGoalies.json(), rStandings.json()]);
      setSkaters([...(d1.data || []), ...(d2.data || []), ...(d3.data || [])]);
      setGoalies(dGoalies.data || []);
      setClassement(dStandings.standings || []);
    } catch (err) { console.error(err); }
    setChargement(false);
  }

  function photoJoueur(id, equipe, goalie) { return playerPhotoUrl(seasonIdDepuisDate(), equipe, id, { goalie }); }

  const fmtSkater = (j) => {
    const eq = (j.teamAbbrevs || '').split(',')[0].trim();
    return { id: j.playerId, nom: j.skaterFullName, equipe: eq, position: j.positionCode, goals: j.goals, assists: j.assists, points: j.points, photo: photoJoueur(j.playerId, eq) };
  };
  const attaquants = skaters.filter(j => j.positionCode !== 'D').slice(0, 10).map(fmtSkater);
  const defenseurs = skaters.filter(j => j.positionCode === 'D').slice(0, 10).map(fmtSkater);

  const fmtGardien = (g) => {
    const eq = (g.teamAbbrevs || '').split(',')[0].trim();
    return { id: g.playerId, nom: g.goalieFullName, equipe: eq, position: 'G', gp: g.gamesPlayed, wins: g.wins, goalsAgainstAverage: g.goalsAgainstAverage, savePct: g.savePct, gaa: g.goalsAgainstAverage != null ? g.goalsAgainstAverage.toFixed(2) : '-', svp: g.savePct != null ? (g.savePct * 100).toFixed(1) + '%' : '-', photo: photoJoueur(g.playerId, eq, true) };
  };
  const goaliesFiltres = goalies.filter(g => (g.gamesPlayed || 0) >= 3).map(fmtGardien);
  const gardiensGAA = [...goaliesFiltres].sort((a, b) => a.goalsAgainstAverage - b.goalsAgainstAverage).slice(0, 10);
  const gardiensSVP = [...goaliesFiltres].sort((a, b) => b.savePct - a.savePct).slice(0, 10);

  function selectionnerJoueurRecherche(r) {
    setJoueurSelectionne({ id: r.id, nom: r.nom, position: r.sousTitre, equipe: r.equipe });
  }

  let corps;
  if (joueurSelectionne) {
    corps = (
      <div style={{ maxWidth: '760px', margin: '0 auto', padding: isMobile ? '16px' : '32px' }}>
        <FicheJoueurWS theme={theme} joueur={joueurSelectionne} onBack={() => setJoueurSelectionne(null)} />
      </div>
    );
  } else if (equipeSelectionnee) {
    corps = (
      <div style={{ maxWidth: '760px', margin: '0 auto', padding: isMobile ? '16px' : '32px' }}>
        <FicheEquipeWS theme={theme} equipe={equipeSelectionnee} skaters={skaters} onBack={() => setEquipeSelectionnee(null)} onSelectPlayer={setJoueurSelectionne} />
      </div>
    );
  } else {
    corps = (
      <div style={{ display: 'flex', alignItems: 'flex-start' }}>
        {!isMobile && (
          <WSSidebar
            theme={theme} mode={mode} onToggleTheme={toggleTheme} section={section} setSection={setSection}
            skaters={skaters} goalies={goalies} classement={classement}
            onSelectPlayer={selectionnerJoueurRecherche} onSelectTeam={setEquipeSelectionnee}
          />
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          {isMobile && (
            <WSMobileNav
              theme={theme} mode={mode} onToggleTheme={toggleTheme} section={section} setSection={setSection}
              skaters={skaters} goalies={goalies} classement={classement}
              onSelectPlayer={selectionnerJoueurRecherche} onSelectTeam={setEquipeSelectionnee}
            />
          )}
          <div style={{ maxWidth: '760px', margin: '0 auto', padding: isMobile ? '16px' : '32px' }}>
            {section === 'attaquants' && <SectionSkaters theme={theme} titre="Attaquants" sousTitre={`Top 10 pointeurs · saison régulière ${formatAnneeCourte(seasonId)}`} joueurs={attaquants} onSelect={setJoueurSelectionne} chargement={chargement} />}
            {section === 'defenseurs' && <SectionSkaters theme={theme} titre="Défenseurs" sousTitre={`Top 10 pointeurs · saison régulière ${formatAnneeCourte(seasonId)}`} joueurs={defenseurs} onSelect={setJoueurSelectionne} chargement={chargement} />}
            {section === 'gardiens' && <SectionGardiens theme={theme} parGAA={gardiensGAA} parSVP={gardiensSVP} onSelect={setJoueurSelectionne} chargement={chargement} />}
            {section === 'equipes' && <SectionEquipes theme={theme} classement={classement} onSelect={setEquipeSelectionnee} chargement={chargement} />}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: theme.bg, minHeight: '100vh' }}>
      <style>{'@keyframes wsspin { to { transform: rotate(360deg); } }'}</style>
      {corps}
    </div>
  );
}

function Analyses({ onLigueChange }) {
  return <StatsHub onLigueChange={onLigueChange} />;
}

// Flux dedie a l'onglet Analyses : page d'accueil avec 2 cartes (Equipe / Joueur), pas de
// choix de ligue/categorie. "Analyser une Equipe" va direct aux matchups d'equipes,
// "Analyser un Joueur" va a une page recherche + Matchups joueurs.
// ===================== Analyse : espace de travail unifie (equipe + joueur), style TradingView =====================
// Fusionne les anciens ecrans separes "Analyser une Equipe" / "Analyser un Joueur" en UN seul
// espace : recherche universelle, onglets d'analyses ouvertes, liste de suivi (favoris,
// watchlist_items). Reutilise FicheJoueur/FicheEquipe tels quels pour le panneau central --
// aucune logique de stats n'est dupliquee ici.

const ANALYSE_STORAGE_KEY = 'betrics_analyse_tabs_v1';

function tabKey(tab) { return `${tab.kind}:${tab.id}`; }

// Ouvre un nouvel onglet ou active l'existant si deja ouvert (meme kind+id) -- jamais de
// doublon. Retourne le nouvel etat {tabs, activeKey}.
function openOrActivateTab(tabs, newTab) {
  const key = tabKey(newTab);
  const existing = tabs.find(t => tabKey(t) === key);
  if (existing) return { tabs, activeKey: key };
  return { tabs: [...tabs, newTab], activeKey: key };
}

// Ferme l'onglet keyToClose. Si c'etait l'onglet actif, active son voisin (suivant, sinon
// precedent) ; null si c'etait le dernier onglet ouvert.
function closeAnalyseTab(tabs, activeKey, keyToClose) {
  const idx = tabs.findIndex(t => tabKey(t) === keyToClose);
  if (idx === -1) return { tabs, activeKey };
  const nextTabs = tabs.filter(t => tabKey(t) !== keyToClose);
  let nextActiveKey = activeKey;
  if (activeKey === keyToClose) {
    const voisin = nextTabs[idx] || nextTabs[idx - 1] || null;
    nextActiveKey = voisin ? tabKey(voisin) : null;
  }
  return { tabs: nextTabs, activeKey: nextActiveKey };
}

// Deplace l'index actif d'une liste de resultats de recherche (navigation clavier
// Haut/Bas) ; boucle (dernier -> premier et inversement), -1 = aucune selection.
function moveActiveSearchIndex(currentIndex, total, direction) {
  if (total === 0) return -1;
  if (currentIndex < 0) return direction > 0 ? 0 : total - 1;
  return (currentIndex + direction + total) % total;
}

// Groupe "Joueurs / Equipes" a partir des resultats bruts (recherche texte libre NHL deja
// chargee en amont + classement local pour les equipes, comme WSSearchBar/RechercheOverlay).
function buildSearchGroups(query, freeTextPlayers, classement) {
  const q = (query || '').trim().toLowerCase();
  if (q.length < 2) return { players: [], teams: [] };
  const players = (freeTextPlayers || []).map(j => ({
    type: 'player', id: j.playerId, nom: j.name, equipe: j.teamAbbrev, position: j.positionCode, numero: j.sweaterNumber || '',
  }));
  const teams = (classement || []).filter(e => {
    const abbrev = (e.teamAbbrev?.default || '').toLowerCase();
    const nom = (e.teamName?.default || '').toLowerCase();
    const commun = (e.teamCommonName?.default || '').toLowerCase();
    return abbrev.includes(q) || nom.includes(q) || commun.includes(q);
  }).map(e => ({ type: 'team', id: e.teamAbbrev?.default, nom: e.teamName?.default || e.teamAbbrev?.default, data: e }));
  return { players: players.slice(0, 8), teams: teams.slice(0, 6) };
}

function readAnalyseState() {
  try {
    const raw = window.localStorage.getItem(ANALYSE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.tabs)) return null;
    return parsed;
  } catch { return null; }
}

function writeAnalyseState(state) {
  try { window.localStorage.setItem(ANALYSE_STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

// Reconstruit les infos minimales d'un joueur (nom/equipe/poste/numero) a partir de son id,
// pour un favori dont le cache local (nom/equipe deja vus lors d'une recherche) a ete perdu
// (nouvelle session, autre appareil). Vraie donnee NHL, jamais fabriquee.
async function resolverJoueurMeta(id) {
  try {
    const res = await fetch(getUrl(`player/${id}/landing`));
    const d = await res.json();
    return {
      id, nom: `${d.firstName?.default || ''} ${d.lastName?.default || ''}`.trim() || String(id),
      equipe: d.currentTeamAbbrev || '', position: d.position || '', numero: d.sweaterNumber || '',
    };
  } catch { return { id, nom: String(id), equipe: '', position: '', numero: '' }; }
}

// Forme recente (5 derniers matchs) : points par match pour un joueur, victoire/defaite pour
// une equipe. Reutilise getGameLogJoueur (nhlApi.js) et club-schedule-season (meme endpoint
// que FicheEquipe). null = echec de chargement (etat vide propre cote appelant, jamais de 0
// invente a la place d'une vraie absence de donnee).
async function chargerFormeJoueur(id, seasonId) {
  try {
    const log = await getGameLogJoueur(id, 2, seasonId);
    if (!log || log.length === 0) return [];
    return log.slice(0, 5).map(m => ({ positif: (m.points ?? ((m.goals || 0) + (m.assists || 0))) > 0 }));
  } catch { return null; }
}

async function chargerFormeEquipe(abbrev, seasonId) {
  try {
    const res = await fetch(getUrl(`club-schedule-season/${abbrev}/${seasonId}`));
    const data = await res.json();
    const joues = (data.games || []).filter(g => g.gameState === 'OFF' || g.gameState === 'FINAL').slice(-5);
    if (joues.length === 0) return [];
    return joues.map(g => {
      const dom = g.homeTeam?.abbrev === abbrev;
      const bp = dom ? (g.homeTeam?.score ?? 0) : (g.awayTeam?.score ?? 0);
      const bc = dom ? (g.awayTeam?.score ?? 0) : (g.homeTeam?.score ?? 0);
      return { positif: bp > bc };
    });
  } catch { return null; }
}

// ===================== Matchup (equipe vs equipe) : tendances, face-a-face =====================
// Fonctions pures reutilisees par MatchupPanel plus bas -- exportees pour les tests.

// Construit un onglet "match" persistable (localStorage, meme mecanisme que les onglets
// joueur/equipe) a partir d'un objet match brut de l'API calendrier NHL (schedule). Ne garde
// que les champs utilises par ApercuMatchup/CarteMatchJoueurs, pour rester leger.
function buildMatchTab(match) {
  const awayAbbrev = match.awayTeam?.abbrev;
  const homeAbbrev = match.homeTeam?.abbrev;
  return {
    kind: 'match',
    id: String(match.id),
    nom: `${awayAbbrev} VS ${homeAbbrev}`,
    match: {
      id: match.id,
      gameDate: match.gameDate,
      gameState: match.gameState,
      startTimeUTC: match.startTimeUTC,
      awayTeam: { abbrev: awayAbbrev, commonName: match.awayTeam?.commonName, score: match.awayTeam?.score },
      homeTeam: { abbrev: homeAbbrev, commonName: match.homeTeam?.commonName, score: match.homeTeam?.score },
    },
  };
}

// Agrege les tendances d'une equipe (fiche, buts pour/contre, differentiel) sur une periode,
// a partir de son calendrier de saison (club-schedule-season, deja trie chronologiquement par
// l'API, matchs termines uniquement). periode : 'L5' | 'L10' | 'SZN' (= tous les matchs recus).
function aggregerTendanceEquipe(games, abbrev, periode) {
  if (!games || games.length === 0) return null;
  const subset = periode === 'L5' ? games.slice(-5) : periode === 'L10' ? games.slice(-10) : games;
  if (subset.length === 0) return null;
  let bp = 0, bc = 0, victoires = 0;
  subset.forEach(g => {
    const dom = g.homeTeam?.abbrev === abbrev;
    const pour = dom ? (g.homeTeam?.score ?? 0) : (g.awayTeam?.score ?? 0);
    const contre = dom ? (g.awayTeam?.score ?? 0) : (g.homeTeam?.score ?? 0);
    bp += pour; bc += contre;
    if (pour > contre) victoires += 1;
  });
  const nb = subset.length;
  return { nb, victoires, defaites: nb - victoires, bpMoy: bp / nb, bcMoy: bc / nb, diff: bp - bc };
}

// Historique face-a-face CETTE saison (seule donnee realiste et bornee disponible sans appel
// reseau supplementaire, a partir du calendrier de saison deja charge pour les tendances) :
// filtre les matchs d'une equipe contre un adversaire donne.
function filtrerFaceAFace(games, adversaireAbbrev) {
  if (!games) return [];
  return games.filter(g => g.awayTeam?.abbrev === adversaireAbbrev || g.homeTeam?.abbrev === adversaireAbbrev);
}

// Sequence W/L REELLE (pas aleatoire) des n derniers matchs d'une equipe, du plus ancien au
// plus recent. Remplace genT() de CarteMatchEquipesDetaille, qui fabriquait une forme avec
// Math.random() : jamais reutilise dans l'espace Analyse, qui interdit les donnees inventees.
function formeSequence(games, abbrev, n = 5) {
  if (!games) return [];
  return games.slice(-n).map(g => {
    const dom = g.homeTeam?.abbrev === abbrev;
    const pour = dom ? (g.homeTeam?.score ?? 0) : (g.awayTeam?.score ?? 0);
    const contre = dom ? (g.awayTeam?.score ?? 0) : (g.homeTeam?.score ?? 0);
    return pour > contre ? 'W' : 'L';
  });
}

// ===================== Calendrier du jour (refonte accueil Analyse, 2 janvier 2027) ==========
// Fonctions pures reutilisees par CarteMatchJoueurs/AnalyseCalendarDefault/WatchlistPanel plus
// bas -- exportees pour les tests.

function matchEnDirect(match) {
  return match.gameState === 'LIVE' || match.gameState === 'CRIT';
}

function matchTermine(match) {
  return match.gameState === 'OFF' || match.gameState === 'FINAL';
}

// Libelle "periode · temps restant" d'un match en direct (ex. "2e · 8:41"), a partir de
// periodDescriptor/clock -- deja presents sur la reponse schedule/{date} (meme requete deja
// utilisee pour la liste de matchs/le pointage, voir AnalyseCalendarDefault) quand le match est
// en cours, sans fetch supplementaire. null des que l'une des deux donnees manque : jamais de
// numero de periode ou de temps invente a la place d'une vraie absence de donnee (le badge LIVE
// seul reste alors affiche cote appelant).
function libellePeriode(t, match) {
  const pd = match.periodDescriptor;
  if (!pd || typeof pd.number !== 'number') return null;
  const cleNumero = `analyse_period_${pd.number}`;
  const numeroLabel = pd.periodType === 'OT' ? t('analyse_period_ot')
    : pd.periodType === 'SO' ? t('analyse_period_so')
    : (t(cleNumero) !== cleNumero ? t(cleNumero) : String(pd.number));
  const temps = match.clock?.timeRemaining;
  return temps ? `${numeroLabel} · ${temps}` : numeroLabel;
}

// Un match "concerne" la liste de suivi si une des deux equipes y figure directement (favori
// equipe), ou si l'equipe courante d'un joueur favori y joue (favori joueur, via item.equipe
// deja resolu cote AnalysesFlux -- voir enrichirWatchlistItem/resolverJoueurMeta).
function matchConcerneWatchlist(match, watchlist) {
  if (!watchlist || watchlist.length === 0) return false;
  const abbrevAway = match.awayTeam?.abbrev;
  const abbrevHome = match.homeTeam?.abbrev;
  return watchlist.some(w => {
    if (w.kind === 'team') return w.ref_id === abbrevAway || w.ref_id === abbrevHome;
    if (w.kind === 'player') return !!w.equipe && (w.equipe === abbrevAway || w.equipe === abbrevHome);
    return false;
  });
}

function trierMatchsParHeure(matchs) {
  return [...(matchs || [])].sort((a, b) => new Date(a.startTimeUTC) - new Date(b.startTimeUTC));
}

// Filtre "Tous | En direct" (refonte accueil Analyse -- "A venir"/"Mes favoris" retires le 2
// janvier 2027 : les favoris vivent deja dans la liste de suivi, "A venir" faisait doublon avec
// le tri par heure) : un seul actif a la fois, applique sur les matchs du jour deja trie par heure.
function filtrerMatchsParStatut(matchs, filtre) {
  if (filtre === 'live') return matchs.filter(matchEnDirect);
  return matchs;
}

const TENDANCE_PERIODES = ['L5', 'L10', 'SZN'];

// Stats "avancees" (AN%/DN%/tirs) : calculees match par match via l'API NHL
// (gamecenter/{gameId}/right-rail, categories teamGameStats "sog" et "powerPlay" -- cette
// derniere au format "buts/occasions"), car club-schedule-season ne fournit que les scores.
// Pour le DN% d'une equipe, on utilise le powerPlay de son ADVERSAIRE dans chaque match (ses
// propres occasions d'etre en desavantage). cache : { [gameId]: { sogAway, sogHome,
// ppAway: [buts, occasions]|null, ppHome: [buts, occasions]|null } }, rempli par lots de 5.
function aggregerAvanceesEquipe(games, abbrev, periode, cache) {
  if (!games || games.length === 0) return null;
  const subset = periode === 'L5' ? games.slice(-5) : periode === 'L10' ? games.slice(-10) : games;
  let sogPour = 0, nSogPour = 0, sogContre = 0, nSogContre = 0;
  let ppButs = 0, ppOcc = 0, dnButsAccordes = 0, dnOcc = 0;
  subset.forEach(g => {
    const entry = cache[g.id];
    if (!entry) return;
    const dom = g.homeTeam?.abbrev === abbrev;
    const pour = dom ? entry.sogHome : entry.sogAway;
    const contre = dom ? entry.sogAway : entry.sogHome;
    if (typeof pour === 'number') { sogPour += pour; nSogPour++; }
    if (typeof contre === 'number') { sogContre += contre; nSogContre++; }
    const ppPropre = dom ? entry.ppHome : entry.ppAway;
    const ppAdverse = dom ? entry.ppAway : entry.ppHome;
    if (ppPropre) { ppButs += ppPropre[0]; ppOcc += ppPropre[1]; }
    if (ppAdverse) { dnButsAccordes += ppAdverse[0]; dnOcc += ppAdverse[1]; }
  });
  return {
    sogMoy: nSogPour > 0 ? sogPour / nSogPour : null,
    sogContreMoy: nSogContre > 0 ? sogContre / nSogContre : null,
    ppPct: ppOcc > 0 ? (ppButs / ppOcc) * 100 : null,
    dnPct: dnOcc > 0 ? (1 - dnButsAccordes / dnOcc) * 100 : null,
  };
}

// Une ligne de comparaison TRENDS : valeur de l'equipe de gauche, libelle centre, valeur de
// l'equipe de droite, puis deux barres proportionnelles (largeur gauche = a / (a + b)).
// "meilleur" = 'max' ou 'min' decide quelle valeur est mise en evidence (blanc gras) ; l'autre
// reste grise. Valeur manquante -> "–" (ou "…" pendant le chargement), barres grisees 50/50.
function LigneComparaison({ label, valA, valB, decimales, suffixe, meilleur, colorA, colorB, chargement }) {
  const aOk = typeof valA === 'number' && !Number.isNaN(valA);
  const bOk = typeof valB === 'number' && !Number.isNaN(valB);
  const aGagne = aOk && bOk && (meilleur === 'max' ? valA >= valB : valA <= valB);
  const bGagne = aOk && bOk && (meilleur === 'max' ? valB >= valA : valB <= valA);
  const total = aOk && bOk ? valA + valB : 0;
  const pctA = aOk && bOk && total > 0 ? (valA / total) * 100 : 50;
  const texte = (v) => v.toFixed(decimales) + (suffixe || '');
  const texteVide = chargement ? '…' : '–';
  return (
    <div style={{ marginBottom: '14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
        <span style={{ fontSize: '14px', fontWeight: aGagne ? '800' : '600', color: aGagne ? 'var(--c-white)' : 'var(--c-888)' }}>{aOk ? texte(valA) : texteVide}</span>
        <span style={{ fontSize: '10px', color: 'var(--c-666)', fontWeight: 'bold', letterSpacing: '0.5px', textTransform: 'uppercase', textAlign: 'center', whiteSpace: 'nowrap' }}>{label}</span>
        <span style={{ fontSize: '14px', fontWeight: bGagne ? '800' : '600', color: bGagne ? 'var(--c-white)' : 'var(--c-888)' }}>{bOk ? texte(valB) : texteVide}</span>
      </div>
      <div style={{ display: 'flex', gap: '2px', height: '5px', borderRadius: '3px', overflow: 'hidden', marginTop: '5px' }}>
        <div style={{ flexGrow: pctA, flexBasis: 0, backgroundColor: colorA, opacity: aOk && bOk ? 1 : 0.25 }} />
        <div style={{ flexGrow: 100 - pctA, flexBasis: 0, backgroundColor: colorB, opacity: aOk && bOk ? 1 : 0.25 }} />
      </div>
    </div>
  );
}

// Selecteur a deux choix "Equipes" / "Props joueurs" (22 decembre 2026) -- role=tablist/tab
// standard (fleches gauche/droite + Entree/Espace nativement geres par le bouton), style
// coherent avec les boutons segmentes du parcours guide (voir .go2-choice-grid/.go2-btn-primary
// dans src/index.css). Une seule vue visible a la fois, voir MatchupPanel plus bas.
export function SelecteurVueMatch({ t, vue, onChange }) {
  const options = [
    { cle: 'equipes', label: t('analyse_view_teams') },
    { cle: 'props', label: t('analyse_view_props') },
  ];
  function onKeyDown(e, index) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const suivant = (index + (e.key === 'ArrowRight' ? 1 : -1) + options.length) % options.length;
    onChange(options[suivant].cle);
  }
  return (
    <div role="tablist" aria-label={`${t('analyse_view_teams')} / ${t('analyse_view_props')}`} className="analyse-vue-selecteur">
      {options.map((o, i) => (
        <button
          key={o.cle}
          type="button"
          role="tab"
          aria-selected={vue === o.cle}
          tabIndex={vue === o.cle ? 0 : -1}
          onClick={() => onChange(o.cle)}
          onKeyDown={e => onKeyDown(e, i)}
          className={`analyse-vue-option${vue === o.cle ? ' analyse-vue-option-active' : ''}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// Panneau "matchup" (onglet de type 'match') : face-a-face, tendances par periode, historique
// face-a-face saison, domicile/exterieur, blesses (Daily Faceoff, voir lineups.py) dans la vue
// "Equipes" ; gardiens/lignes maison (ApercuMatchup, reutilise tel quel) dans la vue "Props
// joueurs" -- une seule vue visible a la fois (selecteur SelecteurVueMatch, refonte du 22
// decembre 2026). `vue`/`onChangeVue` sont portes par le parent (AnalysesFlux, memorises par
// onglet pour la session -- voir vueParOnglet) plutot qu'un etat local, pour survivre a un
// changement d'onglet (ce composant est demonte/remonte a chaque bascule d'onglet actif).
function MatchupPanel({ t, matchTab, classement, lineupDF, seasonId, onSelectTeam, onSelectJoueur, onBack, watchlist, onToggleFavorite, vue = 'equipes', onChangeVue }) {
  const isMobile = useIsMobile();
  const match = matchTab.match;
  const awayAbbrev = match.awayTeam?.abbrev;
  const homeAbbrev = match.homeTeam?.abbrev;
  const awayRow = classement.find(e => e.teamAbbrev?.default === awayAbbrev);
  const homeRow = classement.find(e => e.teamAbbrev?.default === homeAbbrev);
  const awayNom = awayRow?.teamName?.default || match.awayTeam?.commonName?.default || awayAbbrev;
  const homeNom = homeRow?.teamName?.default || match.homeTeam?.commonName?.default || homeAbbrev;

  const [gamesAway, setGamesAway] = useState(null); // null = pas encore charge, [] = charge mais vide
  const [gamesHome, setGamesHome] = useState(null);
  const [periode, setPeriode] = useState('L10');
  const [statsMatchCache, setStatsMatchCache] = useState({}); // { [gameId]: {...} }, voir aggregerAvanceesEquipe
  const [chargementAvancees, setChargementAvancees] = useState(false);
  const statsMatchCacheRef = useRef(statsMatchCache);
  statsMatchCacheRef.current = statsMatchCache;

  useEffect(() => {
    if (!seasonId) return;
    let annule = false;
    (async () => {
      try {
        const [rAway, rHome] = await Promise.all([
          fetch(getUrl(`club-schedule-season/${awayAbbrev}/${seasonId}`)),
          fetch(getUrl(`club-schedule-season/${homeAbbrev}/${seasonId}`)),
        ]);
        const [dAway, dHome] = await Promise.all([rAway.json(), rHome.json()]);
        if (annule) return;
        setGamesAway((dAway.games || []).filter(g => g.gameState === 'OFF' || g.gameState === 'FINAL'));
        setGamesHome((dHome.games || []).filter(g => g.gameState === 'OFF' || g.gameState === 'FINAL'));
      } catch { if (!annule) { setGamesAway([]); setGamesHome([]); } }
    })();
    return () => { annule = true; };
  }, [awayAbbrev, homeAbbrev, seasonId]);

  // AN%/DN%/tirs (voir aggregerAvanceesEquipe) : un appel reseau par match de la periode
  // affichee, charge par lots de 5 pour ne pas saturer le proxy NHL. Le cache est conserve
  // d'une periode a l'autre (un match deja charge en L10 n'est pas re-fetch en SZN).
  useEffect(() => {
    if (!gamesAway || !gamesHome) return;
    const subset = (games) => periode === 'L5' ? games.slice(-5) : periode === 'L10' ? games.slice(-10) : games;
    const idsNecessaires = Array.from(new Set([...subset(gamesAway), ...subset(gamesHome)].map(g => g.id)))
      .filter(id => !(id in statsMatchCacheRef.current));
    if (idsNecessaires.length === 0) return;
    let annule = false;
    (async () => {
      setChargementAvancees(true);
      for (let i = 0; i < idsNecessaires.length; i += 5) {
        if (annule) return;
        const batch = idsNecessaires.slice(i, i + 5);
        const resultats = await Promise.all(batch.map(async (gameId) => {
          try {
            const res = await fetch(getUrl(`gamecenter/${gameId}/right-rail`));
            const data = await res.json();
            const stats = data.teamGameStats || [];
            const sog = stats.find(s => s.category === 'sog');
            const pp = stats.find(s => s.category === 'powerPlay');
            const parsePP = (v) => {
              if (typeof v !== 'string' || !v.includes('/')) return null;
              const [buts, occasions] = v.split('/').map(Number);
              return Number.isNaN(buts) || Number.isNaN(occasions) ? null : [buts, occasions];
            };
            return [gameId, {
              sogAway: typeof sog?.awayValue === 'number' ? sog.awayValue : null,
              sogHome: typeof sog?.homeValue === 'number' ? sog.homeValue : null,
              ppAway: parsePP(pp?.awayValue),
              ppHome: parsePP(pp?.homeValue),
            }];
          } catch { return [gameId, null]; }
        }));
        if (annule) return;
        setStatsMatchCache(prev => {
          const suivant = { ...prev };
          resultats.forEach(([id, val]) => { suivant[id] = val; });
          return suivant;
        });
      }
      if (!annule) setChargementAvancees(false);
    })();
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gamesAway, gamesHome, periode]);

  const tendanceAway = gamesAway ? aggregerTendanceEquipe(gamesAway, awayAbbrev, periode) : null;
  const tendanceHome = gamesHome ? aggregerTendanceEquipe(gamesHome, homeAbbrev, periode) : null;
  const avanceesAway = gamesAway ? aggregerAvanceesEquipe(gamesAway, awayAbbrev, periode, statsMatchCache) : null;
  const avanceesHome = gamesHome ? aggregerAvanceesEquipe(gamesHome, homeAbbrev, periode, statsMatchCache) : null;
  const formeAway = gamesAway ? formeSequence(gamesAway, awayAbbrev, 5) : [];
  const formeHome = gamesHome ? formeSequence(gamesHome, homeAbbrev, 5) : [];
  const h2h = gamesAway ? filtrerFaceAFace(gamesAway, homeAbbrev) : null;
  const h2hVictoiresAway = (h2h || []).filter(g => {
    const dom = g.homeTeam?.abbrev === awayAbbrev;
    const pour = dom ? g.homeTeam?.score : g.awayTeam?.score;
    const contre = dom ? g.awayTeam?.score : g.homeTeam?.score;
    return (pour ?? 0) > (contre ?? 0);
  }).length;

  const isFavAway = (watchlist || []).some(w => w.kind === 'team' && w.ref_id === awayAbbrev);
  const isFavHome = (watchlist || []).some(w => w.kind === 'team' && w.ref_id === homeAbbrev);

  const cardStyleLocal = { backgroundColor: 'var(--color-card)', borderRadius: '18px', border: '1px solid var(--color-border)', padding: '20px', marginBottom: '18px' };
  const sectionTitleLocal = { color: 'var(--color-text-secondary)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '12px', textTransform: 'uppercase' };

  function equipeHeader(abbrev, nom, isFav, isHome) {
    return (
      <div style={{ flex: 1, textAlign: 'center', minWidth: 0 }}>
        <div onClick={() => onSelectTeam(abbrev)} style={{ cursor: 'pointer', display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
          <TeamAbbrevText teamAbbrev={abbrev} style={{ fontSize: '24px' }} title={isHome ? 'À domicile' : undefined} />
          <span style={{ fontSize: '13px', fontWeight: '800', color: 'var(--c-white)' }}>{nom}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
          {onToggleFavorite && (
            <button onClick={() => onToggleFavorite('team', abbrev)} aria-label={isFav ? t('analyse_favorite_remove') : t('analyse_favorite_add')} title={isFav ? t('analyse_favorite_remove') : t('analyse_favorite_add')} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
              <IconStarSmall filled={isFav} size={16} />
            </button>
          )}
        </div>
      </div>
    );
  }

  // En-tete compact d'une equipe en haut de la carte TRENDS : nom, fiche, differentiel,
  // pastille de forme W/L. aDroite inverse l'alignement (equipe locale, a droite comme partout
  // ailleurs dans la vue).
  function enTeteTendanceCompact(abbrev, nom, tendance, forme, aDroite) {
    if (!tendance) {
      return <div style={{ color: 'var(--c-555)', fontSize: '12px', textAlign: aDroite ? 'right' : 'left' }}>{t('analyse_loading')}</div>;
    }
    return (
      <div style={{ display: 'flex', flexDirection: aDroite ? 'row-reverse' : 'row', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <TeamAbbrevText teamAbbrev={abbrev} style={{ fontSize: '16px' }} />
        <div style={{ textAlign: aDroite ? 'right' : 'left' }}>
          <div style={{ fontSize: '12px', fontWeight: '800', color: 'var(--c-white)' }}>{nom}</div>
          <div style={{ fontSize: '10px', color: 'var(--c-666)' }}>
            {t('analyse_tendance_record')} {tendance.victoires}-{tendance.defaites} · {tendance.diff > 0 ? `+${tendance.diff}` : `${tendance.diff}`}
          </div>
        </div>
        {forme.length > 0 && (
          <div style={{ display: 'flex', gap: '2px', flexDirection: aDroite ? 'row-reverse' : 'row' }}>
            {forme.map((r, i) => <span key={i} style={{ width: '14px', height: '14px', borderRadius: '50%', backgroundColor: r === 'W' ? 'var(--color-positive)' : 'var(--color-negative)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '7px', fontWeight: '800', color: 'white' }}>{r}</span>)}
          </div>
        )}
      </div>
    );
  }

  const totalPredit = tendanceAway && tendanceHome ? (tendanceAway.bpMoy + tendanceAway.bcMoy + tendanceHome.bpMoy + tendanceHome.bcMoy) / 2 : null;
  const overUnder = totalPredit != null ? (totalPredit > 5.5 ? 'OVER' : 'UNDER') : null;
  const couleurAway = couleurEquipe(awayAbbrev, '#f97316');
  const couleurHome = couleurEquipe(homeAbbrev, '#9ca3af');
  const lignesComparaison = [
    { cle: 'gf', label: t('analyse_tendance_gf'), valA: tendanceAway?.bpMoy, valB: tendanceHome?.bpMoy, decimales: 2, meilleur: 'max', chargement: false },
    { cle: 'ga', label: t('analyse_tendance_ga'), valA: tendanceAway?.bcMoy, valB: tendanceHome?.bcMoy, decimales: 2, meilleur: 'min', chargement: false },
    { cle: 'pp', label: t('analyse_cmp_pp'), valA: avanceesAway?.ppPct, valB: avanceesHome?.ppPct, decimales: 1, suffixe: '%', meilleur: 'max', chargement: chargementAvancees },
    { cle: 'pk', label: t('analyse_cmp_pk'), valA: avanceesAway?.dnPct, valB: avanceesHome?.dnPct, decimales: 1, suffixe: '%', meilleur: 'max', chargement: chargementAvancees },
    { cle: 'sog', label: t('analyse_cmp_sog'), valA: avanceesAway?.sogMoy, valB: avanceesHome?.sogMoy, decimales: 2, meilleur: 'max', chargement: chargementAvancees },
    { cle: 'sogA', label: t('analyse_cmp_sog_against'), valA: avanceesAway?.sogContreMoy, valB: avanceesHome?.sogContreMoy, decimales: 2, meilleur: 'min', chargement: chargementAvancees },
  ];

  const slugAway = NHL_ABBREV_TO_SLUG[awayAbbrev];
  const slugHome = NHL_ABBREV_TO_SLUG[homeAbbrev];
  const blessesAway = lineupDF?.[slugAway]?.injuries;
  const blessesHome = lineupDF?.[slugHome]?.injuries;

  return (
    <div>
      <button onClick={onBack} style={{ background: 'none', border: 'none', color: '#f97316', fontSize: '13px', fontWeight: 'bold', cursor: 'pointer', padding: 0, marginBottom: '16px' }}>← {t('analyse_tab_close')}</button>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
        {equipeHeader(awayAbbrev, awayNom, isFavAway)}
        <span style={{ color: 'var(--c-444)', fontWeight: 'bold', fontSize: '15px' }}>VS</span>
        {equipeHeader(homeAbbrev, homeNom, isFavHome, true)}
      </div>

      <SelecteurVueMatch t={t} vue={vue} onChange={onChangeVue || (() => {})} />

      {vue === 'equipes' ? (
      <>
      <div style={cardStyleLocal}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ ...sectionTitleLocal, marginBottom: 0 }}>{t('analyse_tendance_title')}</div>
          <div style={{ display: 'flex', gap: '4px' }}>
            {TENDANCE_PERIODES.map(p => (
              <button key={p} onClick={() => setPeriode(p)} style={{ padding: '6px 12px', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: periode === p ? '#f97316' : 'var(--c-1a1a1a)', color: periode === p ? 'white' : 'var(--c-666)', fontSize: '11px', fontWeight: '700' }}>{t(`analyse_periode_${p.toLowerCase()}`)}</button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
          {enTeteTendanceCompact(awayAbbrev, awayNom, tendanceAway, formeAway, false)}
          {enTeteTendanceCompact(homeAbbrev, homeNom, tendanceHome, formeHome, true)}
        </div>
        <div>
          {lignesComparaison.map(ligne => (
            <LigneComparaison key={ligne.cle} label={ligne.label} valA={ligne.valA} valB={ligne.valB} decimales={ligne.decimales} suffixe={ligne.suffixe} meilleur={ligne.meilleur} colorA={couleurAway} colorB={couleurHome} chargement={ligne.chargement} />
          ))}
        </div>
        {totalPredit != null && (
          <div style={{ borderTop: '1px solid var(--c-1a1a1a)', paddingTop: '10px', display: 'flex', justifyContent: 'center', gap: '16px' }}>
            <span style={{ fontSize: '12px', color: 'var(--c-666)' }}>{t('analyse_predicted_total')}: <strong style={{ color: 'var(--c-white)' }}>{totalPredit.toFixed(1)}</strong></span>
            <span style={{ fontSize: '12px', fontWeight: '800', color: overUnder === 'OVER' ? '#f97316' : 'var(--c-888)' }}>{overUnder}</span>
          </div>
        )}
      </div>

      <div style={cardStyleLocal}>
        <div style={sectionTitleLocal}>{t('analyse_h2h_title')}</div>
        {h2h === null ? (
          <div style={{ textAlign: 'center', color: 'var(--c-555)', fontSize: '12px', padding: '10px 0' }}>{t('analyse_loading')}</div>
        ) : h2h.length === 0 ? (
          <div style={{ textAlign: 'center', color: 'var(--c-555)', fontSize: '12px', padding: '10px 0' }}>{t('analyse_h2h_empty')}</div>
        ) : (
          <div style={{ textAlign: 'center', fontSize: '13px', color: 'var(--c-white)' }}>
            {awayAbbrev} <strong>{h2hVictoiresAway}</strong> - <strong>{h2h.length - h2hVictoiresAway}</strong> {homeAbbrev} <span style={{ color: 'var(--c-555)', fontSize: '11px' }}>({t('analyse_h2h_season')})</span>
          </div>
        )}
      </div>

      <div style={cardStyleLocal}>
        <div style={sectionTitleLocal}>{t('analyse_homeaway_title')}</div>
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px' }}>
          {[[awayAbbrev, awayRow], [homeAbbrev, homeRow]].map(([abbrev, row]) => (
            <div key={abbrev} style={{ backgroundColor: 'var(--c-111)', borderRadius: '10px', padding: '10px', textAlign: 'center' }}>
              <div style={{ fontSize: '11px', color: 'var(--c-666)', marginBottom: '4px' }}>{abbrev}</div>
              <div style={{ fontSize: '12px', color: 'var(--c-ccc)' }}>{t('analyse_home_short')} {row?.homeWins ?? 0}-{row?.homeLosses ?? 0}</div>
              <div style={{ fontSize: '12px', color: 'var(--c-ccc)' }}>{t('analyse_away_short')} {row?.roadWins ?? 0}-{row?.roadLosses ?? 0}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={cardStyleLocal}>
        <div style={sectionTitleLocal}>{t('analyse_injuries_title')}</div>
        {!lineupDF ? (
          <div style={{ textAlign: 'center', color: 'var(--c-555)', fontSize: '12px', padding: '6px 0' }}>{t('analyse_loading')}</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px' }}>
            {[[awayAbbrev, awayNom, blessesAway], [homeAbbrev, homeNom, blessesHome]].map(([abbrev, nom, blesses]) => (
              <div key={abbrev} style={{ backgroundColor: 'var(--c-111)', borderRadius: '10px', padding: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                  <TeamAbbrevText teamAbbrev={abbrev} style={{ fontSize: '10px' }} />
                  <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--c-white)' }}>{nom}</span>
                </div>
                {!blesses || blesses.length === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--c-555)' }}>{t('analyse_injuries_none')}</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {blesses.map((b, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                        <span style={{ fontSize: '12px', color: 'var(--c-ccc)' }}>{b.name}</span>
                        <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--color-negative)', whiteSpace: 'nowrap' }}>{libelleStatutBlessure(t, b.status)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      </>
      ) : (
      <ApercuMatchup match={match} lineupDF={lineupDF} onSelectJoueur={onSelectJoueur} watchlist={watchlist} onToggleFavorite={onToggleFavorite} showBackButton={false} />
      )}
    </div>
  );
}

// Petite bande de points (5 derniers resultats) : vert = positif (points pour un joueur,
// victoire pour une equipe), rouge sinon. Etat vide propre si aucune donnee.
function FormeRecenteStrip({ t, forme }) {
  if (forme === undefined) return <span style={{ fontSize: '11px', color: 'var(--c-555)' }}>{t('analyse_watchlist_loading_form')}</span>;
  if (forme === null || forme.length === 0) return <span style={{ fontSize: '11px', color: 'var(--c-444)' }}>—</span>;
  return (
    <div style={{ display: 'flex', gap: '3px' }}>
      {forme.map((f, i) => (
        <span key={i} style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: f.positif ? 'var(--color-positive)' : 'var(--color-negative)', display: 'inline-block' }} />
      ))}
    </div>
  );
}

function IconStarSmall({ filled, size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? '#f97316' : 'none'} stroke={filled ? '#f97316' : 'var(--c-666)'} strokeWidth="2">
      <path d="M12 2.5 15.1 8.9l7.05 1.02-5.1 4.97 1.2 7.02L12 18.4l-6.25 3.5 1.2-7.02-5.1-4.97 7.05-1.02Z" />
    </svg>
  );
}

// ===================== Recherche universelle =====================

function AnalyseSearchBar({ t, classement, seasonId, onOpenPlayer, onOpenTeam, onOpenUpcomingMatch }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [freeTextPlayers, setFreeTextPlayers] = useState([]);
  const [chargement, setChargement] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [chargementProchain, setChargementProchain] = useState(null); // abbrev en cours de recherche
  const debounceRef = useRef(null);
  const ref = useRef(null);

  useEffect(() => {
    function onClickOutside(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = query.trim();
    setActiveIndex(-1);
    if (q.length < 2) { setFreeTextPlayers([]); return; }
    debounceRef.current = setTimeout(async () => {
      setChargement(true);
      try {
        const res = await fetch(`https://search.d3.nhle.com/api/v1/search/player?culture=fr-CA&limit=20&q=${encodeURIComponent(q)}&active=true`);
        const data = await res.json();
        setFreeTextPlayers(data || []);
      } catch { setFreeTextPlayers([]); }
      setChargement(false);
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  const groups = useMemo(() => buildSearchGroups(query, freeTextPlayers, classement), [query, freeTextPlayers, classement]);
  const flat = [...groups.players, ...groups.teams];

  function choisir(item) {
    if (!item) return;
    if (item.type === 'player') onOpenPlayer({ id: item.id, nom: item.nom, equipe: item.equipe, position: item.position, numero: item.numero });
    else onOpenTeam(item.id, item.data);
    setQuery(''); setOpen(false); setActiveIndex(-1);
  }

  // "Matchs a venir" sur un resultat equipe : ouvre directement son prochain match (onglet
  // matchup), sans passer par la fiche equipe. Reutilise trouverProchainMatchEquipe (meme
  // helper que FicheJoueur/FicheEquipe).
  async function ouvrirProchainMatch(abbrev) {
    if (!onOpenUpcomingMatch) return;
    setChargementProchain(abbrev);
    try {
      let prochain = await trouverProchainMatchEquipe(abbrev, seasonId);
      if (!prochain) {
        const anneeDebut = parseInt(seasonId.slice(0, 4), 10);
        prochain = await trouverProchainMatchEquipe(abbrev, `${anneeDebut + 1}${anneeDebut + 2}`);
      }
      if (prochain) onOpenUpcomingMatch(prochain);
    } catch { /* aucun match trouve : on ne fait rien, pas d'etat invente */ }
    setChargementProchain(null);
    setQuery(''); setOpen(false); setActiveIndex(-1);
  }

  function onKeyDown(e) {
    if (!open || flat.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex(i => moveActiveSearchIndex(i, flat.length, 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex(i => moveActiveSearchIndex(i, flat.length, -1)); }
    else if (e.key === 'Enter') { e.preventDefault(); choisir(flat[activeIndex] ?? flat[0]); }
    else if (e.key === 'Escape') { setOpen(false); }
  }

  const actif = query.trim().length >= 2;

  return (
    <div ref={ref} style={{ position: 'relative', flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: 'var(--c-1a1a1a)', border: '1px solid var(--c-2a2a2a)', borderRadius: '10px', padding: '10px 14px', minHeight: '44px' }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--c-666)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
          <circle cx="11" cy="11" r="7" /><path d="m21 21-4.35-4.35" />
        </svg>
        <input
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={t('analyse_search_placeholder')}
          role="combobox"
          aria-expanded={open}
          style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', color: 'var(--c-white)', fontSize: '14px' }}
        />
      </div>
      {open && actif && (
        <div style={{ position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0, backgroundColor: 'var(--c-111)', border: '1px solid var(--c-222)', borderRadius: '12px', boxShadow: '0 12px 40px rgba(0,0,0,0.4)', zIndex: 80, overflow: 'hidden', maxHeight: '420px', overflowY: 'auto' }}>
          {chargement ? (
            <div style={{ padding: '16px', color: 'var(--c-555)', fontSize: '12px', textAlign: 'center' }}>{t('analyse_search_searching')}</div>
          ) : flat.length === 0 ? (
            <div style={{ padding: '16px', color: 'var(--c-555)', fontSize: '12px', textAlign: 'center' }}>{t('analyse_search_no_results')}</div>
          ) : (
            <>
              {groups.players.length > 0 && (
                <div>
                  <div style={{ padding: '8px 14px 4px', fontSize: '10px', fontWeight: '700', letterSpacing: '0.6px', textTransform: 'uppercase', color: 'var(--c-555)' }}>{t('analyse_search_group_players')}</div>
                  {groups.players.map((r, i) => {
                    const idx = i;
                    return (
                      <div key={`p-${r.id}`} onClick={() => choisir(r)} onMouseEnter={() => setActiveIndex(idx)}
                        style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', cursor: 'pointer', minHeight: '44px', backgroundColor: activeIndex === idx ? 'var(--c-1a1a1a)' : 'transparent' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.nom}</div>
                          <div style={{ fontSize: '11px', color: 'var(--c-666)' }}>{r.position} · {r.equipe}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {groups.teams.length > 0 && (
                <div>
                  <div style={{ padding: '8px 14px 4px', fontSize: '10px', fontWeight: '700', letterSpacing: '0.6px', textTransform: 'uppercase', color: 'var(--c-555)' }}>{t('analyse_search_group_teams')}</div>
                  {groups.teams.map((r, i) => {
                    const idx = groups.players.length + i;
                    return (
                      <div key={`e-${r.id}`} onMouseEnter={() => setActiveIndex(idx)}
                        style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 14px', minHeight: '44px', backgroundColor: activeIndex === idx ? 'var(--c-1a1a1a)' : 'transparent' }}>
                        <div onClick={() => choisir(r)} style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0, cursor: 'pointer' }}>
                          <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--c-white)' }}>{r.nom}</div>
                        </div>
                        {onOpenUpcomingMatch && (
                          <button onClick={() => ouvrirProchainMatch(r.id)} disabled={chargementProchain === r.id}
                            style={{ background: 'none', border: '1px solid var(--c-333)', borderRadius: '7px', cursor: 'pointer', color: 'var(--c-888)', fontSize: '10px', padding: '6px 8px', flexShrink: 0, minHeight: '32px' }}>
                            {chargementProchain === r.id ? t('analyse_loading') : t('analyse_upcoming_matches')}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ===================== Onglets d'analyses ouvertes =====================

function AnalyseTabsBar({ t, tabs, activeKey, onActivate, onClose }) {
  if (tabs.length === 0) return null;
  return (
    <div style={{ display: 'flex', gap: '4px', overflowX: 'auto', paddingBottom: '2px' }}>
      {tabs.map(tab => {
        const key = tabKey(tab);
        const active = key === activeKey;
        return (
          <div key={key} onClick={() => onActivate(key)}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px 8px 14px', borderRadius: '10px', cursor: 'pointer', backgroundColor: active ? '#f97316' : 'var(--c-111)', color: active ? 'white' : 'var(--c-888)', fontSize: '13px', fontWeight: active ? '700' : '500', flexShrink: 0, whiteSpace: 'nowrap', minHeight: '44px' }}>
            <span>{tab.kind === 'match' ? '🆚' : tab.kind === 'team' ? '🏒' : '🏃'} {tab.nom}</span>
            <button onClick={e => { e.stopPropagation(); onClose(key); }} aria-label={t('analyse_tab_close')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: active ? 'rgba(255,255,255,0.8)' : 'var(--c-555)', fontSize: '13px', padding: '4px', lineHeight: 1 }}>✕</button>
          </div>
        );
      })}
    </div>
  );
}

// ===================== Panneau d'apercu (refonte accueil Analyse, 2 janvier 2027) =============
// Contenu partage entre le panneau desktop (colonne de droite) et la feuille mobile (BottomSheet) :
// en-tete + tendances L10 + gardiens + 3 props les plus marquants + bouton d'ouverture complete.
const LABELS_PROPS_CLES = { SOG: 'analyse_prop_cat_sog', GOAL: 'analyse_prop_cat_goal', AST: 'analyse_prop_cat_ast', PTS: 'analyse_prop_cat_pts' };

function sectionTitrePreview(t, cle) {
  return <div style={{ color: 'var(--color-text-secondary)', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px', marginBottom: '10px', textTransform: 'uppercase' }}>{t(cle)}</div>;
}

function PanneauApercuMatch({ t, match, apercu, propsInfo, onOpenFull, isFavori }) {
  if (!match) {
    return (
      <div data-testid="analyse-panneau-apercu" style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-161616)', padding: '28px 16px', textAlign: 'center', color: 'var(--color-text-secondary)', fontSize: '13px' }}>
        {t('analyse_preview_empty')}
      </div>
    );
  }
  const abbrevAway = match.awayTeam?.abbrev;
  const abbrevHome = match.homeTeam?.abbrev;
  const heure = new Date(match.startTimeUTC).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' });
  const enDirect = matchEnDirect(match);
  const termine = matchTermine(match);
  const lignesTendance = [
    { label: t('analyse_tendance_record'), a: apercu?.tendanceAway ? `${apercu.tendanceAway.victoires}-${apercu.tendanceAway.defaites}` : null, b: apercu?.tendanceHome ? `${apercu.tendanceHome.victoires}-${apercu.tendanceHome.defaites}` : null },
    { label: t('analyse_tendance_gf'), a: apercu?.tendanceAway?.bpMoy?.toFixed(2), b: apercu?.tendanceHome?.bpMoy?.toFixed(2) },
    { label: t('analyse_tendance_ga'), a: apercu?.tendanceAway?.bcMoy?.toFixed(2), b: apercu?.tendanceHome?.bcMoy?.toFixed(2) },
  ].filter(l => l.a != null || l.b != null);

  return (
    <div data-testid="analyse-panneau-apercu" style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-161616)', padding: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
        <TeamAbbrevText teamAbbrev={abbrevAway} style={{ fontSize: '18px' }} />
        <span style={{ color: 'var(--c-444)', fontSize: '12px', fontWeight: 'bold' }}>@</span>
        <TeamAbbrevText teamAbbrev={abbrevHome} style={{ fontSize: '18px' }} title="À domicile" />
        {isFavori && <span role="img" aria-label={t('analyse_card_watchlist_badge')} style={{ fontSize: '14px' }}>⭐</span>}
      </div>
      <div style={{ textAlign: 'center', marginBottom: '18px' }}>
        {enDirect ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
              <span style={{ backgroundColor: 'rgba(239,68,68,0.15)', color: 'var(--color-negative)', padding: '2px 8px', borderRadius: '20px', fontSize: '11px', fontWeight: 'bold' }}>LIVE</span>
              <span style={{ fontSize: '20px', fontWeight: '900', color: 'var(--color-text)' }}>{abbrevAway} {match.awayTeam?.score ?? 0} – {match.homeTeam?.score ?? 0} {abbrevHome}</span>
            </div>
            {libellePeriode(t, match) && <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', marginTop: '4px' }}>{libellePeriode(t, match)}</div>}
          </>
        ) : termine ? (
          <>
            <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--color-text)' }}>{abbrevAway} {match.awayTeam?.score ?? 0} – {match.homeTeam?.score ?? 0} {abbrevHome}</div>
            <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)', marginTop: '2px' }}>{t('analyse_card_final')}</div>
          </>
        ) : (
          <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>{heure}</div>
        )}
      </div>

      {lignesTendance.length > 0 && (
        <div style={{ marginBottom: '16px' }}>
          {sectionTitrePreview(t, 'analyse_tendance_title')}
          {lignesTendance.map(ligne => (
            <div key={ligne.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--color-text)', padding: '4px 0' }}>
              <span>{ligne.a ?? '–'}</span>
              <span style={{ color: 'var(--color-text-secondary)' }}>{ligne.label}</span>
              <span>{ligne.b ?? '–'}</span>
            </div>
          ))}
          {apercu?.totalPredit != null && (
            <div style={{ textAlign: 'center', marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--c-1a1a1a)', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
              {t('analyse_predicted_total')}: <strong style={{ color: 'var(--color-text)' }}>{apercu.totalPredit.toFixed(1)}</strong>{' '}
              <span style={{ fontWeight: '800', color: apercu.overUnder === 'OVER' ? '#f97316' : 'var(--color-text-secondary)' }}>{apercu.overUnder}</span>
            </div>
          )}
        </div>
      )}

      {(apercu?.gardienAway || apercu?.gardienHome) && (
        <div style={{ marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[apercu.gardienAway, apercu.gardienHome].filter(Boolean).map((g, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', backgroundColor: 'rgba(249,115,22,0.05)', border: '1px solid rgba(249,115,22,0.2)', borderRadius: '8px', padding: '8px 10px' }}>
              <span style={{ fontWeight: '700', color: 'var(--color-text)' }}>{g.nom}</span>
              <span style={{ color: 'var(--color-text-secondary)' }}>
                {g.gaa != null && `${g.gaa} GAA`}{g.gaa != null && g.svp ? ' · ' : ''}{g.svp && `${g.svp} SV%`}
              </span>
            </div>
          ))}
        </div>
      )}

      <div style={{ marginBottom: '18px' }}>
        {sectionTitrePreview(t, 'analyse_preview_top_props_title')}
        {propsInfo?.loading ? (
          <div style={{ color: 'var(--color-text-secondary)', fontSize: '11.5px' }}>{t('analyse_preview_loading_props')}</div>
        ) : !propsInfo || propsInfo.top.length === 0 ? (
          <div style={{ color: 'var(--color-text-secondary)', fontSize: '11.5px' }}>{t('analyse_preview_no_props')}</div>
        ) : (
          propsInfo.top.map((p, i) => (
            <div key={`${p.joueur.id}-${p.categorie.cle}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', padding: '7px 0', borderBottom: i < propsInfo.top.length - 1 ? '1px solid var(--c-1a1a1a)' : 'none', gap: '8px' }}>
              <span style={{ color: 'var(--color-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0, flex: 1 }}>{p.joueur.nom}</span>
              <span style={{ color: 'var(--color-text-secondary)', flexShrink: 0 }}>{t(LABELS_PROPS_CLES[p.categorie.cle])}</span>
              <span style={{ fontWeight: '800', color: 'var(--color-positive)', flexShrink: 0 }}>o{p.ligneMaison.ligne} · {Math.round(p.ligneMaison.score * 100)}%</span>
            </div>
          ))
        )}
      </div>

      <button onClick={onOpenFull} style={{ width: '100%', padding: '12px', borderRadius: '10px', border: 'none', backgroundColor: '#f97316', color: 'white', fontWeight: '800', fontSize: '13px', cursor: 'pointer' }}>
        {t('analyse_preview_open_full')}
      </button>
    </div>
  );
}

// Squelettes de chargement (remplace un ecran vide pendant que le calendrier se charge).
function SquelettesCartesMatch({ t, isMobile }) {
  return (
    <div aria-busy="true" aria-label={t('analyse_loading')}>
      {Array.from({ length: isMobile ? 4 : 6 }).map((_, i) => (
        <div key={i} style={{ backgroundColor: 'var(--c-111)', borderRadius: '14px', border: '1px solid var(--c-222)', height: '84px', marginBottom: '10px', animation: 'analyse-skeleton-pulse 1.4s ease-in-out infinite' }} />
      ))}
    </div>
  );
}

// "A venir"/"Mes favoris" retires le 2 janvier 2027 : "A venir" faisait doublon avec le tri par
// heure (les matchs non commences sont deja en bas de liste) et "Mes favoris" avec la liste de
// suivi (etoile sur la carte + WatchlistPanel) -- ne reste que Tous/En direct.
const FILTRES_CALENDRIER = [
  { cle: 'tous', labelKey: 'analyse_filter_all' },
  { cle: 'live', labelKey: 'analyse_filter_live' },
];

const VIDE_KEY_PAR_FILTRE = { live: 'analyse_filter_empty_live' };

// ===================== Calendrier (ecran par defaut, aucun onglet ouvert) =====================
// Refonte "outil pro" du 2 janvier 2027 : cartes de match enrichies (fiche/forme/gardiens/total
// predit), filtre Tous/En direct, panneau d'apercu (2e colonne a largeur
// bureau, feuille du bas sur mobile/tablette) avec navigation clavier. Reutilise exactement le
// mecanisme de chargement du calendrier existant (chargerProchaineSemaineAvecMatchs) -- seules
// les donnees *affichees* par carte/apercu sont nouvelles, chargees par lots et mises en cache
// par equipe pour ne jamais re-fetcher en changeant de jour/filtre (voir teamGamesCache/
// goalieCache plus bas). `pendingFocusMatchId`/`onConsumedFocus` (meme idiome que
// pendingOpenPlayer dans AnalysesFlux) permettent a un favori "joue ce soir" (WatchlistPanel) de
// selectionner un match ici sans remonter tout l'etat du calendrier dans AnalysesFlux.
function AnalyseCalendarDefault({ t, onOpenMatch, classement, lineupDF, seasonId, watchlist, isMobile, isDesktopWide, pendingFocusMatchId, onConsumedFocus }) {
  const [matchsParJour, setMatchsParJour] = useState({});
  const [jourActif, setJourActif] = useState('');
  const [chargement, setChargement] = useState(true);
  const [filtre, setFiltre] = useState('tous');
  const [teamGamesCache, setTeamGamesCache] = useState({});
  const [goalieCache, setGoalieCache] = useState({});
  const [selectedMatchId, setSelectedMatchId] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [propsCache, setPropsCache] = useState({});
  const teamGamesCacheRef = useRef(teamGamesCache); teamGamesCacheRef.current = teamGamesCache;
  const goalieCacheRef = useRef(goalieCache); goalieCacheRef.current = goalieCache;
  const cardRefs = useRef(new Map());

  useEffect(() => {
    let annule = false;
    (async () => {
      const resultats = await chargerProchaineSemaineAvecMatchs();
      if (annule) return;
      setMatchsParJour(resultats);
      setJourActif(Object.keys(resultats).sort()[0] || '');
      setChargement(false);
    })();
    return () => { annule = true; };
  }, []);

  const jours = Object.keys(matchsParJour).sort();
  const matchsDuJour = trierMatchsParHeure(matchsParJour[jourActif] || []);
  const yADuDirect = matchsDuJour.some(matchEnDirect);

  // Rafraichissement du pointage en direct (refonte du 2 janvier 2027) : une seule requete
  // partagee (schedule/{jourActif}, deja utilisee pour charger la liste -- pas un fetch par
  // carte) toutes les 30s, uniquement s'il y a au moins un match en direct aujourd'hui ET que
  // l'onglet du navigateur est visible (document.visibilityState). S'arrete des qu'il n'y a
  // plus de match en direct (l'effet se demonte, voir deps [yADuDirect, jourActif]) ou reste
  // simplement inactif (aucune requete) tant que l'onglet est cache.
  useEffect(() => {
    if (!yADuDirect || !jourActif) return;
    const intervalId = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      fetch(getUrl(`schedule/${jourActif}`))
        .then(r => r.json())
        .then(data => {
          const games = data.gameWeek?.[0]?.games;
          if (!games || games.length === 0) return;
          setMatchsParJour(prev => ({ ...prev, [jourActif]: games }));
        })
        .catch(() => { /* ignore, on reessaiera au prochain intervalle */ });
    }, 30000);
    return () => clearInterval(intervalId);
  }, [yADuDirect, jourActif]);

  // Fiche/forme/total predit : un fetch par equipe unique du jour affiche (club-schedule-season,
  // deja filtre aux matchs termines), par lots de 5, jamais re-fetche une fois en cache.
  useEffect(() => {
    if (!seasonId || matchsDuJour.length === 0) return;
    const abbrevs = Array.from(new Set(matchsDuJour.flatMap(m => [m.awayTeam?.abbrev, m.homeTeam?.abbrev]).filter(Boolean)));
    const manquants = abbrevs.filter(a => !(a in teamGamesCacheRef.current));
    if (manquants.length === 0) return;
    let annule = false;
    (async () => {
      for (let i = 0; i < manquants.length; i += 5) {
        if (annule) return;
        const batch = manquants.slice(i, i + 5);
        const resultats = await Promise.all(batch.map(async (abbrev) => {
          try {
            const res = await fetch(getUrl(`club-schedule-season/${abbrev}/${seasonId}`));
            const data = await res.json();
            return [abbrev, (data.games || []).filter(g => g.gameState === 'OFF' || g.gameState === 'FINAL')];
          } catch { return [abbrev, []]; }
        }));
        if (annule) return;
        setTeamGamesCache(prev => { const suivant = { ...prev }; resultats.forEach(([a, g]) => { suivant[a] = g; }); return suivant; });
      }
    })();
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchsDuJour, seasonId]);

  // Gardien partant + GAA/SV% : resout d'abord le nom Daily Faceoff en joueur via le roster
  // (par lots de 5), puis fetch /landing uniquement pour les gardiens resolus (par lots de 5).
  // Sans alignement Daily Faceoff pour une equipe, reste a null (element masque cote carte).
  useEffect(() => {
    if (!lineupDF || matchsDuJour.length === 0) return;
    const abbrevs = Array.from(new Set(matchsDuJour.flatMap(m => [m.awayTeam?.abbrev, m.homeTeam?.abbrev]).filter(Boolean)));
    const manquants = abbrevs.filter(a => !(a in goalieCacheRef.current));
    if (manquants.length === 0) return;
    let annule = false;
    (async () => {
      const resolus = {};
      for (let i = 0; i < manquants.length; i += 5) {
        if (annule) return;
        const batch = manquants.slice(i, i + 5);
        const resultats = await Promise.all(batch.map(async (abbrev) => {
          try {
            const res = await fetch(getUrl(`roster/${abbrev}/current`));
            const data = await res.json();
            const joueurs = [...(data.forwards || []), ...(data.defensemen || []), ...(data.goalies || [])]
              .map(j => ({ id: j.id, nom: `${j.firstName?.default || ''} ${j.lastName?.default || ''}`.trim(), numero: j.sweaterNumber || '', position: j.positionCode || '' }));
            const gardien = trouverGardienPartant(joueurs, abbrev, lineupDF);
            return [abbrev, gardien];
          } catch { return [abbrev, null]; }
        }));
        resultats.forEach(([a, g]) => { resolus[a] = g; });
      }
      if (annule) return;
      const aResoudreStats = Object.entries(resolus).filter(([, g]) => g?.id);
      for (let i = 0; i < aResoudreStats.length; i += 5) {
        if (annule) return;
        const batch = aResoudreStats.slice(i, i + 5);
        await Promise.all(batch.map(async ([abbrev, gardien]) => {
          try {
            const res = await fetch(getUrl(`player/${gardien.id}/landing`));
            const data = await res.json();
            const saison = data.featuredStats?.regularSeason?.subSeason;
            resolus[abbrev] = { nom: gardien.nom, gaa: saison?.goalsAgainstAvg?.toFixed(2) ?? null, svp: saison?.savePctg ? (saison.savePctg * 100).toFixed(1) + '%' : null };
          } catch { resolus[abbrev] = { nom: gardien.nom, gaa: null, svp: null }; }
        }));
      }
      if (annule) return;
      setGoalieCache(prev => ({ ...prev, ...Object.fromEntries(Object.entries(resolus).map(([a, g]) => [a, g ? { nom: g.nom, gaa: g.gaa, svp: g.svp } : null])) }));
    })();
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchsDuJour, lineupDF]);

  // Fiche (classement, deja charge globalement -- aucune requete) + forme/total predit (cache
  // par equipe ci-dessus) + gardiens (cache ci-dessus), pour une carte/l'apercu d'un match donne.
  function deriverApercuMatch(match) {
    const abbrevAway = match.awayTeam?.abbrev;
    const abbrevHome = match.homeTeam?.abbrev;
    const rowAway = (classement || []).find(e => e.teamAbbrev?.default === abbrevAway);
    const rowHome = (classement || []).find(e => e.teamAbbrev?.default === abbrevHome);
    const gamesAway = teamGamesCache[abbrevAway];
    const gamesHome = teamGamesCache[abbrevHome];
    const tendanceAway = gamesAway && gamesAway.length > 0 ? aggregerTendanceEquipe(gamesAway, abbrevAway, 'L10') : null;
    const tendanceHome = gamesHome && gamesHome.length > 0 ? aggregerTendanceEquipe(gamesHome, abbrevHome, 'L10') : null;
    const totalPredit = tendanceAway && tendanceHome ? (tendanceAway.bpMoy + tendanceAway.bcMoy + tendanceHome.bpMoy + tendanceHome.bcMoy) / 2 : null;
    return {
      recordAway: rowAway ? `${rowAway.wins ?? 0}-${rowAway.losses ?? 0}-${rowAway.otLosses ?? 0}` : null,
      recordHome: rowHome ? `${rowHome.wins ?? 0}-${rowHome.losses ?? 0}-${rowHome.otLosses ?? 0}` : null,
      formeAway: gamesAway ? formeSequence(gamesAway, abbrevAway, 5) : [],
      formeHome: gamesHome ? formeSequence(gamesHome, abbrevHome, 5) : [],
      gardienAway: goalieCache[abbrevAway] || null,
      gardienHome: goalieCache[abbrevHome] || null,
      tendanceAway, tendanceHome, totalPredit,
      overUnder: totalPredit != null ? (totalPredit > 5.5 ? 'OVER' : 'UNDER') : null,
    };
  }

  // Props les plus marquants (calcLigneMaison, memes donnees reelles L5/L10 que l'onglet "Props
  // joueurs") : uniquement pour le match selectionne, a la demande -- jamais pour toute la liste.
  useEffect(() => {
    if (!selectedMatchId || propsCache[selectedMatchId] || !seasonId) return;
    const match = matchsDuJour.find(m => String(m.id) === selectedMatchId);
    if (!match) return;
    let annule = false;
    setPropsCache(prev => ({ ...prev, [selectedMatchId]: { loading: true, top: [] } }));
    (async () => {
      try {
        const abbrevAway = match.awayTeam?.abbrev;
        const abbrevHome = match.homeTeam?.abbrev;
        const [rAway, rHome] = await Promise.all([fetch(getUrl(`roster/${abbrevAway}/current`)), fetch(getUrl(`roster/${abbrevHome}/current`))]);
        const [dAway, dHome] = await Promise.all([rAway.json(), rHome.json()]);
        const fmt = (data) => [...(data.forwards || []), ...(data.defensemen || [])].map(j => ({ id: j.id, nom: `${j.firstName?.default || ''} ${j.lastName?.default || ''}`.trim() }));
        const joueurs = [...fmt(dAway), ...fmt(dHome)];
        const resultats = [];
        for (let i = 0; i < joueurs.length; i += 5) {
          if (annule) return;
          const batch = joueurs.slice(i, i + 5);
          const batchRes = await Promise.all(batch.map(async (j) => {
            try {
              const log = await getGameLogJoueur(j.id, 2, seasonId);
              return CATEGORIES_LIGNES_MAISON.map(cat => {
                const ligneMaison = calcLigneMaison(log, cat.champ);
                return ligneMaison ? { joueur: j, categorie: cat, ligneMaison } : null;
              }).filter(Boolean);
            } catch { return []; }
          }));
          batchRes.forEach(arr => resultats.push(...arr));
        }
        if (annule) return;
        const top = resultats.sort((a, b) => b.ligneMaison.score - a.ligneMaison.score).slice(0, 3);
        setPropsCache(prev => ({ ...prev, [selectedMatchId]: { loading: false, top } }));
      } catch {
        if (!annule) setPropsCache(prev => ({ ...prev, [selectedMatchId]: { loading: false, top: [] } }));
      }
    })();
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMatchId, seasonId]);

  // Selection par defaut (largeur bureau seulement, pour remplir l'apercu sans action de
  // l'utilisateur) : premier match en direct/a venir du jour, sinon le premier tout court.
  useEffect(() => {
    if (!isDesktopWide || matchsDuJour.length === 0) return;
    setSelectedMatchId(prev => {
      if (prev && matchsDuJour.some(m => String(m.id) === prev)) return prev;
      const candidat = matchsDuJour.find(m => !matchTermine(m)) || matchsDuJour[0];
      return String(candidat.id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jourActif, matchsParJour, isDesktopWide]);

  // Selectionne un match "joue ce soir" venant de la liste de suivi (voir AnalysesFlux) : change
  // de jour actif si necessaire, retire un filtre qui le cacherait, ouvre la feuille sur mobile.
  useEffect(() => {
    if (!pendingFocusMatchId) return;
    const jourTrouve = Object.keys(matchsParJour).find(j => (matchsParJour[j] || []).some(m => String(m.id) === pendingFocusMatchId));
    if (!jourTrouve) return;
    setJourActif(jourTrouve);
    setSelectedMatchId(pendingFocusMatchId);
    setFiltre('tous');
    if (!isDesktopWide) setSheetOpen(true);
    onConsumedFocus?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFocusMatchId, matchsParJour, isDesktopWide]);

  function selectionnerMatch(match) {
    setSelectedMatchId(String(match.id));
    if (!isDesktopWide) setSheetOpen(true);
  }

  function deplacerSelection(delta) {
    if (matchsFiltres.length === 0) return;
    const idxActuel = matchsFiltres.findIndex(m => String(m.id) === selectedMatchId);
    const idxSuivant = idxActuel < 0 ? 0 : Math.min(Math.max(idxActuel + delta, 0), matchsFiltres.length - 1);
    const prochain = matchsFiltres[idxSuivant];
    setSelectedMatchId(String(prochain.id));
    cardRefs.current.get(String(prochain.id))?.focus();
  }

  const matchsFiltres = filtrerMatchsParStatut(matchsDuJour, filtre);
  const matchSelectionne = matchsDuJour.find(m => String(m.id) === selectedMatchId) || null;
  const comptes = {
    tous: matchsDuJour.length,
    live: matchsDuJour.filter(matchEnDirect).length,
  };

  function ouvrirAnalyseComplete(match) {
    setSheetOpen(false);
    onOpenMatch(match);
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: '6px', marginBottom: '14px', flexWrap: 'wrap' }}>
        {FILTRES_CALENDRIER.map(f => (
          <button key={f.cle} onClick={() => setFiltre(f.cle)} aria-pressed={filtre === f.cle}
            style={{ padding: '7px 12px', borderRadius: '20px', border: filtre === f.cle ? '1px solid #f97316' : '1px solid var(--c-222)', backgroundColor: filtre === f.cle ? 'rgba(249,115,22,0.12)' : 'var(--c-111)', color: filtre === f.cle ? '#f97316' : 'var(--color-text-secondary)', fontSize: '12px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}>
            {t(f.labelKey)} <span style={{ opacity: 0.7 }}>({comptes[f.cle]})</span>
          </button>
        ))}
      </div>

      {chargement ? (
        <SquelettesCartesMatch t={t} isMobile={isMobile} />
      ) : jours.length === 0 ? (
        <p style={{ color: 'var(--color-text-secondary)', textAlign: 'center', padding: '40px 0' }}>{t('analyse_calendar_empty')}</p>
      ) : (
        <>
          <div style={{ color: 'var(--color-text-secondary)', fontSize: '12px', fontWeight: '600', marginBottom: '10px' }}>{formatSemaineDe(jours[0])}</div>
          <div style={{ display: 'flex', gap: '5px', marginBottom: '14px', overflowX: 'auto', paddingBottom: '4px' }}>
            {jours.map(jour => {
              const d = new Date(jour + 'T12:00:00');
              const estAujourdhui = jour === getDateStr(new Date());
              const label = estAujourdhui ? t('analyse_calendar_today') : d.toLocaleDateString('fr-CA', { weekday: 'short', day: 'numeric' });
              const nb = matchsParJour[jour]?.length || 0;
              return (
                <button key={jour} onClick={() => setJourActif(jour)} style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: jourActif === jour ? '#f97316' : 'var(--c-1a1a1a)', color: jourActif === jour ? 'white' : 'var(--c-888)', fontSize: '12px', fontWeight: jourActif === jour ? 'bold' : 'normal' }}>
                  {label}
                  <span style={{ display: 'block', fontSize: '10px', color: jourActif === jour ? 'rgba(255,255,255,0.8)' : 'var(--c-555)' }}>{nb}G</span>
                </button>
              );
            })}
          </div>

          <div style={isDesktopWide ? { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 340px', gap: '20px', alignItems: 'start' } : undefined}>
            <div style={{ minWidth: 0 }}>
              {matchsFiltres.length === 0 ? (
                <p style={{ color: 'var(--color-text-secondary)', textAlign: 'center', padding: '40px 0' }}>{t(VIDE_KEY_PAR_FILTRE[filtre] || 'analyse_calendar_empty')}</p>
              ) : matchsFiltres.map((match) => (
                <CarteMatchJoueurs
                  key={match.id}
                  t={t}
                  match={match}
                  isMobile={isMobile}
                  selected={String(match.id) === selectedMatchId}
                  onSelect={selectionnerMatch}
                  onOpenMatchup={onOpenMatch}
                  onArrowNav={deplacerSelection}
                  innerRef={(el) => { if (el) cardRefs.current.set(String(match.id), el); else cardRefs.current.delete(String(match.id)); }}
                  isFavori={matchConcerneWatchlist(match, watchlist)}
                  {...deriverApercuMatch(match)}
                />
              ))}
            </div>
            {isDesktopWide && (
              <div style={{ position: 'sticky', top: 0 }}>
                <PanneauApercuMatch
                  t={t}
                  match={matchSelectionne}
                  apercu={matchSelectionne ? deriverApercuMatch(matchSelectionne) : null}
                  propsInfo={propsCache[selectedMatchId]}
                  onOpenFull={() => matchSelectionne && ouvrirAnalyseComplete(matchSelectionne)}
                  isFavori={matchSelectionne ? matchConcerneWatchlist(matchSelectionne, watchlist) : false}
                />
              </div>
            )}
          </div>
        </>
      )}

      {!isDesktopWide && sheetOpen && matchSelectionne && (
        <BottomSheet onClose={() => setSheetOpen(false)} ariaLabel={`${matchSelectionne.awayTeam?.abbrev} @ ${matchSelectionne.homeTeam?.abbrev}`}>
          <PanneauApercuMatch
            t={t}
            match={matchSelectionne}
            apercu={deriverApercuMatch(matchSelectionne)}
            propsInfo={propsCache[selectedMatchId]}
            onOpenFull={() => ouvrirAnalyseComplete(matchSelectionne)}
            isFavori={matchConcerneWatchlist(matchSelectionne, watchlist)}
          />
        </BottomSheet>
      )}
    </div>
  );
}

// ===================== Liste de suivi (favoris) =====================
// "Joue ce soir" (refonte du 2 janvier 2027) : pour chaque favori, indique s'il joue aujourd'hui
// (adversaire + heure, via matchsAujourdhui -- voir useMatchsAujourdhui/AnalysesFlux), avec sa
// forme recente si disponible. undefined (matchsAujourdhui pas encore charge) = rien affiche
// (jamais "pas de match" affirme a tort pendant le chargement).
function trouverMatchDuSoirFavori(item, matchsAujourdhui) {
  if (!matchsAujourdhui) return undefined;
  const abbrev = item.kind === 'team' ? item.ref_id : item.equipe;
  if (!abbrev) return null;
  return matchsAujourdhui.find(m => m.awayTeam?.abbrev === abbrev || m.homeTeam?.abbrev === abbrev) || null;
}

function WatchlistPanel({ t, watchlist, formeCache, onOpen, onRemove, matchsAujourdhui, onOpenMatchTonight }) {
  return (
    <div style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-161616)', padding: '14px', height: '100%', overflowY: 'auto' }}>
      <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-white)', marginBottom: '12px' }}>{t('analyse_watchlist_title')}</div>
      {watchlist.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '24px 8px' }}>
          <div style={{ fontSize: '22px', marginBottom: '6px' }}>⭐</div>
          <div style={{ fontSize: '12.5px', color: 'var(--c-555)', fontWeight: '600', marginBottom: '4px' }}>{t('analyse_watchlist_empty_title')}</div>
          <div style={{ fontSize: '11.5px', color: 'var(--c-333)' }}>{t('analyse_watchlist_empty_sub')}</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {watchlist.map(w => {
            const cacheKey = `${w.kind}:${w.ref_id}`;
            const matchCeSoir = trouverMatchDuSoirFavori(w, matchsAujourdhui);
            const abbrev = w.kind === 'team' ? w.ref_id : w.equipe;
            const adversaire = matchCeSoir ? (matchCeSoir.awayTeam?.abbrev === abbrev ? matchCeSoir.homeTeam?.abbrev : matchCeSoir.awayTeam?.abbrev) : null;
            const heureCeSoir = matchCeSoir ? new Date(matchCeSoir.startTimeUTC).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }) : null;
            return (
              <div key={w.id} onClick={() => (matchCeSoir ? onOpenMatchTonight(matchCeSoir) : onOpen(w))}
                style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px', borderRadius: '10px', cursor: 'pointer', minHeight: '44px' }}
                onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'}
                onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                {w.kind === 'team'
                  ? <TeamAbbrevText teamAbbrev={w.ref_id} style={{ fontSize: '14px', flexShrink: 0 }} />
                  : (w.position === 'G'
                    ? <GoalieMask teamAbbrev={w.equipe} size={28} alt={w.label} />
                    : <PlayerHelmet teamAbbrev={w.equipe} size={28} alt={w.label} />)}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '12.5px', fontWeight: '600', color: 'var(--c-white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.label}</div>
                  {matchCeSoir ? (
                    <div style={{ fontSize: '10.5px', color: '#f97316', fontWeight: '600' }}>{t('analyse_watchlist_plays_tonight').replace('{opp}', adversaire || '').replace('{time}', heureCeSoir || '')}</div>
                  ) : matchCeSoir === null ? (
                    <div style={{ fontSize: '10.5px', color: 'var(--color-text-secondary)' }}>{t('analyse_watchlist_no_game_today')}</div>
                  ) : null}
                  {w.kind === 'player' && <FormeRecenteStrip t={t} forme={formeCache[cacheKey]} />}
                </div>
                <button onClick={e => { e.stopPropagation(); onRemove(w); }} aria-label={t('analyse_watchlist_remove')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', minWidth: '28px', minHeight: '28px' }}>
                  <IconStarSmall filled size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ===================== Tiroir generique (tablette/mobile) =====================

function AnalyseDrawer({ t, onClose, children }) {
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 550, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={e => e.stopPropagation()} style={{ backgroundColor: 'var(--c-080808)', borderRadius: '18px 18px 0 0', width: '100%', maxWidth: '480px', maxHeight: '80vh', overflowY: 'auto', padding: '16px', boxShadow: '0 -10px 40px rgba(0,0,0,0.5)' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--c-666)', fontSize: '13px', cursor: 'pointer', minHeight: '36px', padding: '4px 10px' }}>{t('analyse_drawer_close')}</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ===================== Composant principal =====================

function AnalysesFlux({ onLigueChange, lang = 'en', utilisateur, pendingOpenPlayer, onConsumedOpenPlayer }) {
  const t = getT(lang);
  const isMobile = useIsMobile();
  const isDesktopWide = useIsDesktopWide();
  const isTablet = !isMobile && !isDesktopWide;
  const seasonId = useSaisonCourante();
  const lineupDF = useLineupsDailyFaceoff();
  const matchsAujourdhui = useMatchsAujourdhui();

  const [classement, setClassement] = useState([]);
  const [tabs, setTabs] = useState([]);
  const [activeKey, setActiveKey] = useState(null);
  const [hydrated, setHydrated] = useState(false);
  // Vue "Equipes"/"Props joueurs" choisie par onglet de match (refonte navigation du 22 decembre
  // 2026) -- memorisee pour la session (pas persistee en localStorage, contrairement a `tabs` :
  // demande explicite "pendant la session" seulement), cle = tabKey(tab) pour ne jamais
  // confondre deux onglets differents. Vit ici (jamais demonte) plutot que dans MatchupPanel
  // (demonte/remonte a chaque changement d'onglet actif, voir panneauCentral plus bas).
  const [vueParOnglet, setVueParOnglet] = useState({});

  const [watchlist, setWatchlist] = useState([]);
  const [formeCache, setFormeCache] = useState({});
  const [showWatchlistDrawer, setShowWatchlistDrawer] = useState(false);
  // Favori "joue ce soir" clique dans WatchlistPanel : fait selectionner ce match au calendrier
  // (AnalyseCalendarDefault), meme idiome que pendingOpenPlayer plus haut (etat consomme une
  // fois traite, pour ne pas re-selectionner en boucle).
  const [pendingFocusMatchId, setPendingFocusMatchId] = useState(null);

  useEffect(() => { if (onLigueChange) onLigueChange('nhl'); }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(getUrl('standings/now'));
        const data = await res.json();
        setClassement(data.standings || []);
      } catch (err) { console.error(err); }
    })();
  }, []);

  // Hydrate les onglets depuis localStorage une seule fois au montage (jamais apres, pour ne
  // pas ecraser une session en cours si la fonction re-render).
  useEffect(() => {
    const saved = readAnalyseState();
    if (saved) { setTabs(saved.tabs || []); setActiveKey(saved.activeKey || null); }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    writeAnalyseState({ tabs, activeKey });
  }, [tabs, activeKey, hydrated]);

  // Ouvre l'onglet d'un joueur arrivant depuis le bouton "Analyser" de la fiche profil
  // (onglet Search), une fois les onglets existants hydrates depuis localStorage.
  useEffect(() => {
    if (!hydrated || !pendingOpenPlayer) return;
    openPlayerTab(pendingOpenPlayer);
    onConsumedOpenPlayer?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, pendingOpenPlayer]);

  // ===== Liste de suivi (Supabase, realtime) =====
  useEffect(() => {
    if (!utilisateur?.id) return;
    let annule = false;
    supabase.from('watchlist_items').select('*').eq('user_id', utilisateur.id).order('created_at', { ascending: false })
      .then(({ data }) => { if (!annule) setWatchlist((data || []).map(enrichirWatchlistItem)); });
    const channel = supabase.channel(`watchlist_${utilisateur.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'watchlist_items', filter: `user_id=eq.${utilisateur.id}` }, () => {
        supabase.from('watchlist_items').select('*').eq('user_id', utilisateur.id).order('created_at', { ascending: false })
          .then(({ data }) => setWatchlist((data || []).map(enrichirWatchlistItem)));
      })
      .subscribe();
    return () => { annule = true; supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utilisateur?.id]);

  // Libelle + equipe (pour la photo) d'un favori : d'abord depuis un onglet deja ouvert pour ce
  // meme joueur/equipe (cache gratuit, aucune requete), sinon ref_id tel quel en attendant une
  // resolution asynchrone (voir effet suivant).
  function enrichirWatchlistItem(item) {
    const matchTab = tabs.find(tb => tb.kind === item.kind && String(tb.id) === item.ref_id);
    if (matchTab) return { ...item, label: matchTab.nom, equipe: matchTab.equipe };
    if (item.kind === 'team') {
      const eq = classement.find(e => e.teamAbbrev?.default === item.ref_id);
      return { ...item, label: eq?.teamName?.default || item.ref_id, equipe: item.ref_id };
    }
    return { ...item, label: item.ref_id, equipe: '' };
  }

  // Resout le nom reel des favoris "joueur" dont le libelle est encore le ref_id brut
  // (aucun onglet ouvert pour ce joueur dans cette session) : vraie donnee NHL (player landing),
  // jamais fabriquee.
  useEffect(() => {
    const aResoudre = watchlist.filter(w => w.kind === 'player' && w.label === w.ref_id);
    if (aResoudre.length === 0) return;
    let annule = false;
    Promise.all(aResoudre.map(w => resolverJoueurMeta(w.ref_id))).then(resolus => {
      if (annule) return;
      setWatchlist(prev => prev.map(w => {
        const r = resolus.find(x => String(x.id) === w.ref_id);
        return r && r.nom !== String(r.id) ? { ...w, label: r.nom, equipe: r.equipe } : w;
      }));
    });
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchlist.length]);

  // Forme recente (5 derniers matchs) de chaque favori, chargee une fois par item.
  useEffect(() => {
    if (!seasonId) return;
    watchlist.forEach(w => {
      const key = `${w.kind}:${w.ref_id}`;
      if (formeCache[key] !== undefined) return;
      (w.kind === 'player' ? chargerFormeJoueur(w.ref_id, seasonId) : chargerFormeEquipe(w.ref_id, seasonId))
        .then(forme => setFormeCache(prev => ({ ...prev, [key]: forme })));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchlist, seasonId]);

  function openPlayerTab(joueur) {
    const { tabs: nextTabs, activeKey: nextKey } = openOrActivateTab(tabs, { kind: 'player', id: String(joueur.id), nom: joueur.nom, equipe: joueur.equipe, position: joueur.position, numero: joueur.numero });
    setTabs(nextTabs); setActiveKey(nextKey);
    setShowWatchlistDrawer(false);
  }

  function openTeamTab(abbrev, standingsRow) {
    const row = standingsRow || classement.find(e => e.teamAbbrev?.default === abbrev);
    const nom = row?.teamName?.default || row?.teamCommonName?.default || abbrev;
    const { tabs: nextTabs, activeKey: nextKey } = openOrActivateTab(tabs, { kind: 'team', id: abbrev, nom, equipe: abbrev });
    setTabs(nextTabs); setActiveKey(nextKey);
    setShowWatchlistDrawer(false);
  }

  // Ouvre (ou active) l'onglet matchup d'un match : depuis le calendrier par defaut ou
  // "Matchs a venir" dans la recherche.
  function openMatchTab(match) {
    const { tabs: nextTabs, activeKey: nextKey } = openOrActivateTab(tabs, buildMatchTab(match));
    setTabs(nextTabs); setActiveKey(nextKey);
    setShowWatchlistDrawer(false);
  }

  function onOpenWatchlistItem(item) {
    if (item.kind === 'team') openTeamTab(item.ref_id);
    else openPlayerTab({ id: item.ref_id, nom: item.label, equipe: item.equipe, position: '', numero: '' });
  }

  function onOpenWatchlistMatchTonight(match) {
    setPendingFocusMatchId(String(match.id));
    setShowWatchlistDrawer(false);
  }

  async function toggleFavorite(kind, refId) {
    if (!utilisateur?.id) return;
    const existant = watchlist.find(w => w.kind === kind && w.ref_id === refId);
    if (existant) {
      await supabase.from('watchlist_items').delete().eq('id', existant.id);
    } else {
      await supabase.from('watchlist_items').insert({ user_id: utilisateur.id, kind, ref_id: refId });
    }
  }

  async function removeFavorite(item) {
    await supabase.from('watchlist_items').delete().eq('id', item.id);
  }

  const activeTab = tabs.find(tb => tabKey(tb) === activeKey) || null;
  const isActiveFavorite = activeTab ? watchlist.some(w => w.kind === activeTab.kind && w.ref_id === String(activeTab.id)) : false;

  function closeTab(key) {
    const { tabs: nextTabs, activeKey: nextKey } = closeAnalyseTab(tabs, activeKey, key);
    setTabs(nextTabs); setActiveKey(nextKey);
  }

  let panneauCentral;
  if (!activeTab) {
    panneauCentral = (
      <AnalyseCalendarDefault
        t={t}
        onOpenMatch={openMatchTab}
        classement={classement}
        lineupDF={lineupDF}
        seasonId={seasonId}
        watchlist={watchlist}
        isMobile={isMobile}
        isDesktopWide={isDesktopWide}
        pendingFocusMatchId={pendingFocusMatchId}
        onConsumedFocus={() => setPendingFocusMatchId(null)}
      />
    );
  } else if (activeTab.kind === 'player') {
    panneauCentral = (
      <FicheJoueur
        key={tabKey(activeTab)}
        joueur={activeTab}
        onBack={() => closeTab(tabKey(activeTab))}
        onSelectTeam={(abbrev) => openTeamTab(abbrev)}
        isFavorite={isActiveFavorite}
        onToggleFavorite={utilisateur?.id ? toggleFavorite : undefined}
      />
    );
  } else if (activeTab.kind === 'match') {
    panneauCentral = (
      <MatchupPanel
        key={tabKey(activeTab)}
        t={t}
        matchTab={activeTab}
        classement={classement}
        lineupDF={lineupDF}
        seasonId={seasonId}
        onSelectTeam={(abbrev) => openTeamTab(abbrev)}
        onSelectJoueur={(j) => openPlayerTab(j)}
        onBack={() => closeTab(tabKey(activeTab))}
        watchlist={watchlist}
        onToggleFavorite={utilisateur?.id ? toggleFavorite : undefined}
        vue={vueParOnglet[tabKey(activeTab)] || 'equipes'}
        onChangeVue={(v) => setVueParOnglet(prev => ({ ...prev, [tabKey(activeTab)]: v }))}
      />
    );
  } else {
    const equipeRow = classement.find(e => e.teamAbbrev?.default === activeTab.id);
    panneauCentral = equipeRow ? (
      <FicheEquipe
        key={tabKey(activeTab)}
        equipe={equipeRow}
        equipeAdverse={null}
        classement={classement}
        onBack={() => closeTab(tabKey(activeTab))}
        onSelectJoueur={(j) => openPlayerTab(j)}
        lineupDF={lineupDF}
        saison={construireSaisonReg(seasonId)}
        isFavorite={isActiveFavorite}
        onToggleFavorite={utilisateur?.id ? toggleFavorite : undefined}
      />
    ) : (
      <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--c-555)' }}>{t('analyse_loading')}</div>
    );
  }

  const shellClass = isDesktopWide ? 'analyse-shell analyse-shell-desktop' : isTablet ? 'analyse-shell analyse-shell-tablet' : 'analyse-shell analyse-shell-mobile';

  return (
    <div style={{ padding: isMobile ? '12px' : '0' }}>
      <div className={shellClass}>
        {!isMobile && (
          <div className="analyse-col-watchlist">
            <WatchlistPanel t={t} watchlist={watchlist} formeCache={formeCache} onOpen={onOpenWatchlistItem} onRemove={removeFavorite} matchsAujourdhui={matchsAujourdhui} onOpenMatchTonight={onOpenWatchlistMatchTonight} />
          </div>
        )}

        <div className="analyse-col-main">
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap' }}>
            <AnalyseSearchBar t={t} classement={classement} seasonId={seasonId} onOpenPlayer={openPlayerTab} onOpenTeam={openTeamTab} onOpenUpcomingMatch={openMatchTab} />
            {isMobile && (
              <button onClick={() => setShowWatchlistDrawer(true)} style={{ minHeight: '44px', padding: '0 12px', backgroundColor: 'var(--c-111)', border: '1px solid var(--c-222)', borderRadius: '10px', color: 'var(--c-888)', cursor: 'pointer', fontSize: '12px' }}>⭐ {watchlist.length}</button>
            )}
          </div>
          <div style={{ marginBottom: '12px' }}>
            <AnalyseTabsBar t={t} tabs={tabs} activeKey={activeKey} onActivate={setActiveKey} onClose={closeTab} />
          </div>
          {panneauCentral}
        </div>
      </div>

      {showWatchlistDrawer && (
        <AnalyseDrawer t={t} onClose={() => setShowWatchlistDrawer(false)}>
          <WatchlistPanel t={t} watchlist={watchlist} formeCache={formeCache} onOpen={onOpenWatchlistItem} onRemove={removeFavorite} matchsAujourdhui={matchsAujourdhui} onOpenMatchTonight={onOpenWatchlistMatchTonight} />
        </AnalyseDrawer>
      )}
    </div>
  );
}

function AnalysesRecherche() {
  const isMobile = useIsMobile();
  const [joueurSelectionne, setJoueurSelectionne] = useState(null);
  const padding = isMobile ? '16px' : '32px';
  const maxWidth = isMobile ? '100%' : '1000px';

  return (
    <div style={{ padding: padding, maxWidth: maxWidth, margin: '0 auto' }}>
      {joueurSelectionne ? (
        <FicheJoueur joueur={joueurSelectionne} onBack={() => setJoueurSelectionne(null)} />
      ) : (
        <PageStatsJoueurs onSelectJoueur={setJoueurSelectionne} />
      )}
    </div>
  );
}

// Overlay de recherche global (style Wealthsimple) : barre de recherche + pills de filtres
// (Attaquants/Défenseurs/Gardiens/Équipes) + sous-filtre équipe. Sans recherche/filtre actif,
// affiche le hub Stats existant (StatsHub, via <Analyses/>) tel quel — code non supprimé, déplacé ici.
const ORDRE_DIVISIONS = ['Metropolitan', 'Atlantic', 'Central', 'Pacific'];

// Classement complet (non tronque) d'une categorie de joueurs pour une saison/equipe donnees.
// Sans teamAbbrev : jusqu'a 100 joueurs tries (large marge pour isoler le vrai top 10 par position
// apres filtrage cote client). Avec teamAbbrev : l'API filtre deja sur l'equipe (effectif complet).
async function fetchClassementPosition(categorie, teamAbbrev, seasonId) {
  if (categorie === 'gardiens') {
    const cayenneExp = buildCayenneExp({ seasonId, gameType: 2, teamAbbrev });
    const url = getStatsRestUrl(`https://api.nhle.com/stats/rest/en/goalie/summary?cayenneExp=${encodeURIComponent(cayenneExp)}&sort=wins&dir=DESC&start=0&limit=100`);
    console.log('[Recherche] gardiens -> fetch', url);
    const res = await fetch(url);
    if (!res.ok) {
      console.error('[Recherche] gardiens -> HTTP', res.status, res.statusText);
      throw new Error(`goalie/summary HTTP ${res.status}`);
    }
    const data = await res.json();
    console.log('[Recherche] gardiens -> reponse brute', data);
    if (data.error) {
      console.error('[Recherche] gardiens -> erreur proxy', data.error);
      throw new Error(data.error);
    }
    let pool = data.data || [];
    pool = pool.filter(g => (g.gamesPlayed || 0) >= 1);
    const tries = [...pool].sort((a, b) => (b.wins ?? 0) - (a.wins ?? 0));
    console.log('[Recherche] gardiens -> pool', pool.length, 'resultats finaux', tries.length);
    return tries.map(g => {
      const eq = (g.teamAbbrevs || '').split(',')[0].trim();
      const svp = g.savePct != null ? (g.savePct * 100).toFixed(1) : '-';
      return { id: g.playerId, nom: g.goalieFullName, equipe: eq, position: 'G', numero: '', photo: playerPhotoUrl(seasonId, eq, g.playerId, { goalie: true }), statText: `${g.wins ?? 0}V · ${g.losses ?? 0}D · ${g.shutouts ?? 0}BL · ${svp}%` };
    });
  }
  const cayenneExp = buildCayenneExp({ seasonId, gameType: 2, teamAbbrev });
  const url = getStatsRestUrl(`https://api.nhle.com/stats/rest/en/skater/summary?cayenneExp=${encodeURIComponent(cayenneExp)}&sort=points&dir=DESC&start=0&limit=100`);
  const res = await fetch(url);
  if (!res.ok) {
    console.error('[Recherche] skaters -> HTTP', res.status, res.statusText);
    throw new Error(`skater/summary HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data.error) {
    console.error('[Recherche] skaters -> erreur proxy', data.error);
    throw new Error(data.error);
  }
  const tous = (data.data || []).map(j => {
    const eq = (j.teamAbbrevs || '').split(',')[0].trim();
    return { id: j.playerId, nom: j.skaterFullName, equipe: eq, position: j.positionCode, numero: '', photo: playerPhotoUrl(seasonId, eq, j.playerId), statText: `${j.goals ?? 0}B · ${j.assists ?? 0}P · ${j.points ?? 0}PTS` };
  });
  return categorie === 'defenseurs' ? tous.filter(j => j.position === 'D') : tous.filter(j => j.position !== 'D');
}

function RechercheOverlay({ onClose, onSelectPlayer, onSelectTeam }) {
  const isMobile = useIsMobile();
  const seasonId = useSaisonCourante();
  const [query, setQuery] = useState('');
  const [categorie, setCategorie] = useState(null); // null (= 3 sections par defaut) | 'attaquants' | 'defenseurs' | 'gardiens' | 'equipes'
  const [equipeFiltre, setEquipeFiltre] = useState('ALL');
  const [resultatsRecherche, setResultatsRecherche] = useState([]);
  const [chargementRecherche, setChargementRecherche] = useState(false);
  const [top10, setTop10] = useState([]);
  const [chargementTop10, setChargementTop10] = useState(false);
  const [standings, setStandings] = useState([]);
  const [chargementStandings, setChargementStandings] = useState(false);
  const [skatersFull, setSkatersFull] = useState([]);
  const [chargementEquipe, setChargementEquipe] = useState(false);
  const debounceRef = useRef(null);
  const inputRef = useRef(null);

  const rechercheActive = query.trim().length >= 2;
  const equipeChoisie = equipeFiltre !== 'ALL' ? equipeFiltre : null;
  const categorieEffective = categorie || 'attaquants'; // sans filtre actif : top 10 attaquants par defaut

  useEffect(() => {
    function onKeyDown(e) { if (e.key === 'Escape') onClose(); }
    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    if (inputRef.current) inputRef.current.focus();
    return () => { window.removeEventListener('keydown', onKeyDown); document.body.style.overflow = ''; };
  }, [onClose]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = query.trim();
    if (q.length < 2) { setResultatsRecherche([]); return; }
    debounceRef.current = setTimeout(async () => {
      setChargementRecherche(true);
      try {
        const res = await fetch(`https://search.d3.nhle.com/api/v1/search/player?culture=fr-CA&limit=30&q=${encodeURIComponent(q)}&active=true`);
        const data = await res.json();
        setResultatsRecherche(data || []);
      } catch { setResultatsRecherche([]); }
      setChargementRecherche(false);
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  // Aucun filtre actif = top 10 Attaquants par defaut. Pill Attaquants/Defenseurs/Gardiens actif :
  // top 10 ligue si aucune equipe choisie, ou effectif complet (tous les joueurs de la position pour
  // cette equipe) trie, si une equipe est choisie.
  useEffect(() => {
    if (rechercheActive || categorie === 'equipes') return;
    let annule = false;
    (async () => {
      setChargementTop10(true);
      try {
        const liste = await fetchClassementPosition(categorieEffective, equipeChoisie, seasonId);
        if (!annule) setTop10(equipeChoisie ? liste : liste.slice(0, 10));
      } catch (err) {
        console.error('[Recherche] echec chargement classement', categorieEffective, err);
        if (!annule) setTop10([]);
      }
      if (!annule) setChargementTop10(false);
    })();
    return () => { annule = true; };
  }, [categorieEffective, categorie, equipeChoisie, rechercheActive, seasonId]);

  // Classement par division pour le filtre Equipes.
  useEffect(() => {
    if (categorie !== 'equipes' || standings.length > 0) return;
    let annule = false;
    (async () => {
      setChargementStandings(true);
      try {
        const res = await fetch(getUrl('standings/now'));
        const data = await res.json();
        if (!annule) setStandings(data.standings || []);
      } catch { if (!annule) setStandings([]); }
      if (!annule) setChargementStandings(false);
    })();
    return () => { annule = true; };
  }, [categorie, standings.length]);

  async function assurerSkatersFull() {
    if (skatersFull.length > 0) return skatersFull;
    const cayenne = encodeURIComponent(`seasonId=${seasonId} and gameTypeId=2`);
    const pages = await Promise.all([0, 100, 200].map(start =>
      fetch(getStatsRestUrl(`https://api.nhle.com/stats/rest/en/skater/summary?cayenneExp=${cayenne}&sort=points&dir=DESC&start=${start}&limit=100`)).then(r => r.json())
    ));
    const sk = pages.flatMap(p => p.data || []);
    setSkatersFull(sk);
    return sk;
  }

  async function handleTeamClick(entry) {
    setChargementEquipe(true);
    try {
      const sk = await assurerSkatersFull();
      onSelectTeam({ equipe: entry, skaters: sk });
    } catch {
      onSelectTeam({ equipe: entry, skaters: [] });
    }
    setChargementEquipe(false);
  }

  const resultatsRechercheFiltres = rechercheActive ? resultatsRecherche.filter(j => {
    const posOk = !categorie || categorie === 'equipes' ? true
      : categorie === 'gardiens' ? j.positionCode === 'G'
      : categorie === 'defenseurs' ? j.positionCode === 'D'
      : j.positionCode !== 'D' && j.positionCode !== 'G';
    const eqOk = equipeFiltre === 'ALL' || j.teamAbbrev === equipeFiltre;
    return posOk && eqOk;
  }).map(j => ({ id: j.playerId, nom: j.name, equipe: j.teamAbbrev, position: j.positionCode, numero: j.sweaterNumber || '', photo: playerPhotoUrl(seasonIdDepuisDate(), j.teamAbbrev, j.playerId, { goalie: j.positionCode === 'G' }) })) : [];

  const q = query.trim().toLowerCase();
  const equipesParDivision = categorie === 'equipes'
    ? ORDRE_DIVISIONS.map(div => ({
        division: div,
        equipes: standings
          .filter(s => s.divisionName === div)
          .filter(s => !q || (s.teamAbbrev?.default || '').toLowerCase().includes(q) || (s.teamName?.default || '').toLowerCase().includes(q) || (s.teamCommonName?.default || '').toLowerCase().includes(q))
          .sort((a, b) => (b.points || 0) - (a.points || 0)),
      })).filter(d => d.equipes.length > 0)
    : [];

  const pills = [
    { id: 'attaquants', label: 'Attaquants' },
    { id: 'defenseurs', label: 'Défenseurs' },
    { id: 'gardiens', label: 'Gardiens' },
    { id: 'equipes', label: 'Équipes' },
  ];

  const ligneJoueur = (j, rang) => (
    <div key={j.id} onClick={() => onSelectPlayer(j)}
      style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', borderRadius: '10px', cursor: 'pointer' }}
      onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'}
      onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
    >
      {rang != null && <div style={{ width: '20px', textAlign: 'center', color: 'var(--c-555)', fontWeight: '700', fontSize: '13px', flexShrink: 0 }}>{rang}</div>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--c-white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{j.nom}</div>
        <div style={{ fontSize: '12px', color: 'var(--c-666)' }}>{j.equipe}{j.position ? ` · ${j.position}` : ''}</div>
      </div>
      {j.statText && (
        <div style={{ color: '#f97316', fontWeight: '700', fontSize: '12.5px', flexShrink: 0, whiteSpace: 'nowrap', textAlign: 'right' }}>{j.statText}</div>
      )}
    </div>
  );

  const ligneEquipe = (s) => {
    const abbrev = s.teamAbbrev?.default || '';
    const nom = s.teamName?.default || s.teamCommonName?.default || abbrev;
    return (
      <div key={abbrev} onClick={() => handleTeamClick(s)}
        style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', borderRadius: '10px', cursor: 'pointer' }}
        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'}
        onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--c-white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nom}</div>
          <div style={{ fontSize: '12px', color: 'var(--c-666)' }}>{s.wins ?? 0}-{s.losses ?? 0}-{s.otLosses ?? 0}</div>
        </div>
        <div style={{ color: '#f97316', fontWeight: '900', fontSize: '16px', flexShrink: 0 }}>{s.points ?? '-'}</div>
      </div>
    );
  };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 2000, display: 'flex', justifyContent: 'center', alignItems: isMobile ? 'stretch' : 'flex-start', padding: isMobile ? 0 : '60px 20px' }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ backgroundColor: 'var(--c-111)', border: isMobile ? 'none' : '1px solid var(--c-222)', borderRadius: isMobile ? 0 : '16px', width: '100%', maxWidth: '760px', maxHeight: isMobile ? '100vh' : '85vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.6)' }}>
        {/* Barre de recherche */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '16px 20px', borderBottom: '1px solid var(--c-222)' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--c-666)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <circle cx="11" cy="11" r="7" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Rechercher un joueur, une équipe..."
            style={{ flex: 1, backgroundColor: 'var(--c-1a1a1a)', border: '1px solid var(--c-2a2a2a)', borderRadius: '10px', padding: '12px 14px', color: 'var(--c-white)', fontSize: '15px', outline: 'none' }}
          />
          <button onClick={onClose} style={{ backgroundColor: 'transparent', border: 'none', color: 'var(--c-888)', fontSize: '20px', cursor: 'pointer', padding: '4px 8px', lineHeight: 1 }}>✕</button>
        </div>

        {/* Pills filtres */}
        <div style={{ display: 'flex', gap: '8px', padding: '14px 20px 0', flexWrap: 'wrap' }}>
          {pills.map(p => (
            <button key={p.id} onClick={() => setCategorie(categorie === p.id ? null : p.id)}
              style={{ padding: '9px 16px', minHeight: '44px', boxSizing: 'border-box', borderRadius: '20px', border: 'none', cursor: 'pointer', backgroundColor: categorie === p.id ? '#f97316' : 'var(--c-1a1a1a)', color: categorie === p.id ? 'white' : 'var(--c-888)', fontSize: '13px', fontWeight: categorie === p.id ? '700' : '500' }}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Sous-filtre equipe (32 equipes NHL), seulement pour Attaquants/Defenseurs/Gardiens */}
        {categorie && categorie !== 'equipes' && (
          <div style={{ padding: '10px 20px 0' }}>
            <DropdownPill
              label="Toutes les équipes"
              value={equipeFiltre}
              onChange={setEquipeFiltre}
              options={[{ value: 'ALL', label: 'Toutes les équipes' }, ...Object.keys(LOGOS_NHL).sort().map(a => ({ value: a, label: a }))]}
            />
          </div>
        )}

        {/* Contenu */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px 24px' }}>
          {rechercheActive ? (
            chargementRecherche ? <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Recherche...</p>
            : resultatsRechercheFiltres.length === 0 ? <p style={{ color: 'var(--c-444)', textAlign: 'center', padding: '40px 0' }}>Aucun résultat.</p>
            : resultatsRechercheFiltres.map(j => ligneJoueur(j, null))
          ) : categorie === 'equipes' ? (
            chargementStandings || chargementEquipe ? <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p>
            : equipesParDivision.length === 0 ? <p style={{ color: 'var(--c-444)', textAlign: 'center', padding: '40px 0' }}>Aucun résultat.</p>
            : equipesParDivision.map(d => (
              <div key={d.division} style={{ marginBottom: '18px' }}>
                <div style={{ fontSize: '11px', color: 'var(--c-555)', fontWeight: '700', letterSpacing: '0.5px', textTransform: 'uppercase', padding: '0 12px 8px' }}>{d.division}</div>
                {d.equipes.map(ligneEquipe)}
              </div>
            ))
          ) : (
            chargementTop10 ? <p style={{ color: 'var(--c-666)', textAlign: 'center', padding: '40px 0' }}>Chargement...</p>
            : top10.length === 0 ? <p style={{ color: 'var(--c-444)', textAlign: 'center', padding: '40px 0' }}>Aucun résultat.</p>
            : top10.map((j, i) => ligneJoueur(j, i + 1))
          )}
        </div>
      </div>
    </div>
  );
}

export {
  AnalysesRecherche, AnalysesFlux, RechercheOverlay, FicheJoueur, FicheJoueurStats, FicheEquipe, FicheEquipeWS, WS_THEME, useWSTheme,
  LOGOS_NHL, LOGOS_NHL_REAL, useIsMobile, useIsDesktopWide, getDateStr, useSaisonCourante, chargerProchaineSemaineAvecMatchs,
  formatSemaineDe, calculerFavoriMatch,
  tabKey, openOrActivateTab, closeAnalyseTab, moveActiveSearchIndex, buildSearchGroups,
  readAnalyseState, writeAnalyseState,
  buildMatchTab, aggregerTendanceEquipe,
  filtrerFaceAFace, formeSequence,
  matchEnDirect, matchTermine, matchConcerneWatchlist, trierMatchsParHeure, filtrerMatchsParStatut,
  trouverMatchDuSoirFavori, libellePeriode,
};
export default Analyses;
 