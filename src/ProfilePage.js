import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import { getT } from './i18n';
import { normalizeAllBets, computePeriodStats, signColor } from './bankrollCalc';
import { DemiCercleJauge } from './RankPage';

// ===================== Page Profil (refonte style Wealthsimple, 30 nov 2026) =====================
// Nouvelle page /profil, DISTINCTE des reglages (voir src/SettingsPage.js) -- affiche l'identite
// (avatar/initiales, prenom, @username) et des statistiques de lecture seule ("Mon activite"),
// jamais de champ editable ici (le crayon renvoie vers "Informations personnelles", dans
// Reglages). Memes fonctions de calcul que le reste de l'app (src/bankrollCalc.js, source unique
// de verite) -- jamais de recalcul parallele. Comptes archives exclus des stats, memes regles que
// l'accueil/PerformanceInsights (voir accountsNonArchivees ci-dessous).
export function ProfilePage({ utilisateur, lang = 'fr', onBack, onGoToSettings, onGoToPersonalInfo, onGoToRank }) {
  const t = getT(lang);
  const [profil, setProfil] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [paris, setParis] = useState([]);
  const [betsAuto, setBetsAuto] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [rang, setRang] = useState(null); // { visible, status, percentile } -- voir ci-dessous

  useEffect(() => {
    if (!utilisateur?.id) { setChargement(false); return undefined; }
    let annule = false;
    (async () => {
      const [pr, acc, pa, ba] = await Promise.all([
        supabase.from('profiles').select('first_name, last_name, username, avatar_url, leaderboard_visible').eq('id', utilisateur.id).single(),
        supabase.from('bankroll_accounts').select('id, archived_at').eq('user_id', utilisateur.id),
        supabase.from('paris').select('*').eq('user_id', utilisateur.id),
        supabase.from('bets_auto').select('*').eq('user_id', utilisateur.id),
      ]);
      if (annule) return;
      setProfil(pr.data || null);
      setAccounts(acc.data || []);
      setParis(pa.data || []);
      setBetsAuto(ba.data || []);
      setChargement(false);

      // Mini-carte "Betrics Rank" : apercu rapide (portee/metrique/periode par defaut), le detail
      // complet (onglets, autres metriques) vit sur /profil/rank (src/RankPage.js), jamais
      // duplique ici.
      if (pr.data?.leaderboard_visible) {
        const { data: res } = await supabase.rpc('get_my_rank', { p_scope: 'national', p_metric: 'roi', p_period: 'all' });
        if (!annule) setRang({ visible: true, status: res?.status, percentile: res?.percentile, betsNeeded: res?.bets_needed });
      } else if (!annule) {
        setRang({ visible: false });
      }
    })();
    return () => { annule = true; };
  }, [utilisateur?.id]);

  const accountsNonArchivees = useMemo(() => new Set(accounts.filter(a => !a.archived_at).map(a => a.id)), [accounts]);
  const allBets = useMemo(() => normalizeAllBets(paris, betsAuto), [paris, betsAuto]);
  const betsGlobal = useMemo(() => allBets.filter(b => accountsNonArchivees.has(b.accountId)), [allBets, accountsNonArchivees]);
  const stats = useMemo(() => computePeriodStats(betsGlobal, 'all'), [betsGlobal]);

  const prenom = profil?.first_name || '';
  const username = profil?.username || '';
  const initiales = (prenom || username || 'U').slice(0, 2).toUpperCase();

  if (chargement) {
    return <div style={{ minHeight: '60vh' }} />;
  }

  return (
    <div style={{ padding: '20px', maxWidth: '640px', margin: '0 auto', fontFamily: '-apple-system, sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '28px' }}>
        <button onClick={onBack} style={backBtnStyle}>{t('back_btn')}</button>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800', letterSpacing: '-0.5px' }}>{t('profile_title')}</h2>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '32px' }}>
        <div style={{ position: 'relative', marginBottom: '14px' }}>
          {profil?.avatar_url ? (
            <img src={profil.avatar_url} alt="" style={{ width: '88px', height: '88px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #f97316' }} />
          ) : (
            <div style={{ width: '88px', height: '88px', borderRadius: '50%', backgroundColor: 'var(--c-1a1a1a)', border: '3px solid #f97316', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px', fontWeight: '900', color: '#f97316' }}>{initiales}</div>
          )}
          <button onClick={onGoToPersonalInfo} aria-label={t('profile_edit_info')} title={t('profile_edit_info')}
            style={{ position: 'absolute', bottom: '-2px', right: '-2px', width: '30px', height: '30px', borderRadius: '50%', backgroundColor: '#f97316', border: '2px solid var(--c-080808)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <IconPencil size={14} color="white" />
          </button>
        </div>
        <h3 style={{ margin: '0 0 2px', fontSize: '19px', fontWeight: '800', color: 'var(--c-white)' }}>{prenom || t('profile_title')}</h3>
        {username && <p style={{ margin: 0, fontSize: '13px', color: 'var(--c-666)' }}>@{username}</p>}
      </div>

      <div style={carteStyle}>
        <p style={titreCarteStyle}>{t('profile_activity_title')}</p>
        {stats.decidedCount < 1 ? (
          <p style={{ margin: '4px 0 0', color: 'var(--c-555)', fontSize: '13px', lineHeight: 1.5 }}>{t('profile_activity_empty')}</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginTop: '10px' }}>
            <StatBloc label={t('profile_activity_bets')} valeur={String(stats.decidedCount)} />
            <StatBloc label={t('perf_roi')} valeur={`${stats.roi >= 0 ? '+' : ''}${stats.roi.toFixed(1)}%`} couleur={signColor(stats.roi)} />
            <StatBloc label={t('home_stat_win_rate')} valeur={`${stats.winRate}%`} />
          </div>
        )}
      </div>

      <button onClick={onGoToRank} style={{ ...carteStyle, marginTop: '16px', width: '100%', textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px', boxSizing: 'border-box' }}>
        <div style={{ flexShrink: 0, marginLeft: '-6px' }}>
          <DemiCercleJauge
            percentile={rang?.visible && rang.status === 'ok' && rang.percentile != null ? rang.percentile : 0}
            vide={!(rang?.visible && rang.status === 'ok' && rang.percentile != null)}
            taille={76}
          />
        </div>
        <div style={{ flex: 1 }}>
          <p style={titreCarteStyle}>{t('profile_rank_title')}</p>
          {rang?.visible && rang.status === 'ok' && rang.percentile != null ? (
            <p style={{ margin: '6px 0 0', fontSize: '18px', fontWeight: '800', color: 'var(--c-white)' }}>{t('rank_top_pct').replace('{pct}', rang.percentile)}</p>
          ) : rang?.visible && rang.status === 'not_enough_bets' ? (
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--c-555)', lineHeight: 1.5 }}>{t('rank_status_not_enough').replace('{n}', rang.betsNeeded)}</p>
          ) : rang?.visible && rang.status === 'cohort_too_small' ? (
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--c-555)', lineHeight: 1.5 }}>{t('rank_status_cohort_small')}</p>
          ) : rang?.visible ? (
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--c-555)', lineHeight: 1.5 }}>{t('profile_rank_view_cta')}</p>
          ) : (
            <p style={{ margin: '6px 0 0', fontSize: '13px', color: 'var(--c-555)', lineHeight: 1.5 }}>{t('profile_rank_join_cta_desc')}</p>
          )}
        </div>
        <IconChevronRight size={16} color="var(--c-666)" />
      </button>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '20px' }}>
        <RaccourciLigne icon={<IconGear size={16} color="var(--c-888)" />} label={t('menu_settings')} onClick={onGoToSettings} />
        <RaccourciLigne icon={<IconHelp size={16} color="var(--c-888)" />} label={t('profile_help')} onClick={() => { window.location.href = 'mailto:contact@betrics.ca'; }} />
      </div>
    </div>
  );
}

const backBtnStyle = { backgroundColor: 'transparent', border: '1px solid var(--c-222)', color: 'var(--c-666)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '13px' };
const carteStyle = { backgroundColor: 'var(--c-0d0d0d)', borderRadius: '20px', padding: '18px', border: '1px solid var(--c-161616)' };
const titreCarteStyle = { margin: 0, color: 'var(--c-555)', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.6px' };

function StatBloc({ label, valeur, couleur = 'var(--c-white)' }) {
  return (
    <div>
      <div style={{ fontSize: '18px', fontWeight: '800', color: couleur }}>{valeur}</div>
      <div style={{ fontSize: '11px', color: 'var(--c-666)', marginTop: '2px' }}>{label}</div>
    </div>
  );
}

function RaccourciLigne({ icon, label, onClick }) {
  return (
    <button onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: '12px', width: '100%', minHeight: '46px', padding: '12px 16px', backgroundColor: 'var(--c-0d0d0d)', border: '1px solid var(--c-161616)', borderRadius: '14px', cursor: 'pointer', boxSizing: 'border-box' }}
      onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-111)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'var(--c-0d0d0d)'}>
      {icon}
      <span style={{ fontSize: '14px', color: 'var(--c-white)', fontWeight: '600' }}>{label}</span>
      <span style={{ marginLeft: 'auto' }}><IconChevronRight size={14} color="var(--c-666)" /></span>
    </button>
  );
}

function IconPencil({ color = 'currentColor', size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function IconGear({ color = 'currentColor', size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

function IconHelp({ color = 'currentColor', size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.2a2.5 2.5 0 1 1 3.9 2.1c-.8.5-1.4 1-1.4 2.2" />
      <circle cx="12" cy="17" r="0.6" fill={color} stroke="none" />
    </svg>
  );
}

function IconChevronRight({ color = 'currentColor', size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}
