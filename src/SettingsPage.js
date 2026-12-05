import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getT } from './i18n';
import { useIsMobile } from './useIsMobile';
import { DropdownPill } from './DropdownPill';
import { usePreferences } from './PreferencesContext';
import { formatOdds } from './oddsFormat';
import { COUNTRIES, REGIONS_BY_COUNTRY, useUsernameAvailability, computeAge, minimumAgeFor } from './profileConfig';
import DeleteAccountModal from './DeleteAccountModal';

// ===================== Page Reglages (refonte style Wealthsimple, 5 decembre 2026) =====================
// Nouvelle grille a 3 cartes (Informations personnelles, Connexion et securite, Confidentialite)
// -- la carte "Preferences" a ete retiree : Langue/Format des cotes vivent desormais UNIQUEMENT
// dans la colonne de droite "Preferences generales" (toujours visible, enregistrement immediat),
// voir GeneralPrefsColumn. Le reglage de devise est entierement retire (UI + PreferencesContext,
// voir ce fichier) -- la colonne `profiles.currency` reste en base, inutilisee, sans migration.
// `subPage`/navigation sont CONTROLES depuis src/App.js (historique du navigateur), cette page ne
// gere jamais sa propre URL.
export function SettingsPage({ utilisateur, lang, setLang, onBack, subPage, onOpenSub, onCloseSub, onLogout, onDeleteAccount, onOpenLegal }) {
  const t = getT(lang);
  const isMobile = useIsMobile();

  if (subPage === 'informations') {
    return <PersonalInfoPage utilisateur={utilisateur} lang={lang} t={t} onBack={onCloseSub} onDeleteAccount={onDeleteAccount} />;
  }
  if (subPage === 'securite' || subPage === 'securite/2fa') {
    return <SecurityPage utilisateur={utilisateur} lang={lang} t={t} onBack={onCloseSub} onLogout={onLogout}
      activeTab={subPage === 'securite/2fa' ? '2fa' : 'login'} onChangeTab={tab => onOpenSub(tab === '2fa' ? 'securite/2fa' : 'securite')} />;
  }
  if (subPage === 'confidentialite') {
    return <PrivacyPage utilisateur={utilisateur} lang={lang} t={t} onBack={onCloseSub} />;
  }

  const cartes = [
    { cle: 'informations', icon: <IconUser />, titre: t('settings_card_personal_title'), desc: t('settings_card_personal_desc') },
    { cle: 'securite', icon: <IconShieldLock />, titre: t('settings_card_security_title'), desc: t('settings_card_security_desc') },
    { cle: 'confidentialite', icon: <IconEyeSettings />, titre: t('settings_card_privacy_title'), desc: t('settings_card_privacy_desc') },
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
const labelStyleFlat = { margin: 0, fontSize: '11px', color: 'var(--c-555)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' };
const labelStyle = { display: 'block', marginBottom: '8px', color: 'var(--c-555)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.6px' };
const inputStyle = { width: '100%', padding: '12px 14px', backgroundColor: 'var(--c-0d0d0d)', border: '1px solid var(--c-222)', borderRadius: '12px', color: 'var(--c-white)', fontSize: '14px', boxSizing: 'border-box', outline: 'none' };
const avatarCircleStyle = { width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'var(--c-1a1a1a)', border: '2px solid #f97316', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', fontWeight: '900', color: '#f97316', flexShrink: 0 };
const pilulesSuppressionStyle = { padding: '12px 28px', borderRadius: '999px', backgroundColor: 'rgba(239,68,68,0.12)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.35)', cursor: 'pointer', fontSize: '14px', fontWeight: '700' };

function Header({ onBack, title }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
      <button onClick={onBack} style={{ backgroundColor: 'transparent', border: '1px solid var(--c-222)', color: 'var(--c-666)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '13px' }}>←</button>
      <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800', letterSpacing: '-0.5px' }}>{title}</h2>
    </div>
  );
}

// `id` (optionnel) : associe le <label> a son champ via htmlFor, pour que getByLabelText()
// fonctionne cote tests -- DropdownPill, lui, porte deja son propre aria-label independant,
// `id` n'a donc d'effet que pour un <input> enfant qui porte le MEME id.
function Champ({ label, children, hint, id }) {
  return (
    <div>
      <label htmlFor={id} style={labelStyle}>{label}</label>
      {children}
      {hint && <p style={{ margin: '6px 0 0', fontSize: '11px', color: 'var(--c-555)', lineHeight: 1.5 }}>{hint}</p>}
    </div>
  );
}

function BoutonCrayon({ onClick, aria }) {
  return (
    <button type="button" onClick={onClick} aria-label={aria} title={aria}
      style={{ width: '30px', height: '30px', borderRadius: '50%', backgroundColor: 'var(--c-161616)', border: 'none', color: 'var(--c-888)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
      <IconPencil size={13} color="var(--c-888)" />
    </button>
  );
}

function EditActions({ onSave, onCancel, disabled, t }) {
  return (
    <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
      <button type="button" onClick={onSave} disabled={disabled}
        style={{ padding: '8px 16px', backgroundColor: '#f97316', color: 'white', border: 'none', borderRadius: '10px', cursor: disabled ? 'not-allowed' : 'pointer', fontSize: '13px', fontWeight: '700', opacity: disabled ? 0.5 : 1 }}>
        {t('settings_edit_save')}
      </button>
      <button type="button" onClick={onCancel}
        style={{ padding: '8px 16px', backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-222)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>
        {t('settings_edit_cancel')}
      </button>
    </div>
  );
}

// ===================== Informations personnelles =====================
// Trois sections editables INDEPENDAMMENT (pseudo / nom / region), chacune avec son propre crayon
// et son propre couple Enregistrer/Annuler -- jamais un seul gros formulaire. La date de naissance
// n'a AUCUN crayon (verification d'age non contournable, voir settings_birthdate_locked_note).
function PersonalInfoPage({ utilisateur, lang, t, onBack, onDeleteAccount }) {
  const [chargement, setChargement] = useState(true);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [originalUsername, setOriginalUsername] = useState(null);
  const [country, setCountry] = useState('CA');
  const [region, setRegion] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [savingChamp, setSavingChamp] = useState(false);

  const [editPseudo, setEditPseudo] = useState(false);
  const [pseudoDraft, setPseudoDraft] = useState('');
  const usernameStatus = useUsernameAvailability(editPseudo ? pseudoDraft : '', originalUsername);

  const [editNom, setEditNom] = useState(false);
  const [firstNameDraft, setFirstNameDraft] = useState('');
  const [lastNameDraft, setLastNameDraft] = useState('');

  const [editRegion, setEditRegion] = useState(false);
  const [countryDraft, setCountryDraft] = useState('CA');
  const [regionDraft, setRegionDraft] = useState('');
  const [regionErreur, setRegionErreur] = useState('');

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

  if (chargement) return <div style={{ minHeight: '60vh' }} />;

  const regionsDisponibles = REGIONS_BY_COUNTRY[countryDraft] || [];
  const nomComplet = [firstName, lastName].filter(Boolean).join(' ') || t('settings_full_name_fallback');
  const initiales = (firstName || username || 'U').slice(0, 2).toUpperCase();
  const dateAffichee = birthDate ? new Date(`${birthDate}T00:00:00`).toLocaleDateString(lang === 'fr' ? 'fr-CA' : 'en-CA', { year: 'numeric', month: 'long', day: 'numeric' }) : '—';
  const labelRegion = (code, codePays) => { const r = (REGIONS_BY_COUNTRY[codePays] || []).find(x => x.code === code); return r ? t(r.labelKey) : code; };
  const labelPays = (code) => { const c = COUNTRIES.find(x => x.code === code); return c ? t(c.labelKey) : code; };

  const usernameMessage = usernameStatus === 'checking' ? t('profile_checking')
    : usernameStatus === 'available' ? t('profile_available')
    : usernameStatus === 'taken' ? t('profile_taken')
    : usernameStatus === 'invalid' ? t('profile_invalid')
    : null;
  const usernameColor = usernameStatus === 'available' ? '#22c55e' : (usernameStatus === 'taken' || usernameStatus === 'invalid') ? '#ef4444' : 'var(--c-666)';

  function ouvrirEditionPseudo() { setPseudoDraft(username); setEditPseudo(true); }
  function annulerPseudo() { setEditPseudo(false); }
  async function enregistrerPseudo() {
    if (usernameStatus !== 'available') return;
    setSavingChamp(true);
    const { error } = await supabase.from('profiles').upsert({ id: utilisateur.id, username: pseudoDraft, updated_at: new Date().toISOString() });
    setSavingChamp(false);
    if (!error) { setUsername(pseudoDraft); setOriginalUsername(pseudoDraft); setEditPseudo(false); }
  }

  function ouvrirEditionNom() { setFirstNameDraft(firstName); setLastNameDraft(lastName); setEditNom(true); }
  function annulerNom() { setEditNom(false); }
  async function enregistrerNom() {
    if (!firstNameDraft.trim() || !lastNameDraft.trim()) return;
    setSavingChamp(true);
    const { error } = await supabase.from('profiles').upsert({ id: utilisateur.id, first_name: firstNameDraft.trim(), last_name: lastNameDraft.trim(), updated_at: new Date().toISOString() });
    setSavingChamp(false);
    if (!error) { setFirstName(firstNameDraft.trim()); setLastName(lastNameDraft.trim()); setEditNom(false); }
  }

  function ouvrirEditionRegion() { setCountryDraft(country); setRegionDraft(region); setRegionErreur(''); setEditRegion(true); }
  function annulerRegion() { setEditRegion(false); setRegionErreur(''); }
  // Changer de region peut changer l'age minimum legal applicable -- revalide avec la date de
  // naissance DEJA enregistree (jamais redemandee ici) avant d'ecrire quoi que ce soit ; refuse
  // poliment et n'ecrit rien si l'utilisateur tombe sous le nouveau minimum (meme fonction que
  // src/ProfileSetup.js, voir src/profileConfig.js:minimumAgeFor/computeAge).
  async function enregistrerRegion() {
    if (!regionDraft) return;
    const age = computeAge(birthDate);
    const ageMinimum = minimumAgeFor(countryDraft, regionDraft);
    if (age != null && age < ageMinimum) {
      setRegionErreur(t('settings_region_age_blocked').replace('{age}', ageMinimum));
      return;
    }
    setSavingChamp(true);
    const { error } = await supabase.from('profiles').upsert({ id: utilisateur.id, country: countryDraft, region: regionDraft, updated_at: new Date().toISOString() });
    setSavingChamp(false);
    if (!error) { setCountry(countryDraft); setRegion(regionDraft); setEditRegion(false); setRegionErreur(''); }
  }

  return (
    <div style={pageWrapStyle}>
      <Header onBack={onBack} title={t('settings_card_personal_title')} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

        <div style={carteStyle}>
          <p style={titreCarteStyle}>{t('settings_profile_section_title')}</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '12px' }}>
            <div style={avatarCircleStyle}>{initiales}</div>
            <p style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: 'var(--c-white)' }}>{nomComplet}</p>
          </div>
          <div style={{ marginTop: '16px', borderTop: '1px solid var(--c-161616)', paddingTop: '14px' }}>
            {!editPseudo ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <div>
                  <p style={labelStyleFlat}>{t('settings_pseudo_label')}</p>
                  <p style={{ margin: '2px 0 0', fontSize: '14px', color: 'var(--c-white)', fontWeight: '600' }}>@{username || '—'}</p>
                </div>
                <BoutonCrayon onClick={ouvrirEditionPseudo} aria={t('settings_edit_pseudo_aria')} />
              </div>
            ) : (
              <div>
                <p style={labelStyleFlat}>{t('settings_pseudo_label')}</p>
                <input value={pseudoDraft} onChange={e => setPseudoDraft(e.target.value)} autoFocus
                  style={{ ...inputStyle, marginTop: '6px', borderColor: usernameStatus === 'taken' || usernameStatus === 'invalid' ? '#ef4444' : usernameStatus === 'available' ? '#22c55e' : 'var(--c-222)' }} />
                {pseudoDraft.length > 0 && <div style={{ marginTop: '6px', fontSize: '12px', color: usernameColor }}>{usernameMessage}</div>}
                <EditActions onSave={enregistrerPseudo} onCancel={annulerPseudo} disabled={usernameStatus !== 'available' || savingChamp} t={t} />
              </div>
            )}
          </div>
        </div>

        <div style={carteStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <p style={titreCarteStyle}>{t('settings_name_dob_section_title')}</p>
            {!editNom && <BoutonCrayon onClick={ouvrirEditionNom} aria={t('settings_edit_name_aria')} />}
          </div>
          {!editNom ? (
            <p style={{ margin: '10px 0 0', fontSize: '14px', color: 'var(--c-white)', fontWeight: '600' }}>{nomComplet}</p>
          ) : (
            <div style={{ marginTop: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <input value={firstNameDraft} onChange={e => setFirstNameDraft(e.target.value)} placeholder={t('profile_first_name_ph')} style={inputStyle} autoFocus />
                <input value={lastNameDraft} onChange={e => setLastNameDraft(e.target.value)} placeholder={t('profile_last_name_ph')} style={inputStyle} />
              </div>
              <EditActions onSave={enregistrerNom} onCancel={annulerNom} disabled={!firstNameDraft.trim() || !lastNameDraft.trim() || savingChamp} t={t} />
            </div>
          )}
          <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--c-161616)' }}>
            <p style={labelStyleFlat}>{t('settings_birthdate_label')}</p>
            <p style={{ margin: '4px 0 0', fontSize: '14px', color: 'var(--c-aaa)' }}>{dateAffichee}</p>
            <p style={{ margin: '6px 0 0', fontSize: '11px', color: 'var(--c-555)', lineHeight: 1.5 }}>{t('settings_birthdate_locked_note')}</p>
          </div>
        </div>

        <div style={carteStyle}>
          <p style={titreCarteStyle}>{t('settings_coordinates_section_title')}</p>
          <div style={{ marginTop: '12px' }}>
            <p style={labelStyleFlat}>{t('settings_signin_email')}</p>
            <p style={{ margin: '4px 0 0', fontSize: '14px', color: 'var(--c-aaa)' }}>{utilisateur?.email}</p>
            <p style={{ margin: '4px 0 0', fontSize: '11px', color: 'var(--c-555)' }}>{t('settings_email_readonly_note')}</p>
          </div>
          <div style={{ marginTop: '16px', borderTop: '1px solid var(--c-161616)', paddingTop: '14px' }}>
            {!editRegion ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <div>
                  <p style={labelStyleFlat}>{t('settings_region_label')}</p>
                  <p style={{ margin: '2px 0 0', fontSize: '14px', color: 'var(--c-white)', fontWeight: '600' }}>{`${labelRegion(region, country)}, ${labelPays(country)}`}</p>
                </div>
                <BoutonCrayon onClick={ouvrirEditionRegion} aria={t('settings_edit_region_aria')} />
              </div>
            ) : (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <DropdownPill fullWidth ariaLabel={t('profile_setup_country_label')} value={countryDraft}
                    onChange={v => { setCountryDraft(v); setRegionDraft(''); setRegionErreur(''); }}
                    options={COUNTRIES.map(c => ({ value: c.code, label: t(c.labelKey) }))} />
                  <DropdownPill fullWidth ariaLabel={t('profile_setup_region_label')} value={regionDraft}
                    onChange={v => { setRegionDraft(v); setRegionErreur(''); }}
                    options={regionsDisponibles.map(r => ({ value: r.code, label: t(r.labelKey) }))} />
                </div>
                {regionErreur && <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#ef4444', lineHeight: 1.5 }}>{regionErreur}</p>}
                <EditActions onSave={enregistrerRegion} onCancel={annulerRegion} disabled={!regionDraft || savingChamp} t={t} />
              </div>
            )}
          </div>
        </div>

      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginTop: '28px' }}>
        <button type="button" onClick={() => setShowDeleteModal(true)} style={pilulesSuppressionStyle}>
          {t('settings_delete_profile_btn')}
        </button>
      </div>
      {showDeleteModal && <DeleteAccountModal lang={lang} onConfirm={onDeleteAccount} onClose={() => setShowDeleteModal(false)} />}
    </div>
  );
}

// ===================== Connexion et securite (refonte en onglets, 6 decembre 2026) =====================
// Deux onglets-pastilles (style Wealthsimple) : "Connexion" (methode, mot de passe, deconnexion
// des autres appareils) et "Authentification a deux facteurs" (TOTP seul -- voir TwoFactorTab).
// `activeTab`/`onChangeTab` sont CONTROLES depuis SettingsPage (qui pousse /parametres/securite
// ou /parametres/securite/2fa, voir src/App.js:settingsSubPageFromPath) -- jamais un etat local
// ici, pour que l'historique du navigateur distingue les deux onglets. La suppression de compte
// a demenage sur "Informations personnelles" (bouton pilule, voir PersonalInfoPage) -- cette page
// ne la montre plus. Le courriel ne s'affiche plus ici non plus : "Coordonnees" (Informations
// personnelles) en est desormais le seul endroit dans toute l'app.
function SecurityPage({ utilisateur, lang, t, onBack, onLogout, activeTab, onChangeTab }) {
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

// ===================== Onglet "Connexion" =====================
// Mot de passe : seulement pour un compte courriel (un compte Google n'a pas de mot de passe
// Betrics -- voir security_google_password_note). `supabase.auth.updateUser` ne redemande jamais
// le mot de passe actuel lui-meme (il agit sur la session courante) -- on le verifie donc nous-
// memes via un signInWithPassword prealable, seule facon fiable de confirmer "mot de passe
// actuel" avec le SDK Supabase. AUCUNE regle de complexite inventee ici : l'inscription
// (src/Auth.js) n'en impose elle-meme aucune cote client au-dela de `required` -- seule la regle
// serveur de Supabase (longueur minimale, configurable dans le tableau de bord) s'applique, et
// son message d'erreur est affiche tel quel si elle est violee.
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
            {erreurMdp && <p style={{ margin: 0, color: '#ef4444', fontSize: '13px' }}>{erreurMdp}</p>}
            {succesMdp && <p style={{ margin: 0, color: '#22c55e', fontSize: '13px' }}>{t('security_password_change_success')}</p>}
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
          <p style={{ margin: 0, color: '#22c55e', fontSize: '13px' }}>{t('security_other_devices_success')}</p>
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

// ===================== Onglet "Authentification a deux facteurs" (TOTP seul) =====================
// Pas d'option SMS (payante chez Supabase, voir le resume de la tache) -- `factorType: 'totp'`
// uniquement. L'avertissement (aucun code de secours cote Supabase) est affiche AVANT meme de
// cliquer "Activer", jamais seulement apres. Desactiver exige un code TOTP valide actuel (challenge
// + verify) avant le unenroll -- jamais une simple confirmation sans verification.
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

  // Tant que la desactivation n'est pas CONFIRMEE (code verifie + unenroll reussi), le facteur
  // est toujours actif -- le badge de statut ne doit jamais annoncer "Desactivee" prematurement
  // juste parce que l'ecran de confirmation est ouvert (etat==='disable').
  const estActive = etat === 'active' || etat === 'disable';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={carteStyle}>
        <p style={titreCarteStyle}>{t('security_tab_2fa')}</p>
        <p style={{ margin: '8px 0 0', color: estActive ? '#22c55e' : 'var(--c-555)', fontSize: '14px', fontWeight: '700' }}>
          {estActive ? t('twofa_status_enabled') : t('twofa_status_disabled')}
        </p>
      </div>

      {succes && <div style={carteStyle}><p style={{ margin: 0, color: '#22c55e', fontSize: '13px' }}>{succes}</p></div>}

      {etat === 'desactive' && (
        <div style={carteStyle}>
          <p style={{ margin: '0 0 14px', color: '#f59e0b', fontSize: '13px', lineHeight: 1.6 }}>
            <strong style={{ display: 'block', marginBottom: '4px' }}>{t('twofa_warning_title')}</strong>
            {t('twofa_warning_text')}
          </p>
          {erreur && <p style={{ margin: '0 0 12px', color: '#ef4444', fontSize: '13px' }}>{erreur}</p>}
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
            {erreur && <p style={{ margin: 0, color: '#ef4444', fontSize: '13px' }}>{erreur}</p>}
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
            {erreur && <p style={{ margin: 0, color: '#ef4444', fontSize: '13px' }}>{erreur}</p>}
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

// ===================== Confidentialite (classement des parieurs) =====================
// Un seul interrupteur : participer ou non a Betrics Rank (src/RankPage.js). Ecrit
// profiles.leaderboard_visible/leaderboard_opt_in_at -- desactiver retire IMMEDIATEMENT
// l'utilisateur du groupe de comparaison des autres participants (voir get_my_rank,
// supabase/migrations/20261202_rank.sql + 20261202_2_rank_counts.sql, qui filtrent sur
// leaderboard_visible=true a chaque appel, jamais une liste mise en cache).
function PrivacyPage({ utilisateur, lang, t, onBack }) {
  const [chargement, setChargement] = useState(true);
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!utilisateur?.id) { setChargement(false); return undefined; }
    let annule = false;
    (async () => {
      const { data } = await supabase.from('profiles').select('leaderboard_visible').eq('id', utilisateur.id).single();
      if (annule) return;
      setVisible(!!data?.leaderboard_visible);
      setChargement(false);
    })();
    return () => { annule = true; };
  }, [utilisateur?.id]);

  async function basculer() {
    const nouvelleValeur = !visible;
    setSaving(true);
    setVisible(nouvelleValeur);
    try {
      await supabase.from('profiles').upsert({
        id: utilisateur.id,
        leaderboard_visible: nouvelleValeur,
        leaderboard_opt_in_at: nouvelleValeur ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      });
    } finally {
      setSaving(false);
    }
  }

  if (chargement) return <div style={{ minHeight: '40vh' }} />;

  return (
    <div style={pageWrapStyle}>
      <Header onBack={onBack} title={t('settings_card_privacy_title')} />
      <div style={carteStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '14px' }}>
          <div style={{ flex: 1 }}>
            <p style={{ margin: '0 0 6px', color: 'var(--c-white)', fontSize: '14px', fontWeight: '700' }}>{t('settings_privacy_toggle_label')}</p>
            <p style={{ margin: 0, color: 'var(--c-555)', fontSize: '12px', lineHeight: 1.6 }}>{t('settings_privacy_toggle_desc')}</p>
          </div>
          <button type="button" role="switch" aria-checked={visible} aria-label={t('settings_privacy_toggle_label')} onClick={basculer} disabled={saving}
            style={{ width: '42px', height: '24px', borderRadius: '12px', backgroundColor: visible ? '#f97316' : 'var(--c-222)', border: 'none', cursor: saving ? 'default' : 'pointer', position: 'relative', transition: 'background-color 0.2s', flexShrink: 0 }}>
            <span style={{ width: '18px', height: '18px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '3px', left: visible ? '21px' : '3px', transition: 'left 0.2s' }} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ===================== Colonne "Preferences generales" (toujours visible, sauvegarde immediate) ===
// Seulement Langue + Format des cotes (plus de Devise, voir l'entete du fichier).
function GeneralPrefsColumn({ lang, setLang, t, onOpenLegal }) {
  const { oddsFormat, setOddsFormat } = usePreferences();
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
            <p style={{ margin: '8px 0 0', fontSize: '12px', color: 'var(--c-555)' }}>
              {t('settings_odds_format_example')} : {formatOdds(1.91, 'decimal')} · {formatOdds(1.91, 'american')}
            </p>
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

function IconShieldLock({ color = '#f97316', size = 19 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l8 3v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3Z" />
      <rect x="9.5" y="11" width="5" height="4" rx="0.8" />
      <path d="M10.3 11V9.7a1.7 1.7 0 0 1 3.4 0V11" />
    </svg>
  );
}

function IconEyeSettings({ color = '#f97316', size = 19 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.5 12S5 5 12 5s10.5 7 10.5 7-3.5 7-10.5 7S1.5 12 1.5 12Z" />
      <circle cx="12" cy="12" r="3" />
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

function IconPencil({ color = 'currentColor', size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}
