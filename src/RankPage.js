import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getT } from './i18n';
import { MaskedDots } from './MaskedDots';
import { minBetsForPeriod } from './rankConfig';

// ===================== Page Classement (style "Wealth rank", adapte -- 2 decembre 2026) =========
// Chaque utilisateur voit SA position (top X %, rang, evolution) -- AUCUNE liste d'autres
// utilisateurs, AUCUN pseudo d'autrui n'est jamais recu ni affiche ici : la RPC get_my_rank (voir
// supabase/migrations/20261202_rank.sql) ne retourne que des agregats concernant l'appelant.
// Participation facultative (profiles.leaderboard_visible, active depuis cette page OU depuis
// Reglages > Confidentialite -- src/SettingsPage.js). Route /parametres-like : /classement,
// controlee depuis src/App.js (irVersOnglet), jamais sa propre gestion d'URL ici.

const MASQUE_STORAGE_KEY = 'betrics_rank_hide_v1';
function lireMasque() {
  try { return window.localStorage.getItem(MASQUE_STORAGE_KEY) === '1'; } catch { return false; }
}
function ecrireMasque(v) {
  try { window.localStorage.setItem(MASQUE_STORAGE_KEY, v ? '1' : '0'); } catch { /* ignore */ }
}

// Donnees FICTIVES, clairement etiquetees a l'ecran -- jamais utilisees si NODE_ENV==='production'
// ou sans ?rankPreview=1 explicite dans l'URL (voir usePreviewActif ci-dessous).
const DONNEES_APERCU = {
  status: 'ok', rank: 412, participants: 1420, percentile: 29, my_value: 12.4, my_bets: 83,
  bets_needed: null, gap_to_next_tier: 0.8, change_since_yesterday: 6,
};

function previewActif() {
  if (process.env.NODE_ENV === 'production') return false;
  try { return new URLSearchParams(window.location.search).get('rankPreview') === '1'; } catch { return false; }
}

export function RankPage({ utilisateur, lang = 'fr', onBack, onOpenLegal }) {
  const t = getT(lang);
  const apercu = previewActif();
  const [profil, setProfil] = useState(null);
  const [chargementProfil, setChargementProfil] = useState(true);
  const [scope, setScope] = useState('national');
  const [metric, setMetric] = useState('roi');
  const [period, setPeriod] = useState('all');
  const [data, setData] = useState(null);
  const [chargementRpc, setChargementRpc] = useState(true);
  const [erreur, setErreur] = useState(false);
  const [masque, setMasque] = useState(() => lireMasque());
  const [activation, setActivation] = useState(false);

  useEffect(() => {
    if (!utilisateur?.id) { setChargementProfil(false); return undefined; }
    let annule = false;
    (async () => {
      const { data: pr } = await supabase.from('profiles').select('country, region, leaderboard_visible').eq('id', utilisateur.id).single();
      if (annule) return;
      setProfil(pr || null);
      setChargementProfil(false);
    })();
    return () => { annule = true; };
  }, [utilisateur?.id]);

  // Portee region indisponible (pas de region sur le profil) : jamais selectionnee.
  useEffect(() => {
    if (scope === 'region' && profil && !profil.region) setScope('national');
  }, [scope, profil]);

  useEffect(() => {
    if (apercu) { setData(DONNEES_APERCU); setChargementRpc(false); return undefined; }
    if (!utilisateur?.id || chargementProfil) return undefined;
    if (!profil?.leaderboard_visible) { setData(null); setChargementRpc(false); return undefined; }
    let annule = false;
    setChargementRpc(true);
    setErreur(false);
    (async () => {
      const { data: res, error } = await supabase.rpc('get_my_rank', { p_scope: scope, p_metric: metric, p_period: period });
      if (annule) return;
      if (error) { setErreur(true); setChargementRpc(false); return; }
      setData(res);
      setChargementRpc(false);
    })();
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utilisateur?.id, chargementProfil, profil?.leaderboard_visible, scope, metric, period, apercu]);

  function toggleMasque() {
    setMasque(m => { ecrireMasque(!m); return !m; });
  }

  async function activerClassement() {
    if (!utilisateur?.id) return;
    setActivation(true);
    try {
      await supabase.from('profiles').upsert({ id: utilisateur.id, leaderboard_visible: true, leaderboard_opt_in_at: new Date().toISOString() });
      setProfil(p => ({ ...(p || {}), leaderboard_visible: true }));
    } finally {
      setActivation(false);
    }
  }

  const estUS = profil?.country === 'US';
  const zoneNationaleLabel = estUS ? t('profile_country_us') : t('profile_country_ca');
  const zoneRegionLabel = estUS ? t('rank_scope_region_us') : t('rank_scope_region_ca');
  const aUneRegion = !!profil?.region;

  if (chargementProfil) {
    return <div style={pageWrapStyle}><Header onBack={onBack} title={t('rank_title')} /><p style={{ color: 'var(--c-555)', fontSize: '13px' }}>{t('analyse_loading')}</p></div>;
  }

  return (
    <div style={pageWrapStyle}>
      <Header onBack={onBack} title={t('rank_title')} />
      {apercu && (
        <div style={{ marginBottom: '16px', padding: '8px 14px', borderRadius: '10px', backgroundColor: 'rgba(249,115,22,0.1)', border: '1px solid rgba(249,115,22,0.3)', color: '#f97316', fontSize: '12px', fontWeight: '700', textAlign: 'center' }}>
        {t('rank_preview_badge')}
        </div>
      )}

      {!profil?.leaderboard_visible && !apercu ? (
        <CarteRejoindre t={t} onActiver={activerClassement} enCours={activation} />
      ) : (
        <>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
            <Pilule actif={scope === 'national'} onClick={() => setScope('national')} label={zoneNationaleLabel} />
            {aUneRegion && <Pilule actif={scope === 'region'} onClick={() => setScope('region')} label={zoneRegionLabel} />}
          </div>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
            <Pilule actif={metric === 'roi'} onClick={() => setMetric('roi')} label={t('perf_roi')} secondaire />
            <Pilule actif={metric === 'win_rate'} onClick={() => setMetric('win_rate')} label={t('home_stat_win_rate')} secondaire />
            <span style={{ flex: 1 }} />
            <Pilule actif={period === '30d'} onClick={() => setPeriod('30d')} label={t('rank_period_30d')} secondaire />
            <Pilule actif={period === 'all'} onClick={() => setPeriod('all')} label={t('rank_period_all')} secondaire />
          </div>

          {chargementRpc ? (
            <div style={carteStyle}><p style={{ color: 'var(--c-555)', fontSize: '13px', margin: 0 }}>{t('analyse_loading')}</p></div>
          ) : erreur ? (
            <div style={carteStyle}><p style={{ color: '#ef4444', fontSize: '13px', margin: 0 }}>{t('rank_error')}</p></div>
          ) : (
            <RankContenu t={t} lang={lang} data={data} zoneLabel={scope === 'region' ? zoneRegionLabel : zoneNationaleLabel}
              metric={metric} masque={masque} onToggleMasque={toggleMasque} period={period} />
          )}
        </>
      )}

      <p style={{ margin: '24px 0 6px', fontSize: '12px', color: 'var(--c-555)', lineHeight: 1.6 }}>{t('rank_explain')}</p>
      <p style={{ margin: 0, fontSize: '12px', color: 'var(--c-555)', lineHeight: 1.6 }}>
        {t('rank_responsible')}{' '}
        <button type="button" onClick={() => onOpenLegal && onOpenLegal('terms')} style={lienBtnStyle}>{t('rank_responsible_link')}</button>
      </p>
    </div>
  );
}

function RankContenu({ t, lang, data, zoneLabel, metric, masque, onToggleMasque, period }) {
  if (!data) return null;
  const metricLabel = metric === 'roi' ? t('perf_roi') : t('home_stat_win_rate');
  const pct = data.percentile != null ? Math.max(1, Math.min(100, data.percentile)) : null;

  return (
    <>
      <div style={{ ...carteStyle, textAlign: 'center', position: 'relative' }}>
        <button type="button" onClick={onToggleMasque} aria-label={masque ? t('rank_show_numbers') : t('rank_hide_numbers')} title={masque ? t('rank_show_numbers') : t('rank_hide_numbers')}
          style={{ position: 'absolute', top: '14px', right: '14px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-666)' }}>
          <IconEye barre={masque} />
        </button>
        {pct != null ? (
          <>
            <p style={{ margin: '4px 0 16px', fontSize: '15px', fontWeight: '700', color: 'var(--c-white)' }}>
              {t('rank_headline').replace('{pct}', pct).replace('{zone}', zoneLabel)}
            </p>
            <DemiCercleJauge percentile={pct} />
          </>
        ) : (
          <p style={{ margin: '12px 0', color: 'var(--c-555)', fontSize: '13px' }}>{t('rank_no_data')}</p>
        )}
      </div>

      {data.status === 'ok' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '14px' }}>
          <div style={carteStyle}>
            <p style={titreCarteStyle}>{t('rank_card_rank_title')}</p>
            <p style={{ margin: '8px 0 0', fontSize: '20px', fontWeight: '800', color: 'var(--c-white)' }}>
              {masque ? <MaskedDots t={t} /> : `#${formatNombre(data.rank, lang)} ${t('rank_sur')} ${formatNombre(data.participants, lang)}`}
            </p>
          </div>
          <div style={carteStyle}>
            <p style={titreCarteStyle}>{t('rank_card_yesterday_title')}</p>
            <p style={{ margin: '8px 0 0', fontSize: '20px', fontWeight: '800', color: changeColor(data.change_since_yesterday) }}>
              {masque ? <MaskedDots t={t} /> : formatChange(data.change_since_yesterday, t)}
            </p>
          </div>
        </div>
      )}

      <div style={{ ...carteStyle, marginTop: '14px' }}>
        {data.status === 'ok' ? (
          data.gap_to_next_tier != null ? (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--c-ccc)', lineHeight: 1.6 }}>
              {t('rank_status_ok_gap').replace('{gap}', masque ? '—' : formatNombre(data.gap_to_next_tier, lang)).replace('{metric}', metricLabel).replace('{pct}', pct - 1)}
            </p>
          ) : (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--c-ccc)', lineHeight: 1.6 }}>{t('rank_status_ok_top1')}</p>
          )
        ) : data.status === 'not_enough_bets' ? (
          <BarreProgression t={t} myBets={data.my_bets} betsNeeded={data.bets_needed} period={period} />
        ) : data.status === 'cohort_too_small' ? (
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--c-ccc)', lineHeight: 1.6 }}>{t('rank_status_cohort_small')}</p>
        ) : null}
      </div>
    </>
  );
}

function BarreProgression({ t, myBets, betsNeeded, period }) {
  const total = minBetsForPeriod(period);
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round(100 * (myBets || 0) / total))) : 0;
  return (
    <div>
      <p style={{ margin: '0 0 10px', fontSize: '13px', color: 'var(--c-ccc)', lineHeight: 1.6 }}>
        {t('rank_status_not_enough').replace('{n}', betsNeeded)}
      </p>
      <div style={{ height: '8px', borderRadius: '6px', backgroundColor: 'var(--c-1a1a1a)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, borderRadius: '6px', background: 'linear-gradient(90deg, #fb923c, #f97316)' }} />
      </div>
    </div>
  );
}

function CarteRejoindre({ t, onActiver, enCours }) {
  return (
    <div style={carteStyle}>
      <p style={titreCarteStyle}>{t('rank_join_title')}</p>
      <p style={{ margin: '8px 0 16px', fontSize: '13px', color: 'var(--c-ccc)', lineHeight: 1.6 }}>{t('settings_privacy_toggle_desc')}</p>
      <button type="button" onClick={onActiver} disabled={enCours}
        style={{ padding: '12px 20px', borderRadius: '12px', border: 'none', cursor: enCours ? 'default' : 'pointer', backgroundColor: '#f97316', color: 'white', fontSize: '14px', fontWeight: '700', opacity: enCours ? 0.7 : 1 }}>
        {enCours ? t('saving_text') : t('rank_join_cta')}
      </button>
    </div>
  );
}

function DemiCercleJauge({ percentile }) {
  const r = 80;
  const cx = 100;
  const cy = 95;
  const circonference = Math.PI * r;
  const rempli = Math.max(0, Math.min(100, 100 - percentile));
  const dash = (rempli / 100) * circonference;
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  return (
    <div style={{ position: 'relative', width: '200px', margin: '0 auto' }}>
      <svg viewBox="0 0 200 105" width="200" height="105">
        <defs>
          <linearGradient id="rankJaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#fdba74" />
            <stop offset="100%" stopColor="#f97316" />
          </linearGradient>
        </defs>
        <path d={arc} fill="none" stroke="var(--c-1a1a1a)" strokeWidth="16" strokeLinecap="round" />
        <path d={arc} fill="none" stroke="url(#rankJaugeGradient)" strokeWidth="16" strokeLinecap="round"
          strokeDasharray={`${dash} ${circonference}`} />
      </svg>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: '2px', textAlign: 'center' }}>
        <span style={{ fontSize: '30px', fontWeight: '900', color: 'var(--c-white)' }}>{percentile}%</span>
      </div>
    </div>
  );
}

function Pilule({ actif, onClick, label, secondaire }) {
  return (
    <button type="button" onClick={onClick}
      style={{
        padding: secondaire ? '7px 14px' : '9px 16px', borderRadius: '20px', border: '1px solid ' + (actif ? '#f97316' : 'var(--c-222)'),
        backgroundColor: actif ? 'rgba(249,115,22,0.12)' : 'var(--c-0d0d0d)', color: actif ? '#f97316' : 'var(--c-888)',
        fontSize: secondaire ? '12px' : '13px', fontWeight: '700', cursor: 'pointer',
      }}>
      {label}
    </button>
  );
}

function Header({ onBack, title }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
      <button onClick={onBack} style={{ backgroundColor: 'transparent', border: '1px solid var(--c-222)', color: 'var(--c-666)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '13px' }}>←</button>
      <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800', letterSpacing: '-0.5px' }}>{title}</h2>
    </div>
  );
}

function IconEye({ barre, color = 'currentColor', size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.5 12S5 5 12 5s10.5 7 10.5 7-3.5 7-10.5 7S1.5 12 1.5 12Z" />
      <circle cx="12" cy="12" r="3" />
      {barre && <line x1="2" y1="21" x2="22" y2="3" />}
    </svg>
  );
}

function changeColor(change) {
  if (change == null) return 'var(--c-555)';
  if (change > 0) return '#22c55e';
  if (change < 0) return '#ef4444';
  return 'var(--c-white)';
}

function formatChange(change, t) {
  if (change == null) return t('rank_card_yesterday_none');
  if (change === 0) return '0';
  return change > 0 ? `↑ ${change}` : `↓ ${Math.abs(change)}`;
}

function formatNombre(n, lang = 'fr') {
  if (n == null) return '—';
  const locale = lang === 'fr' ? 'fr-CA' : 'en-CA';
  try { return n.toLocaleString(locale); } catch { return String(n); }
}

const pageWrapStyle = { padding: '20px', maxWidth: '560px', margin: '0 auto', fontFamily: '-apple-system, sans-serif' };
const carteStyle = { backgroundColor: 'var(--c-0d0d0d)', borderRadius: '20px', padding: '18px', border: '1px solid var(--c-161616)' };
const titreCarteStyle = { margin: 0, color: 'var(--c-555)', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.6px' };
const lienBtnStyle = { background: 'none', border: 'none', color: 'var(--c-666)', textDecoration: 'underline', cursor: 'pointer', fontSize: '12px', padding: 0 };
