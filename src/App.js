import React, { useState, useEffect, useRef } from 'react';
import BetsPage from './Bets';
import Auth from './Auth';
import PublicSite from './PublicSite';
import { AnalysesFlux, RechercheOverlay, FicheJoueurStats, FicheEquipeWS, WS_THEME, useWSTheme, useIsMobile } from './Analyses';
import { PlayerHelmet } from './BrandAssets';
import { useSaisonCourante } from './season';
import ModelesFlux from './Modeles';
import PoolHub from './Pool';
import { HomeDashboard } from './Home';
import { PerformanceInsights } from './PerformanceInsights';
import { WealthsimpleChart } from './WealthsimpleChart';
import { supabase } from './supabase';
import { getT } from './i18n';
import { BottomSheet } from './BottomSheet';
import { BankrollPage } from './Bankroll';
import { OnboardingFlow, readLocalOnboardingAnswers, clearLocalOnboardingAnswers } from './Onboarding';
import { ONBOARDING_ENABLED } from './onboardingConfig';
import { ACCOUNT_KIND_OPTIONS } from './AddAccountBody';
import LegalPage, { legalPageMeta } from './LegalPage';
import { useDocumentMeta } from './useDocumentMeta';
import ProfileSetup from './ProfileSetup';
import { PROFILE_SETUP_ENABLED } from './profileConfig';
import GuidedOnboarding from './GuidedOnboarding';
import { readGuidedOnboardingAnswers, clearGuidedOnboardingAnswers, ecrireProfilEtTerminerOnboarding } from './guidedOnboardingStorage';
import DeleteAccountModal from './DeleteAccountModal';
import { PreferencesProvider, usePreferences } from './PreferencesContext';
import { SettingsPage } from './SettingsPage';
import { ProfilePage } from './ProfilePage';
import { RankPage } from './RankPage';
import { TwoFactorChallenge } from './TwoFactorChallenge';
import { Header as SettingsHeader, carteStyle, titreCarteStyle } from './settingsShared';
import { isWaitlistModeEnabled } from './securityConfig';
import WaitlistPage from './WaitlistPage';
import RewardsTermsPage from './RewardsTermsPage';
import { readStoredReferralCode, clearStoredReferralCode } from './referralConfig';
// useIsAdmin vit dans son propre fichier (18 decembre 2026) pour que src/featureFlags.js:
// useFeature() puisse l'utiliser sans creer de cycle d'import avec App.js -- re-exporte plus bas
// pour que les imports existants (`import { useIsAdmin } from './App'`) continuent de fonctionner.
import { useIsAdmin } from './useIsAdmin';
import { isFeatureEnabled } from './featureFlags';
// ===================== Navigation de l'app (extrait dans src/AppNav.js le 16 decembre 2026) ======
// Icones + ProfileMenuButton/AdminPreviewBadge/AppSidebar/BottomNav/MoreSheet/MobileTopBar --
// extraits dans leur propre fichier (meme raison que src/useIsAdmin.js juste au-dessus) pour que
// src/GuidedOnboarding.js puisse monter la VRAIE sidebar/navigation dans son apercu de dashboard
// SANS creer de cycle d'import avec App.js (qui importe lui-meme GuidedOnboarding.js).
// Re-exporte plus bas pour que les imports existants (`import { AppSidebar } from './App'`, voir
// les tests) continuent de fonctionner.
import {
  AdminPreviewBadge, SIDEBAR_WIDTH_COMPACT, AppSidebar, BottomNav, MoreSheet,
  IconHamburgerMenu, MOBILE_TOPBAR_HEIGHT, MobileTopBar, ProfileMenuButton,
  IconHome, IconSearch, IconBarChart, IconTicket, IconWallet, IconStar,
} from './AppNav';

export { useIsAdmin };
export {
  AdminPreviewBadge, SIDEBAR_WIDTH_COMPACT, AppSidebar, BottomNav, MoreSheet,
  IconHamburgerMenu, MOBILE_TOPBAR_HEIGHT, MobileTopBar, ProfileMenuButton,
};

// Dernier sous-onglet utilise dans Analyses (Matchs/Modeles, voir le controle segmente dans
// App()) -- try/catch systematique, meme convention que readHideAmounts/writeHideAmounts
// (src/Home.js) : jamais bloquant si localStorage est indisponible, juste perdu pour la
// session suivante (repli silencieux sur "matchs").
const STATS_SOUS_ONGLET_KEY = 'betrics_stats_sous_onglet';

function lireStatsSousOnglet() {
  try { return window.localStorage.getItem(STATS_SOUS_ONGLET_KEY) === 'modeles' ? 'modeles' : 'matchs'; } catch { return 'matchs'; }
}

function ecrireStatsSousOnglet(valeur) {
  try { window.localStorage.setItem(STATS_SOUS_ONGLET_KEY, valeur); } catch { /* ignore */ }
}

// Page /admin (refonte du 14 decembre 2026) : titre "Admin" + fleche retour standard (voir
// settingsShared.Header), puis des cartes de chiffres (style des cartes de Reglages) alimentees
// par le RPC admin_overview() -- security definer, verifie is_admin() cote base (voir
// supabase/migrations/20261214_admin.sql), jamais de donnee individuelle. Aucun bouton
// d'ecriture sur cette page. Le contenu historique (methodologie des props, sources de donnees,
// changelog -- 01 a 05 plus bas) est conserve tel quel sous un trait fin, inchange par cette
// refonte.
// Methodologie de la "Qualite du matchup" (FicheMatchup) : documentation interne du calcul fait par
// predict_daily.py, avec les parametres du jour (K, echelle) lus dans predictions_latest.json.
function MethodologieMatchup() {
  const [params, setParams] = useState(null);
  useEffect(() => {
    let annule = false;
    if (typeof fetch !== 'function') return undefined;
    fetch('/data/predictions_latest.json')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (annule || !d) return;
        const m = (d.joueurs || []).find(j => j.matchup?.parametres)?.matchup;
        setParams(m ? { ...m.parametres, date: d.date, nb: (d.joueurs || []).length } : null);
      })
      .catch(() => {});
    return () => { annule = true; };
  }, []);

  const carte = { backgroundColor: 'var(--c-111)', borderRadius: '10px', padding: '14px 16px' };
  const etiquette = { fontSize: '11px', color: 'var(--c-555)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px' };
  const texte = { fontSize: '13px', color: 'var(--c-888)', lineHeight: '1.6' };
  const formule = { fontFamily: 'monospace', fontSize: '12px', color: '#f97316', backgroundColor: 'var(--c-0d0d0d)', borderRadius: '6px', padding: '6px 10px', marginTop: '6px', display: 'inline-block' };

  const etapes = [
    ['1 · Effet défensif de l’adversaire (prior)',
      'Les coefficients des régressions tirs et points (recalibrées chaque matin sur tous les matchs depuis 2025-2026) appliqués à l’écart entre l’adversaire et la moyenne de la ligue : tirs accordés/60, xGA/60 et PK %. Identique pour tous les joueurs qui affrontent cette équipe.',
      'prior = exp( Σ coef × (adversaire − ligue) )'],
    ['2 · Historique individuel face à face',
      'Pour chaque joueur : ce qu’il a réellement produit contre cet adversaire (O), comparé à ce qu’il aurait produit à son rythme contre les autres équipes pendant le même temps de glace (E). Données MoneyPuck, toutes situations, depuis 2025-2026.',
      'E = (production vs autres ÷ TOI vs autres) × TOI vs adversaire'],
    ['3 · Rétrécissement bayésien',
      'L’historique face à face est petit (quelques matchs par saison) : le ratio est tiré vers l’effet défensif. Peu de matchs → proche du prior ; beaucoup de matchs avec un écart répété → l’historique compte.',
      'ratio = (O + K × prior) ÷ (E + K)'],
    ['4 · K estimé chaque jour (empirique bayésien)',
      'Sur toutes les paires joueur-adversaire, on mesure la part des écarts O − E qui dépasse le hasard attendu (Poisson pour les points, binomiale négative pour les tirs). Bornes : 5 à 500. Un K élevé signifie que l’historique face à face prédit peu.',
      'τ² = Σ[(O − E)² − bruit] ÷ ΣE²   ·   K = 1 ÷ τ²'],
    ['5 · Deux composantes indépendantes',
      'Tirs (volume) et points (production). Buts et passes ne sont pas ajoutés séparément : ils sont déjà inclus dans les points et seraient comptés en double.',
      'effet = moyenne(ratio tirs, ratio points) − 1'],
    ['6 · Score 0-100',
      'L’échelle vaut 2 écarts-types des effets de toutes les paires joueur-adversaire observées (minimum 3 %), pour que les scores se répartissent réellement entre 0 et 100. 50 = matchup neutre.',
      'score = 50 + 50 × effet ÷ échelle   (borné 0-100)'],
  ];

  return (
    <div style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-161616)', padding: '24px', marginBottom: '16px' }}>
      <div style={{ fontSize: '11px', color: '#f97316', fontWeight: '600', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '16px' }}>05 · Qualité du matchup</div>
      <div style={{ ...texte, marginBottom: '16px' }}>
        Mesure si l&apos;adversaire du jour est favorable <strong style={{ color: 'var(--c-white)' }}>pour ce joueur en particulier</strong> : sa production
        attendue contre cette équipe par rapport à sa production contre les autres équipes. Calculé chaque matin par
        {' '}<span style={{ fontFamily: 'monospace' }}>predict_daily.py</span> (GitHub Actions, 10h20 UTC), écrit dans
        {' '}<span style={{ fontFamily: 'monospace' }}>predictions_latest.json</span> (champ <span style={{ fontFamily: 'monospace' }}>matchup</span>).
        N&apos;affecte pas les probabilités du match, qui sont déjà calculées contre l&apos;adversaire réel.
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', marginBottom: '16px' }}>
        {[
          ['K tirs', params?.K?.tirs != null ? params.K.tirs.toFixed(1) : '—'],
          ['K points', params?.K?.points != null ? params.K.points.toFixed(1) : '—'],
          ['Échelle', params?.echelle != null ? `±${(params.echelle * 100).toFixed(1)} %` : '—'],
          ['Joueurs projetés', params?.nb ?? '—'],
        ].map(([label, valeur]) => (
          <div key={label} style={carte}>
            <div style={etiquette}>{label}</div>
            <div style={{ fontSize: '24px', fontWeight: '800', color: '#f97316', letterSpacing: '-1px' }}>{valeur}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: '11px', color: 'var(--c-444)', marginBottom: '16px' }}>
        {params?.date ? `Paramètres du ${params.date}, recalculés à chaque exécution du pipeline.` : 'Paramètres indisponibles (aucun match aujourd’hui ou fichier absent).'}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
        {etapes.map(([titre, desc, f]) => (
          <div key={titre} style={carte}>
            <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--c-white)', marginBottom: '4px' }}>{titre}</div>
            <div style={texte}>{desc}</div>
            <div style={formule}>{f}</div>
          </div>
        ))}
      </div>

      <div style={{ fontSize: '13px', color: 'var(--c-555)', lineHeight: '1.6', borderTop: '1px solid var(--c-1a1a1a)', paddingTop: '12px' }}>
        <strong style={{ color: 'var(--c-888)' }}>Affichage :</strong> donut orange &lt; 40, jaune 40-60, vert &gt; 60 · « favorable » / « difficile » au-delà de ±1 % de production attendue.<br/>
        <strong style={{ color: 'var(--c-888)' }}>Sans historique :</strong> un joueur qui n&apos;a jamais affronté l&apos;équipe reçoit l&apos;effet défensif seul.<br/>
        <strong style={{ color: 'var(--c-888)' }}>Encadrés « En carrière face à… » :</strong> descriptifs (API NHL, toute la carrière), ils n&apos;entrent pas dans le score.
      </div>
    </div>
  );
}

function AdminPage({ lang = 'fr', onBack }) {
  const t = getT(lang);
  const [overview, setOverview] = useState(null);
  const [etat, setEtat] = useState('chargement'); // chargement | ok | erreur

  // ===================== Gestion de la liste d'attente (19 decembre 2026) =====================
  const [emailAApprouver, setEmailAApprouver] = useState('');
  const [approving, setApproving] = useState(false);
  const [approveMessage, setApproveMessage] = useState(null); // { type: 'ok'|'erreur', texte }
  const [confirmationToutApprouver, setConfirmationToutApprouver] = useState(false);
  const [approvingTout, setApprovingTout] = useState(false);

  function rechargerOverview(isAnnule = () => false) {
    setEtat('chargement');
    supabase.rpc('admin_overview').then(({ data, error }) => {
      if (isAnnule()) return;
      if (error || !data) { setEtat('erreur'); return; }
      setOverview(data);
      setEtat('ok');
    }).catch(() => { if (!isAnnule()) setEtat('erreur'); });
  }

  useEffect(() => {
    let annule = false;
    rechargerOverview(() => annule);
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function approuverUnCompte(e) {
    e.preventDefault();
    const courriel = emailAApprouver.trim();
    if (!courriel || approving) return;
    setApproving(true);
    setApproveMessage(null);
    const { error } = await supabase.rpc('admin_approve_user', { p_email: courriel });
    setApproving(false);
    if (error) {
      setApproveMessage({ type: 'erreur', texte: error.message?.includes('not_found') ? t('admin_approve_email_error_not_found') : t('admin_approve_email_error_generic') });
      return;
    }
    setApproveMessage({ type: 'ok', texte: t('admin_approve_email_success') });
    setEmailAApprouver('');
    rechargerOverview();
  }

  async function approuverToutLaListe() {
    setApprovingTout(true);
    const { data, error } = await supabase.rpc('admin_approve_all_waitlist');
    setApprovingTout(false);
    setConfirmationToutApprouver(false);
    if (error) { setApproveMessage({ type: 'erreur', texte: t('admin_approve_email_error_generic') }); return; }
    setApproveMessage({ type: 'ok', texte: t('admin_approve_all_success').replace('{count}', data?.approved_count ?? 0) });
    rechargerOverview();
  }

  const cartes = overview ? [
    [t('admin_overview_users'), overview.total_users],
    [t('admin_overview_signups_7d'), overview.signups_7d],
    [t('admin_overview_signups_30d'), overview.signups_30d],
    [t('admin_overview_bets_total'), overview.total_bets],
    [t('admin_overview_bets_7d'), overview.bets_7d],
    [t('admin_overview_pools'), overview.total_pools],
    [t('admin_overview_rank_opted_in'), overview.rank_opted_in_users],
    [t('admin_overview_waitlist'), overview.waitlist_count],
    [t('admin_overview_approved'), overview.approved_count],
  ] : [];

  return (
    <div style={{ padding: '40px 32px', maxWidth: '900px', margin: '0 auto', fontFamily: '-apple-system, sans-serif' }}>
      <SettingsHeader onBack={onBack} title={t('menu_admin')} />

      <div style={carteStyle}>
        <p style={titreCarteStyle}>{t('admin_overview_title')}</p>
        {etat === 'chargement' ? (
          <p style={{ margin: '12px 0 0', color: 'var(--c-555)', fontSize: '13px' }}>{t('admin_loading')}</p>
        ) : etat === 'erreur' ? (
          <p style={{ margin: '12px 0 0', color: '#ef4444', fontSize: '13px' }}>{t('admin_error')}</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px', marginTop: '12px' }}>
            {cartes.map(([label, valeur], i) => (
              <div key={i} style={{ backgroundColor: 'var(--c-111)', borderRadius: '10px', padding: '16px' }}>
                <div style={{ fontSize: '28px', fontWeight: '800', color: '#f97316', letterSpacing: '-1px' }}>{valeur ?? '—'}</div>
                <div style={{ fontSize: '12px', color: 'var(--c-555)', marginTop: '4px' }}>{label}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ ...carteStyle, marginTop: '16px' }}>
        <p style={titreCarteStyle}>{t('admin_approve_section_title')}</p>

        <form onSubmit={approuverUnCompte} style={{ display: 'flex', gap: '10px', marginTop: '12px', flexWrap: 'wrap' }}>
          <input
            type="email" value={emailAApprouver} onChange={e => setEmailAApprouver(e.target.value)}
            placeholder={t('admin_approve_email_placeholder')} aria-label={t('admin_approve_email_label')}
            style={{ flex: '1 1 220px', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--c-222)', backgroundColor: 'var(--c-0d0d0d)', color: 'var(--c-white)', fontSize: '14px' }}
          />
          <button type="submit" disabled={!emailAApprouver.trim() || approving} style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #f97316, #ea580c)', color: 'white', fontWeight: '700', fontSize: '14px', cursor: 'pointer', opacity: (!emailAApprouver.trim() || approving) ? 0.5 : 1 }}>
            {approving ? t('saving_text') : t('admin_approve_email_btn')}
          </button>
        </form>

        <div style={{ height: '1px', backgroundColor: 'var(--c-1e1e1e)', margin: '18px 0' }} />

        {!confirmationToutApprouver ? (
          <button type="button" onClick={() => setConfirmationToutApprouver(true)} style={{ padding: '10px 20px', borderRadius: '10px', border: '1px solid rgba(239,68,68,0.4)', backgroundColor: 'rgba(239,68,68,0.1)', color: '#ef4444', fontWeight: '700', fontSize: '14px', cursor: 'pointer' }}>
            {t('admin_approve_all_btn')}
          </button>
        ) : (
          <div>
            <p style={{ fontSize: '13px', color: 'var(--c-white)', marginBottom: '10px' }}>{t('admin_approve_all_confirm_prompt')}</p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" onClick={() => setConfirmationToutApprouver(false)} style={{ padding: '10px 20px', borderRadius: '10px', border: '1px solid var(--c-333)', backgroundColor: 'transparent', color: 'var(--c-888)', fontSize: '14px', cursor: 'pointer' }}>
                {t('admin_approve_all_cancel_btn')}
              </button>
              <button type="button" onClick={approuverToutLaListe} disabled={approvingTout} style={{ padding: '10px 20px', borderRadius: '10px', border: 'none', backgroundColor: '#ef4444', color: 'white', fontWeight: '700', fontSize: '14px', cursor: 'pointer', opacity: approvingTout ? 0.6 : 1 }}>
                {approvingTout ? t('saving_text') : t('admin_approve_all_confirm_btn')}
              </button>
            </div>
          </div>
        )}

        {approveMessage && (
          <p style={{ marginTop: '14px', fontSize: '13px', color: approveMessage.type === 'ok' ? '#4ade80' : '#ef4444' }} role="status">
            {approveMessage.texte}
          </p>
        )}
      </div>

      <div style={{ height: '1px', backgroundColor: 'var(--c-1e1e1e)', margin: '32px 0' }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '32px' }}>
        <div style={{ backgroundColor: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.3)', borderRadius: '8px', padding: '4px 12px' }}>
          <span style={{ color: '#f97316', fontSize: '11px', fontWeight: '600', letterSpacing: '1px' }}>INTERNAL</span>
        </div>
        <h1 style={{ margin: 0, fontSize: '22px', fontWeight: '800', letterSpacing: '-0.5px', color: 'var(--c-white)' }}>Betrics · Parameters & Methodology</h1>
      </div>

      <div style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-161616)', padding: '24px', marginBottom: '16px' }}>
        <div style={{ fontSize: '11px', color: '#f97316', fontWeight: '600', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '16px' }}>01 · Prop Probability Weighting</div>
        <div style={{ fontSize: '14px', color: 'var(--c-888)', lineHeight: '1.7', marginBottom: '16px' }}>
          Based on backtesting of 93 simulated NHL players across 5,766 observations (2024-25 season distributions). L5 is the strongest predictor in 9/10 cases.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '16px' }}>
          {[['L5', '45%', 'Most recent form — strongest predictor'], ['L10', '33%', 'Medium-term trend'], ['L20', '22%', 'Season consistency']].map(([label, weight, desc], i) => (
            <div key={i} style={{ backgroundColor: 'var(--c-111)', borderRadius: '10px', padding: '16px' }}>
              <div style={{ fontSize: '11px', color: 'var(--c-555)', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '1px' }}>{label}</div>
              <div style={{ fontSize: '28px', fontWeight: '800', color: '#f97316', letterSpacing: '-1px' }}>{weight}</div>
              <div style={{ fontSize: '12px', color: 'var(--c-555)', marginTop: '4px' }}>{desc}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: '13px', color: 'var(--c-555)', lineHeight: '1.6', borderTop: '1px solid var(--c-1a1a1a)', paddingTop: '12px' }}>
          <strong style={{ color: 'var(--c-888)' }}>Formula:</strong> P = (L5_rate x 0.45) + (L10_rate x 0.33) + (L20_rate x 0.22)<br/>
          <strong style={{ color: 'var(--c-888)' }}>Exception:</strong> Offensive defensemen use L10/L20 split (36%/35%).
        </div>
      </div>

      <div style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-161616)', padding: '24px', marginBottom: '16px' }}>
        <div style={{ fontSize: '11px', color: '#f97316', fontWeight: '600', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '16px' }}>02 · Props Analyzed</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[
            ['SOG', 'Shots on Goal', '1.5, 2.5, 3.5'],
            ['Goals', 'Goal scorer', '0.5'],
            ['Assists', 'Primary/secondary assist', '0.5'],
            ['Points', 'Goals + Assists', '0.5, 1.5'],
            ['PPP', 'Power Play Points', '0.5'],
          ].map(([stat, desc, lines], i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '12px', backgroundColor: 'var(--c-111)', borderRadius: '8px', padding: '10px 14px' }}>
              <div style={{ minWidth: '60px', fontWeight: '700', color: '#f97316', fontSize: '13px' }}>{stat}</div>
              <div style={{ flex: 1, fontSize: '13px', color: 'var(--c-888)' }}>{desc}</div>
              <div style={{ fontSize: '12px', color: 'var(--c-555)', fontFamily: 'monospace' }}>Lines: {lines}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-161616)', padding: '24px', marginBottom: '16px' }}>
        <div style={{ fontSize: '11px', color: '#f97316', fontWeight: '600', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '16px' }}>03 · Data Sources</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[
            ['NHL Official API', 'api-web.nhle.com/v1', 'Game logs, rosters, standings, schedules'],
            ['NHL Stats API', 'api.nhle.com/stats/rest', 'Advanced stats, hits, blocked shots'],
            ['DailyFaceoff', 'GitHub raw JSON (scraped)', 'Line combinations, PP units'],
            ['Supabase', 'supabase.io', 'User data, bets, bankroll'],
          ].map(([name, url, usage], i) => (
            <div key={i} style={{ backgroundColor: 'var(--c-111)', borderRadius: '8px', padding: '12px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <span style={{ fontWeight: '600', fontSize: '13px', color: 'var(--c-white)' }}>{name}</span>
                <span style={{ fontSize: '11px', color: 'var(--c-555)', fontFamily: 'monospace' }}>{url}</span>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--c-555)' }}>{usage}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-161616)', padding: '24px', marginBottom: '16px' }}>
        <div style={{ fontSize: '11px', color: '#f97316', fontWeight: '600', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '16px' }}>04 · Backtesting Results</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '12px' }}>
          {[['MAE', 'L5: 0.420 · L10: 0.433 · L20: 0.441', 'Lower is better'], ['Correlation', 'L5: 0.272 · L10: 0.271 · L20: 0.279', 'Higher is better'], ['Brier Score', 'L5: 0.254 · L10: 0.242 · L20: 0.234', 'Lower is better']].map(([metric, values, note], i) => (
            <div key={i} style={{ backgroundColor: 'var(--c-111)', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '11px', color: 'var(--c-555)', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '1px' }}>{metric}</div>
              <div style={{ fontSize: '12px', color: 'var(--c-888)', marginBottom: '4px' }}>{values}</div>
              <div style={{ fontSize: '11px', color: 'var(--c-444)' }}>{note}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: '12px', color: 'var(--c-555)', fontStyle: 'italic' }}>93 players · 5,766 observations · NHL 2024-25 distributions</div>
      </div>

      <MethodologieMatchup />

      <div style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '14px', border: '1px solid var(--c-161616)', padding: '24px' }}>
        <div style={{ fontSize: '11px', color: '#f97316', fontWeight: '600', letterSpacing: '1px', textTransform: 'uppercase', marginBottom: '16px' }}>06 · Changelog</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {[
            ['2026-12-19', 'Qualité du matchup individuelle : historique face à face rétréci vers la défense adverse, K estimé chaque jour, composantes tirs + points'],
            ['2026-06-07', 'Added prop probability model L5/L10/L20, Admin page with email detection'],
            ['2026-05-24', 'Added Lineup tab in FicheEquipe with DailyFaceoff trios'],
            ['2026-05-18', 'Added playoff bracket with auto-detection'],
            ['2026-05-03', 'Regular Season vs Playoffs toggle in player stats'],
            ['2026-04-25', 'HITS/BLK from boxscore API, TOI average calculation'],
            ['2026-04-19', 'Initial launch — NHL player/team analytics'],
          ].map(([date, change], i) => (
            <div key={i} style={{ display: 'flex', gap: '16px', fontSize: '13px' }}>
              <span style={{ color: 'var(--c-444)', fontFamily: 'monospace', minWidth: '90px' }}>{date}</span>
              <span style={{ color: 'var(--c-666)' }}>{change}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}



function PropsPage({ lang = 'en' }) {
  const t = getT(lang);
  const seasonId = useSaisonCourante();
  const [props, setProps] = React.useState([]);
  const [chargement, setChargement] = React.useState(true);
  const [filtre, setFiltre] = React.useState('ALL');
  const [filtreMatch, setFiltreMatch] = React.useState('ALL');
  const [matches, setMatches] = React.useState([]);

  const getDateStr = (d) => d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,'0') + "-" + String(d.getDate()).padStart(2,'0');
  const getUrl = (path) => {
    const isProd = window.location.hostname !== 'localhost' && !window.location.hostname.includes('github.dev');
    return isProd ? '/api/nhl?path=' + encodeURIComponent('https://api-web.nhle.com/v1/' + path) : 'https://api-web.nhle.com/v1/' + path;
  };

  React.useEffect(() => { chargerProps(); }, [seasonId]);

  async function chargerProps() {
    setChargement(true);
    try {
      const jours = Array(7).fill(null).map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return getDateStr(d); });
      const resultats = {};
      await Promise.all(jours.map(async (jour) => {
        try {
          const res = await fetch(getUrl('schedule/' + jour));
          const data = await res.json();
          const games = data.gameWeek?.[0]?.games || [];
          if (games.length > 0) resultats[jour] = games;
        } catch {}
      }));
      const aujourd = getDateStr(new Date());
      const prochainJour = Object.keys(resultats).sort().find(j => resultats[j]?.length > 0) || aujourd;
      const matchsDuJour = resultats[prochainJour] || [];
      setMatches(matchsDuJour);
      if (matchsDuJour.length === 0) { setChargement(false); return; }
      const joueursDuJour = [];
      for (const match of matchsDuJour) {
        for (const abbrev of [match.awayTeam?.abbrev, match.homeTeam?.abbrev]) {
          if (!abbrev) continue;
          try {
            const res = await fetch(getUrl('roster/' + abbrev + '/' + seasonId));
            const data = await res.json();
            (data.forwards || []).forEach(j => joueursDuJour.push({ ...j, equipe: abbrev, position: 'F', matchId: match.id, away: match.awayTeam?.abbrev, home: match.homeTeam?.abbrev }));
            (data.defensemen || []).forEach(j => joueursDuJour.push({ ...j, equipe: abbrev, position: 'D', matchId: match.id, away: match.awayTeam?.abbrev, home: match.homeTeam?.abbrev }));
          } catch {}
        }
      }
      const resultats2 = [];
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
            for (const line of [0.5]) {
              const r5=hit(l5,'goals',line), r10=hit(l10,'goals',line), r20=hit(l20,'goals',line);
              const prob = r5*0.45 + r10*0.33 + r20*0.22;
              if (prob >= 0.55) candidates.push({ stat: 'GOAL', line, prob, r5, r10, r20 });
            }
            for (const line of [0.5]) {
              const r5=hit(l5,'assists',line), r10=hit(l10,'assists',line), r20=hit(l20,'assists',line);
              const prob = r5*0.45 + r10*0.33 + r20*0.22;
              if (prob >= 0.55) candidates.push({ stat: 'AST', line, prob, r5, r10, r20 });
            }
            if (candidates.length === 0) return null;
            const nom = ((j.firstName?.default||'') + ' ' + (j.lastName?.default||'')).trim();
            return candidates.sort((a,b) => b.prob-a.prob).map(c => ({ id: j.id, nom, equipe: j.equipe, position: j.position, away: j.away, home: j.home, ...c }));
          } catch { return null; }
        }));
        batchRes.filter(Boolean).forEach(arr => resultats2.push(...arr));
      }
      setProps(resultats2.sort((a,b) => b.prob-a.prob));
    } catch {}
    setChargement(false);
  }

  const categories = ['ALL', 'SOG', 'PTS', 'GOAL', 'AST'];
  const catColors = { SOG: '#3b82f6', PTS: '#f97316', GOAL: '#22c55e', AST: '#a78bfa', ALL: '#f97316' };

  const propsFiltres = props.filter(p => {
    const catOk = filtre === 'ALL' || p.stat === filtre;
    const matchOk = filtreMatch === 'ALL' || p.equipe === filtreMatch || p.away === filtreMatch || p.home === filtreMatch;
    return catOk && matchOk;
  });

  const getColor = (prob) => prob >= 0.75 ? '#22c55e' : prob >= 0.65 ? '#f97316' : 'var(--c-888)';
  const getBg = (prob) => prob >= 0.75 ? 'rgba(34,197,94,0.08)' : prob >= 0.65 ? 'rgba(249,115,22,0.08)' : 'rgba(100,100,100,0.05)';
  const getBorder = (prob) => prob >= 0.75 ? 'rgba(34,197,94,0.2)' : prob >= 0.65 ? 'rgba(249,115,22,0.2)' : 'var(--c-161616)';

  return (
    <div style={{ fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif', maxWidth: '600px', margin: '0 auto' }}>
      <style>{"@keyframes spin { to { transform: rotate(360deg); } }"}</style>

      {/* Header */}
      <div style={{ padding: '20px 20px 12px' }}>
        <h2 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: '800', letterSpacing: '-0.5px' }}>Props</h2>
        <p style={{ margin: 0, color: 'var(--c-555)', fontSize: '13px' }}>{t('props_subtitle')} · {propsFiltres.length} {t('props_unit')}</p>
      </div>

      {/* Match filter */}
      {matches.length > 0 && (
        <div style={{ padding: '0 20px 12px', overflowX: 'auto', display: 'flex', gap: '6px', scrollbarWidth: 'none' }}>
          <button onClick={() => setFiltreMatch('ALL')} style={{ padding: '6px 14px', borderRadius: '20px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: filtreMatch === 'ALL' ? '#f97316' : 'var(--c-0d0d0d)', color: filtreMatch === 'ALL' ? 'white' : 'var(--c-555)', fontSize: '12px', fontWeight: '600' }}>{t('props_all_games')}</button>
          {matches.map((m, i) => {
            const label = (m.awayTeam?.abbrev || '') + ' vs ' + (m.homeTeam?.abbrev || '');
            const isActive = filtreMatch === m.awayTeam?.abbrev || filtreMatch === m.homeTeam?.abbrev;
            return (
              <button key={i} onClick={() => setFiltreMatch(isActive ? 'ALL' : m.awayTeam?.abbrev)} style={{ padding: '6px 14px', borderRadius: '20px', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: isActive ? '#f97316' : 'var(--c-0d0d0d)', color: isActive ? 'white' : 'var(--c-555)', fontSize: '12px', fontWeight: '600' }}>{label}</button>
            );
          })}
        </div>
      )}

      {/* Stat categories */}
      <div style={{ padding: '0 20px 16px', display: 'flex', gap: '6px' }}>
        {categories.map(cat => (
          <button key={cat} onClick={() => setFiltre(cat)} style={{ flex: 1, padding: '8px 4px', borderRadius: '10px', border: 'none', cursor: 'pointer', backgroundColor: filtre === cat ? catColors[cat] : 'var(--c-0d0d0d)', color: filtre === cat ? 'white' : 'var(--c-555)', fontSize: '12px', fontWeight: '700', transition: 'all 0.15s' }}>{cat}</button>
        ))}
      </div>

      {/* Content */}
      <div style={{ padding: '0 20px' }}>
        {chargement ? (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <div style={{ width: '36px', height: '36px', border: '3px solid var(--c-1a1a1a)', borderTop: '3px solid #f97316', borderRadius: '50%', margin: '0 auto 12px', animation: 'spin 1s linear infinite' }} />
            <p style={{ color: 'var(--c-444)', fontSize: '13px', margin: 0 }}>{t('props_loading')}</p>
          </div>
        ) : propsFiltres.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--c-333)', fontSize: '13px' }}>{t('props_none')}</div>
        ) : propsFiltres.map((p, i) => (
          <div key={p.id + p.stat + p.line + i} style={{ backgroundColor: getBg(p.prob), borderRadius: '16px', padding: '14px 16px', border: '1px solid ' + getBorder(p.prob), marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            {/* Rank */}
            <div style={{ fontSize: '13px', fontWeight: '700', color: 'var(--c-333)', minWidth: '24px', textAlign: 'center' }}>#{i+1}</div>

            {/* Photo */}
            <PlayerHelmet teamAbbrev={p.equipe} size={44} alt={p.nom} />

            {/* Info */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--c-white)', marginBottom: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.nom}</div>
              <div style={{ fontSize: '11px', color: 'var(--c-555)', marginBottom: '6px' }}>{p.equipe} · {p.away} vs {p.home}</div>
              {/* L5 L10 L20 bars */}
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                {[['L5', p.r5], ['L10', p.r10], ['L20', p.r20]].map(([label, val]) => (
                  <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                    <span style={{ fontSize: '9px', color: 'var(--c-444)', fontWeight: '600' }}>{label}</span>
                    <div style={{ width: '28px', height: '4px', backgroundColor: 'var(--c-1a1a1a)', borderRadius: '2px', overflow: 'hidden' }}>
                      <div style={{ width: Math.round(val*100) + '%', height: '100%', backgroundColor: getColor(val), borderRadius: '2px' }} />
                    </div>
                    <span style={{ fontSize: '9px', color: 'var(--c-444)' }}>{Math.round(val*100)}%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Prop badge */}
            <div style={{ textAlign: 'center', backgroundColor: 'var(--c-0d0d0d)', borderRadius: '12px', padding: '8px 12px', flexShrink: 0 }}>
              <div style={{ fontSize: '10px', color: catColors[p.stat] || '#f97316', fontWeight: '700', marginBottom: '2px', letterSpacing: '0.5px' }}>{p.stat} {p.line}+</div>
              <div style={{ fontSize: '22px', fontWeight: '900', color: getColor(p.prob), letterSpacing: '-0.5px', lineHeight: 1 }}>{Math.round(p.prob * 100)}%</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Nombre de paris sauvegardes (saved_picks, status='saved') pour le badge sur l'onglet
// Analyses de la sidebar/bottom nav. Abonnement realtime : reste a jour quand l'espace de
// travail Analyse sauvegarde/supprime/place un pari, sans avoir a faire remonter l'etat.
function useSavedPicksCount(utilisateur) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!utilisateur?.id) { setCount(0); return; }
    function recharger() {
      supabase.from('saved_picks').select('id', { count: 'exact', head: true }).eq('user_id', utilisateur.id).eq('status', 'saved')
        .then(({ count: n }) => setCount(n || 0));
    }
    recharger();
    const channel = supabase.channel(`saved_picks_count_${utilisateur.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'saved_picks', filter: `user_id=eq.${utilisateur.id}` }, recharger)
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [utilisateur?.id]);
  return count;
}


// ===================== Historique du navigateur pour l'auth/l'onboarding (refonte du 27 nov 2026) ====
// L'ecran de connexion/inscription (src/Auth.js) et les 5 etapes d'onboarding (src/Onboarding.js,
// AVANT l'inscription) vivent chacun derriere leur propre parametre d'URL -- ?auth=signin|signup
// et ?onboarding=1&step=N -- pousse dans l'historique a chaque OUVERTURE/AVANCEE (pushState,
// jamais replaceState) pour que le bouton retour du navigateur/telephone revienne correctement a
// l'ecran precedent (accueil, ou etape precedente de l'onboarding) via l'ecouteur `popstate`
// plus bas, au lieu de quitter l'app ou de rester bloque sur l'ecran courant. Les deux etats sont
// TOUJOURS redecouverts depuis l'URL (jamais seulement mis a jour de maniere optimiste), y compris
// au premier rendu -- un rechargement de page sur une etape/un ecran d'auth retombe exactement au
// bon endroit. Ne concerne PAS ?onboarding=preview (mode apercu, inchange -- voir plus bas) ni les
// autres parametres d'URL existants (?page=, ?admin=...).
function authModeFromSearch(search) {
  const v = new URLSearchParams(search).get('auth');
  return v === 'signin' ? 'login' : v === 'signup' ? 'signup' : null;
}
function onboardingStepFromSearch(search) {
  const params = new URLSearchParams(search);
  if (params.get('onboarding') !== '1') return null;
  const step = parseInt(params.get('step'), 10);
  return step >= 1 && step <= 5 ? step : 1;
}
function pushAuthUrl(mode) {
  const param = mode === 'login' ? 'signin' : 'signup';
  window.history.pushState({}, '', `${window.location.pathname}?auth=${param}`);
}
function pushOnboardingStepUrl(step) {
  window.history.pushState({}, '', `${window.location.pathname}?onboarding=1&step=${step}`);
}
function pushHomeUrl() {
  window.history.pushState({}, '', '/');
}

// ===================== Parcours guide, pre-compte (/commencer, 16 decembre 2026) =================
// Route dediee pour src/GuidedOnboarding.js AVANT la creation du compte -- remplace l'ancien
// "Commencer"/nav_signup -> onOpenAuth('signup') -> openOnboardingStep1() quand
// FEATURE_FLAGS.guidedOnboarding est actif (voir isFeatureEnabled plus bas dans ce fichier). Meme
// cible de redirection utilisee par le bouton "Continuer avec Google" du parcours (voir
// src/GuidedOnboarding.js:handleGoogle) : apres l'authentification OAuth, le navigateur revient
// ici, toujours sur cette meme URL -- le composant se charge lui-meme de reprendre au bon endroit
// une fois `utilisateur` non-nul (voir son effet d'initialisation).
function commencerActiveFromPath(pathname) {
  return pathname === '/commencer';
}
function pushCommencerUrl() {
  window.history.pushState({}, '', '/commencer');
}

// ===================== Historique du navigateur pour Profil/Reglages (refonte du 30 nov 2026) ====
// /profil et /parametres(/informations|preferences|securite) -- memes principes que l'auth/
// l'onboarding plus haut : pushState a chaque OUVERTURE/AVANCEE (jamais replaceState), toujours
// redecouvert depuis l'URL au premier rendu ET sur popstate (voir l'ecouteur plus bas), pour que
// le bouton retour du navigateur/telephone fonctionne correctement sur ces deux pages. Le bouton
// "Retour" interne a ces pages pousse lui aussi une nouvelle entree (jamais history.back()) --
// meme raison que goHome() plus bas : reste correct meme si l'utilisateur a atterri directement
// sur l'URL (lien partage/rechargement), sans entree reelle derriere dans l'historique.
// "securite" a des sous-pages ("/2fa" -- TOTP, derriere TWO_FACTOR_TOTP_ENABLED=false, voir
// src/securityConfig.js ; "/cle-acces" -- page plein ecran de gestion des cles d'acces, 6
// decembre 2026) -- les seules sous-pages a avoir ce niveau d'imbrication, voir
// src/SecurityPage.js. Retourne 'securite/2fa' ou 'securite/cle-acces' tel quel (pas decompose) :
// SettingsPage compare cette chaine directement, pushSettingsUrl la reutilise telle quelle pour
// reconstruire l'URL -- un seul format aller-retour, pas de traduction a part.
function settingsSubPageFromPath(pathname) {
  const m = pathname.match(/^\/parametres\/(informations|confidentialite|securite)(\/2fa|\/cle-acces)?$/);
  if (!m) return null;
  return m[2] ? `${m[1]}${m[2]}` : m[1];
}
function pushProfileUrl() {
  window.history.pushState({}, '', '/profil');
}
function pushSettingsUrl(subPage) {
  window.history.pushState({}, '', subPage ? `/parametres/${subPage}` : '/parametres');
}

// ===================== Chemins stables des onglets principaux/secondaires (correctif du 1er
// decembre 2026) =====================
// Bug corrige : changer d'onglet (sidebar desktop, bottom nav mobile, feuille "Plus") via
// setPage(id) nu ne mettait jamais a jour l'URL -- en quittant Reglages/Profil vers un autre
// onglet, l'URL restait sur /parametres ou /profil alors que l'onglet affiche avait change.
// Un rechargement relisait alors ce chemin perime et renvoyait a tort sur Reglages/Profil au
// lieu de l'onglet reellement visible. Chaque onglet a desormais son propre chemin stable,
// TOUJOURS pousse a l'entree sur cet onglet (voir irVersOnglet, seul point d'entree -- jamais
// un setPage(id) nu pour ces cinq onglets). Les pages secondaires qui ne sont pas des onglets de
// navigation (performance, admin) n'ont pas de chemin dedie, comme avant ce correctif.
const CHEMIN_PAR_ONGLET = {
  home: '/',
  bets: '/paris',
  bankroll: '/bankroll',
  stats: '/analyses',
  pooldraft: '/pool',
  // Betrics Rank est une SOUS-PAGE du Profil depuis la refonte nav du 2 decembre 2026 (plus un
  // onglet de la sidebar/feuille "Plus", voir tabsSecondaires plus bas) -- '/classement' (ancienne
  // adresse) redirige vers ici au chargement, voir l'effet de redirection pres de pageFromPathname.
  classement: '/profil/rank',
  // /admin (refonte du 14 decembre 2026) : chemin stable comme les autres onglets ci-dessus --
  // un rechargement direct sur /admin retombe sur la bonne page (via pageFromPathname), avec le
  // meme garde-fou qu'avant (useEffect plus bas : redirige un non-admin vers l'accueil).
  admin: '/admin',
};

// Onglet courant a partir du chemin de l'URL -- source unique de verite au premier rendu ET sur
// popstate (voir onPopState plus bas). Un chemin inconnu (ou '/') retombe toujours sur l'accueil,
// jamais sur Reglages/Profil par defaut. '/classement' : ancienne adresse de Betrics Rank
// (aujourd'hui /profil/rank), reconnue ici pour que le tout premier rendu affiche deja la bonne
// page avant que l'effet de redirection ne corrige l'URL (voir plus bas).
function pageFromPathname(pathname) {
  if (pathname === '/profil') return 'profil';
  if (pathname === '/classement') return 'classement';
  if (pathname.startsWith('/parametres')) return 'parametres';
  const trouve = Object.entries(CHEMIN_PAR_ONGLET).find(([, chemin]) => chemin === pathname);
  return trouve ? trouve[0] : 'home';
}

// ===================== Pages legales (confidentialite/conditions, refonte du 27 nov 2026) =========
// Adresses publiques dediees, independantes de tout etat d'authentification -- exigees par Google
// pour publier la connexion Google (voir src/LegalPage.js). Chaque page existe en FR et en EN sous
// sa PROPRE adresse (jamais une bascule de langue sur une seule URL) : /confidentialite et
// /conditions affichent toujours le francais, /privacy et /terms toujours l'anglais, quel que
// soit le drapeau de langue courant de l'app -- essentiel pour que Google (et tout robot) voie un
// contenu stable par URL. Les liens internes (pied de page, ecran d'auth, onboarding), eux,
// pointent vers la version qui correspond a la langue actuellement choisie (voir openLegalRoute
// plus bas).
function legalRouteFromPath(pathname) {
  if (pathname === '/confidentialite') return { page: 'privacy', lang: 'fr' };
  if (pathname === '/conditions') return { page: 'terms', lang: 'fr' };
  if (pathname === '/privacy') return { page: 'privacy', lang: 'en' };
  if (pathname === '/terms') return { page: 'terms', lang: 'en' };
  return null;
}
function legalUrlFor(page, lang) {
  if (lang === 'fr') return page === 'privacy' ? '/confidentialite' : '/conditions';
  return page === 'privacy' ? '/privacy' : '/terms';
}

function AppInner() {
  // Lien d'invitation /pool/join/:code — detecte une fois, utilise pour forcer l'auth
  // et atterrir directement sur l'onglet Pool (en mode "rejoindre") apres connexion. Pool pas
  // offert pour la beta/le lancement (14 decembre 2026, voir src/featureFlags.js) : un lien
  // d'invitation existant ne doit plus forcer quoi que ce soit -- `isAdmin` n'est pas encore connu
  // a ce stade tres precoce (avant meme la session), donc seul le drapeau/la variable
  // d'environnement compte ici ; un admin qui suit un lien d'invitation atterrit simplement sur
  // l'accueil comme n'importe qui, puis navigue vers Pool normalement (apercu via la nav).
  const poolJoinCode = isFeatureEnabled('pool', {}) && /^\/pool\/join\/[A-Za-z0-9]+/i.test(window.location.pathname)
    ? window.location.pathname.match(/^\/pool\/join\/([A-Za-z0-9]+)/i)[1]
    : null;
  const [page, setPage] = useState(() => {
    if (window.location.search.includes('admin=betrics2026')) return 'admin';
    const pageParam = new URLSearchParams(window.location.search).get('page');
    // Ancienne route "?page=profile" (liens/signets existants, ex-page profil+reglages combinee,
    // retiree -- voir src/SettingsPage.js) : son equivalent le plus proche est desormais Reglages.
    if (pageParam === 'profile') return 'parametres';
    // Ancienne route des Modeles (liens/signets/menus existants) : redirige vers Analyses, le
    // sous-onglet Modeles est selectionne par l'initialiseur de statsSousOnglet ci-dessous.
    if (pageParam === 'props') return 'stats';
    if (poolJoinCode) return 'pooldraft';
    return pageFromPathname(window.location.pathname);
  });
  const [settingsSubPage, setSettingsSubPage] = useState(() => settingsSubPageFromPath(window.location.pathname));
  // Analyses fusionne desormais Matchs (ex-"Analyses") et Modeles en un seul onglet de nav avec
  // un controle segmente interne (voir plus bas, pres du selecteur NHL/NFL) -- "Modeles" n'est
  // plus une page/un onglet de navigation a part entiere. ?page=props reste un alias qui ouvre
  // directement le sous-onglet Modeles (voir l'initialiseur de `page` ci-dessus).
  const [statsSousOnglet, setStatsSousOnglet] = useState(() => (
    new URLSearchParams(window.location.search).get('page') === 'props' ? 'modeles' : lireStatsSousOnglet()
  ));
  function choisirStatsSousOnglet(valeur) {
    setStatsSousOnglet(valeur);
    ecrireStatsSousOnglet(valeur);
  }
  const [utilisateur, setUtilisateur] = useState(null);
  // Verification d'admin cote base de donnees via le RPC is_admin() -- voir useIsAdmin plus haut
  // et supabase/migrations/20261214_admin.sql. Faux par defaut tant que la reponse n'est pas
  // revenue : un admin voit la mention Admin apparaitre apres un court instant, jamais un
  // non-admin ne la voit, meme furtivement.
  const isAdmin = useIsAdmin(utilisateur);
  const [profilCharge, setProfilCharge] = useState(false);
  // Porte MFA (authentification a deux facteurs, src/TwoFactorChallenge.js) -- verifiee pour TOUT
  // utilisateur authentifie, AVANT meme profilCharge/ProfileSetup (voir l'effet plus bas et le
  // rendu de `if (utilisateur)`). 'checking' tant que l'appel reseau n'a pas repondu (meme ecran
  // de chargement neutre que profilCharge, jamais de flash de l'app pendant ce temps).
  const [aalStatus, setAalStatus] = useState('checking'); // checking | required | clear
  // Pages legales (src/LegalPage.js) : /confidentialite, /conditions, /privacy, /terms --
  // TOUJOURS redecouvert depuis le pathname (meme principe que authMode/onboardingStep plus bas),
  // accessible sans connexion et SANS redirection vers l'accueil, quel que soit l'etat de
  // connexion/onboarding en cours (voir le rendu tout en haut de ce composant, avant meme les
  // verifications d'auth/onboarding).
  const [legalRoute, setLegalRoute] = useState(() => legalRouteFromPath(window.location.pathname));
  // Bandeau "Ton compte a ete supprime" (?deleted=1, voir handleDeleteAccount plus bas) -- lu une
  // seule fois a l'etat initial puis retire de l'URL (cosmetique, meme technique que
  // onboardingPreviewActive pour ?onboarding=preview) pour ne pas le reafficher sur un simple
  // rechargement de page ulterieur.
  const [accountDeletedBanner, setAccountDeletedBanner] = useState(
    () => new URLSearchParams(window.location.search).get('deleted') === '1'
  );
  useEffect(() => {
    if (accountDeletedBanner) window.history.replaceState({}, '', '/');
  }, [accountDeletedBanner]);
  // Porte d'entree "Complete ton profil" (src/ProfileSetup.js, refonte du 27 nov 2026) -- null
  // tant que le profil n'a pas charge (voir profilCharge plus bas), PUIS toujours verifiee AVANT
  // onboardingCompleted ci-dessous (ordre fixe : profil -> onboarding -> app). Un compte Google
  // n'a AUCUNE ligne `profiles` tant que ce formulaire n'a jamais ete soumis (rien ne cree cette
  // ligne automatiquement a l'inscription Google, contrairement a l'inscription par courriel qui
  // fait un upsert explicite -- voir src/Auth.js) : `data` absent de la requete ci-dessous DOIT
  // donc se traduire par profileCompleted=false, jamais true (inverse du choix fait pour
  // onboardingCompleted juste en dessous, ou l'absence de donnees retombe au contraire sur
  // "deja complete" pour ne jamais re-bloquer un compte existant derriere une erreur reseau).
  const [profileCompleted, setProfileCompleted] = useState(null);
  // Onboarding (src/Onboarding.js) : null tant que le profil n'a pas charge -- voir
  // showOnboarding plus bas, qui attend explicitement profilCharge avant de decider (jamais de
  // flash du dashboard normal avant de basculer sur l'onboarding pour un nouvel utilisateur).
  const [onboardingCompleted, setOnboardingCompleted] = useState(null);
  // ===================== Mode liste d'attente (19 decembre 2026, src/securityConfig.js) =========
  // `null` tant que get_my_access() n'a pas repondu -- jamais de dashboard affiche furtivement
  // avant de savoir si ce compte est reellement approuve (meme precaution que `profilCharge` plus
  // bas, voir le portier dans le rendu de AppInner). `referralCode` vient de la meme ligne
  // `profiles` que le reste du profil (voir chargerProfil, colonne ajoutee a son select).
  const [accessStatus, setAccessStatus] = useState(null);
  const [referralCode, setReferralCode] = useState(null);
  const [rewardsTermsOpen, setRewardsTermsOpen] = useState(false);
  // MODE APERCU (?onboarding=preview) : lu une seule fois a l'etat initial (pas recalcule a
  // chaque rendu depuis window.location.search) -- a la fin de l'apercu, on le repasse a `false`
  // explicitement (voir handleOnboardingComplete plus bas). Necessaire : `page` vaut deja 'home'
  // par defaut, donc `setPage('home')` seul ne declenche aucun re-render (React ignore une mise a
  // jour d'etat vers une valeur identique) -- sans cet etat dedie, rien ne forcerait React a
  // ressortir de l'onboarding apres "Terminer" en mode apercu.
  const [onboardingPreviewActive, setOnboardingPreviewActive] = useState(
    () => new URLSearchParams(window.location.search).get('onboarding') === 'preview'
  );
  // Visiteur NON connecte qui a clique le bouton d'inscription ("Commencer"/nav_signup, voir
  // onOpenAuth plus bas) : affiche les 5 etapes AVANT l'ecran d'inscription -- voir
  // src/Onboarding.js (ecrit dans localStorage tant qu'aucun compte n'existe). `onboardingStep`
  // (1 a 5, ou null si l'onboarding n'est pas affiche) est CONTROLE et toujours redecouvert depuis
  // l'URL (?onboarding=1&step=N, voir onboardingStepFromSearch plus haut) -- source unique de
  // verite partagee avec l'ecouteur popstate plus bas, jamais un simple booleen local.
  const [onboardingStep, setOnboardingStep] = useState(() => onboardingStepFromSearch(window.location.search));
  // Parcours guide PRE-COMPTE (/commencer, voir commencerActiveFromPath plus haut) -- meme
  // principe que onboardingStep juste au-dessus (URL-controle, popstate plus bas). Visiteur NON
  // connecte uniquement : une fois authentifie (retour de Google OAuth, ou toute autre maniere),
  // le rendu bascule automatiquement sur la porte post-connexion existante (profileCompleted/
  // onboardingCompleted), qui n'a pas besoin de cette URL precise pour se declencher.
  const [commencerActive, setCommencerActive] = useState(() => commencerActiveFromPath(window.location.pathname));
  // Noms des comptes bankroll venant d'etre crees par l'onboarding (a 0$, voir l'effet de
  // chargement du profil plus bas) -- affiche une seule fois sur l'accueil (src/Home.js:
  // DepositPromptBanner) une invitation discrete a faire un premier depot, puis se vide.
  const [pendingDepositAccounts, setPendingDepositAccounts] = useState(null);
  // `authMode` ('login'|'signup', ou null si l'ecran d'auth n'est pas affiche) : meme principe que
  // `onboardingStep` ci-dessus -- toujours redecouvert depuis l'URL (?auth=signin|signup), sauf le
  // cas special du lien d'invitation /pool/join/:code qui force l'ecran de connexion des le depart
  // (cette URL n'a pas de parametre ?auth, rien a redecouvrir).
  const [authMode, setAuthMode] = useState(() => (poolJoinCode ? 'login' : authModeFromSearch(window.location.search)));
  const [ligueAnalyses, setLigueAnalyses] = useState(null);
  const [lang, setLang] = useState('en');
  // Lu par l'effet de chargement du profil (voir plus bas), qui ne doit PAS re-executer a chaque
  // changement de langue (seulement a la connexion) -- une ref evite d'ajouter `lang` a ses
  // dependances tout en restant a jour.
  const langRef = useRef(lang);
  useEffect(() => { langRef.current = lang; }, [lang]);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [displayName, setDisplayName] = useState('');
  // Pseudo/prenom BRUTS (sans @ ni concatenation) -- pour le menu de profil (refonte du 2 decembre
  // 2026, voir ProfileMenuButton) : la ligne d'en-tete du menu montre "@pseudo" si l'utilisateur
  // en a un, sinon son prenom -- JAMAIS le courriel. `displayName` (username || "prenom nom")
  // reste utilise comme repli pour les anciens tests qui ne passent que ce prop.
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [mode, , themePref, setThemePref] = useWSTheme();
  useEffect(() => { document.documentElement.setAttribute('data-theme', mode); }, [mode]);
  const [showRecherche, setShowRecherche] = useState(false);
  const [moreSheetOuvert, setMoreSheetOuvert] = useState(false);
  const [joueurFicheGlobal, setJoueurFicheGlobal] = useState(null);
  const [equipeFicheGlobal, setEquipeFicheGlobal] = useState(null);
  const [pendingOpenPoolId, setPendingOpenPoolId] = useState(null);
  const [pendingOpenPlayer, setPendingOpenPlayer] = useState(null);
  const [pendingInsightsPeriod, setPendingInsightsPeriod] = useState('all');
  const isMobile = useIsMobile();
  // Appele sans condition (regle des hooks) : utilisateur peut passer de null a connecte entre
  // deux rendus, un hook appele seulement dans la branche "if (utilisateur)" plus bas
  // changerait d'ordre d'appel entre les rendus. Le hook lui-meme gere deja utilisateur=null.
  const savedPicksCount = useSavedPicksCount(utilisateur);
  // Titre/meta SEO d'une page legale (src/LegalPage.js) -- appele sans condition (regle des
  // hooks, meme raison que useSavedPicksCount ci-dessus) : `legalRoute` peut passer de null a une
  // valeur entre deux rendus (clic sur un lien legal) sans jamais changer l'ordre des hooks.
  // legalPageMeta/useDocumentMeta n'appliquent rien quand title/description sont absents.
  const legalMeta = legalRoute ? legalPageMeta(legalRoute.page, legalRoute.lang) : {};
  useDocumentMeta({ title: legalMeta.title, description: legalMeta.description, path: window.location.pathname });

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUtilisateur(session?.user ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUtilisateur(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  // Ancienne adresse de Betrics Rank (/classement, avant que ce ne soit une sous-page du Profil,
  // voir CHEMIN_PAR_ONGLET.classement plus haut) : corrige l'URL au chargement SANS ajouter
  // d'entree d'historique (replaceState, pas pushState) -- un lien/favori existant vers
  // /classement continue d'afficher la bonne page (pageFromPathname la reconnait deja), seule
  // l'adresse affichee change pour la nouvelle.
  useEffect(() => {
    if (window.location.pathname === '/classement') {
      window.history.replaceState({}, '', CHEMIN_PAR_ONGLET.classement);
    }
  }, []);

  // Extrait en fonction nommee (plutot qu'une IIFE anonyme dans l'effet) : ProfileSetup.onComplete
  // (porte d'entree "Complete ton profil", voir plus bas) doit pouvoir RE-executer exactement ce
  // chargement une fois le profil sauvegarde -- sinon onboardingCompleted resterait bloque sur la
  // valeur calculee AVANT que la ligne `profiles` existe (un compte Google n'en a aucune tant que
  // ProfileSetup n'a jamais ete soumis, voir le commentaire de profileCompleted plus haut), ce qui
  // sauterait l'onboarding par erreur pour tout nouveau compte Google au lieu de l'afficher apres
  // le profil comme l'exige l'ordre fixe profil -> onboarding -> app.
  async function chargerProfil(isAnnule = () => false) {
    const { data } = await supabase.from('profiles')
      .select('avatar_url, username, first_name, last_name, onboarding_completed, profile_completed_at, referral_code')
      .eq('id', utilisateur.id).single();
    if (isAnnule()) return;

    // ===================== Application du parcours guide stocke localement (16 decembre 2026) ====
    // Premiere connexion APRES une inscription par courriel qui exigeait une confirmation (voir
    // src/GuidedOnboarding.js:creerCompteEmail -- les reponses restent en localStorage tant
    // qu'aucune session n'existe, Loi 25). Verifiee EN PREMIER, avant le mecanisme equivalent de
    // l'ANCIEN onboarding plus bas : le parcours guide est desormais le chemin principal.
    // ecrireProfilEtTerminerOnboarding fait un UPSERT complet (nom/pseudo/age/region/bankroll/
    // cotes/telephone/consentement + profil+onboarding completes EN UNE SEULE ecriture) -- pas
    // besoin d'attendre qu'une ligne `profiles` preexiste comme pour l'ancien mecanisme.
    const reponsesGuideLocales = readGuidedOnboardingAnswers();
    if (reponsesGuideLocales) {
      const dejaConfigure = !!(data && data.profile_completed_at != null && data.onboarding_completed !== false);
      if (dejaConfigure) {
        // Compte deja configure (essai precedent reussi, ou reponses qui ne lui appartiennent
        // pas) -- jamais reappliquees.
        clearGuidedOnboardingAnswers();
      } else {
        const { error: erreurEcritureGuide } = await ecrireProfilEtTerminerOnboarding(supabase, utilisateur.id, reponsesGuideLocales);
        if (isAnnule()) return;
        if (!erreurEcritureGuide) {
          clearGuidedOnboardingAnswers();
          await chargerProfil(isAnnule); // relit la ligne fraichement ecrite, meme chemin que tout le reste
          return;
        }
        // Echec d'ecriture (reseau, RLS...) : laisse les reponses locales en place pour reessayer
        // a la prochaine connexion -- retombe sur le chemin normal ci-dessous (GuidedOnboarding se
        // raffiche, reprend a la bonne etape).
      }
    }

    // ===================== Reclamation du code de parrainage (19 decembre 2026) =====================
    // Meilleur effort, une seule fois : le code memorise cote client (src/referralConfig.js, capture
    // ?ref= sur l'accueil public) est toujours efface apres cette tentative, qu'elle reussisse ou
    // non (code invalide/deja reclame/auto-parrainage -- toutes des issues definitives, jamais a
    // reessayer). claim_referral() (supabase/migrations/20261219_waitlist.sql) fait deja toutes les
    // verifications cote serveur ; rien a faire ici si elle echoue.
    const codeParrainageEnAttente = readStoredReferralCode();
    if (codeParrainageEnAttente) {
      try { await supabase.rpc('claim_referral', { p_code: codeParrainageEnAttente }); } catch { /* best effort */ }
      clearStoredReferralCode();
    }

    setAvatarUrl(data?.avatar_url || null);
    const nomComplet = data?.username || [data?.first_name, data?.last_name].filter(Boolean).join(' ').trim();
    setDisplayName(nomComplet || '');
    setUsername(data?.username || '');
    setFirstName(data?.first_name || '');
    setReferralCode(data?.referral_code || null);
    // `data` absent (profil introuvable) : AUCUNE ligne `profiles` n'existe encore pour ce
    // compte -- cas normal d'un tout nouveau compte Google (voir le commentaire de profileCompleted
    // plus haut) -- toujours interprete comme "profil non complete", jamais l'inverse.
    setProfileCompleted(data ? data.profile_completed_at != null : false);

    // `data` absent (profil introuvable/erreur) : jamais interprete comme "onboarding non
    // complete" -- pour ne jamais bloquer un utilisateur existant derriere une erreur reseau
    // transitoire. `dejaComplete` vaut `true` sauf si la colonne vaut explicitement `false`.
    const dejaComplete = data ? data.onboarding_completed !== false : true;

    // ===================== Application des reponses d'onboarding stockees localement =====
    // Premiere connexion apres l'inscription (voir src/Onboarding.js : les 5 etapes, remplies
    // AVANT la creation de compte, ecrivent uniquement dans localStorage) -- y compris apres un
    // rechargement complet de page (confirmation d'email, retour d'un futur OAuth) : cette
    // logique vit ici, dans la fonction appelee par l'effet qui reagit a `utilisateur?.id`, donc
    // JAMAIS dependante de l'etat React du composant Onboarding (qui peut tres bien ne plus
    // exister). Idempotente : le localStorage est vide des que les reponses ont ete appliquees.
    const reponsesLocales = readLocalOnboardingAnswers();
    if (reponsesLocales && !data) {
      // AUCUNE ligne `profiles` du tout (compte Google tout neuf, voir le commentaire de
      // profileCompleted plus haut) -- NE JAMAIS effacer les reponses locales ici : `dejaComplete`
      // vaut `true` par defaut dans ce cas precis (choix volontaire pour le reseau transitoire
      // d'un compte EXISTANT, voir plus haut), ce qui les traiterait a tort comme "deja
      // onboarde" et les effacerait avant meme que ProfileSetup ait eu la chance de creer la
      // ligne. On attend la prochaine execution de chargerProfil() (ProfileSetup.onComplete, la
      // ligne existe desormais) pour les appliquer normalement via la branche ci-dessous.
      if (!isAnnule()) setOnboardingCompleted(false);
    } else if (reponsesLocales && !dejaComplete) {
      try {
        const comptesCrees = [];
        for (const kind of (reponsesLocales.bookmakers || [])) {
          const label = kind === 'other' ? getT(langRef.current)('bank_account_other') : (ACCOUNT_KIND_OPTIONS.find(o => o.kind === kind)?.label || kind);
          const { error } = await supabase.from('bankroll_accounts').insert({ user_id: utilisateur.id, name: label, kind });
          if (!error) comptesCrees.push(label);
        }
        await supabase.from('profiles').upsert({
          id: utilisateur.id, onboarding_completed: true, onboarding_answers: reponsesLocales, onboarding_completed_at: new Date().toISOString(),
        });
        clearLocalOnboardingAnswers();
        if (!isAnnule()) {
          setOnboardingCompleted(true);
          if (comptesCrees.length > 0) setPendingDepositAccounts(comptesCrees);
        }
      } catch {
        // Echec d'ecriture (reseau, RLS...) : on laisse les reponses locales en place pour
        // reessayer a la prochaine connexion, et on retombe sur le chemin normal ci-dessous
        // (cas de secours : les 5 etapes s'affichent apres la connexion, voir plus bas).
        if (!isAnnule()) setOnboardingCompleted(dejaComplete);
      }
    } else if (reponsesLocales && dejaComplete) {
      // Compte DEJA onboarde (ex. utilisateur existant qui a rempli les 5 etapes par
      // curiosite puis s'est connecte a son compte habituel via "Se connecter") : ces reponses
      // ne lui appartiennent pas -- on les efface silencieusement, jamais appliquees.
      clearLocalOnboardingAnswers();
      if (!isAnnule()) setOnboardingCompleted(true);
    } else if (!isAnnule()) {
      setOnboardingCompleted(dejaComplete);
    }

    if (!isAnnule()) setProfilCharge(true);
  }

  useEffect(() => {
    if (!utilisateur?.id) { setAvatarUrl(null); setDisplayName(''); setUsername(''); setFirstName(''); setOnboardingCompleted(null); setProfileCompleted(null); setProfilCharge(false); return; }
    let annule = false;
    setProfilCharge(false);
    chargerProfil(() => annule).catch(() => {
      if (!annule) {
        setOnboardingCompleted(true);
        // Echec total (reseau...), pas seulement "aucune ligne" (deja gere ci-dessus, qui
        // retombe correctement sur false) : on laisse passer plutot que de bloquer
        // indefiniment un compte existant derriere une panne transitoire -- un prochain
        // chargement reussi corrigera ce statut si le profil est vraiment incomplet.
        setProfileCompleted(true);
        setProfilCharge(true);
      }
    });
    return () => { annule = true; };
  }, [utilisateur?.id]);

  // ===================== Statut d'acces (liste d'attente, 19 decembre 2026) =====================
  // `null` tant que non resolu -- jamais de dashboard affiche avant de savoir. Contrairement a
  // chargerProfil ci-dessus (qui laisse volontairement passer un compte existant sur erreur
  // reseau), ICI une erreur retombe sur 'waitlist' (repli FERME) : avant le lancement, une panne
  // transitoire de get_my_access() ne doit jamais accidentellement montrer le dashboard a un
  // compte pas encore approuve. Un admin n'est de toute facon jamais bloque par ce statut (voir le
  // portier plus bas, qui verifie `isAdmin` separement).
  useEffect(() => {
    if (!utilisateur?.id || !isWaitlistModeEnabled()) { setAccessStatus(null); return undefined; }
    let annule = false;
    supabase.rpc('get_my_access').then(({ data, error }) => {
      if (annule) return;
      setAccessStatus(error || !data ? 'waitlist' : (data.access_status || 'waitlist'));
    }).catch(() => { if (!annule) setAccessStatus('waitlist'); });
    return () => { annule = true; };
  }, [utilisateur?.id]);

  // ===================== Porte MFA (TOTP, authentification a deux facteurs) =====================
  // currentLevel==='aal1' && nextLevel==='aal2' signifie : un facteur TOTP verifie existe sur ce
  // compte ET la session courante ne l'a pas encore satisfait -- c'est exactement l'etat qui doit
  // bloquer sur l'ecran "Entre ton code a 6 chiffres" (src/TwoFactorChallenge.js). Un compte sans
  // 2FA garde nextLevel==='aal1' pour toujours -- jamais bloque, aucun changement visible pour lui.
  // Fonctionne identiquement pour une connexion par courriel OU un retour de Google (meme appel,
  // declenche par le meme changement de `utilisateur`).
  useEffect(() => {
    if (!utilisateur?.id) { setAalStatus('clear'); return undefined; }
    let annule = false;
    setAalStatus('checking');
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data, error }) => {
      if (annule) return;
      if (!error && data?.currentLevel === 'aal1' && data?.nextLevel === 'aal2') {
        setAalStatus('required');
      } else {
        setAalStatus('clear');
      }
    }).catch(() => { if (!annule) setAalStatus('clear'); });
    return () => { annule = true; };
  }, [utilisateur?.id]);

  // Refuse l'acces direct a l'URL/au parametre admin (?admin=betrics2026) a un non-admin : des
  // que le profil a charge (profilCharge), si la page est 'admin' sans is_admin, on redirige
  // immediatement vers l'accueil -- AdminPage lui-meme n'est jamais rendu pour un non-admin (voir
  // plus bas, le rendu conditionnel exige aussi isAdmin), ceci evite seulement de rester bloque
  // sur un onglet vide.
  useEffect(() => {
    if (page === 'admin' && profilCharge && !isAdmin) irVersOnglet('home');
  }, [page, profilCharge, isAdmin]);

  // Pool pas offert pour la beta/le lancement (14 decembre 2026, voir src/featureFlags.js) :
  // refuse l'acces direct a /pool (et ses sous-routes, ex. /pool/join/:code via poolJoinCode
  // ci-dessus) a quiconque n'est pas admin -- redirection propre vers l'accueil, AUCUN message
  // d'erreur, meme principe que l'effet admin ci-dessus (profilCharge pour ne jamais rediriger
  // un admin avant que sa reponse RPC is_admin() ne soit revenue). PoolHub lui-meme n'est jamais
  // rendu pour un non-admin (voir le rendu conditionnel plus bas).
  useEffect(() => {
    if (page === 'pooldraft' && profilCharge && !isFeatureEnabled('pool', { isAdmin })) irVersOnglet('home');
  }, [page, profilCharge, isAdmin]);

  // Filet de securite pour toute reference interne qui pointerait encore vers l'ancienne page
  // Modeles ('props') -- redirige vers Analyses > Modeles, jamais de rendu pour cet etat.
  useEffect(() => {
    if (page === 'props') { setStatsSousOnglet('modeles'); ecrireStatsSousOnglet('modeles'); irVersOnglet('stats'); }
  }, [page]);

  async function handleDeconnexion() {
    await supabase.auth.signOut();
    setUtilisateur(null);
    irVersOnglet('home');
  }

  // ===================== Suppression definitive de compte (Loi 25) =====================
  // Reutilisee par src/DeleteAccountModal.js (ProfilePage ET ProfileSetup) comme `onConfirm` --
  // si la RPC echoue, on jette l'erreur pour que la modale l'affiche SANS deconnecter ni fermer
  // (l'utilisateur garde son compte intact, peut reessayer). Un rechargement complet
  // (window.location.href, pas une navigation SPA) une fois la suppression reussie : garantit un
  // etat React totalement neuf, aucun residu de `utilisateur`/`profileCompleted`/etc. a gerer
  // apres avoir supprime le compte sous leurs pieds. ?deleted=1 affiche un message bref sur
  // l'accueil (voir accountDeletedBanner plus haut et le rendu final de ce composant).
  async function handleDeleteAccount() {
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw error;
    await supabase.auth.signOut();
    try {
      Object.keys(window.localStorage)
        .filter(k => k.startsWith('betrics_'))
        .forEach(k => window.localStorage.removeItem(k));
    } catch { /* ignore */ }
    window.location.href = '/?deleted=1';
  }

  // ===================== Bouton retour du navigateur/telephone : auth + onboarding =====================
  // Seule source qui met a jour `authMode`/`onboardingStep` suite a une navigation arriere/avant
  // (popstate) -- toujours redecouverts depuis l'URL (voir authModeFromSearch/
  // onboardingStepFromSearch plus haut), jamais une transition optimiste : un popstate peut aussi
  // bien venir du bouton retour physique que de `window.history.back()` appele depuis
  // src/Onboarding.js (etapes 2 a 5, voir goBack() de ce fichier).
  useEffect(() => {
    function onPopState() {
      setAuthMode(authModeFromSearch(window.location.search));
      setOnboardingStep(onboardingStepFromSearch(window.location.search));
      setCommencerActive(commencerActiveFromPath(window.location.pathname));
      setLegalRoute(legalRouteFromPath(window.location.pathname));
      // Onglet courant (Profil/Reglages/onglets principaux, voir CHEMIN_PAR_ONGLET plus haut) --
      // TOUJOURS redecouvert depuis l'URL, jamais une fermeture sur l'ancienne valeur de `page` :
      // un chemin inconnu retombe sur l'accueil (meme regle qu'au premier rendu).
      const { pathname } = window.location;
      setPage(pageFromPathname(pathname));
      setSettingsSubPage(settingsSubPageFromPath(pathname));
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Ouvre l'ecran de connexion/inscription (src/Auth.js) -- pushState AVANT de changer l'etat,
  // jamais replaceState : c'est cette nouvelle entree d'historique que le bouton retour doit
  // pouvoir depiler pour revenir a l'ecran precedent (accueil, ou l'etape d'onboarding depuis
  // laquelle "J'ai deja un compte" a ete cliquee).
  function openAuth(mode) {
    pushAuthUrl(mode);
    setOnboardingStep(null);
    setCommencerActive(false);
    setLegalRoute(null);
    setAuthMode(mode);
  }

  // Lance la toute premiere etape de l'ANCIEN onboarding pre-inscription (repli, drapeau
  // guidedOnboarding coupe -- voir onOpenAuth plus bas qui choisit entre celui-ci et
  // openCommencer()). Meme principe que les autres fonctions `open*Url` de ce fichier.
  function openOnboardingStep1() {
    pushOnboardingStepUrl(1);
    setAuthMode(null);
    setCommencerActive(false);
    setLegalRoute(null);
    setOnboardingStep(1);
  }

  // Lance le NOUVEAU parcours guide pre-inscription (/commencer, src/GuidedOnboarding.js) --
  // chemin par defaut depuis l'accueil public des que FEATURE_FLAGS.guidedOnboarding est actif
  // (voir onOpenAuth plus bas). Meme principe que openOnboardingStep1 ci-dessus.
  function openCommencer() {
    pushCommencerUrl();
    setAuthMode(null);
    setOnboardingStep(null);
    setLegalRoute(null);
    setCommencerActive(true);
  }

  // Chaque avancee d'etape (src/Onboarding.js:irVersEtape, passee comme `onStepChange`) pousse sa
  // propre entree -- le RECUL, lui, passe par un vrai `window.history.back()` cote Onboarding.js,
  // jamais par cette fonction (voir le commentaire de goBack() dans ce fichier).
  function goToOnboardingStep(step) {
    pushOnboardingStepUrl(step);
    setOnboardingStep(step);
  }

  // "Retour a l'accueil" garanti (etape 1 de l'onboarding, ecran d'auth, pages legales) : un
  // pushState plutot qu'un history.back(), pour rester correct meme si l'utilisateur a atterri
  // directement sur cette URL (lien partage/rechargement) sans entree d'accueil derriere dans
  // l'historique reel du navigateur -- cette fleche doit TOUJOURS ramener a l'accueil, jamais hors
  // de l'app.
  function goHome() {
    pushHomeUrl();
    setAuthMode(null);
    setOnboardingStep(null);
    setCommencerActive(false);
    setLegalRoute(null);
  }

  // Ouvre une page legale (src/LegalPage.js) depuis le pied de page public, l'ecran d'auth ou
  // l'onboarding -- toujours la version dans la langue COURANTE de l'app (voir legalUrlFor),
  // nouvelle entree d'historique : le bouton retour revient exactement a l'ecran d'ou le lien a
  // ete clique (accueil, ecran d'auth, etape d'onboarding), jamais a l'accueil directement.
  function openLegalRoute(page) {
    const target = { page, lang };
    window.history.pushState({}, '', legalUrlFor(page, lang));
    setAuthMode(null);
    setOnboardingStep(null);
    setLegalRoute(target);
  }

  // Profil (/profil) et Reglages (/parametres, + sous-pages) -- voir pushProfileUrl/
  // pushSettingsUrl/settingsSubPageFromPath plus haut. Les boutons "Retour" internes a ces pages
  // poussent une nouvelle entree (jamais history.back()), meme raison que goHome() ci-dessus.
  function goToProfile() {
    pushProfileUrl();
    setPage('profil');
  }
  function goToSettings() {
    pushSettingsUrl(null);
    setPage('parametres');
    setSettingsSubPage(null);
  }
  function openSettingsSub(sub) {
    pushSettingsUrl(sub);
    setSettingsSubPage(sub);
  }
  function closeSettingsSub() {
    pushSettingsUrl(null);
    setSettingsSubPage(null);
  }
  function closeProfileOrSettings() {
    irVersOnglet('home');
    setSettingsSubPage(null);
  }

  // Betrics Rank (/profil/rank) : sous-page du Profil -- la fleche retour ramene TOUJOURS a
  // /profil (nouvelle entree poussee, jamais history.back(), meme raison que closeSettingsSub/
  // goHome ci-dessus : reste correct meme apres un rechargement direct sur /profil/rank sans
  // entree /profil reelle derriere dans l'historique du navigateur).
  function closeProfilRank() {
    pushProfileUrl();
    setPage('profil');
  }

  // Navigue vers un onglet principal/secondaire (sidebar desktop, bottom nav mobile, feuille
  // "Plus") -- pousse TOUJOURS le chemin stable de cet onglet (voir CHEMIN_PAR_ONGLET plus haut).
  // Seul point d'entree pour ces cinq onglets : jamais un setPage(id) nu, qui laisserait l'URL
  // perimee (voir le commentaire de CHEMIN_PAR_ONGLET pour le bug que ca causait).
  function irVersOnglet(id) {
    const chemin = CHEMIN_PAR_ONGLET[id];
    if (chemin) window.history.pushState({}, '', chemin);
    setPage(id);
  }

  // ===================== Pages legales (src/LegalPage.js) =====================
  // Verifiee EN PREMIER, avant meme les callbacks OAuth email et tout branchement connecte/non-
  // connecte : accessible sans connexion, jamais de redirection vers l'accueil, quel que soit
  // l'etat d'authentification/onboarding en cours (exigence de Google pour publier la connexion
  // Google -- adresses publiques independantes).
  if (legalRoute) {
    return <LegalPage page={legalRoute.page} lang={legalRoute.lang} onBack={goHome} />;
  }

  // ===================== Onboarding : MODE APERCU (src/Onboarding.js) =====================
  // Verifie TRES TOT, avant tout branchement connecte/non-connecte : ?onboarding=preview
  // fonctionne aussi bien pour un visiteur non connecte que pour un utilisateur deja onboarde,
  // sans la moindre ecriture (ni Supabase, ni localStorage -- voir OnboardingFlow). La pastille
  // "Mode apercu" reste visible sur tout le flux (carrousel si reactive + les 5 etapes).
  if (ONBOARDING_ENABLED && onboardingPreviewActive) {
    return (
      <OnboardingFlow
        utilisateur={utilisateur}
        lang={lang}
        previewMode
        onComplete={() => {
          // Ne JAMAIS modifier l'etat "complete" -- seulement retirer le parametre d'URL
          // (cosmetique) et sortir du mode apercu localement (voir onboardingPreviewActive,
          // necessaire car `page` vaut deja 'home' par defaut -- `setPage('home')` seul ne
          // declencherait aucun re-render, voir le commentaire plus haut sur cet etat).
          const url = new URL(window.location.href);
          url.searchParams.delete('onboarding');
          window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
          setOnboardingPreviewActive(false);
          setPage('home');
        }}
      />
    );
  }

  // ===================== Onboarding : les 5 etapes AVANT l'inscription =====================
  // Visiteur NON connecte qui a clique le bouton d'inscription (onOpenAuth('signup'), voir plus
  // bas -- "Commencer"/nav_signup partout dans src/PublicSite.js) : remplit les 5 etapes d'abord,
  // les reponses restent en localStorage (voir src/Onboarding.js), puis enchaine vers l'ecran
  // d'inscription existant (openAuth('signup'), nouvelle entree d'historique ?auth=signup). "J'ai
  // deja un compte" (onSignIn) vide ces reponses et bascule plutot vers la connexion -- ce sont
  // des reponses qui ne lui appartiennent pas. `step`/`onStepChange`/`onBackToHome` : etape
  // CONTROLEE par l'URL (?onboarding=1&step=N), voir le commentaire au-dessus de
  // authModeFromSearch plus haut -- bouton retour du navigateur = etape precedente.
  if (ONBOARDING_ENABLED && onboardingStep != null && !utilisateur) {
    return (
      <OnboardingFlow
        lang={lang}
        step={onboardingStep}
        onStepChange={goToOnboardingStep}
        onBackToHome={goHome}
        onOpenLegal={openLegalRoute}
        onComplete={() => openAuth('signup')}
        onSignIn={() => openAuth('login')}
      />
    );
  }

  // ===================== Parcours guide : /commencer, PRE-COMPTE (16 decembre 2026) ==============
  // Visiteur NON connecte sur /commencer (bouton "Get started", onOpenAuth('signup') plus bas --
  // ou retour direct d'une redirection Google OAuth lancee par src/GuidedOnboarding.js:
  // handleGoogle AVANT que la session ne soit etablie). Repond `!utilisateur` : des que la session
  // Google revient et que `utilisateur` se peuple, ce branchement s'arrete de matcher et la porte
  // post-connexion plus bas (profileCompleted/onboardingCompleted) prend le relai automatiquement,
  // sans avoir besoin de cette URL precise -- voir son commentaire. `onComplete` n'est appele ici
  // QUE pour une inscription par courriel SANS confirmation requise (session immediate) : meme
  // hypothese de synchronisation que src/Auth.js:onConnexion (le listener onAuthStateChange de
  // l'effet plus haut peuple `utilisateur` juste apres).
  if (isFeatureEnabled('guidedOnboarding', { isAdmin }) && commencerActive && !utilisateur) {
    return (
      <GuidedOnboarding
        utilisateur={null}
        lang={lang}
        onComplete={() => { pushHomeUrl(); setCommencerActive(false); setPage('home'); }}
        onOpenLegal={openLegalRoute}
        onBackToHome={goHome}
        showAdminPreviewBadge={!isFeatureEnabled('guidedOnboarding', { isAdmin: false })}
      />
    );
  }

  if (authMode != null && !utilisateur) {
    return (
      <div style={{ fontFamily: 'Arial', backgroundColor: '#0f0f0f', minHeight: '100vh', color: 'white' }}>
        <Auth
          onConnexion={() => { window.history.replaceState({}, '', poolJoinCode ? CHEMIN_PAR_ONGLET.pooldraft : CHEMIN_PAR_ONGLET.home); setAuthMode(null); setPage(poolJoinCode ? 'pooldraft' : 'home'); }}
          onBackToHome={goHome}
          onOpenLegal={openLegalRoute}
          lang={lang}
          initialMode={authMode}
        />
      </div>
    );
  }

  // App connectée : sidebar gauche fixe (desktop/tablette) ou bottom nav (mobile)
  if (utilisateur) {
    const t = getT(lang);

    // ===================== Porte MFA : TOUJOURS verifiee EN PREMIER =====================
    // Avant meme profilCharge/ProfileSetup/l'onboarding -- un utilisateur avec un facteur TOTP
    // verifie non encore satisfait ne doit jamais voir le dashboard, meme furtivement. 'checking'
    // partage le MEME ecran de chargement neutre que profilCharge juste en dessous (aucune
    // difference visuelle entre les deux, donc aucun flash).
    if (aalStatus === 'checking') {
      return <div style={{ minHeight: '100vh', backgroundColor: 'var(--c-080808)' }} />;
    }
    if (aalStatus === 'required') {
      return <TwoFactorChallenge lang={lang} onVerified={() => setAalStatus('clear')} onLogout={handleDeconnexion} />;
    }

    // Ecran de chargement tant que le statut du profil (profileCompleted) ET de l'onboarding
    // (onboardingCompleted) ne sont pas tous les deux connus -- jamais de flash du dashboard
    // normal avant de basculer sur ProfileSetup/OnboardingFlow pour un compte qui ne les a pas
    // encore completes.
    if ((PROFILE_SETUP_ENABLED || ONBOARDING_ENABLED) && !profilCharge) {
      return <div style={{ minHeight: '100vh', backgroundColor: 'var(--c-080808)' }} />;
    }

    // ===================== Parcours guide (guidedOnboarding, 16 decembre 2026, actif pour TOUT
    // nouvel utilisateur depuis le 16 decembre 2026) =====================
    // Remplace ProfileSetup + l'onboarding ci-dessous EN UN SEUL ecran tant que le drapeau reste
    // actif (src/featureFlags.js, voir docs/FEATURE_FLAGS.md -- coupable sans redeploiement via
    // REACT_APP_FEATURE_GUIDED_ONBOARDING=false, ce qui fait retomber TOUT LE MONDE, admin ou
    // non, sur le parcours existant juste en dessous, intact). N'intervient que si le profil et/ou
    // l'onboarding ne sont pas deja completes -- un compte deja configure (inscrit avant ou apres
    // ce changement) n'y repasse JAMAIS, meme si le drapeau est actif. `onComplete` re-execute
    // chargerProfil() (meme technique que ProfileSetup.onComplete juste en dessous) pour que
    // profileCompleted/onboardingCompleted refletent correctement ce que GuidedOnboarding vient
    // d'ecrire, avant de retomber sur la navigation normale de l'app.
    if (isFeatureEnabled('guidedOnboarding', { isAdmin }) && (profileCompleted === false || onboardingCompleted === false)) {
      return (
        <GuidedOnboarding
          utilisateur={utilisateur}
          lang={lang}
          onComplete={() => { chargerProfil(); pushHomeUrl(); setCommencerActive(false); setPage('home'); }}
          onLogout={handleDeconnexion}
          onOpenLegal={openLegalRoute}
          showAdminPreviewBadge={!isFeatureEnabled('guidedOnboarding', { isAdmin: false })}
        />
      );
    }

    // ===================== Porte d'entree "Complete ton profil" (src/ProfileSetup.js) =====
    // TOUJOURS verifiee EN PREMIER, avant l'onboarding -- ordre fixe profil -> onboarding -> app,
    // identique pour une inscription Google OU courriel, et pour un compte existant (qui la
    // complete une seule fois). `onComplete` re-execute chargerProfil() (voir plus haut) plutot
    // que de se contenter d'un setProfileCompleted(true) direct : c'est ce qui permet a
    // onboardingCompleted de se mettre a jour correctement juste apres (la ligne `profiles`
    // vient d'etre creee/mise a jour par ProfileSetup, onboarding_completed y est desormais
    // visible pour la premiere fois). La deconnexion (onLogout) reste disponible sur cet ecran --
    // un visiteur qui s'est trompe de compte Google peut toujours se deconnecter.
    if (PROFILE_SETUP_ENABLED && profileCompleted === false) {
      return (
        <ProfileSetup
          utilisateur={utilisateur}
          lang={lang}
          onComplete={() => { chargerProfil(); }}
          onLogout={handleDeconnexion}
          onOpenLegal={openLegalRoute}
          onDeleteAccount={handleDeleteAccount}
        />
      );
    }

    // ===================== Onboarding : chemin de repli (deja connecte) =====================
    // N'arrive ici QUE si l'effet de chargement du profil (plus haut) n'a trouve AUCUNE reponse
    // locale a appliquer -- un utilisateur deja authentifie dont l'onboarding n'est pas termine
    // (ex. compte cree avant cette refonte, ou nouveau compte Google qui vient de completer
    // ProfileSetup ci-dessus). Ecrit alors directement (voir OnboardingFlow.finalize(), chemin
    // `utilisateur` present) -- memes regles que la refonte (comptes a 0$, aucun depot invente).
    if (ONBOARDING_ENABLED && onboardingCompleted === false) {
      return (
        <OnboardingFlow
          utilisateur={utilisateur}
          lang={lang}
          onComplete={(reponses) => {
            setOnboardingCompleted(true);
            if (reponses?.bookmakers?.length > 0) {
              setPendingDepositAccounts(reponses.bookmakers.map(kind => kind === 'other' ? t('bank_account_other') : (ACCOUNT_KIND_OPTIONS.find(o => o.kind === kind)?.label || kind)));
            }
            setPage('home');
          }}
        />
      );
    }

    // ===================== Portier liste d'attente (19 decembre 2026, src/securityConfig.js:
    // WAITLIST_MODE) =====================
    // Arrive ICI seulement une fois profil+onboarding reellement complets (toutes les branches
    // au-dessus sont deja passees) -- un nouvel inscrit traverse donc bien le parcours guide/la
    // verification de code AVANT de tomber sur la liste d'attente, jamais a la place. Les admins
    // ET les comptes `approved` passent directement a la navigation normale juste en dessous,
    // sans aucune autre condition. `accessStatus === null` : get_my_access() n'a pas encore
    // repondu -- meme ecran de chargement neutre que les autres portes plus haut, jamais de
    // dashboard affiche avant de savoir (et jamais la liste d'attente affichee a tort non plus).
    if (isWaitlistModeEnabled() && accessStatus === null) {
      return <div style={{ minHeight: '100vh', backgroundColor: 'var(--c-080808)' }} />;
    }
    if (isWaitlistModeEnabled() && !isAdmin && accessStatus !== 'approved') {
      if (rewardsTermsOpen) {
        return <RewardsTermsPage lang={lang} onBack={() => setRewardsTermsOpen(false)} />;
      }
      return (
        <WaitlistPage
          utilisateur={utilisateur}
          referralCode={referralCode}
          lang={lang}
          onLogout={handleDeconnexion}
          onOpenRewardsTerms={() => setRewardsTermsOpen(true)}
          onOpenLegal={openLegalRoute}
        />
      );
    }

    // ===================== Navigation principale (refonte du 14 decembre 2026, corrigee le
    // 18 decembre 2026 -- voir le resume de la tache qui a introduit ce correctif) =====================
    // Betrics se concentre sur l'analyse avancee des joueurs et la gestion de bankroll pour la
    // beta/le lancement (voir src/featureFlags.js), mais la navigation elle-meme reste celle
    // d'avant cette refonte, Pool en moins : Accueil, Recherche, Analyses, Paris, Bankroll, dans
    // cet ordre, sur bureau ET mobile -- Bets/Bankroll sont desormais directement visibles sur
    // mobile aussi (plus caches dans "Plus"), Recherche garde son comportement d'avant (ouvre
    // RechercheOverlay, ne change jamais de page, voir handleSelectTab plus bas). Seul Pool est
    // cache derriere le drapeau `pool`, jamais supprime.
    const poolVisible = isFeatureEnabled('pool', { isAdmin });
    const tabsPrincipaux = [
      { id: 'home', label: t('nav_tab_home'), Icon: IconHome },
      { id: 'search', label: t('nav_tab_search'), Icon: IconSearch },
      { id: 'stats', label: t('nav_tab_analyses'), Icon: IconBarChart, badge: savedPicksCount },
      { id: 'bets', label: t('menu_bets'), Icon: IconTicket },
      { id: 'bankroll', label: t('menu_bankroll'), Icon: IconWallet },
    ];
    // 2e groupe (sous un separateur sur la sidebar desktop, dans la feuille "..." sur mobile) --
    // VIDE pour un utilisateur normal (Pool cache) : la sidebar n'affiche alors aucun separateur
    // et la bottom nav mobile aucun onglet "Plus" (voir tabsMobile plus bas). Reapparait pour un
    // admin (apercu, `adminPreview: true` -- voir AppSidebar/MoreSheet pour le badge "Apercu
    // admin" correspondant) tant que le drapeau `pool` n'est pas reellement active.
    const tabsSecondaires = poolVisible
      ? [{ id: 'pooldraft', label: t('nav_tab_pool'), Icon: IconStar, adminPreview: !isFeatureEnabled('pool', { isAdmin: false }) }]
      : [];
    // Bottom nav mobile : tabsPrincipaux (Accueil/Recherche/Analyses/Paris/Bankroll) + un dernier
    // onglet "Plus" (icone hamburger) SEULEMENT s'il y a quelque chose a y montrer (tabsSecondaires
    // non vide, Pool pour un admin) -- jamais un onglet "Plus" vide pour un utilisateur normal.
    // Id 'more' n'est jamais une page reelle : intercepte dans handleSelectBottomNavTab avant
    // d'atteindre handleSelectTab/setPage.
    const tabsMobile = tabsSecondaires.length > 0
      ? [...tabsPrincipaux, { id: 'more', label: t('nav_more_title'), Icon: IconHamburgerMenu }]
      : tabsPrincipaux;
    const activeId = joueurFicheGlobal || equipeFicheGlobal ? null : page;
    // "Plus" doit apparaitre actif quand la page couramment affichee est une des sections de la
    // feuille (Pool, pour un admin), meme si la feuille elle-meme n'est pas ouverte -- jamais les
    // deux onglets distincts actifs en meme temps.
    const activeIdMobile = activeId && tabsSecondaires.some(ts => ts.id === activeId) ? 'more' : activeId;

    function handleSelectTab(tab) {
      if (tab.id === 'search') { setShowRecherche(true); return; }
      setJoueurFicheGlobal(null);
      setEquipeFicheGlobal(null);
      irVersOnglet(tab.id);
    }

    function handleSelectBottomNavTab(tab) {
      if (tab.id === 'more') { setMoreSheetOuvert(true); return; }
      handleSelectTab(tab);
    }

    // Titre affiche au centre de la top bar mobile (pas d'equivalent desktop, la sidebar n'a pas
    // de titre de page -- le contenu de chaque page porte deja son propre h1/h2).
    const titresPage = {
      home: t('nav_tab_home'), stats: t('nav_tab_analyses'),
      profil: t('profile_title'), parametres: t('settings_title'), bets: t('menu_bets'), bankroll: t('menu_bankroll'),
      performance: t('perf_title'), pooldraft: t('nav_tab_pool'), admin: t('menu_admin'), classement: t('nav_tab_rank'),
    };
    const pageTitle = joueurFicheGlobal
      ? (joueurFicheGlobal.nom || t('nav_tab_search'))
      : equipeFicheGlobal
      ? (equipeFicheGlobal.equipe?.teamName?.default || equipeFicheGlobal.equipe?.teamAbbrev?.default || t('nav_tab_search'))
      : (titresPage[page] || t('nav_tab_home'));

    const contenuPrincipal = joueurFicheGlobal ? (
      <div style={{ padding: isMobile ? '16px' : '32px', maxWidth: '900px', margin: '0 auto' }}>
        <FicheJoueurStats
          joueur={joueurFicheGlobal}
          onBack={() => setJoueurFicheGlobal(null)}
          onAnalyser={(j) => { setPendingOpenPlayer(j); setJoueurFicheGlobal(null); setEquipeFicheGlobal(null); irVersOnglet('stats'); }}
        />
      </div>
    ) : equipeFicheGlobal ? (
      <div style={{ padding: isMobile ? '16px' : '32px', maxWidth: '900px', margin: '0 auto' }}>
        <FicheEquipeWS theme={WS_THEME[mode]} equipe={equipeFicheGlobal.equipe} skaters={equipeFicheGlobal.skaters}
          onBack={() => setEquipeFicheGlobal(null)}
          onSelectPlayer={(j) => { setEquipeFicheGlobal(null); setJoueurFicheGlobal(j); }} />
      </div>
    ) : page === 'profil' ? (
      <ProfilePage utilisateur={utilisateur} lang={lang} onBack={closeProfileOrSettings} onGoToSettings={goToSettings} onGoToPersonalInfo={() => { goToSettings(); openSettingsSub('informations'); }} onGoToRank={() => irVersOnglet('classement')} />
    ) : page === 'parametres' ? (
      <SettingsPage utilisateur={utilisateur} lang={lang} setLang={setLang} onBack={closeProfileOrSettings}
        subPage={settingsSubPage} onOpenSub={openSettingsSub} onCloseSub={closeSettingsSub}
        onLogout={handleDeconnexion} onDeleteAccount={handleDeleteAccount} onOpenLegal={openLegalRoute} />
    ) : page === 'bets' ? (
      <BetsPage lang={lang} />
    ) : page === 'bankroll' ? (
      <BankrollPage utilisateur={utilisateur} onBack={() => irVersOnglet('home')} lang={lang} />
    ) : page === 'performance' ? (
      <PerformanceInsights utilisateur={utilisateur} lang={lang} onBack={() => irVersOnglet('home')} initialPeriod={pendingInsightsPeriod} />
    ) : page === 'pooldraft' ? (
      // isFeatureEnabled verifie le drapeau `pool` (src/featureFlags.js) -- jamais rendu pour un
      // non-admin tant que le Pool n'est pas offert, meme avant que l'effet de redirection
      // ci-dessus ait eu le temps de jouer. Le badge "Apercu admin" s'affiche uniquement quand la
      // seule raison de l'acces est le statut admin (jamais quand le drapeau/la variable
      // d'environnement active reellement le Pool pour tout le monde).
      isFeatureEnabled('pool', { isAdmin }) ? (
        <>
          {!isFeatureEnabled('pool', { isAdmin: false }) && (
            <div style={{ padding: isMobile ? '12px 16px 0' : '24px 32px 0', maxWidth: '900px', margin: '0 auto' }}>
              <AdminPreviewBadge t={t} />
            </div>
          )}
          <PoolHub utilisateur={utilisateur} lang={lang} openPoolId={pendingOpenPoolId} onConsumedOpenPoolId={() => setPendingOpenPoolId(null)} />
        </>
      ) : null
    ) : page === 'classement' ? (
      <RankPage utilisateur={utilisateur} lang={lang} onBack={closeProfilRank} onOpenLegal={openLegalRoute} />
    ) : page === 'admin' ? (
      // isAdmin verifie cote base de donnees (RPC is_admin(), voir useIsAdmin) -- jamais rendu
      // pour un non-admin, meme avant que le useEffect de redirection plus haut ait eu le temps
      // de jouer.
      isAdmin ? <AdminPage lang={lang} onBack={() => irVersOnglet('home')} /> : null
    ) : page === 'stats' ? (
      // Analyses fusionne Matchs (contenu historique d'AnalysesFlux) et Modeles (ex-page a part,
      // ModelesFlux intact) derriere un controle segmente -- voir plus bas, pres du selecteur
      // NHL/NFL. Chaque composant reste monte/demonte entierement au changement d'onglet (pas de
      // rendu simultane), comme avant quand c'etaient deux pages separees.
      statsSousOnglet === 'modeles' ? (
        <ModelesFlux />
      ) : (
        <AnalysesFlux onLigueChange={(l) => setLigueAnalyses(l)} lang={lang} utilisateur={utilisateur}
          pendingOpenPlayer={pendingOpenPlayer} onConsumedOpenPlayer={() => setPendingOpenPlayer(null)} />
      )
    ) : (
      <HomeDashboard
        utilisateur={utilisateur} lang={lang}
        onGoToProps={() => { choisirStatsSousOnglet('modeles'); irVersOnglet('stats'); }} onGoToAnalytics={() => irVersOnglet('stats')} onGoToBets={() => irVersOnglet('bets')}
        onGoToPerformance={(periode) => { setPendingInsightsPeriod(periode || 'all'); setPage('performance'); }}
        onOpenTeamFiche={(equipe) => { if (equipe) { setJoueurFicheGlobal(null); setEquipeFicheGlobal({ equipe, skaters: [] }); } }}
        pendingDepositAccounts={pendingDepositAccounts} onDismissDepositPrompt={() => setPendingDepositAccounts(null)}
      />
    );

    return (
      <div style={{ fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif', backgroundColor: 'var(--c-080808)', minHeight: '100vh', color: 'var(--c-white)', paddingLeft: isMobile ? 0 : `${SIDEBAR_WIDTH_COMPACT}px`, paddingTop: isMobile ? `calc(${MOBILE_TOPBAR_HEIGHT}px + env(safe-area-inset-top))` : 0, paddingBottom: isMobile ? 'calc(80px + env(safe-area-inset-bottom))' : 0 }}>

        {!isMobile && (
          <AppSidebar
            tabsPrincipaux={tabsPrincipaux} tabsSecondaires={tabsSecondaires} activeId={activeId} onSelectTab={handleSelectTab}
            utilisateur={utilisateur} avatarUrl={avatarUrl} displayName={displayName} username={username} firstName={firstName} themePref={themePref} setThemePref={setThemePref} lang={lang} setLang={setLang}
            onGoToProfile={goToProfile} onGoToSettings={goToSettings} onLogout={handleDeconnexion} onGoToRank={() => irVersOnglet('classement')} t={t}
            isAdmin={isAdmin} onGoToAdmin={() => irVersOnglet('admin')}
          />
        )}

        {isMobile && (
          <MobileTopBar
            title={pageTitle} onGoHome={() => handleSelectTab({ id: 'home' })}
            utilisateur={utilisateur} avatarUrl={avatarUrl} displayName={displayName} username={username} firstName={firstName}
            themePref={themePref} setThemePref={setThemePref} lang={lang} setLang={setLang}
            onGoToProfile={goToProfile} onGoToSettings={goToSettings} onLogout={handleDeconnexion} onGoToRank={() => irVersOnglet('classement')} t={t}
            isAdmin={isAdmin} onGoToAdmin={() => irVersOnglet('admin')}
          />
        )}

        {showRecherche && (
          <RechercheOverlay
            onClose={() => setShowRecherche(false)}
            onSelectPlayer={(j) => { setShowRecherche(false); setEquipeFicheGlobal(null); setJoueurFicheGlobal(j); }}
            onSelectTeam={(payload) => { setShowRecherche(false); setJoueurFicheGlobal(null); setEquipeFicheGlobal(payload); }}
          />
        )}

        {/* Selecteur de ligue + controle segmente Matchs/Modeles - visible sur l'onglet Analyses.
            Modeles (ex-page a part) vit desormais ici, memorise dans localStorage (voir
            statsSousOnglet) -- jamais de changement de page, juste un changement d'onglet local. */}
        {page === 'stats' && !joueurFicheGlobal && !equipeFicheGlobal && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', padding: '10px 20px', borderBottom: '1px solid var(--c-161616)' }}>
            <div style={{ display: 'flex', gap: '8px' }}>
              <div style={{ padding: '6px 16px', borderRadius: '20px', backgroundColor: '#f97316', color: 'white', fontSize: '12px', fontWeight: 'bold' }}>NHL</div>
              <div style={{ padding: '6px 16px', borderRadius: '20px', backgroundColor: 'var(--c-1a1a1a)', border: '1px solid var(--c-222)', color: 'var(--c-555)', fontSize: '12px', cursor: 'not-allowed' }}>NFL · Bientôt</div>
            </div>
            <div style={{ display: 'flex', gap: '4px', backgroundColor: 'var(--c-0d0d0d)', borderRadius: '10px', padding: '3px', border: '1px solid var(--c-161616)' }}>
              {[['matchs', t('analyses_tab_matches')], ['modeles', t('nav_tab_models')]].map(([cle, libelle]) => (
                <button key={cle} onClick={() => choisirStatsSousOnglet(cle)}
                  style={{ padding: '7px 18px', minHeight: '38px', boxSizing: 'border-box', borderRadius: '7px', border: 'none', cursor: 'pointer', backgroundColor: statsSousOnglet === cle ? '#f97316' : 'transparent', color: statsSousOnglet === cle ? 'white' : 'var(--c-555)', fontSize: '12.5px', fontWeight: statsSousOnglet === cle ? '700' : '600' }}>
                  {libelle}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Pas de ticker ici pour l'onglet Analyses : AnalysesFlux affiche desormais son
            propre bandeau de scores cliquable (ouvre l'onglet matchup), voir Analyses.js. */}

        {/* Contenu */}
        <div style={{ padding: '0' }}>
          {contenuPrincipal}
        </div>

        {isMobile && (
          <BottomNav tabs={tabsMobile} activeId={activeIdMobile} onSelectTab={handleSelectBottomNavTab} />
        )}

        {isMobile && moreSheetOuvert && (
          <MoreSheet tabs={tabsSecondaires} onSelectTab={handleSelectTab} onClose={() => setMoreSheetOuvert(false)} t={t} />
        )}
      </div>
    );
  }

  // App non connectée — site public (accueil, Pool, Tarifs, outils, guide -- voir
  // src/PublicSite.js). "Se connecter" (mode='login') va toujours directement a l'ecran de
  // connexion existant. "Commencer"/"Créer un compte" (mode='signup', tous les boutons
  // d'inscription de ces pages) lance desormais les 5 etapes d'onboarding AVANT l'inscription --
  // voir onboardingStep plus haut. Les deux cas poussent une nouvelle entree d'historique (voir
  // openAuth/openOnboardingStep1) pour que le bouton retour revienne a l'accueil.
  return (
    <>
      {accountDeletedBanner && (
        <div style={{ backgroundColor: 'rgba(34,197,94,0.12)', borderBottom: '1px solid rgba(34,197,94,0.3)', color: '#22c55e', fontSize: '13px', fontWeight: '600', textAlign: 'center', padding: '10px 16px', position: 'relative' }}>
          {getT(lang)('account_deleted_message')}
          <button type="button" onClick={() => setAccountDeletedBanner(false)} aria-label="×"
            style={{ position: 'absolute', right: '14px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#22c55e', cursor: 'pointer', fontSize: '16px', lineHeight: 1 }}>
            ×
          </button>
        </div>
      )}
      <PublicSite
        lang={lang}
        setLang={setLang}
        onOpenAuth={(mode) => {
          if (mode === 'signup') {
            // "Get started" : nouveau parcours guide (/commencer) des que le drapeau est actif,
            // ancien onboarding pre-inscription (openOnboardingStep1) sinon -- repli intact, voir
            // docs/FEATURE_FLAGS.md.
            if (isFeatureEnabled('guidedOnboarding', { isAdmin })) openCommencer(); else openOnboardingStep1();
          } else {
            openAuth(mode);
          }
        }}
        onOpenLegal={openLegalRoute}
      />
    </>
  );
}

// Enveloppe PreferencesProvider (src/PreferencesContext.js, format des cotes + devise) autour de
// TOUTE l'app -- `App` reste le nom/la signature exportee (import App from './App'; <App />),
// aucun test existant n'a besoin de changer. Le Provider ecoute sa propre session (voir ce
// fichier) : decouple d'AppInner, qui reste sinon totalement inchange.
function App() {
  return (
    <PreferencesProvider>
      <AppInner />
    </PreferencesProvider>
  );
}

export default App;
 