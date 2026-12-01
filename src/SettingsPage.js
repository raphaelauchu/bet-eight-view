import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getT } from './i18n';
import { useIsMobile } from './useIsMobile';
import { DropdownPill } from './DropdownPill';
import { usePreferences } from './PreferencesContext';
import { formatOdds } from './oddsFormat';
import { COUNTRIES, REGIONS_BY_COUNTRY, useUsernameAvailability } from './profileConfig';
import DeleteAccountModal from './DeleteAccountModal';
import { EMAIL_IMPORT_ENABLED } from './emailImportConfig';
import { BOOKMAKERS_SUPPORTES } from './bookmakers';

// ===================== Page Reglages (refonte style Wealthsimple, 30 nov 2026) =====================
// Nouvelle page /parametres, remplace l'ancienne page combinee profil+reglages (voir l'ex-
// `ProfilePage` dans src/App.js, retiree). Desktop : grille de cartes (index) + colonne
// "Preferences generales" toujours visible a droite. Mobile : liste verticale pleine largeur,
// colonne de droite ajoutee en bas de la meme liste (pas de grille a 2 colonnes). `subPage`
// (null | 'informations' | 'preferences' | 'securite') et la navigation (onOpenSub/onCloseSub)
// sont CONTROLES depuis src/App.js, qui possede l'historique du navigateur (pushState/popstate,
// meme convention que les autres routes de l'app) -- cette page ne gere jamais sa propre URL.
export function SettingsPage({ utilisateur, lang, setLang, onBack, subPage, onOpenSub, onCloseSub, onLogout, onDeleteAccount, onOpenLegal }) {
  const t = getT(lang);
  const isMobile = useIsMobile();

  if (subPage === 'informations') {
    return <PersonalInfoPage utilisateur={utilisateur} lang={lang} t={t} onBack={onCloseSub} />;
  }
  if (subPage === 'preferences') {
    return <PreferencesPage lang={lang} setLang={setLang} t={t} onBack={onCloseSub} />;
  }
  if (subPage === 'securite') {
    return <SecurityPage utilisateur={utilisateur} lang={lang} t={t} onBack={onCloseSub} onLogout={onLogout} onDeleteAccount={onDeleteAccount} />;
  }

  const cartes = [
    { cle: 'informations', icon: <IconUser />, titre: t('settings_card_personal_title'), desc: t('settings_card_personal_desc') },
    { cle: 'preferences', icon: <IconSliders />, titre: t('settings_card_preferences_title'), desc: t('settings_card_preferences_desc') },
    { cle: 'securite', icon: <IconShieldLock />, titre: t('settings_card_security_title'), desc: t('settings_card_security_desc') },
  ];

  return (
    <div style={{ padding: '20px', maxWidth: isMobile ? '640px' : '980px', margin: '0 auto', fontFamily: '-apple-system, sans-serif' }}>
      <Header onBack={onBack} title={t('settings_title')} />
      <div style={isMobile
        ? { display: 'flex', flexDirection: 'column', gap: '16px' }
        : { display: 'grid', gridTemplateColumns: '1fr 320px', gap: '20px', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {cartes.map(c => (
            <button key={c.cle} onClick={() => onOpenSub(c.cle)} style={carteNavStyle}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-111)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'var(--c-0d0d0d)'}>
              <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '40px', height: '40px', borderRadius: '12px', backgroundColor: 'rgba(249,115,22,0.1)', flexShrink: 0 }}>{c.icon}</span>
              <span style={{ flex: 1, textAlign: 'left' }}>
                <span style={{ display: 'block', fontSize: '15px', fontWeight: '700', color: 'var(--c-white)' }}>{c.titre}</span>
                <span style={{ display: 'block', fontSize: '12.5px', color: 'var(--c-666)', marginTop: '2px' }}>{c.desc}</span>
              </span>
              <IconChevronRight color="var(--c-666)" size={16} />
            </button>
          ))}
        </div>
        <GeneralPrefsColumn lang={lang} setLang={setLang} t={t} onOpenLegal={onOpenLegal} />
      </div>
    </div>
  );
}

const carteNavStyle = { display: 'flex', alignItems: 'center', gap: '14px', width: '100%', padding: '16px', backgroundColor: 'var(--c-0d0d0d)', border: '1px solid var(--c-161616)', borderRadius: '20px', cursor: 'pointer', boxSizing: 'border-box', transition: 'background-color 0.15s ease' };
const pageWrapStyle = { padding: '20px', maxWidth: '560px', margin: '0 auto', fontFamily: '-apple-system, sans-serif' };
const carteStyle = { backgroundColor: 'var(--c-0d0d0d)', borderRadius: '20px', padding: '18px', border: '1px solid var(--c-161616)' };
const titreCarteStyle = { margin: 0, color: 'var(--c-555)', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.6px' };
const labelStyle = { display: 'block', marginBottom: '8px', color: 'var(--c-555)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.6px' };
const inputStyle = { width: '100%', padding: '12px 14px', backgroundColor: 'var(--c-0d0d0d)', border: '1px solid var(--c-222)', borderRadius: '12px', color: 'var(--c-white)', fontSize: '14px', boxSizing: 'border-box', outline: 'none' };
const readonlyBoxStyle = { padding: '12px 14px', backgroundColor: 'var(--c-080808)', border: '1px solid var(--c-161616)', borderRadius: '12px', color: 'var(--c-444)', fontSize: '14px' };

function Header({ onBack, title }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
      <button onClick={onBack} style={{ backgroundColor: 'transparent', border: '1px solid var(--c-222)', color: 'var(--c-666)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '13px' }}>←</button>
      <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800', letterSpacing: '-0.5px' }}>{title}</h2>
    </div>
  );
}

function Champ({ label, children, hint }) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      {children}
      {hint && <p style={{ margin: '6px 0 0', fontSize: '11px', color: 'var(--c-555)', lineHeight: 1.5 }}>{hint}</p>}
    </div>
  );
}

// ===================== Informations personnelles =====================
function PersonalInfoPage({ utilisateur, lang, t, onBack }) {
  const [chargement, setChargement] = useState(true);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [originalUsername, setOriginalUsername] = useState(null);
  const [country, setCountry] = useState('CA');
  const [region, setRegion] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const usernameStatus = useUsernameAvailability(username, originalUsername);

  useEffect(() => {
    if (!utilisateur?.id) { setChargement(false); return undefined; }
    let annule = false;
    (async () => {
      const { data } = await supabase.from('profiles').select('first_name, last_name, username, country, region, birth_date').eq('id', utilisateur.id).single();
      if (annule) return;
      if (data) {
        setFirstName(data.first_name || '');
        setLastName(data.last_name || '');
        setUsername(data.username || '');
        setOriginalUsername(data.username || null);
        setCountry(data.country || 'CA');
        setRegion(data.region || '');
        setBirthDate(data.birth_date || '');
      }
      setChargement(false);
    })();
    return () => { annule = true; };
  }, [utilisateur?.id]);

  const regionsDisponibles = REGIONS_BY_COUNTRY[country] || [];
  const peutSauvegarder = !!(firstName.trim() && lastName.trim() && usernameStatus === 'available' && country && region && !saving);

  async function sauvegarder() {
    if (!peutSauvegarder) return;
    setSaving(true);
    const { error } = await supabase.from('profiles').upsert({
      id: utilisateur.id, first_name: firstName.trim(), last_name: lastName.trim(), username, country, region,
      updated_at: new Date().toISOString(),
    });
    setSaving(false);
    if (!error) { setOriginalUsername(username); setSaved(true); setTimeout(() => setSaved(false), 2000); }
  }

  if (chargement) return <div style={{ minHeight: '60vh' }} />;

  const usernameMessage = usernameStatus === 'checking' ? t('profile_checking')
    : usernameStatus === 'available' ? t('profile_available')
    : usernameStatus === 'taken' ? t('profile_taken')
    : usernameStatus === 'invalid' ? t('profile_invalid')
    : null;
  const usernameColor = usernameStatus === 'available' ? '#22c55e' : (usernameStatus === 'taken' || usernameStatus === 'invalid') ? '#ef4444' : 'var(--c-666)';
  const dateAffichee = birthDate ? new Date(`${birthDate}T00:00:00`).toLocaleDateString(lang === 'fr' ? 'fr-CA' : 'en-CA', { year: 'numeric', month: 'long', day: 'numeric' }) : '—';

  return (
    <div style={pageWrapStyle}>
      <Header onBack={onBack} title={t('settings_card_personal_title')} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Champ label={t('profile_first_name')}>
            <input value={firstName} onChange={e => setFirstName(e.target.value)} placeholder={t('profile_first_name_ph')} style={inputStyle} />
          </Champ>
          <Champ label={t('profile_last_name')}>
            <input value={lastName} onChange={e => setLastName(e.target.value)} placeholder={t('profile_last_name_ph')} style={inputStyle} />
          </Champ>
        </div>
        <Champ label={t('profile_username')}>
          <input value={username} onChange={e => setUsername(e.target.value)} placeholder={t('profile_username_ph')}
            style={{ ...inputStyle, borderColor: usernameStatus === 'taken' || usernameStatus === 'invalid' ? '#ef4444' : usernameStatus === 'available' ? '#22c55e' : 'var(--c-222)' }} />
          {username.length > 0 && <div style={{ marginTop: '6px', fontSize: '12px', color: usernameColor }}>{usernameMessage}</div>}
        </Champ>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Champ label={t('profile_setup_country_label')}>
            <DropdownPill fullWidth ariaLabel={t('profile_setup_country_label')} value={country}
              onChange={v => { setCountry(v); setRegion(''); }}
              options={COUNTRIES.map(c => ({ value: c.code, label: t(c.labelKey) }))} />
          </Champ>
          <Champ label={t('profile_setup_region_label')}>
            <DropdownPill fullWidth ariaLabel={t('profile_setup_region_label')} value={region} onChange={setRegion}
              options={regionsDisponibles.map(r => ({ value: r.code, label: t(r.labelKey) }))} />
          </Champ>
        </div>
        <Champ label={t('settings_birthdate_label')} hint={t('settings_birthdate_locked_note')}>
          <div style={readonlyBoxStyle}>{dateAffichee}</div>
        </Champ>
        <button onClick={sauvegarder} disabled={!peutSauvegarder}
          style={{ width: '100%', padding: '14px', background: saved ? 'rgba(34,197,94,0.15)' : 'linear-gradient(135deg, #f97316, #ea580c)', color: saved ? '#22c55e' : 'white', border: saved ? '1px solid rgba(34,197,94,0.3)' : 'none', borderRadius: '12px', cursor: peutSauvegarder ? 'pointer' : 'not-allowed', fontSize: '15px', fontWeight: '700', opacity: peutSauvegarder || saved ? 1 : 0.5 }}>
          {saved ? t('profile_saved') : saving ? t('saving_text') : t('profile_save')}
        </button>
      </div>
    </div>
  );
}

// ===================== Preferences (format des cotes / devise / langue) =====================
function PreferencesPage({ lang, setLang, t, onBack }) {
  const { oddsFormat, currency, setOddsFormat, setCurrency } = usePreferences();
  return (
    <div style={pageWrapStyle}>
      <Header onBack={onBack} title={t('settings_card_preferences_title')} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <Champ label={t('settings_odds_format_label')}>
          <DropdownPill fullWidth ariaLabel={t('settings_odds_format_label')} value={oddsFormat} onChange={setOddsFormat}
            options={[{ value: 'decimal', label: t('odds_format_decimal') }, { value: 'american', label: t('odds_format_american') }]} />
          <p style={{ margin: '8px 0 0', fontSize: '12px', color: 'var(--c-555)' }}>
            {t('settings_odds_format_example')} : {formatOdds(1.91, 'decimal')} · {formatOdds(1.91, 'american')}
          </p>
        </Champ>
        <Champ label={t('settings_currency_label')}>
          <DropdownPill fullWidth ariaLabel={t('settings_currency_label')} value={currency} onChange={setCurrency}
            options={[{ value: 'CAD', label: 'CAD' }, { value: 'USD', label: 'USD' }]} />
        </Champ>
        <Champ label={t('menu_language')}>
          <DropdownPill fullWidth ariaLabel={t('menu_language')} value={lang} onChange={setLang}
            options={[{ value: 'fr', label: t('lang_francais') }, { value: 'en', label: t('lang_english') }]} />
        </Champ>
      </div>
    </div>
  );
}

// ===================== Connexion et securite =====================
function SecurityPage({ utilisateur, lang, t, onBack, onLogout, onDeleteAccount }) {
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [emailConnections, setEmailConnections] = useState([]);
  const [savingBookmakers, setSavingBookmakers] = useState(false);
  const connexionGmail = emailConnections.find(c => c.provider === 'gmail') || null;
  const connexionOutlook = emailConnections.find(c => c.provider === 'outlook') || null;
  const connexionPrincipale = connexionGmail || connexionOutlook || null;
  const methode = utilisateur?.app_metadata?.provider === 'google' ? 'Google' : t('settings_signin_email');

  // chargerConnexionEmail() seulement si le bloc "Mes Bookmakers" est reellement affiche --
  // EMAIL_IMPORT_ENABLED (src/emailImportConfig.js) ne fait pas que masquer l'affichage, il evite
  // aussi cette lecture Supabase devenue inutile tant que le bloc reste cache.
  useEffect(() => { if (EMAIL_IMPORT_ENABLED && utilisateur?.id) chargerConnexionEmail(); }, [utilisateur?.id]);

  async function chargerConnexionEmail() {
    try {
      const { data } = await supabase.from('user_email_connections').select('*').eq('user_id', utilisateur.id);
      setEmailConnections(data || []);
    } catch { setEmailConnections([]); }
  }

  function demarrerConnexionOAuth({ provider, clientId, authUrl, scope, extraParams = {} }) {
    if (!clientId) { alert(t('bookmakers_coming_soon')); return; }
    const redirectUri = `${window.location.origin}/auth/${provider}/callback`;
    const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
    sessionStorage.setItem(`${provider}_oauth_state`, state);
    const params = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope, state, ...extraParams });
    window.location.href = `${authUrl}?${params.toString()}`;
  }

  function connecterGmail() {
    demarrerConnexionOAuth({
      provider: 'gmail', clientId: process.env.REACT_APP_GOOGLE_CLIENT_ID,
      authUrl: 'https://accounts.google.com/o/oauth2/v2/auth', scope: 'https://www.googleapis.com/auth/gmail.readonly',
      extraParams: { access_type: 'offline', prompt: 'consent' },
    });
  }

  function connecterOutlook() {
    demarrerConnexionOAuth({
      provider: 'outlook', clientId: process.env.REACT_APP_OUTLOOK_CLIENT_ID,
      authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', scope: 'Mail.Read offline_access',
      extraParams: { response_mode: 'query' },
    });
  }

  async function deconnecterProvider(provider) {
    try {
      await supabase.from('user_email_connections').update({ access_token: null, refresh_token: null, actif: false }).eq('user_id', utilisateur.id).eq('provider', provider);
      chargerConnexionEmail();
    } catch { /* ignore */ }
  }

  async function toggleParsingActif() {
    if (emailConnections.length === 0) return;
    const nouveauStatut = !(connexionPrincipale?.actif);
    setSavingBookmakers(true);
    try {
      await supabase.from('user_email_connections').update({ actif: nouveauStatut }).eq('user_id', utilisateur.id);
      setEmailConnections(emailConnections.map(c => ({ ...c, actif: nouveauStatut })));
    } catch { /* ignore */ }
    setSavingBookmakers(false);
  }

  async function toggleBookmaker(nom) {
    if (emailConnections.length === 0) return;
    const actuels = connexionPrincipale?.bookmakers || [];
    const maj = actuels.includes(nom) ? actuels.filter(b => b !== nom) : [...actuels, nom];
    setSavingBookmakers(true);
    try {
      await supabase.from('user_email_connections').update({ bookmakers: maj }).eq('user_id', utilisateur.id);
      setEmailConnections(emailConnections.map(c => ({ ...c, bookmakers: maj })));
    } catch { /* ignore */ }
    setSavingBookmakers(false);
  }

  return (
    <div style={pageWrapStyle}>
      <Header onBack={onBack} title={t('settings_card_security_title')} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={carteStyle}>
          <p style={titreCarteStyle}>{t('settings_signin_method_label')}</p>
          <p style={{ margin: '8px 0 0', color: 'var(--c-white)', fontSize: '14px', fontWeight: '700' }}>{methode}</p>
          <p style={{ margin: '2px 0 0', color: 'var(--c-555)', fontSize: '12px' }}>{utilisateur?.email}</p>
        </div>
        <button onClick={onLogout} style={{ width: '100%', padding: '13px', backgroundColor: 'transparent', color: 'var(--c-white)', border: '1px solid var(--c-222)', borderRadius: '12px', cursor: 'pointer', fontSize: '14px', fontWeight: '700' }}>
          {t('menu_signout')}
        </button>

        {/* Mes Bookmakers -- connexion Gmail/Outlook + parsing automatique des paris. Retire de
            l'affichage derriere EMAIL_IMPORT_ENABLED (src/emailImportConfig.js), meme contrat que
            l'ex-ProfilePage de src/App.js : aucune fonction Edge, migration ou table supprimee,
            seulement cache, reactivable en repassant le drapeau a `true`. */}
        {EMAIL_IMPORT_ENABLED && (
          <div style={carteStyle}>
            <p style={titreCarteStyle}>{t('bookmakers_title')}</p>
            <p style={{ margin: '4px 0 16px', color: 'var(--c-444)', fontSize: '12px', lineHeight: '1.5' }}>{t('bookmakers_sub')}</p>
            {[
              { provider: 'gmail', connexion: connexionGmail, statusLabel: t('bookmakers_gmail_status'), connecter: connecterGmail, connectLabel: t('bookmakers_connect_btn') },
              { provider: 'outlook', connexion: connexionOutlook, statusLabel: t('bookmakers_outlook_status'), connecter: connecterOutlook, connectLabel: t('bookmakers_connect_outlook_btn') },
            ].map(({ provider, connexion, statusLabel, connecter, connectLabel }) => (
              <div key={provider} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <div>
                  <div style={{ color: 'var(--c-888)', fontSize: '12px', marginBottom: '4px' }}>{statusLabel}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: connexion?.access_token ? '#22c55e' : '#ef4444', display: 'inline-block' }} />
                    <span style={{ color: connexion?.access_token ? '#22c55e' : '#ef4444', fontSize: '13px', fontWeight: '600' }}>
                      {connexion?.access_token ? `✅ ${t('bookmakers_connected')}` : t('bookmakers_disconnected')}
                    </span>
                  </div>
                </div>
                {connexion?.access_token ? (
                  <button onClick={() => deconnecterProvider(provider)} style={{ padding: '9px 16px', backgroundColor: 'transparent', color: 'var(--c-888)', border: '1px solid var(--c-333)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>
                    {t('bookmakers_disconnect_btn')}
                  </button>
                ) : (
                  <button onClick={connecter} style={{ padding: '9px 16px', background: 'linear-gradient(135deg, #f97316, #ea580c)', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>
                    {connectLabel}
                  </button>
                )}
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0', borderTop: '1px solid var(--c-161616)', marginBottom: '14px', opacity: emailConnections.length === 0 ? 0.4 : 1 }}>
              <div>
                <div style={{ color: 'var(--c-white)', fontSize: '13px', fontWeight: '600', marginBottom: '2px' }}>{t('bookmakers_auto_parsing')}</div>
                <div style={{ color: 'var(--c-444)', fontSize: '11px' }}>{t('bookmakers_auto_parsing_sub')}</div>
              </div>
              <div onClick={toggleParsingActif} style={{ width: '42px', height: '24px', borderRadius: '12px', backgroundColor: connexionPrincipale?.actif ? '#f97316' : 'var(--c-222)', cursor: emailConnections.length === 0 ? 'default' : 'pointer', position: 'relative', transition: 'background-color 0.2s', flexShrink: 0 }}>
                <div style={{ width: '18px', height: '18px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '3px', left: connexionPrincipale?.actif ? '21px' : '3px', transition: 'left 0.2s' }} />
              </div>
            </div>
            <div style={{ opacity: emailConnections.length === 0 ? 0.4 : 1 }}>
              <div style={{ color: 'var(--c-555)', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: '10px' }}>{t('bookmakers_select_title')}</div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {BOOKMAKERS_SUPPORTES.map(bm => {
                  const actif = (connexionPrincipale?.bookmakers || []).includes(bm);
                  return (
                    <button key={bm} onClick={() => toggleBookmaker(bm)} disabled={savingBookmakers || emailConnections.length === 0}
                      style={{ padding: '7px 14px', borderRadius: '20px', border: 'none', cursor: 'pointer', backgroundColor: actif ? '#f97316' : 'var(--c-1a1a1a)', color: actif ? 'white' : 'var(--c-666)', fontSize: '12px', fontWeight: '600' }}>
                      {bm}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div style={{ backgroundColor: 'var(--c-0d0d0d)', borderRadius: '20px', padding: '18px', border: '1px solid rgba(239,68,68,0.25)' }}>
          <p style={{ margin: '0 0 4px', color: '#ef4444', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.6px' }}>{t('delete_account_section_title')}</p>
          <p style={{ margin: '0 0 14px', color: 'var(--c-555)', fontSize: '12px', lineHeight: '1.5' }}>{t('delete_account_section_desc')}</p>
          <button type="button" onClick={() => setShowDeleteModal(true)}
            style={{ padding: '10px 18px', backgroundColor: 'transparent', color: '#ef4444', border: '1px solid rgba(239,68,68,0.4)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '700' }}>
            {t('delete_account_btn')}
          </button>
        </div>
      </div>
      {showDeleteModal && <DeleteAccountModal lang={lang} onConfirm={onDeleteAccount} onClose={() => setShowDeleteModal(false)} />}
    </div>
  );
}

// ===================== Colonne "Preferences generales" (toujours visible, sauvegarde immediate) ===
function GeneralPrefsColumn({ lang, setLang, t, onOpenLegal }) {
  const { oddsFormat, currency, setOddsFormat, setCurrency } = usePreferences();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={carteStyle}>
        <p style={titreCarteStyle}>{t('settings_general_prefs_title')}</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
          <Champ label={t('menu_language')}>
            <DropdownPill fullWidth ariaLabel={t('menu_language')} value={lang} onChange={setLang}
              options={[{ value: 'fr', label: t('lang_francais') }, { value: 'en', label: t('lang_english') }]} />
          </Champ>
          <Champ label={t('settings_odds_format_label')}>
            <DropdownPill fullWidth ariaLabel={t('settings_odds_format_label')} value={oddsFormat} onChange={setOddsFormat}
              options={[{ value: 'decimal', label: t('odds_format_decimal') }, { value: 'american', label: t('odds_format_american') }]} />
          </Champ>
          <Champ label={t('settings_currency_label')}>
            <DropdownPill fullWidth ariaLabel={t('settings_currency_label')} value={currency} onChange={setCurrency}
              options={[{ value: 'CAD', label: 'CAD' }, { value: 'USD', label: 'USD' }]} />
          </Champ>
        </div>
      </div>
      <div style={carteStyle}>
        <p style={titreCarteStyle}>{t('settings_help_title')}</p>
        <a href="mailto:contact@betrics.ca" style={{ display: 'block', marginTop: '10px', color: '#f97316', fontSize: '13px', fontWeight: '600', textDecoration: 'none' }}>{t('settings_help_contact')}</a>
        <div style={{ display: 'flex', gap: '14px', marginTop: '12px' }}>
          <button type="button" onClick={() => onOpenLegal && onOpenLegal('privacy')} style={lienBtnStyle}>{t('landing_footer_legal_privacy')}</button>
          <button type="button" onClick={() => onOpenLegal && onOpenLegal('terms')} style={lienBtnStyle}>{t('landing_footer_legal_terms')}</button>
        </div>
      </div>
    </div>
  );
}

const lienBtnStyle = { background: 'none', border: 'none', color: 'var(--c-666)', textDecoration: 'underline', cursor: 'pointer', fontSize: '12px', padding: 0 };

function IconUser({ color = '#f97316', size = 19 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4.2 3.6-7 8-7s8 2.8 8 7" />
    </svg>
  );
}

function IconSliders({ color = '#f97316', size = 19 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="4" y1="6" x2="20" y2="6" /><circle cx="14" cy="6" r="2" fill={color} stroke="none" />
      <line x1="4" y1="12" x2="20" y2="12" /><circle cx="8" cy="12" r="2" fill={color} stroke="none" />
      <line x1="4" y1="18" x2="20" y2="18" /><circle cx="16" cy="18" r="2" fill={color} stroke="none" />
    </svg>
  );
}

function IconShieldLock({ color = '#f97316', size = 19 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l8 3v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3Z" />
      <rect x="9.5" y="11" width="5" height="4" rx="0.8" />
      <path d="M10.3 11V9.7a1.7 1.7 0 0 1 3.4 0V11" />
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
