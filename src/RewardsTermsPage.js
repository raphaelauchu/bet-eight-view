import React from 'react';
import { getT } from './i18n';
import { REWARDS_TERMS_BODY } from './rewardsTermsConfig';
import { LAUNCH_FREE_MONTHS, REFERRAL_REWARD_TIERS } from './referralConfig';

// ===================== Conditions de recompense de parrainage (19 decembre 2026) =====================
// Page legere ouverte DEPUIS src/WaitlistPage.js (authentifie uniquement -- pas une route publique
// indexee comme src/LegalPage.js, cette fonctionnalite n'existe que pendant le mode liste
// d'attente). Reutilise les classes .ws-legal-* existantes (meme identite visuelle que les vraies
// pages legales) sans dupliquer leur machinerie de sections/blocs i18n -- un seul paragraphe
// "[A CONFIRMER]" (src/rewardsTermsConfig.js) tant qu'un humain n'a pas valide le texte exact.
export default function RewardsTermsPage({ lang = 'en', onBack }) {
  const t = getT(lang);
  const maxBonus = REFERRAL_REWARD_TIERS[REFERRAL_REWARD_TIERS.length - 1]?.bonusMonths || 0;

  return (
    <div className="ws-root">
      <div className="ws-legal-draft-banner">{t('legal_draft_banner_text')}</div>
      <div className="ws-legal-page ws-container">
        <div className="ws-legal-header">
          <img src="/logo192.png" alt="Betrics" width="32" height="32" className="ws-legal-logo" />
          <button type="button" className="ws-btn ws-btn-ghost" onClick={onBack}>{t('legal_back_home')}</button>
        </div>

        <h1 className="ws-h2 ws-legal-title">{t('waitlist_rewards_terms_link')}</h1>

        <section className="ws-legal-section">
          <p className="ws-legal-body">{t('waitlist_launch_reminder').replace('{months}', LAUNCH_FREE_MONTHS)}</p>
          <p className="ws-legal-body">{t('waitlist_rewards_disclaimer').replace('{months}', maxBonus)}</p>
          <ul className="ws-legal-list">
            {REFERRAL_REWARD_TIERS.map(palier => (
              <li key={palier.friends}>
                {t('waitlist_tier_progress').replace('{remaining}', palier.friends).replace('{months}', palier.bonusMonths)}
              </li>
            ))}
          </ul>
          <p className="ws-legal-body">{REWARDS_TERMS_BODY}</p>
        </section>
      </div>
    </div>
  );
}
