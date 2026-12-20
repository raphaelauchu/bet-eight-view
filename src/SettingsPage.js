import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getT } from './i18n';
import { useIsMobile } from './useIsMobile';
import { DropdownPill } from './DropdownPill';
import { usePreferences } from './PreferencesContext';
import { formatOdds } from './oddsFormat';
import { COUNTRIES, REGIONS_BY_COUNTRY, useUsernameAvailability, computeAge, minimumAgeFor } from './profileConfig';
import DeleteAccountModal from './DeleteAccountModal';
import { SecurityPage, PasskeyFullScreenPage } from './SecurityPage';
import { pageWrapStyle, carteStyle, titreCarteStyle, labelStyleFlat, labelStyle, inputStyle, Header, Champ, EditActions, IconChevronRight, IconPencil } from './settingsShared';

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
  if (subPage === 'securite/cle-acces') {
    return <PasskeyFullScreenPage utilisateur={utilisateur} lang={lang} t={t} onBack={() => onOpenSub('securite')} />;
  }
  if (subPage === 'securite' || subPage === 'securite/2fa') {
    return <SecurityPage utilisateur={utilisateur} lang={lang} t={t} onBack={onCloseSub} onLogout={onLogout}
      subRoute={subPage} onOpenSub={onOpenSub} />;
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
const avatarCircleStyle = { width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'var(--c-1a1a1a)', border: '2px solid #f97316', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', fontWeight: '900', color: '#f97316', flexShrink: 0 };
const pilulesSuppressionStyle = { padding: '12px 28px', borderRadius: '999px', backgroundColor: 'rgba(239,68,68,0.12)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.35)', cursor: 'pointer', fontSize: '14px', fontWeight: '700' };

function BoutonCrayon({ onClick, aria }) {
  return (
    <button type="button" onClick={onClick} aria-label={aria} title={aria}
      style={{ width: '30px', height: '30px', borderRadius: '50%', backgroundColor: 'var(--c-161616)', border: 'none', color: 'var(--c-888)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
      <IconPencil size={13} color="var(--c-888)" />
    </button>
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
  const usernameColor = usernameStatus === 'available' ? 'var(--color-positive)' : (usernameStatus === 'taken' || usernameStatus === 'invalid') ? 'var(--color-negative)' : 'var(--c-666)';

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
                  style={{ ...inputStyle, marginTop: '6px', borderColor: usernameStatus === 'taken' || usernameStatus === 'invalid' ? 'var(--color-negative)' : usernameStatus === 'available' ? 'var(--color-positive)' : 'var(--c-222)' }} />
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
                {regionErreur && <p style={{ margin: '8px 0 0', fontSize: '12px', color: 'var(--color-negative)', lineHeight: 1.5 }}>{regionErreur}</p>}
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

