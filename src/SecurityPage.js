import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { TWO_FACTOR_TOTP_ENABLED } from './securityConfig';
import { pageWrapStyle, carteStyle, titreCarteStyle, labelStyleFlat, inputStyle, Header, Champ } from './settingsShared';

// ===================== Page Connexion et securite (refonte sans onglets, style Wealthsimple, 6
// decembre 2026) =====================
// Trois sections separees par un trait fin : Cles d'acces, Changer le mot de passe (fenetre
// modale), Connexions recentes. L'authentification a deux facteurs TOTP est mise de cote pour le
// moment (decision produit, PAS un retrait) -- voir src/securityConfig.js:TWO_FACTOR_TOTP_ENABLED
// -- l'ancienne UI a onglets (SecurityPageAvecOngletsTotp, tout en bas de ce fichier) reste
// intacte et se reaffiche A L'IDENTIQUE si ce drapeau repasse a `true`. La porte MFA a la
// connexion (aal1 -> aal2, src/App.js + src/TwoFactorChallenge.js) n'est PAS geree par ce drapeau.
// Le gros bouton "Deconnexion" en bas de page a ete retire le 15 decembre 2026 (la deconnexion
// reste disponible dans le menu de l'avatar, src/App.js:ProfileMenuButton) -- SecurityPageUnifiee
// ne recoit donc plus `onLogout` ; l'ancienne UI a onglets ci-dessous garde le sien, intacte.
export function SecurityPage({ utilisateur, lang, t, onBack, onLogout, subRoute, onOpenSub }) {
  if (TWO_FACTOR_TOTP_ENABLED) {
    return (
      <SecurityPageAvecOngletsTotp
        utilisateur={utilisateur} t={t} onBack={onBack} onLogout={onLogout}
        activeTab={subRoute === 'securite/2fa' ? '2fa' : 'login'}
        onChangeTab={tab => onOpenSub(tab === '2fa' ? 'securite/2fa' : 'securite')}
      />
    );
  }
  return <SecurityPageUnifiee utilisateur={utilisateur} lang={lang} t={t} onBack={onBack} onOpenSub={onOpenSub} />;
}

function TraitFin() {
  return <div style={{ height: '1px', backgroundColor: 'var(--c-161616)', margin: '22px 0' }} />;
}

const lienFlecheStyle = { background: 'none', border: 'none', color: '#f97316', cursor: 'pointer', fontSize: '13.5px', fontWeight: '700', padding: 0 };
const pilulesSuppressionStyle = { padding: '11px 22px', borderRadius: '999px', backgroundColor: 'rgba(239,68,68,0.12)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.35)', cursor: 'pointer', fontSize: '13px', fontWeight: '700' };

function SecurityPageUnifiee({ utilisateur, lang, t, onBack, onOpenSub }) {
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const estGoogle = utilisateur?.app_metadata?.provider === 'google';

  // Charge la liste des cles au chargement de la page pour savoir quel lien afficher : "Ajouter"
  // (0 cle) ou "Gerer ma cle" (au moins une, singulier -- voir l'entete du fichier PasskeyFullScreenPage
  // ci-dessous). `null` = chargement -- n'affiche NI l'un ni l'autre lien tant que la liste n'est
  // pas revenue (jamais un flash du mauvais libelle). Remonte a chaque retour sur cette page
  // (src/SettingsPage.js demonte/remonte SecurityPage a chaque changement de subPage), donc une
  // suppression de cle sur /parametres/securite/cle-acces se reflete automatiquement ici au retour.
  const [listePasskeys, setListePasskeys] = useState(null);

  useEffect(() => {
    if (estGoogle) return undefined;
    let annule = false;
    (async () => {
      const { data, error } = await supabase.auth.passkey.list();
      if (annule) return;
      setListePasskeys(error ? [] : (data || []));
    })();
    return () => { annule = true; };
  }, [estGoogle]);

  return (
    <div style={pageWrapStyle}>
      <Header onBack={onBack} title={t('settings_card_security_title')} />

      <div>
        <p style={titreCarteStyle}>{t('passkey_section_title')}</p>
        <p style={{ margin: '8px 0 12px', color: 'var(--c-ccc)', fontSize: '13px', lineHeight: 1.6 }}>{t('passkey_section_desc')}</p>
        {estGoogle ? (
          <p style={{ margin: 0, color: 'var(--c-555)', fontSize: '13px', lineHeight: 1.6 }}>{t('passkey_google_unavailable')}</p>
        ) : listePasskeys === null ? null : listePasskeys.length === 0 ? (
          <button type="button" onClick={() => onOpenSub('securite/cle-acces')} style={lienFlecheStyle}>{t('passkey_add_link')}</button>
        ) : (
          <button type="button" onClick={() => onOpenSub('securite/cle-acces')} style={lienFlecheStyle}>{t('passkey_manage_link')}</button>
        )}
      </div>

      <TraitFin />

      <div>
        <p style={titreCarteStyle}>{t('security_password_modal_title')}</p>
        {estGoogle ? (
          <p style={{ margin: '8px 0 0', color: 'var(--c-555)', fontSize: '13px', lineHeight: 1.6 }}>{t('security_google_password_note')}</p>
        ) : (
          <button type="button" onClick={() => setShowPasswordModal(true)} style={{ ...lienFlecheStyle, marginTop: '8px' }}>{t('security_password_link')}</button>
        )}
      </div>

      <TraitFin />

      <SectionConnexionsRecentes t={t} lang={lang} />

      {showPasswordModal && !estGoogle && (
        <PasswordModal t={t} utilisateur={utilisateur} onClose={() => setShowPasswordModal(false)} />
      )}
    </div>
  );
}

// ===================== Changer le mot de passe (fenetre modale) =====================
// `supabase.auth.updateUser` agit sur la session courante et ne redemande jamais le mot de passe
// actuel lui-meme -- on le verifie donc nous-memes via un signInWithPassword prealable, seule
// facon fiable de le confirmer avec le SDK Supabase. Regle affichee : longueur minimale de 6
// caracteres -- c'est la valeur par DEFAUT de Supabase (Authentication > Settings), la seule
// regle de mot de passe reellement verifiable depuis ce depot (l'inscription, src/Auth.js, n'en
// impose elle-meme aucune cote client au-dela de `required`) ; si ce projet a configure un
// minimum different cote tableau de bord Supabase, ajuste cette regle et minLength ci-dessous en
// consequence. Le bouton "Modifier" reste grise tant que le formulaire n'est pas valide.
function PasswordModal({ t, utilisateur, onClose }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [erreur, setErreur] = useState('');
  const [succes, setSucces] = useState(false);
  const [chargement, setChargement] = useState(false);

  const valide = currentPassword.length > 0 && newPassword.length >= 6 && newPassword === confirmPassword;

  async function soumettre(e) {
    e.preventDefault();
    if (!valide) return;
    setErreur('');
    setChargement(true);
    const { error: erreurVerif } = await supabase.auth.signInWithPassword({ email: utilisateur.email, password: currentPassword });
    if (erreurVerif) {
      setErreur(t('security_current_password_incorrect'));
      setChargement(false);
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setChargement(false);
    if (error) { setErreur(error.message); return; }
    setSucces(true);
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t('security_password_modal_title')} onClick={onClose}
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 4000, padding: '20px' }}>
      <div onClick={e => e.stopPropagation()}
        style={{ backgroundColor: 'var(--c-0d0d0d)', border: '1px solid var(--c-222)', borderRadius: '20px', padding: '28px 24px', maxWidth: '420px', width: '100%', boxSizing: 'border-box', fontFamily: '-apple-system, sans-serif' }}>
        <h2 style={{ margin: '0 0 16px', color: 'var(--c-white)', fontSize: '19px', fontWeight: '800', letterSpacing: '-0.3px' }}>{t('security_password_modal_title')}</h2>

        {succes ? (
          <>
            <p style={{ color: 'var(--color-positive)', fontSize: '14px', margin: '0 0 18px' }}>{t('security_password_change_success')}</p>
            <button type="button" onClick={onClose}
              style={{ width: '100%', padding: '12px', background: 'linear-gradient(135deg, #f97316, #ea580c)', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '14px', fontWeight: '700' }}>
              {t('security_password_modal_cancel')}
            </button>
          </>
        ) : (
          <form onSubmit={soumettre}>
            <p style={{ margin: '0 0 16px', color: 'var(--c-555)', fontSize: '12px', lineHeight: 1.5 }}>{t('security_password_rule_min_length')}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <Champ label={t('security_current_password_label')} id="pwd-modal-current">
                <input id="pwd-modal-current" type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} style={inputStyle} autoFocus />
              </Champ>
              <Champ label={t('security_new_password_label')} id="pwd-modal-new">
                <input id="pwd-modal-new" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} style={inputStyle} />
              </Champ>
              <Champ label={t('security_confirm_password_label')} id="pwd-modal-confirm">
                <input id="pwd-modal-confirm" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} style={inputStyle} />
              </Champ>
            </div>
            {erreur && <p style={{ margin: '12px 0 0', color: 'var(--color-negative)', fontSize: '13px' }}>{erreur}</p>}
            <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
              <button type="button" onClick={onClose} disabled={chargement}
                style={{ flex: 1, padding: '12px', backgroundColor: 'transparent', color: 'var(--c-white)', border: '1px solid var(--c-333)', borderRadius: '10px', cursor: 'pointer', fontSize: '14px', fontWeight: '600' }}>
                {t('security_password_modal_cancel')}
              </button>
              <button type="submit" disabled={!valide || chargement}
                style={{ flex: 1, padding: '12px', background: 'linear-gradient(135deg, #f97316, #ea580c)', color: 'white', border: 'none', borderRadius: '10px', cursor: (!valide || chargement) ? 'not-allowed' : 'pointer', fontSize: '14px', fontWeight: '700', opacity: (!valide || chargement) ? 0.5 : 1 }}>
                {t('security_password_modal_submit')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// ===================== Connexions recentes =====================
// Tableau Date | Appareil depuis la RPC get_my_sessions() (supabase/migrations/
// 20261205_my_sessions.sql) -- AUCUNE ville ni adresse IP (la fonction elle-meme ne les renvoie
// pas). `user_agent` brut converti en "Navigateur, systeme" lisible cote client (voir
// libellerAppareil plus bas), jamais invente si rien n'est reconnu.
function libellerAppareil(userAgent) {
  if (!userAgent) return '—';
  let navigateur = null;
  if (/Edg\//.test(userAgent)) navigateur = 'Edge';
  else if (/Chrome\//.test(userAgent) && !/Chromium/.test(userAgent)) navigateur = 'Chrome';
  else if (/Firefox\//.test(userAgent)) navigateur = 'Firefox';
  else if (/Safari\//.test(userAgent) && !/Chrome/.test(userAgent)) navigateur = 'Safari';

  let systeme = null;
  if (/iPhone/.test(userAgent)) systeme = 'iPhone';
  else if (/iPad/.test(userAgent)) systeme = 'iPad';
  else if (/Android/.test(userAgent)) systeme = 'Android';
  else if (/Mac OS X/.test(userAgent)) systeme = 'Mac';
  else if (/Windows/.test(userAgent)) systeme = 'Windows';
  else if (/Linux/.test(userAgent)) systeme = 'Linux';

  if (navigateur && systeme) return `${navigateur}, ${systeme}`;
  if (navigateur) return navigateur;
  if (systeme) return systeme;
  return '—';
}

function formatDateSession(iso, lang) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(lang === 'fr' ? 'fr-CA' : 'en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
}

function SectionConnexionsRecentes({ t, lang }) {
  const [sessions, setSessions] = useState(null);
  const [erreur, setErreur] = useState(false);
  const [confirmAutres, setConfirmAutres] = useState(false);
  const [savingAutres, setSavingAutres] = useState(false);
  const [succesAutres, setSuccesAutres] = useState(false);

  // `tentative` force un nouveau fetch (useEffect re-declenche) quand on clique "Reessayer" --
  // plus simple qu'extraire chargerSessions en fonction nommee appelee des deux endroits, tout en
  // gardant le meme garde-fou "annule" contre une mise a jour d'etat apres demontage.
  const [tentative, setTentative] = useState(0);

  useEffect(() => {
    let annule = false;
    setErreur(false);
    setSessions(null);
    (async () => {
      const { data, error } = await supabase.rpc('get_my_sessions');
      if (annule) return;
      if (error) {
        // eslint-disable-next-line no-console -- utile pour diagnostiquer un 400/500 en prod, voir supabase/migrations/20261215_fix_my_sessions.sql
        console.error('get_my_sessions a echoue :', error.message, error.code);
        setErreur(true);
        setSessions([]);
      } else {
        setSessions(data || []);
      }
    })();
    return () => { annule = true; };
  }, [tentative]);

  async function deconnecterAutres() {
    setSavingAutres(true);
    await supabase.auth.signOut({ scope: 'others' });
    setSavingAutres(false);
    setConfirmAutres(false);
    setSuccesAutres(true);
  }

  return (
    <div>
      <p style={titreCarteStyle}>{t('security_sessions_title')}</p>
      <p style={{ margin: '8px 0 16px', fontSize: '12px', color: 'var(--c-555)' }}>{t('security_sessions_note')}</p>

      {succesAutres ? (
        <p style={{ margin: '0 0 16px', color: 'var(--color-positive)', fontSize: '13px' }}>{t('security_other_devices_success')}</p>
      ) : !confirmAutres ? (
        <button type="button" onClick={() => setConfirmAutres(true)} style={{ ...pilulesSuppressionStyle, marginBottom: '18px' }}>
          {t('security_other_devices_btn')}
        </button>
      ) : (
        <div style={{ marginBottom: '18px' }}>
          <p style={{ margin: '0 0 10px', color: 'var(--c-ccc)', fontSize: '13px' }}>{t('security_other_devices_confirm_question')}</p>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={deconnecterAutres} disabled={savingAutres}
              style={{ padding: '9px 16px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '700', opacity: savingAutres ? 0.6 : 1 }}>
              {t('security_other_devices_confirm_btn')}
            </button>
            <button type="button" onClick={() => setConfirmAutres(false)}
              style={{ padding: '9px 16px', backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-222)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>
              {t('security_other_devices_cancel_btn')}
            </button>
          </div>
        </div>
      )}

      {sessions === null ? null : erreur ? (
        <div>
          <p style={{ color: 'var(--color-negative)', fontSize: '13px', margin: '0 0 10px' }}>{t('security_sessions_error')}</p>
          <button type="button" onClick={() => setTentative(n => n + 1)}
            style={{ padding: '9px 16px', backgroundColor: 'transparent', color: 'var(--c-white)', border: '1px solid var(--c-222)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '700' }}>
            {t('security_sessions_retry')}
          </button>
        </div>
      ) : sessions.length === 0 ? (
        <p style={{ color: 'var(--c-555)', fontSize: '13px' }}>{t('security_sessions_empty')}</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '6px 10px 6px 0', fontSize: '11px', color: 'var(--c-555)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '1px solid var(--c-161616)' }}>{t('security_sessions_col_date')}</th>
                <th style={{ textAlign: 'left', padding: '6px 0', fontSize: '11px', color: 'var(--c-555)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '1px solid var(--c-161616)' }}>{t('security_sessions_col_device')}</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map(s => (
                <tr key={s.id}>
                  <td style={{ padding: '10px 10px 10px 0', fontSize: '13px', color: 'var(--c-ccc)', whiteSpace: 'nowrap' }}>{formatDateSession(s.refreshed_at || s.created_at, lang)}</td>
                  <td style={{ padding: '10px 0', fontSize: '13px', color: 'var(--c-ccc)' }}>
                    {libellerAppareil(s.user_agent)}
                    {s.is_current && <span style={{ color: 'var(--color-positive)', fontWeight: '700' }}> · {t('security_sessions_current_badge')}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ===================== Cles d'acces : traitement des erreurs WebAuthn =====================
// Codes reels de @supabase/auth-js (node_modules/@supabase/auth-js/src/lib/webauthn.errors.ts) :
// ERROR_CEREMONY_ABORTED (AbortSignal explicite -- pas notre cas ici), ERROR_INVALID_DOMAIN/
// ERROR_INVALID_RP_ID (origine non autorisee -- aperçu Vercel, localhost...), et le passthrough
// NotAllowedError (navigateur refuse/annule) qui couvre a la fois une annulation VOLONTAIRE par
// l'utilisateur et un echec reel -- comme le spec WebAuthn ne distingue pas les deux de maniere
// fiable, on reste silencieux dans ce cas (pas d'alarme pour un simple "j'ai ferme la fenetre").
// `null` retourne => ne rien afficher (annulation silencieuse).
//
// `invalid_credentials` (src/Auth.js:handlePasskey) est different : c'est un code d'ERREUR
// SERVEUR (AuthApiError, PAS un WebAuthnError) renvoye par GoTrue APRES que la ceremonie WebAuthn
// a reellement eu lieu (l'appareil a produit une assertion) mais qu'aucune cle d'acces enregistree
// ne correspond -- la seule situation ou "aucune cle trouvee" peut etre distinguee de maniere
// fiable d'une simple annulation.
//
// `ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED` (InvalidStateError navigateur, voir
// node_modules/@supabase/auth-js/src/lib/webauthn.errors.ts:identifyRegistrationError) -- cet
// authentificateur a deja une cle d'acces enregistree pour ce compte (ex. : cle deja creee sur cet
// appareil mais la creation a echoue cote serveur, ou double-clic rapide sur "Commencer"). Message
// clair, jamais le code technique brut.
export function libellerErreurPasskey(error, t) {
  if (!error) return null;
  const code = error.code;
  const msg = (error.message || '').toLowerCase();
  if (code === 'ERROR_CEREMONY_ABORTED') return null;
  if (error.name === 'AuthUnknownError' && msg.includes('webauthn')) return t('passkey_error_unsupported');
  if (code === 'ERROR_INVALID_DOMAIN' || code === 'ERROR_INVALID_RP_ID') return t('passkey_error_origin');
  if (code === 'invalid_credentials') return t('passkey_error_not_found');
  if (code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') return t('passkey_error_already_exists');
  if (msg.includes('not allowed') || msg.includes('cancel') || msg.includes('abort') || msg.includes('timed out')) return null;
  return t('passkey_error_generic');
}

// ===================== Cadenas SVG original (couleurs Betrics) =====================
function IconCadenasOriginal({ size = 56 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <rect x="14" y="27" width="36" height="29" rx="9" fill="var(--c-1a1a1a)" stroke="#f97316" strokeWidth="2.5" />
      <path d="M22 27v-8a10 10 0 0 1 20 0v8" stroke="#f97316" strokeWidth="3.2" fill="none" strokeLinecap="round" />
      <circle cx="32" cy="39" r="4.5" fill="#f97316" />
      <rect x="29.6" y="41.5" width="4.8" height="9" rx="2.4" fill="#f97316" />
    </svg>
  );
}

// ===================== Page plein ecran : gestion des cles d'acces (/parametres/securite/cle-
// acces) =====================
export function PasskeyFullScreenPage({ utilisateur, lang, t, onBack }) {
  const [liste, setListe] = useState(null); // null = chargement
  const [erreur, setErreur] = useState('');
  const [inscription, setInscription] = useState(false);
  const estGoogle = utilisateur?.app_metadata?.provider === 'google';

  useEffect(() => { chargerListe(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function chargerListe() {
    const { data, error } = await supabase.auth.passkey.list();
    setListe(error ? [] : (data || []));
  }

  async function commencer() {
    setErreur('');
    setInscription(true);
    const { error } = await supabase.auth.registerPasskey();
    setInscription(false);
    if (error) {
      const message = libellerErreurPasskey(error, t);
      if (message) setErreur(message);
      return;
    }
    await chargerListe();
  }

  // Titre singulier "Ma cle d'acces" des que l'utilisateur en a au moins une (mode gestion) --
  // garde le titre generique d'inscription tant que la liste charge ou est vide.
  const titre = (liste && liste.length > 0) ? t('passkey_manage_title') : t('passkey_fullscreen_title');

  return (
    <div style={pageWrapStyle}>
      <Header onBack={onBack} title={titre} />

      <div style={{ textAlign: 'center', marginBottom: '28px' }}>
        <IconCadenasOriginal />
      </div>

      {liste === null ? (
        <div style={{ minHeight: '30vh' }} />
      ) : liste.length > 0 ? (
        <PasskeyListe t={t} lang={lang} liste={liste} onChange={chargerListe} />
      ) : estGoogle ? (
        <p style={{ textAlign: 'center', color: 'var(--c-555)', fontSize: '13px', lineHeight: 1.6 }}>{t('passkey_google_unavailable')}</p>
      ) : (
        <>
          <ol style={{ margin: '0 0 24px', padding: '0 0 0 20px', color: 'var(--c-ccc)', fontSize: '14px', lineHeight: 1.8 }}>
            <li>{t('passkey_point_1')}</li>
            <li>{t('passkey_point_2')}</li>
            <li>{t('passkey_point_3')}</li>
          </ol>
          {erreur && <p style={{ margin: '0 0 16px', color: 'var(--color-negative)', fontSize: '13px' }}>{erreur}</p>}
          <button type="button" onClick={commencer} disabled={inscription}
            style={{ width: '100%', padding: '14px', backgroundColor: 'var(--c-080808)', color: 'var(--color-text)', border: 'none', borderRadius: '12px', fontSize: '15px', fontWeight: '700', cursor: inscription ? 'default' : 'pointer', opacity: inscription ? 0.7 : 1 }}>
            {t('passkey_start_btn')}
          </button>
        </>
      )}
    </div>
  );
}

// Pas d'en-tete interne ici -- le titre "Ma cle d'acces"/"My passkey" porte deja par le Header de
// PasskeyFullScreenPage (voir plus haut) suffit, et aucun bouton d'ajout n'est rendu dans cet etat
// (une seule cle geree a la fois, pas de mecanisme "en ajouter une autre" dans cette UI).
function PasskeyListe({ t, lang, liste, onChange }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {liste.map(p => <PasskeyLigne key={p.id} t={t} lang={lang} passkey={p} onChange={onChange} />)}
    </div>
  );
}

function PasskeyLigne({ t, lang, passkey, onChange }) {
  const [renommage, setRenommage] = useState(false);
  const [nomDraft, setNomDraft] = useState(passkey.friendly_name || '');
  const [confirmSuppr, setConfirmSuppr] = useState(false);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState('');

  const nomAffiche = passkey.friendly_name || t('passkey_default_name');
  const locale = lang === 'fr' ? 'fr-CA' : 'en-CA';
  const dateCreation = passkey.created_at ? new Date(passkey.created_at).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' }) : '—';
  const derniereUtil = passkey.last_used_at ? new Date(passkey.last_used_at).toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' }) : t('passkey_last_used_never');

  async function enregistrerNom() {
    if (!nomDraft.trim()) return;
    setChargement(true);
    setErreur('');
    const { error } = await supabase.auth.passkey.update({ passkeyId: passkey.id, friendlyName: nomDraft.trim() });
    setChargement(false);
    if (!error) { setRenommage(false); onChange(); }
    else setErreur(t('passkey_error_generic'));
  }

  async function supprimer() {
    setChargement(true);
    setErreur('');
    const { error } = await supabase.auth.passkey.delete({ passkeyId: passkey.id });
    setChargement(false);
    if (!error) onChange();
    else setErreur(t('passkey_error_generic'));
  }

  return (
    <div style={carteStyle}>
      {!renommage ? (
        <>
          <p style={{ margin: 0, fontWeight: '700', color: 'var(--c-white)', fontSize: '14px' }}>{nomAffiche}</p>
          <p style={{ margin: '6px 0 0', fontSize: '12px', color: 'var(--c-555)' }}>{t('passkey_created_label')} {dateCreation}</p>
          <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--c-555)' }}>{t('passkey_last_used_label')} : {derniereUtil}</p>
          {erreur && <p style={{ margin: '8px 0 0', color: 'var(--color-negative)', fontSize: '12px' }}>{erreur}</p>}
          {!confirmSuppr ? (
            <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
              <button type="button" onClick={() => setRenommage(true)}
                style={{ padding: '7px 14px', backgroundColor: 'var(--c-161616)', color: 'var(--c-ccc)', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '12.5px', fontWeight: '700' }}>
                {t('passkey_rename_btn')}
              </button>
              <button type="button" onClick={() => setConfirmSuppr(true)}
                style={{ padding: '7px 14px', backgroundColor: 'transparent', color: '#ef4444', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '8px', cursor: 'pointer', fontSize: '12.5px', fontWeight: '700' }}>
                {t('passkey_delete_btn')}
              </button>
            </div>
          ) : (
            <div style={{ marginTop: '12px' }}>
              <p style={{ margin: '0 0 8px', color: 'var(--c-ccc)', fontSize: '12.5px' }}>{t('passkey_delete_confirm_question')}</p>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={supprimer} disabled={chargement}
                  style={{ padding: '7px 14px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '12.5px', fontWeight: '700', opacity: chargement ? 0.6 : 1 }}>
                  {t('passkey_delete_confirm_btn')}
                </button>
                <button type="button" onClick={() => setConfirmSuppr(false)}
                  style={{ padding: '7px 14px', backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-222)', borderRadius: '8px', cursor: 'pointer', fontSize: '12.5px', fontWeight: '600' }}>
                  {t('passkey_delete_cancel_btn')}
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div>
          <input value={nomDraft} onChange={e => setNomDraft(e.target.value)} placeholder={t('passkey_rename_placeholder')}
            maxLength={120} style={inputStyle} autoFocus />
          {erreur && <p style={{ margin: '8px 0 0', color: 'var(--color-negative)', fontSize: '12px' }}>{erreur}</p>}
          <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
            <button type="button" onClick={enregistrerNom} disabled={chargement || !nomDraft.trim()}
              style={{ padding: '7px 14px', backgroundColor: '#f97316', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '12.5px', fontWeight: '700', opacity: (chargement || !nomDraft.trim()) ? 0.6 : 1 }}>
              {t('passkey_rename_save')}
            </button>
            <button type="button" onClick={() => { setRenommage(false); setNomDraft(passkey.friendly_name || ''); setErreur(''); }}
              style={{ padding: '7px 14px', backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-222)', borderRadius: '8px', cursor: 'pointer', fontSize: '12.5px', fontWeight: '600' }}>
              {t('passkey_rename_cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ===================== PRESERVE derriere TWO_FACTOR_TOTP_ENABLED (voir l'entete de ce fichier) ===
// Ancienne UI a deux onglets-pastilles (6 decembre 2026, avant la mise de cote du TOTP) --
// INTACTE, jamais executee tant que le drapeau reste a `false`.
function SecurityPageAvecOngletsTotp({ utilisateur, t, onBack, onLogout, activeTab, onChangeTab }) {
  return (
    <div style={pageWrapStyle}>
      <Header onBack={onBack} title={t('settings_card_security_title')} />
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
        <PiluleOnglet actif={activeTab === 'login'} onClick={() => onChangeTab('login')} label={t('security_tab_login')} />
        <PiluleOnglet actif={activeTab === '2fa'} onClick={() => onChangeTab('2fa')} label={t('security_tab_2fa')} />
      </div>
      {activeTab === '2fa'
        ? <TwoFactorTab t={t} />
        : <LoginTab utilisateur={utilisateur} t={t} onLogout={onLogout} />}
    </div>
  );
}

function PiluleOnglet({ actif, onClick, label }) {
  return (
    <button type="button" onClick={onClick}
      style={{
        padding: '9px 16px', borderRadius: '20px', border: '1px solid ' + (actif ? '#f97316' : 'var(--c-222)'),
        backgroundColor: actif ? 'rgba(249,115,22,0.12)' : 'var(--c-0d0d0d)', color: actif ? '#f97316' : 'var(--c-888)',
        fontSize: '13px', fontWeight: '700', cursor: 'pointer',
      }}>
      {label}
    </button>
  );
}

function LoginTab({ utilisateur, t, onLogout }) {
  const estGoogle = utilisateur?.app_metadata?.provider === 'google';
  const methode = estGoogle ? 'Google' : t('settings_signin_email');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [erreurMdp, setErreurMdp] = useState('');
  const [succesMdp, setSuccesMdp] = useState(false);
  const [savingMdp, setSavingMdp] = useState(false);

  const [confirmAutres, setConfirmAutres] = useState(false);
  const [savingAutres, setSavingAutres] = useState(false);
  const [succesAutres, setSuccesAutres] = useState(false);

  async function changerMotDePasse(e) {
    e.preventDefault();
    setErreurMdp('');
    setSuccesMdp(false);
    if (newPassword !== confirmPassword) { setErreurMdp(t('security_password_mismatch')); return; }
    setSavingMdp(true);
    const { error: erreurVerif } = await supabase.auth.signInWithPassword({ email: utilisateur.email, password: currentPassword });
    if (erreurVerif) {
      setErreurMdp(t('security_current_password_incorrect'));
      setSavingMdp(false);
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingMdp(false);
    if (error) { setErreurMdp(error.message); return; }
    setSuccesMdp(true);
    setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
  }

  async function deconnecterAutres() {
    setSavingAutres(true);
    await supabase.auth.signOut({ scope: 'others' });
    setSavingAutres(false);
    setConfirmAutres(false);
    setSuccesAutres(true);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={carteStyle}>
        <p style={titreCarteStyle}>{t('settings_signin_method_label')}</p>
        <p style={{ margin: '8px 0 0', color: 'var(--c-white)', fontSize: '14px', fontWeight: '700' }}>{methode}</p>
      </div>

      {estGoogle ? (
        <div style={carteStyle}>
          <p style={{ margin: 0, color: 'var(--c-555)', fontSize: '13px', lineHeight: 1.6 }}>{t('security_google_password_note')}</p>
        </div>
      ) : (
        <div style={carteStyle}>
          <p style={titreCarteStyle}>{t('security_password_change_title')}</p>
          <form onSubmit={changerMotDePasse} style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
            <Champ label={t('security_current_password_label')} id="sec-current-password">
              <input id="sec-current-password" type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required style={inputStyle} />
            </Champ>
            <Champ label={t('security_new_password_label')} id="sec-new-password">
              <input id="sec-new-password" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required style={inputStyle} />
            </Champ>
            <Champ label={t('security_confirm_password_label')} id="sec-confirm-password">
              <input id="sec-confirm-password" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required style={inputStyle} />
            </Champ>
            {erreurMdp && <p style={{ margin: 0, color: 'var(--color-negative)', fontSize: '13px' }}>{erreurMdp}</p>}
            {succesMdp && <p style={{ margin: 0, color: 'var(--color-positive)', fontSize: '13px' }}>{t('security_password_change_success')}</p>}
            <button type="submit" disabled={savingMdp}
              style={{ padding: '12px 20px', background: 'linear-gradient(135deg, #f97316, #ea580c)', color: 'white', border: 'none', borderRadius: '10px', cursor: savingMdp ? 'default' : 'pointer', fontSize: '14px', fontWeight: '700', opacity: savingMdp ? 0.6 : 1 }}>
              {t('security_password_change_submit')}
            </button>
          </form>
        </div>
      )}

      <div style={carteStyle}>
        <p style={titreCarteStyle}>{t('security_other_devices_title')}</p>
        <p style={{ margin: '8px 0 14px', color: 'var(--c-555)', fontSize: '12px', lineHeight: 1.6 }}>{t('security_other_devices_desc')}</p>
        {succesAutres ? (
          <p style={{ margin: 0, color: 'var(--color-positive)', fontSize: '13px' }}>{t('security_other_devices_success')}</p>
        ) : !confirmAutres ? (
          <button type="button" onClick={() => setConfirmAutres(true)}
            style={{ padding: '10px 18px', backgroundColor: 'transparent', color: 'var(--c-white)', border: '1px solid var(--c-222)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '700' }}>
            {t('security_other_devices_btn')}
          </button>
        ) : (
          <div>
            <p style={{ margin: '0 0 10px', color: 'var(--c-ccc)', fontSize: '13px' }}>{t('security_other_devices_confirm_question')}</p>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" onClick={deconnecterAutres} disabled={savingAutres}
                style={{ padding: '9px 16px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '700', opacity: savingAutres ? 0.6 : 1 }}>
                {t('security_other_devices_confirm_btn')}
              </button>
              <button type="button" onClick={() => setConfirmAutres(false)}
                style={{ padding: '9px 16px', backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-222)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>
                {t('security_other_devices_cancel_btn')}
              </button>
            </div>
          </div>
        )}
      </div>

      <button onClick={onLogout} style={{ width: '100%', padding: '13px', backgroundColor: 'transparent', color: 'var(--c-white)', border: '1px solid var(--c-222)', borderRadius: '12px', cursor: 'pointer', fontSize: '14px', fontWeight: '700' }}>
        {t('menu_signout')}
      </button>
    </div>
  );
}

function TwoFactorTab({ t }) {
  const [etat, setEtat] = useState('chargement'); // chargement | desactive | enroll | active | disable
  const [factorId, setFactorId] = useState(null);
  const [qrCode, setQrCode] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState('');
  const [chargementAction, setChargementAction] = useState(false);
  const [copie, setCopie] = useState(false);
  const [succes, setSucces] = useState('');

  useEffect(() => {
    let annule = false;
    (async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (annule) return;
      const facteur = (data?.totp || []).find(f => f.status === 'verified');
      if (!error && facteur) { setFactorId(facteur.id); setEtat('active'); }
      else setEtat('desactive');
    })();
    return () => { annule = true; };
  }, []);

  async function demarrerActivation() {
    setErreur(''); setSucces('');
    setChargementAction(true);
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
    setChargementAction(false);
    if (error) { setErreur(t('twofa_enroll_error_generic')); return; }
    setFactorId(data.id);
    setQrCode(data.totp?.qr_code || '');
    setSecret(data.totp?.secret || '');
    setCode('');
    setEtat('enroll');
  }

  async function confirmerActivation(e) {
    e.preventDefault();
    setErreur('');
    setChargementAction(true);
    const { data: chal, error: erreurChal } = await supabase.auth.mfa.challenge({ factorId });
    if (erreurChal) { setErreur(t('twofa_enroll_error_generic')); setChargementAction(false); return; }
    const { error: erreurVerif } = await supabase.auth.mfa.verify({ factorId, challengeId: chal.id, code });
    setChargementAction(false);
    if (erreurVerif) { setErreur(t('twofa_enroll_error_invalid')); return; }
    setEtat('active');
    setSucces(t('twofa_enroll_success'));
    setCode('');
  }

  function demarrerDesactivation() { setErreur(''); setCode(''); setSucces(''); setEtat('disable'); }

  async function confirmerDesactivation(e) {
    e.preventDefault();
    setErreur('');
    setChargementAction(true);
    const { data: chal, error: erreurChal } = await supabase.auth.mfa.challenge({ factorId });
    if (erreurChal) { setErreur(t('twofa_disable_error_invalid')); setChargementAction(false); return; }
    const { error: erreurVerif } = await supabase.auth.mfa.verify({ factorId, challengeId: chal.id, code });
    if (erreurVerif) { setErreur(t('twofa_disable_error_invalid')); setChargementAction(false); return; }
    const { error: erreurUnenroll } = await supabase.auth.mfa.unenroll({ factorId });
    setChargementAction(false);
    if (erreurUnenroll) { setErreur(t('twofa_enroll_error_generic')); return; }
    setFactorId(null);
    setEtat('desactive');
    setSucces(t('twofa_disable_success'));
    setCode('');
  }

  function copierSecret() {
    try { navigator.clipboard?.writeText(secret); } catch { /* ignore */ }
    setCopie(true);
    setTimeout(() => setCopie(false), 2000);
  }

  if (etat === 'chargement') return <div style={{ minHeight: '20vh' }} />;

  const estActive = etat === 'active' || etat === 'disable';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={carteStyle}>
        <p style={titreCarteStyle}>{t('security_tab_2fa')}</p>
        <p style={{ margin: '8px 0 0', color: estActive ? 'var(--color-positive)' : 'var(--c-555)', fontSize: '14px', fontWeight: '700' }}>
          {estActive ? t('twofa_status_enabled') : t('twofa_status_disabled')}
        </p>
      </div>

      {succes && <div style={carteStyle}><p style={{ margin: 0, color: 'var(--color-positive)', fontSize: '13px' }}>{succes}</p></div>}

      {etat === 'desactive' && (
        <div style={carteStyle}>
          <p style={{ margin: '0 0 14px', color: '#f59e0b', fontSize: '13px', lineHeight: 1.6 }}>
            <strong style={{ display: 'block', marginBottom: '4px' }}>{t('twofa_warning_title')}</strong>
            {t('twofa_warning_text')}
          </p>
          {erreur && <p style={{ margin: '0 0 12px', color: 'var(--color-negative)', fontSize: '13px' }}>{erreur}</p>}
          <button type="button" onClick={demarrerActivation} disabled={chargementAction}
            style={{ padding: '12px 20px', background: 'linear-gradient(135deg, #f97316, #ea580c)', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '14px', fontWeight: '700', opacity: chargementAction ? 0.6 : 1 }}>
            {t('twofa_enable_btn')}
          </button>
        </div>
      )}

      {etat === 'enroll' && (
        <div style={carteStyle}>
          <p style={{ margin: '0 0 12px', color: 'var(--c-ccc)', fontSize: '13px', lineHeight: 1.6 }}>{t('twofa_scan_instruction')}</p>
          {qrCode && (
            <div style={{ backgroundColor: 'white', padding: '12px', borderRadius: '12px', display: 'inline-block', marginBottom: '14px' }}
              dangerouslySetInnerHTML={{ __html: qrCode }} />
          )}
          <div style={{ marginBottom: '14px' }}>
            <p style={labelStyleFlat}>{t('twofa_secret_label')}</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
              <code style={{ padding: '8px 12px', backgroundColor: 'var(--c-080808)', border: '1px solid var(--c-222)', borderRadius: '8px', color: 'var(--c-white)', fontSize: '13px', wordBreak: 'break-all' }}>{secret}</code>
              <button type="button" onClick={copierSecret}
                style={{ padding: '7px 12px', backgroundColor: 'var(--c-161616)', color: 'var(--c-888)', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: '700', flexShrink: 0 }}>
                {copie ? t('twofa_copied') : t('twofa_copy_btn')}
              </button>
            </div>
          </div>
          <form onSubmit={confirmerActivation} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Champ label={t('twofa_enroll_code_label')} id="twofa-enroll-code">
              <input id="twofa-enroll-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric" maxLength={6} placeholder="000000" style={inputStyle} />
            </Champ>
            {erreur && <p style={{ margin: 0, color: 'var(--color-negative)', fontSize: '13px' }}>{erreur}</p>}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="submit" disabled={code.length !== 6 || chargementAction}
                style={{ padding: '10px 18px', background: 'linear-gradient(135deg, #f97316, #ea580c)', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '700', opacity: (code.length !== 6 || chargementAction) ? 0.6 : 1 }}>
                {t('twofa_enroll_confirm_btn')}
              </button>
              <button type="button" onClick={() => { setEtat('desactive'); setErreur(''); }}
                style={{ padding: '10px 18px', backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-222)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>
                {t('twofa_cancel_btn')}
              </button>
            </div>
          </form>
        </div>
      )}

      {etat === 'active' && (
        <div style={carteStyle}>
          <button type="button" onClick={demarrerDesactivation}
            style={{ padding: '10px 18px', backgroundColor: 'transparent', color: '#ef4444', border: '1px solid rgba(239,68,68,0.4)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '700' }}>
            {t('twofa_disable_btn')}
          </button>
        </div>
      )}

      {etat === 'disable' && (
        <div style={carteStyle}>
          <form onSubmit={confirmerDesactivation} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Champ label={t('twofa_disable_code_label')} id="twofa-disable-code">
              <input id="twofa-disable-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric" maxLength={6} placeholder="000000" style={inputStyle} autoFocus />
            </Champ>
            {erreur && <p style={{ margin: 0, color: 'var(--color-negative)', fontSize: '13px' }}>{erreur}</p>}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="submit" disabled={code.length !== 6 || chargementAction}
                style={{ padding: '10px 18px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '700', opacity: (code.length !== 6 || chargementAction) ? 0.6 : 1 }}>
                {t('twofa_disable_confirm_btn')}
              </button>
              <button type="button" onClick={() => { setEtat('active'); setErreur(''); }}
                style={{ padding: '10px 18px', backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-222)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>
                {t('twofa_cancel_btn')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
