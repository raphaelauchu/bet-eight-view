import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabase';
import { getT } from './i18n';
import {
  COUNTRIES, REGIONS_BY_COUNTRY, minimumAgeFor, computeAge, useUsernameAvailability,
} from './profileConfig';
import { formatOdds } from './oddsFormat';
import { useIsMobile } from './useIsMobile';
import { AUTH_GOOGLE_ENABLED, AUTH_EMAIL_ENABLED } from './authConfig';
import {
  AdminPreviewBadge, AppSidebar, SIDEBAR_WIDTH_COMPACT,
  IconHome, IconSearch, IconBarChart, IconTicket, IconWallet,
} from './AppNav';
import { HomeDashboard } from './Home';
import { computeGlobalBankroll, normalizeAllBets, betsForAccount } from './bankrollCalc';
import { buildExampleHomeData } from './guidedOnboardingExampleData';
import {
  readGuidedOnboardingAnswers, saveGuidedOnboardingAnswers, clearGuidedOnboardingAnswers,
  reponsesVides, fusionnerReponses, premiereEtapeIncomplete, ecrireProfilEtTerminerOnboarding,
} from './guidedOnboardingStorage';

// ===================== Parcours guide de configuration du compte (refonte du 16 decembre 2026) ====
// Fonctionne AVANT meme la creation du compte (utilisateur=null) -- remplace entierement l'ancien
// parcours pre-inscription (src/Onboarding.js, qui reste en place derriere ONBOARDING_ENABLED
// comme repli si FEATURE_FLAGS.guidedOnboarding est coupe, voir src/App.js). Les reponses des
// etapes 1-4 restent en localStorage tant qu'aucun compte n'existe (Loi 25 -- voir
// src/guidedOnboardingStorage.js), effacees des que le profil est ecrit sur `profiles`. Apercu =
// le VRAI src/Home.js + la VRAIE src/AppNav.js:AppSidebar, alimentes par des donnees d'EXEMPLE
// (src/guidedOnboardingExampleData.js, aucun appel Supabase) -- jamais une maquette, voir
// PreviewDesktopReal plus bas. Voix mise de cote (src/onboardingVoice.js:ONBOARDING_VOICE_ENABLED
// =false) : aucun son, aucune pastille/interrupteur de son dans ce rendu.

const PHONE_E164_REGEX = /^\+[1-9]\d{6,14}$/;
export function normalizePhone(valeur) {
  return (valeur || '').replace(/\s+/g, '');
}
export function isValidPhone(valeur) {
  const v = normalizePhone(valeur);
  return v === '' || v === '+1' || PHONE_E164_REGEX.test(v);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function isValidEmail(valeur) {
  return EMAIL_REGEX.test((valeur || '').trim());
}

// Force du mot de passe -- longueur >=8 ET au moins 2 classes de caracteres (minuscule/
// majuscule/chiffre/symbole) pour etre accepte ('medium'/'strong'). Purement cote client, aucune
// liste de mots de passe compromis (hors scope) -- meme regle minimale (6 caracteres) que
// src/ProfileSetup.js reste le plancher absolu cote Supabase, celle-ci est plus stricte par-dessus.
export function evaluerForceMotDePasse(motDePasse) {
  const v = motDePasse || '';
  if (v.length < 8) return { score: 0, label: 'weak' };
  let classes = 0;
  if (/[a-z]/.test(v)) classes++;
  if (/[A-Z]/.test(v)) classes++;
  if (/[0-9]/.test(v)) classes++;
  if (/[^a-zA-Z0-9]/.test(v)) classes++;
  if (classes <= 1) return { score: 1, label: 'weak' };
  if (classes === 2) return { score: 2, label: 'medium' };
  return { score: 3, label: 'strong' };
}

export const BANKROLL_STYLES = [
  { value: 'starting', labelKey: 'go_bankroll_starting' },
  { value: 'casual', labelKey: 'go_bankroll_casual' },
  { value: 'regular', labelKey: 'go_bankroll_regular' },
  { value: 'pro', labelKey: 'go_bankroll_pro' },
];

// Google (via Supabase) peuple generalement given_name/family_name ; a defaut, decoupe
// full_name/name sur le premier espace -- meme logique que src/ProfileSetup.js.
function nomsDepuisMetadataGoogle(utilisateur) {
  const meta = utilisateur?.user_metadata || {};
  if (meta.given_name || meta.family_name) return { firstName: meta.given_name || '', lastName: meta.family_name || '' };
  const full = (meta.full_name || meta.name || '').trim();
  if (!full) return { firstName: '', lastName: '' };
  const mots = full.split(/\s+/);
  return { firstName: mots[0] || '', lastName: mots.slice(1).join(' ') };
}

function mapErreurEcritureProfil(error, t) {
  if (error?.message && error.message.includes('profiles_birth_date_min_age')) {
    return t('profile_setup_age_blocked').replace('{age}', 18);
  }
  return t('auth_error_generic');
}

function GoogleIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.1 8.1 3l5.7-5.7C34.5 6.1 29.5 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.7-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.5 15.1 18.9 12 24 12c3.1 0 5.9 1.1 8.1 3l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.1 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.2-4.2 5.6l6.2 5.2C40.9 36 44 30.5 44 24c0-1.3-.1-2.7-.4-3.5z" />
    </svg>
  );
}

// ===================== Apercu du VRAI dashboard (desktop) -- src/Home.js + src/AppNav.js:AppSidebar
// reels, donnees d'exemple (src/guidedOnboardingExampleData.js), AUCUNE interactivite
// (pointer-events:none, voir .go2-preview-desktop-inner dans src/index.css). Un futur changement du
// dashboard se reflete donc automatiquement ici, sans aucune maintenance de maquette separee. ======
function PreviewDesktopReal({ t, lang, reponses }) {
  const exampleData = useMemo(() => buildExampleHomeData(reponses.firstName), [reponses.firstName]);
  // `utilisateur=null` (PAS un faux id) -- src/Home.js:HomeDashboard court-circuite deja ses
  // propres fetches via `exampleData`, mais d'AUTRES hooks internes a l'arbre du dashboard reel
  // (ex. src/Favoris.js:useFavorisData, pour la carte Watchlist/Picks sauvegardes) font leurs
  // propres requetes Supabase/reseau des que `utilisateur?.id` existe, INDEPENDAMMENT de
  // `exampleData` -- un faux id declencherait de vrais appels reseau pour un utilisateur
  // inexistant. `utilisateur=null` les neutralise tous proprement (ils gerent deja ce cas), sans
  // avoir a traquer/modifier chaque hook individuellement.
  const tabs = useMemo(() => ([
    { id: 'home', label: t('nav_tab_home'), Icon: IconHome },
    { id: 'search', label: t('nav_tab_search'), Icon: IconSearch },
    { id: 'stats', label: t('nav_tab_analyses'), Icon: IconBarChart },
    { id: 'bets', label: t('menu_bets'), Icon: IconTicket },
    { id: 'bankroll', label: t('menu_bankroll'), Icon: IconWallet },
  ]), [t]);

  return (
    <div className="go2-preview-desktop" data-testid="go2-preview-desktop">
      <span className="go2-preview-badge">{t('onboarding_example_badge')}</span>
      <div className="go2-preview-desktop-inner">
        <AppSidebar
          tabsPrincipaux={tabs} tabsSecondaires={[]} activeId="home" onSelectTab={() => {}}
          utilisateur={null} avatarUrl={null}
          displayName={reponses.username || reponses.firstName} username={reponses.username} firstName={reponses.firstName}
          themePref="dark" setThemePref={() => {}} lang={lang} setLang={() => {}}
          onGoToProfile={() => {}} onGoToSettings={() => {}} onLogout={() => {}} onGoToRank={() => {}}
          t={t} isAdmin={false} onGoToAdmin={() => {}} initialProfileMenuOpen
        />
        <div style={{ marginLeft: `${SIDEBAR_WIDTH_COMPACT}px` }}>
          <HomeDashboard
            utilisateur={null} lang={lang} exampleData={exampleData}
            onGoToProps={() => {}} onGoToAnalytics={() => {}} onGoToBets={() => {}}
            onGoToPerformance={() => {}} onOpenTeamFiche={() => {}}
          />
        </div>
      </div>
    </div>
  );
}

// ===================== Apercu compact (mobile) -- carte repliable, PAS le vrai Home (voir la tache :
// "L'apercu devient une carte compacte... repliable" sur mobile) =====================
function PreviewMobileCompact({ t, lang, reponses, expanded, onToggle }) {
  const exampleData = useMemo(() => buildExampleHomeData(reponses.firstName), [reponses.firstName]);
  const solde = useMemo(() => {
    // Meme pipeline de calcul que le vrai dashboard (src/bankrollCalc.js), pas un chiffre invente
    // a part -- voir src/guidedOnboardingExampleData.js.
    const allBets = normalizeAllBets(exampleData.paris, exampleData.betsAuto);
    const accountsWithData = exampleData.accounts.map(a => ({
      archivedAt: a.archived_at,
      transactions: exampleData.transactions.filter(tx => tx.account_id === a.id),
      bets: betsForAccount(allBets, a.id),
    }));
    return computeGlobalBankroll(accountsWithData);
  }, [exampleData]);
  const prenomAffiche = reponses.firstName.trim() || (lang === 'fr' ? 'toi' : 'there');
  const devise = (n) => `$${n.toLocaleString(lang === 'fr' ? 'fr-CA' : 'en-CA')}`;

  return (
    <div className="go2-preview-mobile" data-testid="go2-preview-mobile">
      <button type="button" className="go2-preview-mobile-toggle" onClick={onToggle} aria-expanded={expanded}>
        <span>{t('onboarding_example_badge')} · {t('go_preview_eyebrow')}</span>
        <span aria-hidden="true">{expanded ? '−' : '+'}</span>
      </button>
      {expanded && (
        <div className="go2-preview-mobile-body">
          <p className="go2-preview-greeting">{t('home_greeting_morning')}</p>
          <h3 className="go2-preview-greeting-name">{lang === 'fr' ? `Bonjour, ${prenomAffiche}` : `Hello, ${prenomAffiche}`}</h3>
          <div className="go2-preview-bankroll-card">
            <p className="go2-preview-bankroll-label">{t('go_preview_bankroll_label')}</p>
            <p className="go2-preview-balance">{devise(solde)}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function ProgressFooter({ t, step, peutContinuer, onBack, onContinue, finDeParcours, masquerContinuer }) {
  return (
    <div className="go2-footer">
      <div className="go2-footer-pill">
        <button type="button" onClick={onBack} className="go2-btn-ghost">{t('go_back')}</button>
        <div className="go2-segments" role="progressbar" aria-valuemin={1} aria-valuemax={5} aria-valuenow={step}>
          {[1, 2, 3, 4, 5].map(n => (
            <div key={n} className={`go2-segment${n <= step ? ' go2-segment-done' : ''}`}><div className="go2-segment-fill" /></div>
          ))}
        </div>
        {!masquerContinuer && (
          <button type="button" onClick={onContinue} disabled={!peutContinuer} className="go2-btn-primary" style={{ width: 'auto', padding: '13px 22px' }}>
            {finDeParcours ? t('go_finish_btn') : t('go_continue')}
          </button>
        )}
      </div>
    </div>
  );
}

export default function GuidedOnboarding({ utilisateur, lang = 'en', onComplete, onLogout, onOpenLegal, showAdminPreviewBadge = false }) {
  const t = getT(lang);
  const isMobile = useIsMobile();

  const [step, setStep] = useState(utilisateur ? 1 : 0);
  const [initialise, setInitialise] = useState(false);
  const [reponses, setReponses] = useState(reponsesVides());
  const [previewExpanded, setPreviewExpanded] = useState(false);

  const usernameStatus = useUsernameAvailability(reponses.username, null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [erreur, setErreur] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [emailConfirmPending, setEmailConfirmPending] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // ===================== Initialisation / reprise =====================
  // Pre-compte (utilisateur=null) : reprend depuis localStorage seul, aucune requete reseau.
  // Deja authentifie (retour de redirection Google, ou porte post-connexion de src/App.js pour un
  // profil incomplet) : fusionne reponses locales + ligne `profiles` existante + metadonnees
  // Google si rien d'autre n'est connu -- "entre dans le meme parcours a partir de l'etape qui
  // lui manque" (voir premiereEtapeIncomplete, src/guidedOnboardingStorage.js).
  useEffect(() => {
    let annule = false;
    (async () => {
      const local = readGuidedOnboardingAnswers();
      if (!utilisateur?.id) {
        const fusionnees = local ? fusionnerReponses(local, null) : reponsesVides();
        if (!annule) {
          setReponses(fusionnees);
          if (local) setStep(premiereEtapeIncomplete(fusionnees));
          setInitialise(true);
        }
        return;
      }
      const { data } = await supabase.from('profiles')
        .select('first_name, last_name, username, country, region, birth_date, bankroll_style, odds_format, phone, marketing_consent')
        .eq('id', utilisateur.id).single();
      if (annule) return;
      let fusionnees = fusionnerReponses(local, data);
      if (!fusionnees.firstName && !fusionnees.lastName) {
        const metaNoms = nomsDepuisMetadataGoogle(utilisateur);
        fusionnees = { ...fusionnees, firstName: metaNoms.firstName, lastName: metaNoms.lastName };
      }
      setEmail(utilisateur.email || '');
      setReponses(fusionnees);
      setStep(premiereEtapeIncomplete(fusionnees));
      setInitialise(true);
    })();
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [utilisateur?.id]);

  // Persiste en continu (Loi 25 : jamais envoye au serveur avant la creation du compte) -- apres
  // l'initialisation seulement, pour ne jamais ecraser une reprise avec les valeurs vides de
  // depart.
  useEffect(() => {
    if (!initialise) return;
    saveGuidedOnboardingAnswers(reponses);
  }, [reponses, initialise]);

  const regionsDisponibles = REGIONS_BY_COUNTRY[reponses.country] || [];
  const age = useMemo(() => computeAge(reponses.birthDate), [reponses.birthDate]);
  const ageMinimum = minimumAgeFor(reponses.country, reponses.region);
  const sousAgeMinimum = !!(reponses.birthDate && reponses.region && age != null && age < ageMinimum);
  const phoneValide = isValidPhone(reponses.phone);
  const emailValide = isValidEmail(email);
  const forceMotDePasse = useMemo(() => evaluerForceMotDePasse(password), [password]);

  function majReponse(champ, valeur) {
    setReponses(r => ({ ...r, [champ]: valeur }));
  }

  async function handleGoogle() {
    setGoogleLoading(true);
    setErreur('');
    saveGuidedOnboardingAnswers(reponses);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/commencer` },
    });
    if (error) {
      setErreur(t('auth_error_oauth_generic'));
      setGoogleLoading(false);
    }
    // Succes : redirection complete du navigateur -- rien d'autre a faire ici.
  }

  const validitesParEtape = {
    1: !!(reponses.firstName.trim() && reponses.lastName.trim() && usernameStatus === 'available'),
    2: !!(reponses.country && reponses.region && reponses.birthDate && !sousAgeMinimum),
    3: !!reponses.bankrollStyle,
    4: true,
  };
  const peutContinuer = validitesParEtape[step] ?? false;

  function continuer() {
    if (!peutContinuer) return;
    setStep(s => Math.min(s + 1, 5));
  }
  function reculer() {
    setStep(s => Math.max(s - 1, utilisateur ? 1 : 0));
  }

  // ===================== Etape finale (5) : deux chemins =====================
  // Deja authentifie (Google qui vient de revenir, ou reprise d'un compte existant) : AUCUN mot de
  // passe/courriel a demander -- juste confirmer contact + consentement, puis ecrire directement.
  async function terminerAuthentifie() {
    if (!phoneValide) return;
    setSubmitting(true);
    setErreur('');
    const { error } = await ecrireProfilEtTerminerOnboarding(supabase, utilisateur.id, reponses);
    setSubmitting(false);
    if (error) { setErreur(mapErreurEcritureProfil(error, t)); return; }
    clearGuidedOnboardingAnswers();
    onComplete();
  }

  // Pas encore de compte : courriel + mot de passe. Si Supabase exige une confirmation de
  // courriel (pas de session immediate dans la reponse), les reponses restent en localStorage --
  // src/App.js les applique a la premiere connexion reelle (meme mecanisme que l'ancien
  // src/Onboarding.js pour ce cas, voir ecrireProfilEtTerminerOnboarding).
  const peutCreerCompte = emailValide && forceMotDePasse.score >= 2 && phoneValide && !submitting;
  async function creerCompteEmail(e) {
    e.preventDefault();
    if (!peutCreerCompte) return;
    setSubmitting(true);
    setErreur('');
    saveGuidedOnboardingAnswers(reponses);
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      setErreur(error.message || t('auth_error_generic'));
      setSubmitting(false);
      return;
    }
    if (data?.session && data?.user) {
      const { error: erreurProfil } = await ecrireProfilEtTerminerOnboarding(supabase, data.user.id, reponses);
      setSubmitting(false);
      if (erreurProfil) { setErreur(mapErreurEcritureProfil(erreurProfil, t)); return; }
      clearGuidedOnboardingAnswers();
      onComplete();
      return;
    }
    setSubmitting(false);
    setEmailConfirmPending(true);
  }

  // ===================== Entree = Continuer (accessibilite clavier) =====================
  // Etape 5 : geree par la soumission native du formulaire (onSubmit), pas ce gestionnaire --
  // appuyer sur Entree dans un champ de ce formulaire le declenche deja nativement.
  const peutContinuerRef = useRef(peutContinuer);
  peutContinuerRef.current = peutContinuer;
  const continuerRef = useRef(continuer);
  continuerRef.current = continuer;
  useEffect(() => {
    function surTouche(e) {
      if (e.key !== 'Enter') return;
      if (e.target && (e.target.tagName === 'BUTTON' || e.target.tagName === 'TEXTAREA')) return;
      if (step === 0 || step === 5) return;
      e.preventDefault();
      if (peutContinuerRef.current) continuerRef.current();
    }
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [step]);

  if (!initialise) {
    return <div className="go2-shell" data-go2-step="0"><div className="go2-bg" /></div>;
  }

  const preview = isMobile
    ? <PreviewMobileCompact t={t} lang={lang} reponses={reponses} expanded={previewExpanded} onToggle={() => setPreviewExpanded(v => !v)} />
    : <PreviewDesktopReal t={t} lang={lang} reponses={reponses} />;

  // ===================== Ecran "Verifie ton courriel" (inscription par courriel, confirmation
  // requise) =====================
  if (emailConfirmPending) {
    return (
      <div className="go2-shell" data-go2-step="5">
        <div className="go2-bg" />
        <div className="go2-content">
          <div className="go2-welcome go2-step-anim">
            <div className="go2-panel" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '42px', marginBottom: '14px' }}>📧</div>
              <h1 className="go2-title">{t('go2_check_email_title')}</h1>
              <p className="go2-sub" style={{ marginBottom: 0 }}>
                {t('go2_check_email_sub')} <strong style={{ color: 'var(--c-white)' }}>{email}</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===================== Etape 0 : accueil (pre-compte uniquement) =====================
  if (step === 0) {
    return (
      <div className="go2-shell" data-go2-step="0">
        <div className="go2-bg" />
        <div className="go2-content">
          <div className="go2-welcome go2-step-anim">
            {showAdminPreviewBadge && <AdminPreviewBadge t={t} />}
            <p className="go2-eyebrow">{t('go_welcome_eyebrow')}</p>
            <h1 className="go2-welcome-title">{t('go_welcome_title')}</h1>
            <p className="go2-welcome-sub">{t('go_welcome_sub')}</p>
            {erreur && <div className="go2-error-box"><p role="alert">{erreur}</p></div>}
            <div className="go2-welcome-actions">
              <button type="button" onClick={() => setStep(1)} className="go2-btn-primary">{t('go_start_btn')}</button>
              {AUTH_GOOGLE_ENABLED && (
                <button type="button" onClick={handleGoogle} disabled={googleLoading} className="go2-btn-google">
                  <GoogleIcon /> {t('go2_continue_google')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const usernameMessage = usernameStatus === 'checking' ? t('profile_setup_username_checking')
    : usernameStatus === 'available' ? t('profile_setup_username_available')
    : usernameStatus === 'taken' ? t('profile_setup_username_taken')
    : usernameStatus === 'invalid' ? t('profile_setup_username_invalid')
    : null;
  const usernameColor = usernameStatus === 'available' ? '#4ade80' : (usernameStatus === 'taken' || usernameStatus === 'invalid') ? '#f87171' : 'rgba(255,255,255,0.4)';

  return (
    <div className="go2-shell" data-go2-step={String(step)}>
      <div className="go2-bg" />

      <div className="go2-topbar">
        <img src="/logo192.png" alt="Betrics" width="30" height="30" style={{ borderRadius: '9px' }} />
        <div className="go2-topbar-actions">
          {showAdminPreviewBadge && <AdminPreviewBadge t={t} />}
          {onLogout && <button type="button" onClick={onLogout} className="go2-logout-link">{t('go_logout')}</button>}
        </div>
      </div>

      <div className="go2-content">
        <div className={isMobile || step === 5 ? 'go2-split go2-split-solo go2-step-anim' : 'go2-split go2-step-anim'} key={step}>
          <div>
            {isMobile && step !== 5 && preview}

            {step === 1 && (
              <div className="go2-panel">
                <h2 className="go2-title">{t('go_step1_title')}</h2>
                <p className="go2-sub">{t('go_step1_sub')}</p>
                <div className="go2-row-2">
                  <div className="go2-field">
                    <label className="go2-label" htmlFor="go2-first-name">{t('profile_first_name')}</label>
                    <input id="go2-first-name" className="go2-input" value={reponses.firstName} onChange={e => majReponse('firstName', e.target.value)} autoFocus />
                  </div>
                  <div className="go2-field">
                    <label className="go2-label" htmlFor="go2-last-name">{t('profile_last_name')}</label>
                    <input id="go2-last-name" className="go2-input" value={reponses.lastName} onChange={e => majReponse('lastName', e.target.value)} />
                  </div>
                </div>
                <div className="go2-field">
                  <label className="go2-label" htmlFor="go2-username">{t('profile_username')}</label>
                  <input id="go2-username" className="go2-input" value={reponses.username} onChange={e => majReponse('username', e.target.value.trim())} maxLength={20} />
                  {usernameMessage && <div className="go2-hint" style={{ color: usernameColor, fontWeight: 600 }}>{usernameMessage}</div>}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="go2-panel">
                <h2 className="go2-title">{t('go_step2_title')}</h2>
                <p className="go2-sub">{t('go_step2_sub')}</p>
                <div className="go2-row-2">
                  <div className="go2-field">
                    <label className="go2-label" htmlFor="go2-country">{t('profile_setup_country_label')}</label>
                    <select id="go2-country" className="go2-select" value={reponses.country} onChange={e => { majReponse('country', e.target.value); majReponse('region', ''); }}>
                      {COUNTRIES.map(c => <option key={c.code} value={c.code}>{t(c.labelKey)}</option>)}
                    </select>
                  </div>
                  <div className="go2-field">
                    <label className="go2-label" htmlFor="go2-region">{t('profile_setup_region_label')}</label>
                    <select id="go2-region" className="go2-select" value={reponses.region} onChange={e => majReponse('region', e.target.value)}>
                      <option value="" disabled>{t('profile_setup_select_placeholder')}</option>
                      {regionsDisponibles.map(r => <option key={r.code} value={r.code}>{t(r.labelKey)}</option>)}
                    </select>
                  </div>
                </div>
                <div className="go2-field">
                  <label className="go2-label" htmlFor="go2-birthdate">{t('profile_setup_birthdate_label')}</label>
                  <input id="go2-birthdate" type="date" className="go2-input" value={reponses.birthDate} onChange={e => majReponse('birthDate', e.target.value)} />
                  {sousAgeMinimum && (
                    <div className="go2-error-box"><p>{t('profile_setup_age_blocked').replace('{age}', ageMinimum)}</p></div>
                  )}
                </div>
                <p className="go2-hint">{t('landing2_responsible_gambling')}</p>
              </div>
            )}

            {step === 3 && (
              <div className="go2-panel">
                <h2 className="go2-title">{t('go_step3_title')}</h2>
                <p className="go2-sub">{t('go_step3_sub')}</p>
                <div className="go2-choice-grid" role="radiogroup" aria-label={t('go_step3_title')}>
                  {BANKROLL_STYLES.map(opt => (
                    <button type="button" key={opt.value} role="radio" aria-checked={reponses.bankrollStyle === opt.value}
                      onClick={() => majReponse('bankrollStyle', opt.value)}
                      className={`go2-choice-card${reponses.bankrollStyle === opt.value ? ' go2-choice-card-active' : ''}`}>
                      {t(opt.labelKey)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="go2-panel">
                <h2 className="go2-title">{t('go_step4_title')}</h2>
                <p className="go2-sub">{t('go_step4_sub')}</p>
                <label className="go2-label">{t('settings_odds_format_label')}</label>
                <div className="go2-choice-grid" role="radiogroup" aria-label={t('settings_odds_format_label')}>
                  {['decimal', 'american'].map(fmt => (
                    <button type="button" key={fmt} role="radio" aria-checked={reponses.oddsFormat === fmt}
                      onClick={() => majReponse('oddsFormat', fmt)}
                      className={`go2-choice-card${reponses.oddsFormat === fmt ? ' go2-choice-card-active' : ''}`}>
                      {t(fmt === 'decimal' ? 'odds_format_decimal' : 'odds_format_american')} · {formatOdds(1.91, fmt)}
                    </button>
                  ))}
                </div>
                <label className="go2-label" style={{ marginTop: '18px', display: 'block' }}>{t('go_leagues_label')}</label>
                <div className="go2-league-grid">
                  <span className="go2-league-pill go2-league-pill-active">{t('go_league_nhl')}</span>
                  {['NFL', 'NBA', 'MLB'].map(ligue => (
                    <span key={ligue} className="go2-league-pill">{ligue} · {t('go_league_soon')}</span>
                  ))}
                </div>
              </div>
            )}

            {step === 5 && utilisateur && (
              <div className="go2-panel">
                <h2 className="go2-title">{t('go_step5_title')}</h2>
                <p className="go2-sub">{t('go_step5_sub')}</p>
                <div className="go2-field">
                  <label className="go2-label" htmlFor="go2-email-readonly">{t('go_email_label')}</label>
                  <input id="go2-email-readonly" className="go2-input" value={utilisateur.email || ''} readOnly disabled style={{ opacity: 0.6, cursor: 'not-allowed' }} />
                  <p className="go2-hint">{t('go_email_readonly_note')}</p>
                </div>
                <div className="go2-field">
                  <label className="go2-label" htmlFor="go2-phone-auth">{t('go_phone_label')}</label>
                  <input id="go2-phone-auth" className="go2-input" value={reponses.phone} onChange={e => majReponse('phone', e.target.value)} placeholder="+1 555 123 4567" inputMode="tel" />
                  <p className="go2-hint">{t('go_phone_hint')}</p>
                  {!phoneValide && <p className="go2-error-text">{t('go_phone_invalid')}</p>}
                </div>
                <label className="go2-consent-row">
                  <input type="checkbox" checked={reponses.marketingConsent} onChange={e => majReponse('marketingConsent', e.target.checked)} style={{ width: '18px', height: '18px', marginTop: '1px', flexShrink: 0, accentColor: '#f97316' }} />
                  <span>{t('go_consent_label')}</span>
                </label>
                <p className="go2-hint">
                  {t('go_privacy_prefix')}{' '}
                  <button type="button" onClick={() => onOpenLegal && onOpenLegal('privacy')} className="go2-inline-link">{t('landing_footer_legal_privacy')}</button>.
                </p>
                {erreur && <div className="go2-error-box"><p role="alert">{erreur}</p></div>}
                <button type="button" onClick={terminerAuthentifie} disabled={!phoneValide || submitting} className="go2-btn-primary" style={{ marginTop: '14px' }}>
                  {submitting ? t('saving_text') : t('go_finish_btn')}
                </button>
              </div>
            )}

            {step === 5 && !utilisateur && (
              <form className="go2-panel" onSubmit={creerCompteEmail}>
                <h2 className="go2-title">{t('go2_step5_create_title')}</h2>
                <p className="go2-sub">{t('go2_step5_create_sub')}</p>

                {AUTH_GOOGLE_ENABLED && (
                  <>
                    <button type="button" onClick={handleGoogle} disabled={googleLoading} className="go2-btn-google">
                      <GoogleIcon /> {t('go2_continue_google')}
                    </button>
                    {AUTH_EMAIL_ENABLED && (
                      <div className="go2-divider-row">
                        <div className="go2-divider-line" /><span className="go2-divider-label">{t('auth_or_divider')}</span><div className="go2-divider-line" />
                      </div>
                    )}
                  </>
                )}

                {AUTH_EMAIL_ENABLED && (
                  <>
                    <div className="go2-field">
                      <label className="go2-label" htmlFor="go2-email-create">{t('go_email_label')}</label>
                      <input id="go2-email-create" type="email" className="go2-input" value={email} onChange={e => setEmail(e.target.value)} required />
                    </div>
                    <div className="go2-field">
                      <label className="go2-label" htmlFor="go2-password-create">{t('auth_password_label')}</label>
                      <input id="go2-password-create" type="password" className="go2-input" value={password} onChange={e => setPassword(e.target.value)} required />
                      {password.length > 0 && (
                        <>
                          <div className="go2-strength-track">
                            <div className="go2-strength-fill" style={{
                              width: `${(forceMotDePasse.score / 3) * 100}%`,
                              backgroundColor: forceMotDePasse.label === 'strong' ? '#4ade80' : forceMotDePasse.label === 'medium' ? '#fbbf24' : '#f87171',
                            }} />
                          </div>
                          <p className="go2-strength-label" style={{ color: forceMotDePasse.label === 'strong' ? '#4ade80' : forceMotDePasse.label === 'medium' ? '#fbbf24' : '#f87171' }}>
                            {t(`go2_password_${forceMotDePasse.label}`)}
                          </p>
                        </>
                      )}
                    </div>
                    <div className="go2-field">
                      <label className="go2-label" htmlFor="go2-phone-create">{t('go_phone_label')}</label>
                      <input id="go2-phone-create" className="go2-input" value={reponses.phone} onChange={e => majReponse('phone', e.target.value)} placeholder="+1 555 123 4567" inputMode="tel" />
                      <p className="go2-hint">{t('go_phone_hint')}</p>
                      {!phoneValide && <p className="go2-error-text">{t('go_phone_invalid')}</p>}
                    </div>
                    <label className="go2-consent-row">
                      <input type="checkbox" checked={reponses.marketingConsent} onChange={e => majReponse('marketingConsent', e.target.checked)} style={{ width: '18px', height: '18px', marginTop: '1px', flexShrink: 0, accentColor: '#f97316' }} />
                      <span>{t('go_consent_label')}</span>
                    </label>
                    <p className="go2-hint">
                      {t('go2_legal_prefix')}{' '}
                      <button type="button" onClick={() => onOpenLegal && onOpenLegal('terms')} className="go2-inline-link">{t('landing_footer_legal_terms')}</button>
                      {' '}{t('auth_legal_and')}{' '}
                      <button type="button" onClick={() => onOpenLegal && onOpenLegal('privacy')} className="go2-inline-link">{t('landing_footer_legal_privacy')}</button>.
                    </p>
                    {erreur && <div className="go2-error-box"><p role="alert">{erreur}</p></div>}
                    <button type="submit" disabled={!peutCreerCompte} className="go2-btn-primary" style={{ marginTop: '6px' }}>
                      {submitting ? t('saving_text') : t('go2_create_account_btn')}
                    </button>
                  </>
                )}
              </form>
            )}
          </div>

          {!isMobile && step !== 5 && preview}
        </div>
      </div>

      {step !== 5 && (
        <ProgressFooter t={t} step={step} peutContinuer={peutContinuer} onBack={reculer} onContinue={continuer} finDeParcours={false} masquerContinuer={false} />
      )}
      {step === 5 && (
        <ProgressFooter t={t} step={step} peutContinuer={false} onBack={reculer} onContinue={() => {}} finDeParcours masquerContinuer />
      )}
    </div>
  );
}
