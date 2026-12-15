import React, { useState, useEffect } from 'react';
import { BottomSheet } from './BottomSheet';

// ===================== Navigation de l'app (extrait de App.js le 16 decembre 2026) =====================
// Icones + ProfileMenuButton/AdminPreviewBadge/AppSidebar/BottomNav/MoreSheet/MobileTopBar -- extraits
// dans leur propre fichier (meme raison que src/useIsAdmin.js) pour que src/GuidedOnboarding.js puisse
// monter la VRAIE sidebar/navigation dans son apercu de dashboard SANS creer de cycle d'import avec
// App.js (qui importe lui-meme GuidedOnboarding.js). App.js re-exporte tout ce qui etait deja exporte
// d'ici pour que les imports existants (`import { AppSidebar } from './App'`, voir les tests) continuent
// de fonctionner.
export function IconTicket({ color = 'currentColor', size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8Z" />
      <path d="M9 6v12" strokeDasharray="2.5 2.5" />
    </svg>
  );
}

export function IconWallet({ color = 'currentColor', size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
      <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
      <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
    </svg>
  );
}

function IconGear({ color = 'currentColor', size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export function IconHome({ color = 'currentColor', size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10.5 12 4l9 6.5" />
      <path d="M5 9.5V19a1 1 0 0 0 1 1h4v-5h4v5h4a1 1 0 0 0 1-1V9.5" />
    </svg>
  );
}

export function IconBarChart({ color = 'currentColor', size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3v18h18" />
      <path d="M18 17V9" />
      <path d="M13 17V5" />
      <path d="M8 17v-3" />
    </svg>
  );
}

export function IconSearch({ color = 'currentColor', size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.35-4.35" />
    </svg>
  );
}

// Icone de Pool : etoile (ex-icone de "Modeles", desormais fusionne dans Analyses -- voir le
// controle segmente Matchs/Modeles) -- meme icone partout ou Pool apparait dans la navigation
// (sidebar desktop/iPad, bottom nav mobile).
export function IconStar({ color = 'currentColor', size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2.5 15.1 8.9l7.05 1.02-5.1 4.97 1.2 7.02L12 18.4l-6.25 3.5 1.2-7.02-5.1-4.97 7.05-1.02Z" />
    </svg>
  );
}

function IconChevronRight({ color = 'currentColor', size = 14, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={style}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

// Palette de peintre (trait fin, coherent avec le reste des icones du menu) -- pas un cercle
// mi-sombre/mi-clair (ancienne icone, ambigue -- renommee lors de la refonte des Reglages du
// 5 decembre 2026).
function IconAppearance({ color = 'currentColor', size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.4-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A5.2 5.2 0 0 0 21 9.5C21 5.9 16.9 3 12 3Z" />
      <circle cx="7.5" cy="10.5" r="1.1" fill={color} stroke="none" />
      <circle cx="10.5" cy="7.3" r="1.1" fill={color} stroke="none" />
      <circle cx="15" cy="7.8" r="1.1" fill={color} stroke="none" />
    </svg>
  );
}

function IconLanguage({ color = 'currentColor', size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a13 13 0 0 1 0 18 13 13 0 0 1 0-18Z" />
    </svg>
  );
}

function IconLogout({ color = 'currentColor', size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

function IconShield({ color = 'currentColor', size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l8 3v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3Z" />
    </svg>
  );
}

// IconAward : entree "Betrics Rank" du menu de profil (refonte style Wealthsimple,
// 14 decembre 2026 -- voir ProfileMenuButton), trait fin comme les autres icones de ce fichier,
// dessinee pour l'occasion (pas copiee d'un jeu d'icones existant).
function IconAward({ color = 'currentColor', size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="5" />
      <path d="m8.5 12.5-1.5 7 5-3 5 3-1.5-7" />
    </svg>
  );
}

function IconExpand({ color = 'currentColor', size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 3H5a2 2 0 0 0-2 2v3" />
      <path d="M16 3h3a2 2 0 0 1 2 2v3" />
      <path d="M21 16v3a2 2 0 0 1-2 2h-3" />
      <path d="M3 16v3a2 2 0 0 0 2 2h3" />
    </svg>
  );
}

// Bouton avatar utilisateur + popup (nom, Apparence, Langue, Parametres, Deconnexion), style
// Wealthsimple : Apparence/Langue ouvrent un sous-menu a cote (radio sur le choix actif) plutot
// que des boutons inline. Reutilise dans la sidebar desktop (popup flottant) et, en feuille du
// bas plein ecran, par la bottom nav mobile (isMobile=true -- sous-menus en accordeon tactile,
// ouverture/fermeture au toucher, pas au survol qui n'existe pas sur mobile). `extraItems`
// (optionnel) : entrees supplementaires inserees dans la section "Compte" (ex. Modeles sur
// mobile, qui n'a pas de place dans la bottom nav a 6 icones).
//
// ===================== Sections (refonte style Wealthsimple, 14 decembre 2026) =====================
// Un seul trait fin (1px, var(--c-1e1e1e), coherent clair/sombre) separe chaque groupe, jamais de
// titre de section textuel : en-tete (avatar+pseudo, role="menuitem", SEULE facon d'ouvrir le
// Profil depuis ce menu) | Compte (Betrics Rank, extraItems) | Preferences (Apparence, Langue) |
// Parametres (Parametres, puis Admin juste en dessous pour un admin) | Deconnexion seule.
// `initialOpen` (optionnel, faux par defaut) : UNIQUEMENT utilise par l'apercu non-interactif de
// src/GuidedOnboarding.js (pointer-events:none -- impossible d'y cliquer pour ouvrir le menu) afin
// que le "@pseudo" de la ligne d'en-tete reste visible des le depart, au lieu d'etre cache
// derriere un menu ferme que personne ne peut jamais ouvrir dans cet apercu. Aucun appel reel
// (sidebar/top bar normales) ne passe cette prop -- comportement par defaut inchange partout
// ailleurs.
export function ProfileMenuButton({ utilisateur, avatarUrl, displayName, username, firstName, themePref, setThemePref, lang, setLang, onGoToProfile, onGoToSettings, onLogout, onGoToRank = () => {}, t, popupPosition = 'up', isMobile = false, extraItems = [], isAdmin = false, onGoToAdmin, initialOpen = false }) {
  const [ouvert, setOuvert] = useState(initialOpen);
  const [sousMenu, setSousMenu] = useState(null); // 'apparence' | 'langue' | null
  const ref = React.useRef(null);

  useEffect(() => {
    if (!ouvert || isMobile) return; // mobile : fermeture via le fond (backdrop), pas de mousedown globale
    function onClickDehors(e) { if (ref.current && !ref.current.contains(e.target)) { setOuvert(false); setSousMenu(null); } }
    document.addEventListener('mousedown', onClickDehors);
    return () => document.removeEventListener('mousedown', onClickDehors);
  }, [ouvert, isMobile]);

  function fermer() { setOuvert(false); setSousMenu(null); }

  // Ligne d'en-tete du menu (refonte style Wealthsimple, 2 decembre 2026) : "@pseudo" si
  // l'utilisateur en a un, sinon son prenom -- JAMAIS le courriel (voir le resume de la tache qui a
  // introduit ce comportement pour la liste complete des endroits ou le courriel a ete retire).
  // `displayName` reste un repli pour les tests existants qui ne passent que ce seul prop.
  const handleAffiche = username ? `@${username}` : (firstName || displayName || '');
  const initiale = (firstName || username || displayName || '?').charAt(0).toUpperCase();
  const itemStyle = { width: '100%', textAlign: 'left', padding: '10px 12px', backgroundColor: 'transparent', border: 'none', color: 'var(--c-white)', fontSize: '13px', cursor: 'pointer', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '10px', minHeight: isMobile ? '44px' : 'auto', boxSizing: 'border-box' };
  // La sidebar ancre son popup a gauche (popupPosition="up") : le sous-menu s'ouvre a droite.
  // La top bar mobile ancre le sien a droite (popupPosition="down") : le sous-menu s'ouvre a gauche pour rester a l'ecran.
  const sousMenuAGauche = popupPosition === 'down';

  function LigneSousMenu({ cle, icon, label, children }) {
    const actif = sousMenu === cle;
    if (isMobile) {
      return (
        <div>
          <button onClick={() => setSousMenu(m => (m === cle ? null : cle))} style={itemStyle}>
            {icon}
            <span style={{ flex: 1 }}>{label}</span>
            <IconChevronRight color="var(--c-666)" size={14} style={{ transform: actif ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }} />
          </button>
          {actif && <div style={{ paddingLeft: '30px', display: 'flex', flexDirection: 'column', gap: '2px' }}>{children}</div>}
        </div>
      );
    }
    return (
      <div style={{ position: 'relative' }}
        onMouseEnter={() => setSousMenu(cle)}
        onMouseLeave={() => setSousMenu(m => (m === cle ? null : m))}>
        <button onClick={() => setSousMenu(m => (m === cle ? null : cle))} onFocus={() => setSousMenu(cle)} style={itemStyle}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
          {icon}
          <span style={{ flex: 1 }}>{label}</span>
          <IconChevronRight color="var(--c-666)" size={14} />
        </button>
        {actif && (
          <div style={{
            position: 'absolute', top: 0, [sousMenuAGauche ? 'right' : 'left']: 'calc(100% + 6px)',
            backgroundColor: 'var(--c-111)', border: '1px solid var(--c-222)', borderRadius: '12px', padding: '6px', minWidth: '160px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)', zIndex: 410,
          }}>
            {children}
          </div>
        )}
      </div>
    );
  }

  function OptionRadio({ actif, label, onClick }) {
    return (
      <button onClick={onClick} style={{ ...itemStyle, justifyContent: 'space-between' }}
        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
        <span>{label}</span>
        <span style={{ width: '14px', height: '14px', borderRadius: '50%', border: `2px solid ${actif ? '#f97316' : 'var(--c-444)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {actif && <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#f97316' }} />}
        </span>
      </button>
    );
  }

  // Ligne d'en-tete cliquable (avatar + "@pseudo"/prenom) -- SEULE facon d'ouvrir le Profil
  // depuis ce menu (l'entree separee "Mon profil" de la section "Compte" a ete retiree le
  // 14 decembre 2026 : redondante avec cette ligne). role="menuitem" + aria-label dedie (le
  // contenu visuel seul, "@pseudo", ne decrit pas l'action) + chevron a droite pour que ce soit
  // clairement reconnaissable comme un item de menu cliquable, pas juste un en-tete decoratif.
  // Padding droit (12px) identique a `itemStyle` -- auparavant 44px sur mobile pour reserver la
  // place du bouton "X" de la feuille (retire le 14 decembre 2026, voir BottomSheet.js
  // hideCloseButton) -- le chevron de cette ligne s'aligne desormais exactement sur ceux
  // d'Apparence/Langue, plus de decalage reserve a droite. Jamais le courriel : visible
  // uniquement dans Reglages > Connexion et securite (src/SettingsPage.js).
  const corpsMenu = (
    <>
      <button onClick={() => { onGoToProfile(); fermer(); }} role="menuitem" aria-label={t('menu_view_profile')}
        style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', textAlign: 'left', padding: '6px 12px 10px', borderBottom: '1px solid var(--c-1e1e1e)', marginBottom: '4px', background: 'none', border: 'none', borderBottomColor: 'var(--c-1e1e1e)', cursor: 'pointer', boxSizing: 'border-box' }}
        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
        onFocus={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'} onBlur={e => e.currentTarget.style.backgroundColor = 'transparent'}>
        <div style={{ width: '30px', height: '30px', borderRadius: '50%', backgroundColor: '#f97316', color: 'white', fontWeight: '900', fontSize: '12px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {avatarUrl ? <img src={avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initiale}
        </div>
        <div style={{ flex: 1, color: 'var(--c-white)', fontSize: '13px', fontWeight: '700', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{handleAffiche || '?'}</div>
        <IconChevronRight color="var(--c-666)" size={14} />
      </button>

      {/* ===================== Section "Compte" ===================== */}
      <button onClick={() => { onGoToRank(); fermer(); }} style={itemStyle}
        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
        <IconAward color="var(--c-888)" size={16} />
        <span>{t('nav_tab_rank')}</span>
      </button>
      {extraItems.map((item, i) => (
        <button key={i} onClick={() => { item.onClick(); fermer(); }} style={itemStyle}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}

      <div style={{ height: '1px', backgroundColor: 'var(--c-1e1e1e)', margin: '4px 0' }} />

      {/* ===================== Section "Preferences" ===================== */}
      <LigneSousMenu cle="apparence" icon={<IconAppearance color="var(--c-888)" size={16} />} label={t('menu_appearance')}>
        <OptionRadio actif={themePref === 'light'} label={t('theme_light')} onClick={() => setThemePref('light')} />
        <OptionRadio actif={themePref === 'dark'} label={t('theme_dark')} onClick={() => setThemePref('dark')} />
        <OptionRadio actif={themePref === 'system'} label={t('theme_system')} onClick={() => setThemePref('system')} />
      </LigneSousMenu>

      <LigneSousMenu cle="langue" icon={<IconLanguage color="var(--c-888)" size={16} />} label={t('menu_language')}>
        <OptionRadio actif={lang === 'fr'} label={t('lang_francais')} onClick={() => setLang('fr')} />
        <OptionRadio actif={lang === 'en'} label={t('lang_english')} onClick={() => setLang('en')} />
      </LigneSousMenu>

      <div style={{ height: '1px', backgroundColor: 'var(--c-1e1e1e)', margin: '4px 0' }} />

      {/* ===================== Section "Parametres" ===================== */}
      <button onClick={() => { onGoToSettings(); fermer(); }} style={itemStyle}
        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
        <IconGear color="var(--c-888)" size={16} />
        <span>{t('menu_settings')}</span>
      </button>
      {isAdmin && (
        <button onClick={() => { onGoToAdmin(); fermer(); }} style={itemStyle}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = 'var(--c-1a1a1a)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
          <IconShield color="var(--c-888)" size={16} />
          <span>{t('menu_admin')}</span>
        </button>
      )}

      <div style={{ height: '1px', backgroundColor: 'var(--c-1e1e1e)', margin: '4px 0' }} />

      {/* ===================== Deconnexion (seule, en bas) ===================== */}
      <button onClick={() => { onLogout(); fermer(); }} style={{ ...itemStyle, color: '#ef4444' }}
        onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(239,68,68,0.08)'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}>
        <IconLogout color="#ef4444" size={16} />
        <span>{t('menu_signout')}</span>
      </button>
    </>
  );

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button onClick={() => setOuvert(o => !o)} aria-label={t('menu_settings')} style={{ width: '36px', height: '36px', borderRadius: '50%', border: 'none', cursor: 'pointer', backgroundColor: '#f97316', color: 'white', fontWeight: '900', fontSize: '14px', overflow: 'hidden', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {avatarUrl ? <img src={avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initiale}
      </button>

      {ouvert && isMobile && (
        <BottomSheet onClose={fermer} ariaLabel={t('menu_settings')} hideCloseButton closeButtonLabel={t('menu_close_aria')}>
          {corpsMenu}
        </BottomSheet>
      )}

      {ouvert && !isMobile && (
        <div style={{
          position: 'absolute', [popupPosition === 'up' ? 'bottom' : 'top']: '46px',
          left: popupPosition === 'up' ? '0' : 'auto', right: popupPosition === 'up' ? 'auto' : '0',
          backgroundColor: 'var(--c-111)', border: '1px solid var(--c-222)', borderRadius: '12px', padding: '8px', minWidth: '200px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)', zIndex: 400,
        }}>
          {corpsMenu}
        </div>
      )}
    </div>
  );
}

// Petit badge "Apercu admin"/"Admin preview" (src/featureFlags.js) -- montre a un admin qu'il voit
// une fonctionnalite normalement cachee aux autres utilisateurs (ex. Pool pendant la beta/le
// lancement). Jamais affiche pour une fonctionnalite reellement activee par son drapeau/sa
// variable d'environnement, seulement quand la SEULE raison de l'acces est le statut admin.
export function AdminPreviewBadge({ t }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', backgroundColor: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.3)', borderRadius: '999px', padding: '3px 10px', fontSize: '11px', fontWeight: '700', color: '#f97316', letterSpacing: '0.3px', whiteSpace: 'nowrap' }}>
      {t('admin_preview_badge')}
    </span>
  );
}

// Sidebar gauche fixe (desktop/tablette >=768px), style Wealthsimple : etroite, icones
// seulement, tooltip au survol ET au focus clavier (:focus-within) a droite de l'icone active.
export const SIDEBAR_WIDTH_COMPACT = 60;

export function AppSidebar({ tabsPrincipaux, tabsSecondaires, activeId, onSelectTab, utilisateur, avatarUrl, displayName, username, firstName, themePref, setThemePref, lang, setLang, onGoToProfile, onGoToSettings, onLogout, onGoToRank, t, isAdmin, onGoToAdmin, initialProfileMenuOpen = false }) {
  function SidebarButton({ tab, size }) {
    const badge = tab.badge > 0 ? tab.badge : null;
    return (
      <div className="sb-item" style={{ position: 'relative' }}>
        <button onClick={() => onSelectTab(tab)} aria-label={tab.label} style={{
          width: '44px', height: '44px', borderRadius: '12px', border: 'none', cursor: 'pointer',
          backgroundColor: activeId === tab.id ? 'rgba(249,115,22,0.12)' : 'transparent',
          display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
        }}>
          <tab.Icon color={activeId === tab.id ? '#f97316' : 'var(--c-777)'} size={size} />
          {badge && (
            <span style={{ position: 'absolute', top: '2px', right: '2px', backgroundColor: '#f97316', color: 'white', fontSize: '9px', fontWeight: '800', borderRadius: '10px', minWidth: '16px', height: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px' }}>{badge}</span>
          )}
          {tab.adminPreview && (
            <span aria-hidden="true" style={{ position: 'absolute', top: '2px', right: '2px', width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#f97316', border: '1.5px solid var(--c-111)' }} />
          )}
        </button>
        <span className="sb-tooltip" role="tooltip">{tab.label}{badge ? ` (${badge})` : ''}{tab.adminPreview ? ` · ${t('admin_preview_badge')}` : ''}</span>
      </div>
    );
  }
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, bottom: 0, width: `${SIDEBAR_WIDTH_COMPACT}px`, backgroundColor: 'var(--c-111)', borderRight: '1px solid var(--c-1e1e1e)', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '18px 0 14px', zIndex: 300 }}>
      <style>{`
        .sb-item { position: relative; }
        .sb-tooltip { position: absolute; left: 62px; top: 50%; transform: translateY(-50%) translateX(-4px); background: var(--c-1a1a1a); border: 1px solid var(--c-2a2a2a); color: white; padding: 6px 10px; border-radius: 6px; font-size: 12px; white-space: nowrap; opacity: 0; pointer-events: none; transition: opacity 0.15s ease, transform 0.15s ease; z-index: 400; }
        .sb-item:hover .sb-tooltip, .sb-item:focus-within .sb-tooltip { opacity: 1; transform: translateY(-50%) translateX(0); }
      `}</style>
      <button onClick={() => onSelectTab({ id: 'home' })} aria-label="Betrics" style={{ background: 'none', border: 'none', padding: 0, marginBottom: '22px', cursor: 'pointer', display: 'flex', justifyContent: 'center' }}>
        <img src="/logo192.png" alt="" style={{ width: '32px', height: '32px', borderRadius: '9px' }} />
      </button>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, alignItems: 'center' }}>
        {tabsPrincipaux.map(tab => <SidebarButton key={tab.id} tab={tab} size={20} />)}
        {tabsSecondaires.length > 0 && <div style={{ width: '28px', height: '1px', backgroundColor: 'var(--c-1e1e1e)', margin: '8px 0' }} />}
        {tabsSecondaires.map(tab => <SidebarButton key={tab.id} tab={tab} size={18} />)}
      </div>
      <div className="sb-item">
        <ProfileMenuButton utilisateur={utilisateur} avatarUrl={avatarUrl} displayName={displayName} username={username} firstName={firstName} themePref={themePref} setThemePref={setThemePref} lang={lang} setLang={setLang} onGoToProfile={onGoToProfile} onGoToSettings={onGoToSettings} onLogout={onLogout} onGoToRank={onGoToRank} t={t} popupPosition="up" isAdmin={isAdmin} onGoToAdmin={onGoToAdmin} initialOpen={initialProfileMenuOpen} />
      </div>
    </div>
  );
}

// Barre du bas mobile (<768px), style Wealthsimple : pilule flottante COMPACTE et centree
// (~80% de la largeur, max 360px, ~64px de haut) -- pas pleine largeur. 5 onglets icones
// seules (Accueil/Recherche/Analyses/Pool, puis "Plus" en dernier -- icone hamburger, voir
// IconHamburgerMenu -- qui ouvre MoreSheet avec les sections restantes, Paris/Bankroll). Onglet
// actif : grosse pastille arrondie claire derriere l'icone, animee (transition + leger "pop"
// d'echelle) au changement d'onglet -- "Plus" est actif des que la page courante est une des
// sections de MoreSheet (voir activeIdMobile dans App()), pas seulement quand la feuille est
// ouverte. Cibles tactiles >=44px, marge de 12px au-dessus de la safe-area iOS.
export function BottomNav({ tabs, activeId, onSelectTab }) {
  return (
    <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 250, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{
        width: '80%', maxWidth: '360px', height: '64px', boxSizing: 'border-box',
        marginBottom: 'max(12px, calc(12px + env(safe-area-inset-bottom)))',
        backgroundColor: 'rgba(20,20,20,0.92)', borderRadius: '32px', border: '1px solid rgba(255,255,255,0.08)',
        backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
        padding: '6px', display: 'flex', justifyContent: 'space-around', alignItems: 'center',
        boxShadow: '0 8px 30px rgba(0,0,0,0.45)', pointerEvents: 'auto',
      }}>
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => onSelectTab(tab)} aria-label={tab.label} aria-current={activeId === tab.id ? 'page' : undefined}
            style={{ flex: 1, minHeight: '44px', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent', border: 'none', cursor: 'pointer' }}>
            <span style={{
              position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: '46px', height: '46px', borderRadius: '50%',
              backgroundColor: activeId === tab.id ? 'var(--c-white)' : 'transparent',
              transform: activeId === tab.id ? 'scale(1)' : 'scale(0.82)',
              transition: 'background-color 0.22s ease, transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}>
              <tab.Icon color={activeId === tab.id ? '#f97316' : 'var(--c-666)'} size={21} />
              {tab.badge > 0 && (
                <span style={{ position: 'absolute', top: '-2px', right: '-2px', backgroundColor: '#f97316', color: 'white', fontSize: '9px', fontWeight: '800', borderRadius: '10px', minWidth: '15px', height: '15px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px', border: '1.5px solid var(--c-111)' }}>{tab.badge}</span>
              )}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Feuille du bas listant les sections secondaires (Pool/Paris/Bankroll/Admin), ouverte par le
// bouton "..." de la top bar mobile -- meme contenu que tabsSecondaires de la sidebar desktop.
export function MoreSheet({ tabs, onSelectTab, onClose, t }) {
  return (
    <BottomSheet onClose={onClose} title={t('nav_more_title')}>
      {tabs.map(tab => (
        <button key={tab.id} onClick={() => { onSelectTab(tab); onClose(); }}
          style={{ width: '100%', minHeight: '44px', display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 12px', background: 'none', border: 'none', borderRadius: '10px', cursor: 'pointer', boxSizing: 'border-box' }}>
          <tab.Icon color="var(--c-888)" size={18} />
          <span style={{ fontSize: '14px', color: 'var(--c-white)', fontWeight: '600' }}>{tab.label}</span>
          {tab.adminPreview && <span style={{ marginLeft: 'auto' }}><AdminPreviewBadge t={t} /></span>}
          {tab.badge > 0 && (
            <span style={{ marginLeft: 'auto', backgroundColor: '#f97316', color: 'white', fontSize: '10px', fontWeight: '800', borderRadius: '10px', minWidth: '17px', height: '17px', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 4px' }}>{tab.badge}</span>
          )}
        </button>
      ))}
    </BottomSheet>
  );
}

// Icone hamburger (3 lignes horizontales) du dernier onglet "Plus"/"More" de la bottom nav mobile
// (voir BottomNav/tabsMobile dans App()) -- remplace l'ancien bouton "..." (3 points) qui vivait
// dans la top bar (voir MobileTopBar ci-dessous, qui ne gere plus les sections secondaires).
export function IconHamburgerMenu({ color = 'currentColor', size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round">
      <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  );
}

// Top bar mobile, style Wealthsimple : logo Betrics a gauche (cliquable vers l'accueil), titre
// de la page au centre, avatar de profil rond a droite (feuille du bas, voir ProfileMenuButton
// isMobile). Les sections secondaires (Paris/Bankroll) ne passent plus par un bouton "..." ici --
// elles sont accessibles depuis le dernier onglet "Plus" de la bottom nav (voir BottomNav/
// MoreSheet/tabsMobile dans App()), comme le profil n'est deja plus dans la bottom nav.
//
// position:fixed (PAS sticky) : sticky cassait par intermittence sur mobile des que cette barre
// avait un ancetre position:sticky + backdrop-filter combine a un re-render (comportement
// irregulier selon le moteur, notamment iOS Safari) -- fixed est garanti ancre au viewport quoi
// qu'il arrive. Le contenu compense avec un padding-top egal a MOBILE_TOPBAR_HEIGHT (voir App()).
export const MOBILE_TOPBAR_HEIGHT = 54;

export function MobileTopBar({ title, onGoHome, utilisateur, avatarUrl, displayName, username, firstName, themePref, setThemePref, lang, setLang, onGoToProfile, onGoToSettings, onLogout, onGoToRank, t, isAdmin, onGoToAdmin }) {
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, width: '100%', backgroundColor: 'rgba(8,8,8,0.95)', padding: '10px 14px', paddingTop: 'calc(10px + env(safe-area-inset-top))', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: '8px', zIndex: 250, backdropFilter: 'blur(10px)', borderBottom: '1px solid var(--c-161616)', boxSizing: 'border-box' }}>
      <button onClick={onGoHome} aria-label="Betrics" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifySelf: 'start' }}>
        <img src="/logo192.png" alt="" style={{ width: '30px', height: '30px', borderRadius: '8px' }} />
      </button>

      <span style={{ fontSize: '14px', fontWeight: '800', color: 'var(--c-white)', letterSpacing: '-0.2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'center' }}>{title}</span>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', justifySelf: 'end' }}>
        <ProfileMenuButton
          utilisateur={utilisateur} avatarUrl={avatarUrl} displayName={displayName} username={username} firstName={firstName}
          themePref={themePref} setThemePref={setThemePref} lang={lang} setLang={setLang}
          onGoToProfile={onGoToProfile} onGoToSettings={onGoToSettings} onLogout={onLogout} onGoToRank={onGoToRank} t={t} isMobile
          isAdmin={isAdmin} onGoToAdmin={onGoToAdmin}
        />
      </div>
    </div>
  );
}
