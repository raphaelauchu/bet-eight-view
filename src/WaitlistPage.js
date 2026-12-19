import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getT } from './i18n';
import { titreDeuxTons } from './GuidedOnboarding';
import { useIsMobile } from './useIsMobile';
import { LAUNCH_FREE_MONTHS, REFERRAL_REWARD_TIERS, nextReferralTier } from './referralConfig';

// ===================== Page de liste d'attente (mode pre-lancement, 19 decembre 2026) ============
// Montee par src/App.js des qu'un utilisateur authentifie (profil complet, pas admin) a
// access_status !== 'approved' et que src/securityConfig.js:WAITLIST_MODE est actif -- AUCUNE
// navigation autour (pas de sidebar/bottom nav), seulement cette page + Se deconnecter. Reutilise
// l'identite visuelle du parcours guide (.go2-* -- src/index.css, titreDeuxTons de
// src/GuidedOnboarding.js) plutot qu'un nouveau systeme de styles.
const REFERRAL_DOMAIN = 'betrics.ca';

export default function WaitlistPage({ utilisateur, referralCode, lang = 'en', onLogout, onOpenRewardsTerms, onOpenLegal }) {
  const t = getT(lang);
  const isMobile = useIsMobile();

  const [verifiedCount, setVerifiedCount] = useState(null);
  const [erreur, setErreur] = useState('');
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    let annule = false;
    supabase.rpc('get_my_referrals').then(({ data, error }) => {
      if (annule) return;
      if (error || !data) { setErreur(t('waitlist_error_referrals')); return; }
      setVerifiedCount(data.verified_count ?? 0);
    }).catch(() => { if (!annule) setErreur(t('waitlist_error_referrals')); });
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utilisateur?.id]);

  const lienParrainage = `${REFERRAL_DOMAIN}/?ref=${referralCode || ''}`;
  const urlCompletee = `https://${lienParrainage}`;
  const prochainPalier = verifiedCount != null ? nextReferralTier(verifiedCount) : null;
  const moisMaxPossible = REFERRAL_REWARD_TIERS[REFERRAL_REWARD_TIERS.length - 1]?.bonusMonths || 0;

  async function copierLien() {
    try {
      await navigator.clipboard.writeText(urlCompletee);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch { /* presse-papier indisponible -- pas bloquant, le lien reste lisible/selectionnable */ }
  }

  async function partagerLien() {
    if (!navigator.share) return;
    try { await navigator.share({ url: urlCompletee }); } catch { /* annule par l'utilisateur -- rien a faire */ }
  }

  return (
    <div className="go2-shell" data-go2-step="0">
      <div className="go2-bg" />

      <div className="go2-topbar">
        <img src="/logo192.png" alt="Betrics" width="30" height="30" style={{ borderRadius: '9px' }} />
        <div className="go2-topbar-actions">
          <button type="button" onClick={onLogout} className="go2-logout-link">{t('go_logout')}</button>
        </div>
      </div>

      <div className="go2-content">
        <div className="go2-welcome go2-step-anim" style={{ maxWidth: '520px' }}>
          <p className="go2-eyebrow">{t('waitlist_eyebrow')}</p>
          <h1 className="go2-welcome-title">{isMobile ? titreDeuxTons(t('waitlist_title')) : t('waitlist_title')}</h1>
          <p className="go2-welcome-sub">{t('waitlist_sub')}</p>

          <div className="go2-panel" style={{ width: '100%', textAlign: 'left', marginTop: '18px' }}>
            <label className="go2-label" htmlFor="waitlist-referral-link">{t('waitlist_referral_title')}</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input id="waitlist-referral-link" className="go2-input" value={lienParrainage} readOnly onFocus={e => e.target.select()} />
              <button type="button" onClick={copierLien} className="go2-btn-google" style={{ width: 'auto', padding: '0 18px', flexShrink: 0 }}>
                {copie ? t('waitlist_copy_done') : t('waitlist_copy_btn')}
              </button>
              {typeof navigator !== 'undefined' && navigator.share && (
                <button type="button" onClick={partagerLien} className="go2-btn-google" style={{ width: 'auto', padding: '0 18px', flexShrink: 0 }}>
                  {t('waitlist_share_btn')}
                </button>
              )}
            </div>

            <div style={{ marginTop: '20px' }}>
              {erreur ? (
                <p className="go2-error-text">{erreur}</p>
              ) : verifiedCount == null ? (
                <p className="go2-hint">{t('admin_loading')}</p>
              ) : (
                <>
                  <p className="go2-hint" style={{ fontSize: '14px', color: 'var(--c-white)', fontWeight: 700 }}>
                    {t('waitlist_friends_verified').replace('{count}', verifiedCount)}
                  </p>
                  <div className="go2-strength-track" style={{ marginTop: '8px' }}>
                    <div
                      className="go2-strength-fill"
                      style={{
                        width: prochainPalier ? `${Math.min(100, (verifiedCount / prochainPalier.friends) * 100)}%` : '100%',
                        backgroundColor: '#f97316',
                      }}
                    />
                  </div>
                  <p className="go2-hint" style={{ marginTop: '8px' }}>
                    {prochainPalier
                      ? t('waitlist_tier_progress')
                        .replace('{remaining}', Math.max(0, prochainPalier.friends - verifiedCount))
                        .replace('{months}', prochainPalier.bonusMonths)
                      : t('waitlist_all_tiers_reached')}
                  </p>
                </>
              )}
            </div>

            <div style={{ height: '1px', backgroundColor: 'rgba(255,255,255,0.1)', margin: '18px 0' }} />

            <p className="go2-hint">{t('waitlist_launch_reminder').replace('{months}', LAUNCH_FREE_MONTHS)}</p>
            <p className="go2-hint">
              {t('waitlist_rewards_disclaimer').replace('{months}', moisMaxPossible)}{' '}
              <button type="button" onClick={onOpenRewardsTerms} className="go2-inline-link">{t('waitlist_rewards_terms_link')}</button>.
            </p>
          </div>

          <p className="go2-hint" style={{ marginTop: '18px' }}>
            {t('waitlist_privacy_reminder')}{' '}
            <button type="button" onClick={() => onOpenLegal && onOpenLegal('privacy')} className="go2-inline-link">{t('landing_footer_legal_privacy')}</button>.
          </p>
        </div>
      </div>
    </div>
  );
}
