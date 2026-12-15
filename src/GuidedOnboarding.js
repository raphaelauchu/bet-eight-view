import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabase';
import { getT } from './i18n';
import {
  COUNTRIES, REGIONS_BY_COUNTRY, minimumAgeFor, computeAge, useUsernameAvailability,
} from './profileConfig';
import { formatOdds } from './oddsFormat';
import { playOnboardingVoice, VOICE_TEXTS } from './onboardingVoice';
import { useIsMobile } from './useIsMobile';

// ===================== Parcours guide de configuration du compte (16 decembre 2026, actif pour
// TOUT nouvel utilisateur depuis le 16 decembre 2026) ===============
// Derriere FEATURE_FLAGS.guidedOnboarding (src/featureFlags.js -- actif par defaut, coupable sans
// redeploiement via REACT_APP_FEATURE_GUIDED_ONBOARDING=false) -- voir src/App.js, seul endroit
// qui decide de l'afficher a la place de ProfileSetup+OnboardingFlow. Remplace les DEUX etapes
// existantes en une seule : ecrit directement sur `profiles` TOUS les champs que ProfileSetup
// aurait ecrits (nom/pseudo/region/age) ET marque l'onboarding complete, pour que l'etat
// profileCompleted/onboardingCompleted lu par src/App.js reste coherent -- le "profile gate"
// n'est pas casse, seulement court-circuite en une seule traversee. Un compte DEJA inscrit
// (profil et onboarding deja completes, avant ou apres ce changement) n'y repasse jamais, quel
// que soit l'etat du drapeau -- voir la condition dans src/App.js. Si le drapeau est coupe,
// `showAdminPreviewBadge` (voir plus bas) redevient vrai pour un admin uniquement : le parcours
// reste alors visible pour lui seul, exactement comme pendant sa periode de validation admin-only.
//
// Ecran d'accueil (orbe anime + "Commencer", debloque l'audio) puis 5 etapes, barre de progression
// en bas (Retour/Continuer, Entree continue), AUCUN bouton pour quitter le parcours (un lien
// discret "Se deconnecter" reste disponible, memes raisons que src/ProfileSetup.js -- un
// utilisateur connecte au mauvais compte Google doit pouvoir s'en sortir). Bureau : ecran divise,
// apercu du dashboard a droite (src/GuidedOnboarding.js:PreviewDashboard, maquette fidele -- PAS
// src/Home.js importe tel quel, qui declenche de vrais appels reseau/etat lourds inutiles ici),
// donnees toujours etiquetees "Exemple" (onboarding_example_badge). Mobile : apercu reduit
// au-dessus du formulaire (voir useIsMobile plus bas).

const ORANGE = '#f97316';
const CARD_BG = '#121824';
const CARD_BORDER = '1px solid #232b3a';

const inputStyle = { width: '100%', padding: '13px 14px', backgroundColor: CARD_BG, border: CARD_BORDER, borderRadius: '14px', color: 'var(--c-white)', fontSize: '14px', boxSizing: 'border-box', outline: 'none' };
const selectStyle = { ...inputStyle, cursor: 'pointer' };
const labelStyle = { display: 'block', marginBottom: '8px', color: 'var(--c-888)', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.6px' };

// ===================== Style de bankroll (etape 3) =====================
// Texte seulement -- jamais utilise pour inventer un solde ou creer un compte bankroll (meme regle
// que l'onboarding actuel, src/Onboarding.js : la personnalisation ne cree jamais d'argent).
// Stocke tel quel dans profiles.bankroll_style (supabase/migrations/20261216_guided_onboarding.sql).
export const BANKROLL_STYLES = [
  { value: 'starting', labelKey: 'go_bankroll_starting' },
  { value: 'casual', labelKey: 'go_bankroll_casual' },
  { value: 'regular', labelKey: 'go_bankroll_regular' },
  { value: 'pro', labelKey: 'go_bankroll_pro' },
];

// Donnees D'EXEMPLE pour l'apercu (jamais de vraies donnees -- toujours etiquetees "Exemple" dans
// le rendu, voir PreviewDashboard). Choisies pour varier visiblement d'un style a l'autre, sans
// pretendre a une quelconque precision statistique.
const EXAMPLE_BY_BANKROLL_STYLE = {
  starting: { balance: 250, points: [220, 232, 226, 241, 250] },
  casual: { balance: 850, points: [780, 820, 795, 860, 850] },
  regular: { balance: 3200, points: [2900, 3050, 2980, 3150, 3200] },
  pro: { balance: 12500, points: [11800, 12150, 11950, 12300, 12500] },
};

// E.164 : '+' puis 7 a 15 chiffres au total, premier chiffre non nul (specification standard).
// Champ optionnel -- vide OU juste l'indicatif par defaut pas encore complete ("+1", voir le champ
// plus bas) sont tous les deux valides (rien a valider). Les espaces de saisie (ex. "+1 555 123
// 4567") sont retires avant de comparer au format E.164 strict (qui n'en tolere aucun).
const PHONE_E164_REGEX = /^\+[1-9]\d{6,14}$/;
export function normalizePhone(valeur) {
  return (valeur || '').replace(/\s+/g, '');
}
export function isValidPhone(valeur) {
  const v = normalizePhone(valeur);
  return v === '' || v === '+1' || PHONE_E164_REGEX.test(v);
}

// Associe chaque etape (0 = accueil) a sa cle de voix (src/onboardingVoice.js) -- 'done' est jouee
// a part, sur l'ecran de transition final (voir GuidedOnboarding, etape 'done').
const VOICE_STEP_KEYS = { 0: 'welcome', 1: 'step1', 2: 'step2', 3: 'step3', 4: 'step4', 5: 'step5' };

function buildSparklinePath(points) {
  if (!points || points.length < 2) return '';
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const stepX = 100 / (points.length - 1);
  return points.map((p, i) => {
    const x = (i * stepX).toFixed(1);
    const y = (26 - ((p - min) / span) * 22).toFixed(1); // viewBox 0 0 100 30, marge haut/bas
    return `${i === 0 ? 'M' : 'L'}${x},${y}`;
  }).join(' ');
}

// Meme badge visuel que src/App.js:AdminPreviewBadge (cle i18n admin_preview_badge) -- redefini
// localement plutot qu'importe depuis App.js pour eviter un import circulaire (App.js importe
// GuidedOnboarding.js). N'affiche ce badge QUE quand showAdminPreviewBadge est vrai (la SEULE
// raison de voir ce parcours est le statut admin -- jamais quand le drapeau/la variable
// d'environnement l'active reellement pour tout le monde, voir src/App.js).
function AdminPreviewBadgeLocal({ t }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', backgroundColor: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.3)', borderRadius: '999px', padding: '3px 10px', fontSize: '11px', fontWeight: '700', color: '#f97316', letterSpacing: '0.3px', whiteSpace: 'nowrap' }}>
      {t('admin_preview_badge')}
    </span>
  );
}

// ===================== Orbe anime (ecran d'accueil) =====================
// Degrade radial orange/noir qui pulse doucement -- AUCUN visage, AUCUNE ressemblance avec un
// produit existant (demande explicite). Animation geree en CSS (src/index.css, prefixe .go-orb*),
// desactivee sous prefers-reduced-motion comme le reste de l'app (voir .auth-anim-* pour le meme
// principe). SVG purement decoratif, aria-hidden.
function Orb({ parle }) {
  return (
    <div className={`go-orb-wrap${parle ? ' go-orb-speaking' : ''}`} aria-hidden="true">
      <div className="go-orb-halo" />
      <div className="go-orb-core" />
    </div>
  );
}

// ===================== Apercu du dashboard (maquette fidele, donnees d'exemple) =====================
function PreviewDashboard({ t, firstName, username, bankrollStyle, step, lang }) {
  const exemple = EXAMPLE_BY_BANKROLL_STYLE[bankrollStyle] || EXAMPLE_BY_BANKROLL_STYLE.casual;
  const prenomAffiche = firstName.trim() || (lang === 'fr' ? 'toi' : 'there');
  const initiale = (username || firstName || '?').trim().slice(0, 1).toUpperCase();
  const cheminCourbe = useMemo(() => buildSparklinePath(exemple.points), [exemple]);
  const devise = (n) => `$${n.toLocaleString(lang === 'fr' ? 'fr-CA' : 'en-CA')}`;

  return (
    <div className="go-preview" data-testid="go-preview">
      <div className="go-preview-badge">{t('onboarding_example_badge')}</div>

      <div className="go-preview-topbar">
        <div className="go-preview-avatar" aria-hidden="true">{initiale}</div>
        <span className="go-preview-username">{username ? `@${username}` : '@…'}</span>
      </div>

      <p className="go-preview-greeting-label">{t('home_greeting_morning')}</p>
      <h3 className="go-preview-greeting-name">
        {lang === 'fr' ? `Bonjour, ${prenomAffiche}` : `Hello, ${prenomAffiche}`}
      </h3>

      <div className="go-preview-bankroll-card">
        <p className="go-preview-bankroll-label">{t('go_preview_bankroll_label')}</p>
        <p className="go-preview-balance">{devise(exemple.balance)}</p>
        <svg viewBox="0 0 100 30" className="go-preview-chart" preserveAspectRatio="none">
          <path d={cheminCourbe} fill="none" stroke={ORANGE} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>

      {step === 2 && (
        <p className="go-preview-note">{t('landing2_responsible_gambling')}</p>
      )}

      {step === 4 && (
        <div className="go-preview-odds-row">
          <span>{formatOdds(1.91, 'decimal')}</span>
          <span>{formatOdds(1.91, 'american')}</span>
          <span className="go-preview-league-pill">{t('go_league_nhl')}</span>
        </div>
      )}
    </div>
  );
}

function ProgressFooter({ t, step, peutContinuer, onBack, onContinue, finDeParcours }) {
  const pct = (step / 5) * 100;
  return (
    <div className="go-footer">
      <div className="go-progress-track"><div className="go-progress-fill" style={{ width: `${pct}%` }} /></div>
      <div className="go-footer-row">
        <button type="button" onClick={onBack} className="go-btn-ghost">{t('go_back')}</button>
        <span className="go-progress-label">{t('go_progress_step').replace('{n}', step)}</span>
        <button type="button" onClick={onContinue} disabled={!peutContinuer} className="go-btn-primary" style={{ opacity: peutContinuer ? 1 : 0.4, cursor: peutContinuer ? 'pointer' : 'default' }}>
          {finDeParcours ? t('go_finish_btn') : t('go_continue')}
        </button>
      </div>
    </div>
  );
}

export default function GuidedOnboarding({ utilisateur, lang = 'en', onComplete, onLogout, onOpenLegal, showAdminPreviewBadge = false }) {
  const t = getT(lang);
  const isMobile = useIsMobile();
  const [step, setStep] = useState(0); // 0 = accueil, 1-5 = etapes, 6 = transition finale ("done")
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  // ----- Champs des 5 etapes -----
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const usernameStatus = useUsernameAvailability(username, null);
  const [country, setCountry] = useState('CA');
  const [region, setRegion] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [bankrollStyle, setBankrollStyle] = useState('');
  const [oddsFormatChoisi, setOddsFormatChoisi] = useState('decimal');
  const [phone, setPhone] = useState('+1 ');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [erreur, setErreur] = useState('');

  const regionsDisponibles = REGIONS_BY_COUNTRY[country] || [];
  const age = useMemo(() => computeAge(birthDate), [birthDate]);
  const ageMinimum = minimumAgeFor(country, region);
  const sousAgeMinimum = !!(birthDate && region && age != null && age < ageMinimum);
  const phoneValide = isValidPhone(phone);

  // ===================== Voix : jouee a l'entree de chaque etape, coupee en avancant =====================
  // AUCUNE lecture avant le premier clic (audioUnlocked) -- politique de lecture automatique des
  // navigateurs + consigne explicite du produit. Les sous-titres (caption ci-dessous), eux,
  // restent TOUJOURS affiches des l'entree sur une etape, meme avant le premier clic ou le son
  // coupe (src/onboardingVoice.js:VOICE_TEXTS). Nettoyage (coupe le son en cours) a chaque
  // changement d'etape/de reglage son, via la fonction `arreter()` retournee par playOnboardingVoice.
  //
  // Cas special de l'accueil (etape 0) : AUCUN bouton "Continuer" n'y existe (voir le rendu plus
  // bas) -- des que "Commencer" debloque l'audio, cette meme phrase "welcome" sert aussi de
  // declencheur pour avancer automatiquement a l'etape 1, via le callback `onEnd` de
  // playOnboardingVoice (immediat si mp3/speechSynthesis sont tous deux indisponibles -- voir ce
  // module) -- ou apres un court delai fixe si le son est coupe (rien a attendre dans ce cas).
  const [caption, setCaption] = useState(VOICE_TEXTS.welcome);
  useEffect(() => {
    const cle = VOICE_STEP_KEYS[step];
    if (!cle) return undefined; // etape 6 ("done") geree par son propre effet plus bas
    setCaption(VOICE_TEXTS[cle] || '');
    if (!audioUnlocked) return undefined;

    function avancerDepuisAccueil() {
      if (step === 0) setStep(1);
    }

    if (!soundOn) {
      if (step !== 0) return undefined; // etapes 1-5 : rien a attendre, l'utilisateur avance lui-meme
      const id = setTimeout(avancerDepuisAccueil, 900);
      return () => clearTimeout(id);
    }

    const arreter = playOnboardingVoice(cle, step === 0 ? { onEnd: avancerDepuisAccueil } : undefined);
    return () => arreter();
  }, [step, audioUnlocked, soundOn]);

  // ===================== Ecran de transition finale ("done") =====================
  const finaliseAppeleeRef = useRef(false);
  useEffect(() => {
    if (step !== 6) return undefined;
    setCaption(VOICE_TEXTS.done);
    finaliseAppeleeRef.current = false;
    function terminer() {
      if (finaliseAppeleeRef.current) return;
      finaliseAppeleeRef.current = true;
      onComplete();
    }
    if (!soundOn) {
      const id = setTimeout(terminer, 1200);
      return () => clearTimeout(id);
    }
    const arreter = playOnboardingVoice('done', { onEnd: terminer });
    return () => arreter();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function commencer() {
    setAudioUnlocked(true);
  }

  // ===================== Entree = Continuer (accessibilite clavier) =====================
  const peutContinuerRef = useRef(false);
  const continuerRef = useRef(() => {});
  useEffect(() => {
    function surTouche(e) {
      if (e.key !== 'Enter') return;
      if (e.target && (e.target.tagName === 'BUTTON' || e.target.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      if (step === 0) { commencer(); return; }
      if (step >= 1 && step <= 5 && peutContinuerRef.current) continuerRef.current();
    }
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  async function soumettre() {
    setSubmitting(true);
    setErreur('');
    const maintenant = new Date().toISOString();
    const { error } = await supabase.from('profiles').upsert({
      id: utilisateur.id,
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      username,
      country,
      region,
      birth_date: birthDate,
      bankroll_style: bankrollStyle,
      odds_format: oddsFormatChoisi,
      currency: country === 'US' ? 'USD' : 'CAD',
      phone: (() => { const p = normalizePhone(phone); return (p === '' || p === '+1') ? null : p; })(),
      marketing_consent: marketingConsent,
      marketing_consent_at: marketingConsent ? maintenant : null,
      profile_completed_at: maintenant,
      onboarding_completed: true,
      onboarding_completed_at: maintenant,
      updated_at: maintenant,
    });
    setSubmitting(false);
    if (error) {
      if (error.message && error.message.includes('profiles_birth_date_min_age')) {
        setErreur(t('profile_setup_age_blocked').replace('{age}', 18));
      } else {
        setErreur(t('auth_error_generic'));
      }
      return;
    }
    setStep(6);
  }

  const validiteParEtape = {
    1: !!(firstName.trim() && lastName.trim() && usernameStatus === 'available'),
    2: !!(country && region && birthDate && !sousAgeMinimum),
    3: !!bankrollStyle,
    4: true,
    5: phoneValide && !submitting,
  };
  const peutContinuer = validiteParEtape[step] || false;
  peutContinuerRef.current = peutContinuer;

  function continuer() {
    if (!peutContinuer) return;
    if (step === 5) { soumettre(); return; }
    setStep(s => Math.min(s + 1, 5));
  }
  continuerRef.current = continuer;

  function reculer() {
    setStep(s => Math.max(s - 1, 0));
  }

  function toggleSon() {
    setSoundOn(v => !v);
  }

  if (step === 6) {
    return (
      <div className="go-shell go-shell-centered">
        <Orb parle={soundOn} />
        <p className="go-caption" role="status">{caption || VOICE_TEXTS.done}</p>
      </div>
    );
  }

  if (step === 0) {
    return (
      <div className="go-shell go-shell-centered">
        {showAdminPreviewBadge && <AdminPreviewBadgeLocal t={t} />}
        <p className="go-eyebrow">{t('go_welcome_eyebrow')}</p>
        <Orb parle={audioUnlocked && soundOn} />
        <h1 className="go-welcome-title">{t('go_welcome_title')}</h1>
        <p className="go-welcome-sub">{t('go_welcome_sub')}</p>
        <button type="button" onClick={commencer} className="go-btn-primary go-btn-large" disabled={audioUnlocked}>
          {t('go_start_btn')}
        </button>
        <button type="button" onClick={toggleSon} className="go-sound-toggle" aria-pressed={soundOn}>
          {soundOn ? t('go_sound_on') : t('go_sound_off')}
        </button>
        <p className="go-caption" role="status">{caption}</p>
      </div>
    );
  }

  const usernameMessage = usernameStatus === 'checking' ? t('profile_setup_username_checking')
    : usernameStatus === 'available' ? t('profile_setup_username_available')
    : usernameStatus === 'taken' ? t('profile_setup_username_taken')
    : usernameStatus === 'invalid' ? t('profile_setup_username_invalid')
    : null;
  const usernameColor = usernameStatus === 'available' ? '#22c55e' : (usernameStatus === 'taken' || usernameStatus === 'invalid') ? '#ef4444' : 'var(--c-666)';

  const preview = (
    <PreviewDashboard t={t} lang={lang} firstName={firstName} username={username} bankrollStyle={bankrollStyle} step={step} />
  );

  return (
    <div className="go-shell">
      <div className="go-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img src="/logo192.png" alt="Betrics" width="28" height="28" style={{ borderRadius: '8px' }} />
          {showAdminPreviewBadge && <AdminPreviewBadgeLocal t={t} />}
        </div>
        <div className="go-topbar-actions">
          <button type="button" onClick={toggleSon} className="go-sound-toggle go-sound-toggle-compact" aria-pressed={soundOn}>
            {soundOn ? t('go_sound_on') : t('go_sound_off')}
          </button>
          {onLogout && (
            <button type="button" onClick={onLogout} className="go-logout-link">{t('go_logout')}</button>
          )}
        </div>
      </div>

      <p className="go-caption go-caption-step" role="status">{caption}</p>

      <div className={isMobile ? 'go-split go-split-mobile' : 'go-split'}>
        {isMobile && <div className="go-preview-mobile-wrap">{preview}</div>}

        <div className="go-form-col">
          {step === 1 && (
            <div className="go-step">
              <h2 className="go-step-title">{t('go_step1_title')}</h2>
              <p className="go-step-sub">{t('go_step1_sub')}</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={labelStyle}>{t('profile_first_name')}</label>
                  <input value={firstName} onChange={e => setFirstName(e.target.value)} style={inputStyle} autoFocus />
                </div>
                <div>
                  <label style={labelStyle}>{t('profile_last_name')}</label>
                  <input value={lastName} onChange={e => setLastName(e.target.value)} style={inputStyle} />
                </div>
              </div>
              <div style={{ marginTop: '14px' }}>
                <label style={labelStyle}>{t('profile_username')}</label>
                <input value={username} onChange={e => setUsername(e.target.value.trim())} style={inputStyle} maxLength={20} />
                {usernameMessage && <div style={{ marginTop: '6px', fontSize: '12.5px', fontWeight: '600', color: usernameColor }}>{usernameMessage}</div>}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="go-step">
              <h2 className="go-step-title">{t('go_step2_title')}</h2>
              <p className="go-step-sub">{t('go_step2_sub')}</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={labelStyle}>{t('profile_setup_country_label')}</label>
                  <select value={country} onChange={e => { setCountry(e.target.value); setRegion(''); }} style={selectStyle}>
                    {COUNTRIES.map(c => <option key={c.code} value={c.code}>{t(c.labelKey)}</option>)}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>{t('profile_setup_region_label')}</label>
                  <select value={region} onChange={e => setRegion(e.target.value)} style={selectStyle}>
                    <option value="" disabled>{t('profile_setup_select_placeholder')}</option>
                    {regionsDisponibles.map(r => <option key={r.code} value={r.code}>{t(r.labelKey)}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ marginTop: '14px' }}>
                <label style={labelStyle}>{t('profile_setup_birthdate_label')}</label>
                <input type="date" value={birthDate} onChange={e => setBirthDate(e.target.value)} style={inputStyle} />
                {sousAgeMinimum && (
                  <div style={{ marginTop: '8px', padding: '12px 14px', borderRadius: '12px', backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
                    <p style={{ color: '#ef4444', fontSize: '13px', margin: 0, lineHeight: 1.5 }}>{t('profile_setup_age_blocked').replace('{age}', ageMinimum)}</p>
                  </div>
                )}
              </div>
              <p className="go-responsible-note">{t('landing2_responsible_gambling')}</p>
            </div>
          )}

          {step === 3 && (
            <div className="go-step">
              <h2 className="go-step-title">{t('go_step3_title')}</h2>
              <p className="go-step-sub">{t('go_step3_sub')}</p>
              <div className="go-choice-grid" role="radiogroup" aria-label={t('go_step3_title')}>
                {BANKROLL_STYLES.map(opt => (
                  <button type="button" key={opt.value} role="radio" aria-checked={bankrollStyle === opt.value}
                    onClick={() => setBankrollStyle(opt.value)}
                    className={`go-choice-card${bankrollStyle === opt.value ? ' go-choice-card-active' : ''}`}>
                    {t(opt.labelKey)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="go-step">
              <h2 className="go-step-title">{t('go_step4_title')}</h2>
              <p className="go-step-sub">{t('go_step4_sub')}</p>
              <label style={labelStyle}>{t('settings_odds_format_label')}</label>
              <div className="go-choice-grid go-choice-grid-2" role="radiogroup" aria-label={t('settings_odds_format_label')}>
                {['decimal', 'american'].map(fmt => (
                  <button type="button" key={fmt} role="radio" aria-checked={oddsFormatChoisi === fmt}
                    onClick={() => setOddsFormatChoisi(fmt)}
                    className={`go-choice-card${oddsFormatChoisi === fmt ? ' go-choice-card-active' : ''}`}>
                    {t(fmt === 'decimal' ? 'odds_format_decimal' : 'odds_format_american')}
                  </button>
                ))}
              </div>
              <label style={{ ...labelStyle, marginTop: '16px' }}>{t('go_leagues_label')}</label>
              <div className="go-league-grid">
                <div className="go-league-pill go-league-pill-active">{t('go_league_nhl')}</div>
                {['NFL', 'NBA', 'MLB'].map(ligue => (
                  <div key={ligue} className="go-league-pill go-league-pill-soon">{ligue} · {t('go_league_soon')}</div>
                ))}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="go-step">
              <h2 className="go-step-title">{t('go_step5_title')}</h2>
              <p className="go-step-sub">{t('go_step5_sub')}</p>
              <div>
                <label style={labelStyle}>{t('go_email_label')}</label>
                <input value={utilisateur?.email || ''} readOnly disabled style={{ ...inputStyle, opacity: 0.6, cursor: 'not-allowed' }} />
                <p className="go-field-hint">{t('go_email_readonly_note')}</p>
              </div>
              <div style={{ marginTop: '14px' }}>
                <label style={labelStyle}>{t('go_phone_label')}</label>
                <input value={phone} onChange={e => setPhone(e.target.value)} style={inputStyle} placeholder="+1 555 123 4567" inputMode="tel" />
                <p className="go-field-hint">{t('go_phone_hint')}</p>
                {!phoneValide && <p className="go-field-error">{t('go_phone_invalid')}</p>}
              </div>
              <label className="go-consent-row">
                <input type="checkbox" checked={marketingConsent} onChange={e => setMarketingConsent(e.target.checked)} style={{ width: '18px', height: '18px', marginTop: '1px', flexShrink: 0, accentColor: ORANGE }} />
                <span>{t('go_consent_label')}</span>
              </label>
              <p className="go-field-hint">
                {t('go_privacy_prefix')}{' '}
                <button type="button" onClick={() => onOpenLegal && onOpenLegal('privacy')} className="go-inline-link">{t('landing_footer_legal_privacy')}</button>.
              </p>
              {erreur && <p className="go-field-error" role="alert">{erreur}</p>}
            </div>
          )}
        </div>

        {!isMobile && <div className="go-preview-desktop-wrap">{preview}</div>}
      </div>

      <ProgressFooter t={t} step={step} peutContinuer={peutContinuer} onBack={reculer} onContinue={continuer} finDeParcours={step === 5} />
    </div>
  );
}
