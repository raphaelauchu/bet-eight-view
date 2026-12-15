import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getT } from './i18n';
import { AUTH_GOOGLE_ENABLED, AUTH_EMAIL_ENABLED } from './authConfig';
import { libellerErreurPasskey } from './SecurityPage';

// ===================== Ecran de connexion/inscription (refonte "split" style Wealthsimple, 6
// decembre 2026) =====================
// AUCUN changement de logique dans ce fichier par rapport a la refonte du 27 nov 2026 (voir le
// commentaire plus bas, inchange) -- uniquement la mise en page et le style. >=900px : panneau de
// marque a gauche (~55%, toujours sombre -- identite de marque fixe, independante du theme) avec
// le logo et l'animation (voir AuthBrandAnimation plus bas) ; a droite, une grande carte arrondie
// qui suit le theme de l'app (var(--c-xxx), deja pilote globalement par data-theme sur <html>
// depuis src/App.js, meme hors connexion) et contient le formulaire. <900px : une seule colonne,
// en-tete de marque compact (logo + animation reduite, meme composant) puis la carte. Tout le CSS
// (mise en page + animation) vit dans src/index.css sous le prefixe .auth-* ; prefers-reduced-
// motion: reduce retombe sur un etat statique complet (jamais invisible/a moitie dessine), voir
// les regles la-bas.
//
// Logique originale (27 nov 2026, inchangee) : un seul composant pour les deux (bascule "Créer un
// compte"/"J'ai déjà un compte") -- ecran de choix ("Continuer avec Google" / "Continuer avec
// courriel") avant le formulaire courriel+mot de passe existant (connexion par nom
// d'utilisateur, confirmation de courriel, mot de passe oublie -- logique INCHANGEE). Google :
// supabase.auth.signInWithOAuth (provider 'google', redirectTo = origine du site) -- redirection
// complete du navigateur, rien a attendre ici ; le listener onAuthStateChange existant de
// src/App.js recupere la session au retour et applique les reponses d'onboarding locales comme
// pour une connexion par courriel (meme chemin, voir App.js). AUTH_APPLE_ENABLED
// (src/authConfig.js) n'a encore aucun bouton/logique ici -- reserve pour plus tard.
//
// `onBackToHome` (src/App.js:goHome) : fleche retour visible en permanence (en haut de la carte)
// -- ramene a l'ecran de choix Google/courriel si le formulaire courriel est ouvert, sinon ramene
// a l'accueil (demande explicite, voir aussi la refonte de l'historique du navigateur dans
// src/App.js/src/Onboarding.js).

function IconBackArrow({ color = 'currentColor', size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

// Icone standard "G" Google (4 couleurs officielles) -- asset public reutilise tel quel pour un
// bouton "Continuer avec Google", conformement aux consignes de marque de Google (jamais theme,
// toujours blanc/noir quel que soit le theme de l'app -- exigence de Google, pas un oubli).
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

// Oeil afficher/masquer le mot de passe -- SVG (jamais d'emoji pour une icone d'interface, meme
// convention que le reste de l'app, voir src/RankPage.js/src/Home.js).
function IconEye({ color = 'currentColor', size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.5 12S5 5 12 5s10.5 7 10.5 7-3.5 7-10.5 7S1.5 12 1.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function IconEyeOff({ color = 'currentColor', size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.5 12S5 5 12 5s10.5 7 10.5 7-3.5 7-10.5 7S1.5 12 1.5 12Z" />
      <circle cx="12" cy="12" r="3" />
      <line x1="2" y1="21" x2="22" y2="3" />
    </svg>
  );
}

// Icone cle (style lucide "key-round") -- boutons "Se connecter avec une cle d'acces".
function IconKey({ color = 'currentColor', size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 18v3c0 .6.4 1 1 1h4v-3h3v-3h2l1.4-1.4a6.5 6.5 0 1 0-4-4Z" />
      <circle cx="16.5" cy="7.5" r=".5" fill={color} />
    </svg>
  );
}

// ===================== Cle d'acces : detection de support navigateur (15 decembre 2026) =========
// Meme critere que `browserSupportsWebAuthn()` interne a @supabase/auth-js (non exporte
// publiquement, node_modules/@supabase/auth-js/dist/module/lib/webauthn.js) -- navigateur non
// compatible => les boutons "Se connecter avec une cle d'acces" sont entierement masques (jamais
// juste desactives/greyed out).
function supportePasskey() {
  return (
    typeof window !== 'undefined' &&
    'PublicKeyCredential' in window &&
    !!window.PublicKeyCredential &&
    typeof navigator !== 'undefined' &&
    'credentials' in navigator &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials?.get === 'function'
  );
}

// ===================== Pastilles flottantes du panneau de marque =====================
// Icones miniatures, trait fin -- AUCUN chiffre/pourcentage invente nulle part dans ces pastilles
// (voir AuthBrandAnimation), seulement des mots generiques deja traduits ailleurs dans l'app
// (reutilises tels quels : menu_bankroll, nav_tab_rank, perf_type_prop, perf_roi).
function IconWalletMini({ color = 'currentColor', size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
      <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
      <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
    </svg>
  );
}
function IconPodiumMini({ color = 'currentColor', size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="12" width="5" height="9" />
      <rect x="9.5" y="7" width="5" height="14" />
      <rect x="16" y="14" width="5" height="7" />
    </svg>
  );
}
function IconPlayerMini({ color = 'currentColor', size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4.2 3.6-7 8-7s8 2.8 8 7" />
    </svg>
  );
}
function IconTrendMini({ color = 'currentColor', size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 17l6-6 4 4 8-8" />
      <path d="M15 7h6v6" />
    </svg>
  );
}

// ===================== Animation du panneau de marque =====================
// SVG + CSS purs (aucune bibliotheque d'animation) : une courbe de bankroll abstraite qui se
// dessine en boucle, des barres qui montent doucement, des points lumineux orange, un halo qui
// pulse lentement -- tout vit dans src/index.css (.auth-anim-*), gate derriere
// `@media (prefers-reduced-motion: no-preference)` ; sans cette preference, l'etat par defaut est
// deja complet/immobile (jamais invisible ni a moitie dessine). AUCUN chiffre/pourcentage ici,
// seulement des mots generiques (voir les 4 pastilles).
function AuthBrandAnimation({ t }) {
  const pastilles = [
    { cle: 'bankroll', label: t('menu_bankroll'), Icon: IconWalletMini },
    { cle: 'rank', label: t('nav_tab_rank'), Icon: IconPodiumMini },
    { cle: 'props', label: t('perf_type_prop'), Icon: IconPlayerMini },
    { cle: 'roi', label: t('perf_roi'), Icon: IconTrendMini },
  ];
  return (
    <div className="auth-anim" aria-hidden="true">
      <div className="auth-anim-halo" />
      <svg className="auth-anim-svg" viewBox="0 0 400 220" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="authCurveGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fdba74" />
            <stop offset="100%" stopColor="#f97316" />
          </linearGradient>
        </defs>
        <g>
          <rect className="auth-bar auth-bar-1" x="34" y="150" width="28" height="55" rx="7" />
          <rect className="auth-bar auth-bar-2" x="96" y="118" width="28" height="87" rx="7" />
          <rect className="auth-bar auth-bar-3" x="158" y="96" width="28" height="109" rx="7" />
          <rect className="auth-bar auth-bar-4" x="220" y="66" width="28" height="139" rx="7" />
        </g>
        <path className="auth-anim-curve" fill="none" stroke="url(#authCurveGrad)" strokeWidth="4" strokeLinecap="round"
          d="M20 172 C 90 150, 120 86, 185 92 S 280 36, 340 24 S 375 16 388 12" />
        <circle className="auth-anim-dot auth-dot-1" cx="185" cy="92" r="5" fill="#f97316" />
        <circle className="auth-anim-dot auth-dot-2" cx="280" cy="38" r="5" fill="#fb923c" />
        <circle className="auth-anim-dot auth-dot-3" cx="340" cy="24" r="5" fill="#f97316" />
      </svg>
      <div className="auth-anim-badges">
        {pastilles.map((p, i) => (
          <span key={p.cle} className={`auth-badge auth-badge-${i + 1}`}>
            <p.Icon size={12} color="#f97316" />
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function AuthBrandPanel({ t }) {
  return (
    <div className="auth-brand">
      <img src="/logo192.png" alt="Betrics" className="auth-brand-logo" />
      <AuthBrandAnimation t={t} />
      <p className="auth-brand-tagline">{t('landing2_hero_subtitle')}</p>
    </div>
  );
}

// Enveloppe partagee par les 3 etats de l'ecran (choix/formulaire, confirmation de courriel,
// lien de reinitialisation envoye) -- meme identite visuelle du debut a la fin du flux.
function AuthShell({ t, children }) {
  return (
    <div className="auth-shell">
      <AuthBrandPanel t={t} />
      <div className="auth-card-col">
        <div className="auth-card">{children}</div>
      </div>
    </div>
  );
}

function Auth({ onConnexion, onBackToHome, onOpenLegal, lang = 'en', initialMode = 'login' }) {
  const t = getT(lang);
  const [mode, setMode] = useState(initialMode === 'signup' ? 'signup' : 'login'); // login | signup | forgot
  const [subView, setSubView] = useState('choice'); // choice | email
  const [identifier, setIdentifier] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [email, setEmail] = useState('');
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [passkeySupported] = useState(supportePasskey);

  const isSignup = mode === 'signup';

  async function handleGoogle() {
    setChargement(true);
    setErreur('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    // Succes : redirection complete du navigateur vers Google -- rien d'autre a faire ici. En
    // cas d'echec (config manquante, reseau...), on reste sur cet ecran avec un message clair.
    if (error) {
      setErreur(t('auth_error_oauth_generic'));
      setChargement(false);
    }
  }

  // Cle d'acces (src/SecurityPage.js:libellerErreurPasskey -- meme logique d'erreur que la
  // gestion des cles d'acces dans les reglages, reutilisee ici pour rester coherente). Une
  // annulation (fenetre native fermee par l'utilisateur) ne renvoie AUCUN message -- seulement
  // les echecs reels (navigateur non compatible, origine non autorisee, erreur serveur).
  async function handlePasskey() {
    setChargement(true);
    setErreur('');
    const { error } = await supabase.auth.signInWithPasskey();
    if (error) {
      const message = libellerErreurPasskey(error, t);
      if (message) setErreur(message);
      setChargement(false);
      return;
    }
    onConnexion();
  }

  // ===================== Cle d'acces : remplissage automatique (WebAuthn Conditional UI, 15
  // decembre 2026) =====================
  // L'attribut autocomplete="username webauthn" seul sur le champ identifiant ne fait rien tant
  // qu'une requete navigator.credentials.get({ mediation: 'conditional' }) n'est pas en attente --
  // voir l'exemple de la doc Supabase (https://supabase.com/docs/guides/auth/passkeys) et le
  // typage signInWithPasskey/SignInWithPasskeyCredentials (node_modules/@supabase/auth-js/dist/
  // module/lib/types.d.ts). Des que le champ identifiant est affiche (connexion par courriel),
  // lance cet appel en arriere-plan : le navigateur propose alors les cles d'acces disponibles
  // directement dans le menu de saisie automatique du champ. Annule proprement (AbortController)
  // si l'utilisateur quitte cet ecran avant d'avoir choisi -- sinon la ceremonie resterait pendante
  // indefiniment (voir la doc : mediation 'conditional' n'a pas le delai de 5 minutes du challenge
  // serveur). Reutilise libellerErreurPasskey : reste silencieux sur une simple annulation, mais
  // affiche les echecs reels (ex. cle d'acces non reconnue par le serveur) comme le bouton explicite.
  useEffect(() => {
    if (subView !== 'email' || mode !== 'login' || !passkeySupported) return undefined;
    const disponibiliteConditionnelle = window.PublicKeyCredential?.isConditionalMediationAvailable;
    if (typeof disponibiliteConditionnelle !== 'function') return undefined;

    let annule = false;
    const controller = new AbortController();

    disponibiliteConditionnelle.call(window.PublicKeyCredential)
      .then(disponible => {
        if (!disponible || annule) return null;
        return supabase.auth.signInWithPasskey({ options: { mediation: 'conditional', signal: controller.signal } });
      })
      .then(resultat => {
        if (!resultat || annule) return;
        const { error } = resultat;
        if (!error) { onConnexion(); return; }
        const message = libellerErreurPasskey(error, t);
        if (message) setErreur(message);
      })
      .catch(() => { /* ceremonie annulee ou navigateur non conforme -- silencieux */ });

    return () => { annule = true; controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subView, mode, passkeySupported]);

  async function handleSoumission(e) {
    e.preventDefault();
    setChargement(true);
    setErreur('');

    if (mode === 'forgot') {
      const { error } = await supabase.auth.resetPasswordForEmail(
        identifier.includes('@') ? identifier : email,
        { redirectTo: window.location.origin }
      );
      if (error) setErreur(error.message);
      else setResetSent(true);
      setChargement(false);
      return;
    }

    if (mode === 'signup') {
      const { data: signUpData, error } = await supabase.auth.signUp({ email, password: motDePasse });
      if (error) setErreur(error.message);
      else {
        if (signUpData?.user) {
          await supabase.from('profiles').upsert({ id: signUpData.user.id, email });
        }
        setConfirmation(true);
      }
    } else {
      let loginEmail = identifier;
      if (!identifier.includes('@')) {
        const { data, error } = await supabase.from('profiles').select('email').eq('username', identifier).single();
        if (error || !data || !data.email) {
          setErreur(t('auth_error_username_not_found'));
          setChargement(false);
          return;
        }
        loginEmail = data.email;
      }
      const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password: motDePasse });
      if (error) setErreur(t('auth_error_invalid_credentials'));
      else onConnexion();
    }
    setChargement(false);
  }

  function toggleAuthType() {
    setMode(isSignup ? 'login' : 'signup');
    setErreur('');
  }

  function handleHeaderBack() {
    if (subView === 'email') {
      setSubView('choice');
      setMode(isSignup ? 'signup' : 'login'); // sort du sous-mode "forgot" si actif
      setErreur('');
    } else {
      onBackToHome();
    }
  }

  const inp = {
    width: '100%', padding: '13px 16px', backgroundColor: 'var(--c-080808)',
    border: '1px solid var(--c-222)', borderRadius: '12px', color: 'var(--c-white)',
    fontSize: '15px', boxSizing: 'border-box', outline: 'none',
    fontFamily: '-apple-system, sans-serif',
  };

  // Meme gabarit que le bouton "Continuer avec courriel" (largeur/hauteur/bordure/rayon/police),
  // avec flex+gap pour centrer l'icone cle a cote du texte (meme convention que le bouton Google).
  const boutonCleAccesStyle = {
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
    width: '100%', minHeight: '48px', padding: '12px', boxSizing: 'border-box',
    backgroundColor: 'transparent', color: 'var(--c-white)', border: '1px solid var(--c-2a2a2a)',
    borderRadius: '12px', fontSize: '15px', fontWeight: '600',
    cursor: chargement ? 'default' : 'pointer', opacity: chargement ? 0.7 : 1,
    fontFamily: '-apple-system, sans-serif',
  };

  if (confirmation) {
    return (
      <AuthShell t={t}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>📧</div>
          <h2 style={{ color: 'var(--c-white)', marginBottom: '12px', fontWeight: '800', letterSpacing: '-0.5px' }}>{t('auth_reset_sent_title')}</h2>
          <p style={{ color: 'var(--c-555)', lineHeight: '1.6', margin: 0 }}>{t('auth_check_email_sent_to')} <strong style={{ color: '#f97316' }}>{email}</strong>.</p>
        </div>
      </AuthShell>
    );
  }

  if (resetSent) {
    return (
      <AuthShell t={t}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>📧</div>
          <h2 style={{ color: 'var(--c-white)', marginBottom: '12px', fontWeight: '800', letterSpacing: '-0.5px' }}>{t('auth_reset_sent_title')}</h2>
          <p style={{ color: 'var(--c-555)', lineHeight: '1.6', marginBottom: '24px' }}>
            {t('auth_reset_sent_text')} <strong style={{ color: '#f97316' }}>{identifier || email}</strong>, {t('auth_reset_sent_text2')}
          </p>
          <button onClick={() => { setResetSent(false); setMode('login'); }}
            style={{ background: 'none', border: 'none', color: '#f97316', cursor: 'pointer', fontSize: '14px', textDecoration: 'underline' }}>
            {t('auth_back')}
          </button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell t={t}>
      <button type="button" onClick={handleHeaderBack}
        aria-label={subView === 'email' ? t('auth_back_choice_aria') : t('auth_back_home_aria')}
        style={{ background: 'none', border: 'none', color: 'var(--c-white)', cursor: 'pointer', padding: '8px', marginLeft: '-8px', marginBottom: '8px', display: 'flex' }}>
        <IconBackArrow />
      </button>

      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ color: 'var(--c-white)', margin: '0 0 6px', fontSize: '24px', fontWeight: '900', letterSpacing: '-0.5px' }}>
          {isSignup ? t('auth_create_account_title') : t('auth_welcome_title')}
        </h1>
        <p style={{ color: 'var(--c-555)', margin: 0, fontSize: '14px' }}>
          {isSignup ? t('auth_create_account_sub') : t('auth_welcome_sub')}
        </p>
      </div>

      {subView === 'choice' ? (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {AUTH_GOOGLE_ENABLED && (
              <button type="button" onClick={handleGoogle} disabled={chargement} aria-label={t('auth_continue_google')}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', width: '100%', minHeight: '48px', padding: '12px', boxSizing: 'border-box', backgroundColor: '#ffffff', color: '#1f1f1f', border: '1px solid #747775', borderRadius: '12px', fontSize: '15px', fontWeight: '600', cursor: chargement ? 'default' : 'pointer', opacity: chargement ? 0.7 : 1, fontFamily: '-apple-system, sans-serif' }}>
                <GoogleIcon /> {t('auth_continue_google')}
              </button>
            )}

            {AUTH_GOOGLE_ENABLED && AUTH_EMAIL_ENABLED && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '2px 0' }}>
                <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--c-1a1a1a)' }} />
                <span style={{ fontSize: '12px', color: 'var(--c-555)', fontWeight: '600' }}>{t('auth_or_divider')}</span>
                <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--c-1a1a1a)' }} />
              </div>
            )}

            {AUTH_EMAIL_ENABLED && (
              <button type="button" onClick={() => { setSubView('email'); setErreur(''); }}
                style={{ width: '100%', minHeight: '48px', padding: '12px', boxSizing: 'border-box', backgroundColor: 'transparent', color: 'var(--c-white)', border: '1px solid var(--c-2a2a2a)', borderRadius: '12px', fontSize: '15px', fontWeight: '600', cursor: 'pointer' }}>
                {t('auth_continue_email')}
              </button>
            )}

            {/* Bouton secondaire plein, meme gabarit que "Continuer avec courriel" (style
                Wealthsimple, 15 decembre 2026) -- supabase.auth.signInWithPasskey() gere lui-meme
                toute la ceremonie WebAuthn, voir handlePasskey plus haut. Masque entierement si le
                navigateur ne supporte pas WebAuthn (voir supportePasskey plus haut), jamais juste
                desactive. */}
            {passkeySupported && (
              <button type="button" onClick={handlePasskey} disabled={chargement}
                style={boutonCleAccesStyle}>
                <IconKey /> {t('auth_passkey_biometric_label')}
              </button>
            )}
          </div>

          {erreur && (
            <div style={{ backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '10px', padding: '10px 14px', marginTop: '16px' }}>
              <p role="alert" style={{ color: '#ef4444', fontSize: '13px', margin: 0 }}>{erreur}</p>
            </div>
          )}
        </>
      ) : (
        <>
          {mode === 'forgot' && (
            <p style={{ color: 'var(--c-555)', fontSize: '14px', textAlign: 'center', marginBottom: '28px', lineHeight: '1.6' }}>{t('auth_reset_sub')}</p>
          )}

          <form onSubmit={handleSoumission} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {mode === 'login' || mode === 'forgot' ? (
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--c-555)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.8px' }}>{t('auth_username_or_email_label')}</label>
                <input value={identifier} onChange={e => setIdentifier(e.target.value)}
                  placeholder={t('auth_username_or_email_placeholder')} required style={inp}
                  autoComplete={mode === 'login' ? 'username webauthn' : 'username'}
                  onFocus={e => e.target.style.borderColor = '#f97316'}
                  onBlur={e => e.target.style.borderColor = 'var(--c-222)'} />
              </div>
            ) : (
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--c-555)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.8px' }}>{t('auth_email_label')}</label>
                <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder={t('auth_email_placeholder')} required style={inp}
                  onFocus={e => e.target.style.borderColor = '#f97316'}
                  onBlur={e => e.target.style.borderColor = 'var(--c-222)'} />
              </div>
            )}

            {mode !== 'forgot' && (
              <div>
                <label style={{ display: 'block', marginBottom: '8px', color: 'var(--c-555)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.8px' }}>{t('auth_password_label')}</label>
                <div style={{ position: 'relative' }}>
                  <input type={showPass ? 'text' : 'password'} value={motDePasse}
                    onChange={e => setMotDePasse(e.target.value)} placeholder="••••••••" required
                    style={{ ...inp, paddingRight: '48px' }}
                    onFocus={e => e.target.style.borderColor = '#f97316'}
                    onBlur={e => e.target.style.borderColor = 'var(--c-222)'} />
                  <button type="button" onClick={() => setShowPass(!showPass)}
                    aria-label={showPass ? t('auth_hide_password') : t('auth_show_password')}
                    style={{ position: 'absolute', right: '14px', top: '50%', transform: 'translateY(-50%)', backgroundColor: 'transparent', border: 'none', color: 'var(--c-555)', cursor: 'pointer', display: 'flex' }}>
                    {showPass ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'login' && (
              <div style={{ textAlign: 'right', marginTop: '-6px' }}>
                <button type="button" onClick={() => { setMode('forgot'); setErreur(''); }}
                  style={{ background: 'none', border: 'none', color: '#f97316', cursor: 'pointer', fontSize: '13px', padding: 0 }}>
                  {t('auth_forgot')}
                </button>
              </div>
            )}

            {erreur && (
              <div style={{ backgroundColor: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '10px', padding: '10px 14px' }}>
                <p role="alert" style={{ color: '#ef4444', fontSize: '13px', margin: 0 }}>{erreur}</p>
              </div>
            )}

            <button type="submit" disabled={chargement}
              style={{ width: '100%', padding: '14px', background: 'linear-gradient(135deg, #f97316, #ea580c)', color: 'white', border: 'none', borderRadius: '12px', fontSize: '15px', fontWeight: '700', cursor: 'pointer', opacity: chargement ? 0.7 : 1, marginTop: '4px' }}>
              {chargement ? t('auth_loading') : mode === 'forgot' ? t('auth_reset_btn') : mode === 'login' ? t('auth_signin_submit') : t('auth_signup_submit')}
            </button>
          </form>

          {/* Sous "Se connecter" (pas inscription/mot de passe oublie) -- ne depend d'aucun champ
              du formulaire : handlePasskey identifie l'utilisateur par la cle elle-meme (flux sans
              nom d'utilisateur). Masque si le navigateur ne supporte pas WebAuthn. */}
          {mode === 'login' && passkeySupported && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '18px 0 0' }}>
                <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--c-1a1a1a)' }} />
                <span style={{ fontSize: '12px', color: 'var(--c-555)', fontWeight: '600' }}>{t('auth_or_divider')}</span>
                <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--c-1a1a1a)' }} />
              </div>
              <button type="button" onClick={handlePasskey} disabled={chargement}
                style={{ ...boutonCleAccesStyle, marginTop: '14px' }}>
                <IconKey /> {t('auth_continue_passkey')}
              </button>
            </>
          )}

          {mode === 'forgot' && (
            <p style={{ textAlign: 'center', marginTop: '20px' }}>
              <button onClick={() => { setMode('login'); setErreur(''); }}
                style={{ background: 'none', border: 'none', color: '#f97316', cursor: 'pointer', fontSize: '13px', textDecoration: 'underline' }}>
                {t('auth_back')}
              </button>
            </p>
          )}
        </>
      )}

      {mode !== 'forgot' && (
        <p style={{ textAlign: 'center', color: 'var(--c-555)', fontSize: '13px', marginTop: '22px' }}>
          {isSignup ? t('auth_toggle_to_signin_prompt') : t('auth_toggle_to_signup_prompt')}{' '}
          <button type="button" onClick={toggleAuthType} style={{ background: 'none', border: 'none', color: '#f97316', fontWeight: '700', cursor: 'pointer', padding: 0, fontSize: '13px' }}>
            {isSignup ? t('auth_toggle_to_signin_cta') : t('auth_toggle_to_signup_cta')}
          </button>
        </p>
      )}

      {mode !== 'forgot' && (
        <div style={{ marginTop: '24px', textAlign: 'center' }}>
          <p style={{ color: 'var(--c-444)', fontSize: '12px', margin: '0 0 8px', lineHeight: 1.5 }}>
            {t('auth_legal_prefix')}{' '}
            <button type="button" onClick={() => onOpenLegal('terms')} style={{ background: 'none', border: 'none', color: 'var(--c-555)', textDecoration: 'underline', cursor: 'pointer', fontSize: '12px', padding: 0 }}>{t('landing_footer_legal_terms')}</button>
            {' '}{t('auth_legal_and')}{' '}
            <button type="button" onClick={() => onOpenLegal('privacy')} style={{ background: 'none', border: 'none', color: 'var(--c-555)', textDecoration: 'underline', cursor: 'pointer', fontSize: '12px', padding: 0 }}>{t('landing_footer_legal_privacy')}</button>.
          </p>
          <p style={{ color: 'var(--c-444)', fontSize: '11.5px', margin: 0 }}>{t('landing2_responsible_gambling')}</p>
        </div>
      )}
    </AuthShell>
  );
}

export default Auth;
