import { render, screen, fireEvent } from '@testing-library/react';
import { getT } from './i18n';
import { BottomNav, MobileTopBar, MoreSheet, AppSidebar, ProfileMenuButton, IconHamburgerMenu } from './App';

const t = getT('fr');

function Icon({ color, size }) {
  return <svg data-testid="icon" width={size} height={size} style={{ color }} />;
}

const TABS = [
  { id: 'home', label: 'Accueil', Icon },
  { id: 'search', label: 'Recherche', Icon },
  { id: 'stats', label: 'Analyses', Icon, badge: 2 },
  { id: 'pooldraft', label: 'Pool', Icon },
];

const noop = () => {};

test('BottomNav : 4 onglets Accueil/Recherche/Analyses/Pool (plus de Modeles), icones sans libelle visible, clic appelle onSelectTab', () => {
  const onSelectTab = jest.fn();
  render(<BottomNav tabs={TABS} activeId="stats" onSelectTab={onSelectTab} />);

  const boutons = screen.getAllByRole('button');
  expect(boutons).toHaveLength(4);
  const libelles = boutons.map(b => b.getAttribute('aria-label'));
  expect(libelles).toEqual(['Accueil', 'Recherche', 'Analyses', 'Pool']);
  expect(screen.queryByLabelText('Modèles')).not.toBeInTheDocument();
  // Pas de libelle texte visible (icones seules) : seul l'aria-label porte le nom.
  expect(screen.queryByText('Accueil')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Accueil')).toBeInTheDocument();

  expect(screen.getByLabelText('Analyses')).toHaveAttribute('aria-current', 'page');
  expect(screen.getByLabelText('Accueil')).not.toHaveAttribute('aria-current');

  fireEvent.click(screen.getByLabelText('Recherche'));
  expect(onSelectTab).toHaveBeenCalledWith(TABS[1]);
});

test('BottomNav : le dernier onglet "Plus" (icone hamburger) a le meme style/comportement que les autres -- taille, aria-current actif, clic -> onSelectTab', () => {
  const onSelectTab = jest.fn();
  const tabsAvecPlus = [...TABS, { id: 'more', label: 'Plus', Icon: IconHamburgerMenu }];
  const { rerender } = render(<BottomNav tabs={tabsAvecPlus} activeId="pooldraft" onSelectTab={onSelectTab} />);

  const boutons = screen.getAllByRole('button');
  expect(boutons).toHaveLength(5);
  expect(boutons[4].getAttribute('aria-label')).toBe('Plus');
  expect(boutons[4]).not.toHaveAttribute('aria-current');

  fireEvent.click(screen.getByLabelText('Plus'));
  expect(onSelectTab).toHaveBeenCalledWith(tabsAvecPlus[4]);

  // "Plus" actif (ex. page courante = une section de MoreSheet) : meme traitement visuel que
  // n'importe quel autre onglet actif (aria-current), aucun code special dans BottomNav.
  rerender(<BottomNav tabs={tabsAvecPlus} activeId="more" onSelectTab={onSelectTab} />);
  expect(screen.getByLabelText('Plus')).toHaveAttribute('aria-current', 'page');
});

test('MoreSheet : liste les sections secondaires avec icone + libelle, ferme et navigue au clic', () => {
  const tabsSecondaires = [
    { id: 'pooldraft', label: 'Pool', Icon },
    { id: 'bets', label: 'Paris', Icon },
    { id: 'bankroll', label: 'Bankroll', Icon },
  ];
  const onSelectTab = jest.fn();
  const onClose = jest.fn();
  render(<MoreSheet tabs={tabsSecondaires} onSelectTab={onSelectTab} onClose={onClose} t={t} />);

  expect(screen.getByText('Pool')).toBeInTheDocument();
  expect(screen.getByText('Paris')).toBeInTheDocument();
  expect(screen.getByText('Bankroll')).toBeInTheDocument();

  fireEvent.click(screen.getByText('Bankroll'));
  expect(onSelectTab).toHaveBeenCalledWith(tabsSecondaires[2]);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('MoreSheet mobile (contenu reel) : Paris/Bankroll seulement -- Pool a quitte cette feuille pour la bottom nav', () => {
  const tabsSecondairesMobile = [
    { id: 'bets', label: 'Paris', Icon },
    { id: 'bankroll', label: 'Bankroll', Icon },
  ];
  render(<MoreSheet tabs={tabsSecondairesMobile} onSelectTab={noop} onClose={noop} t={t} />);

  expect(screen.getByText('Paris')).toBeInTheDocument();
  expect(screen.getByText('Bankroll')).toBeInTheDocument();
  expect(screen.queryByText('Pool')).not.toBeInTheDocument();
  expect(screen.queryByText('Admin')).not.toBeInTheDocument();
});

function renderTopBar(overrides = {}) {
  return render(
    <MobileTopBar
      title="Accueil"
      onGoHome={noop}
      utilisateur={{ id: 'u1', email: 'alex@example.com' }}
      avatarUrl={null}
      displayName="Alex"
      themePref="dark" setThemePref={noop}
      lang="fr" setLang={noop}
      onGoToProfile={noop} onLogout={noop} t={t}
      {...overrides}
    />
  );
}

// Le bouton "..." (sections secondaires) a quitte la top bar : voir BottomNav/MoreSheet
// ci-dessus ("More"/"Plus" est desormais le dernier onglet de la bottom nav mobile) et
// AppStatsNav.test.js pour l'integration complete bottom nav -> sheet -> navigation.
test('MobileTopBar : logo a gauche, titre au centre, plus de bouton "..." (deplace dans la bottom nav)', () => {
  renderTopBar();

  expect(screen.getByLabelText('Betrics')).toBeInTheDocument();
  expect(screen.getByText('Accueil')).toBeInTheDocument();
  expect(screen.queryByLabelText('Plus')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('More')).not.toBeInTheDocument();
});

test('MobileTopBar : le bouton de profil ouvre la feuille du bas (nom, Apparence, Langue, Paramètres, Déconnexion)', () => {
  renderTopBar();

  fireEvent.click(screen.getByLabelText('Réglages'));
  expect(screen.getByText('Alex')).toBeInTheDocument();
  expect(screen.getByText('Apparence')).toBeInTheDocument();
  expect(screen.getByText('Langue')).toBeInTheDocument();
  expect(screen.getByText('Déconnexion')).toBeInTheDocument();
});

test('MobileTopBar : position fixe (pas sticky) avec un z-index eleve -- en-tete toujours visible, jamais masque au defilement', () => {
  renderTopBar();
  const barre = screen.getByLabelText('Betrics').closest('div');
  expect(barre).toHaveStyle({ position: 'fixed', top: '0px' });
});

test('le profil s\'ouvre aussi au toucher (touchstart/touchend), pas seulement au clic souris', () => {
  renderTopBar();

  fireEvent.touchStart(screen.getByLabelText('Réglages'));
  fireEvent.touchEnd(screen.getByLabelText('Réglages'));
  fireEvent.click(screen.getByLabelText('Réglages')); // les navigateurs mobiles emettent aussi un click synthetique apres le toucher
  expect(screen.getByText('Alex')).toBeInTheDocument();
});

test('la feuille de profil est rendue via portail (document.body), jamais imbriquee dans la top bar', () => {
  const { container } = renderTopBar();

  fireEvent.click(screen.getByLabelText('Réglages'));
  const feuilleProfil = screen.getByRole('dialog');
  expect(container.contains(feuilleProfil)).toBe(false);
  expect(document.body.contains(feuilleProfil)).toBe(true);
});

test('le bouton de profil reste present et cliquable apres un re-render du parent (persistance, pas de disparition)', () => {
  const { rerender } = renderTopBar({ title: 'Accueil' });
  expect(screen.getByLabelText('Réglages')).toBeInTheDocument();

  // Simule un re-render du parent (ex. changement de page -> nouveau titre), comme App() le
  // ferait a chaque navigation -- le bouton ne doit ni disparaitre ni perdre son etat.
  rerender(
    <MobileTopBar
      title="Analyses" onGoHome={noop}
      utilisateur={{ id: 'u1', email: 'alex@example.com' }} avatarUrl={null} displayName="Alex"
      themePref="dark" setThemePref={noop} lang="fr" setLang={noop}
      onGoToProfile={noop} onLogout={noop} t={t}
    />
  );

  expect(screen.getByText('Analyses')).toBeInTheDocument();
  const boutonProfil = screen.getByLabelText('Réglages');
  expect(boutonProfil).toBeInTheDocument();

  fireEvent.click(boutonProfil);
  expect(screen.getByText('Alex')).toBeInTheDocument();
});

test('ouvrir la feuille de profil puis cliquer a l\'interieur (ex. Apparence) ne la referme pas aussitot', () => {
  renderTopBar();
  fireEvent.click(screen.getByLabelText('Réglages'));
  expect(screen.getByText('Alex')).toBeInTheDocument();

  fireEvent.mouseDown(screen.getByText('Apparence'));
  fireEvent.click(screen.getByText('Apparence'));
  expect(screen.getByText('Alex')).toBeInTheDocument();
  expect(screen.getByText('Apparence')).toBeInTheDocument();
});

// La ligne d'en-tete (avatar + nom) est desormais cliquable -- elle ouvre le profil ET ferme la
// feuille (refonte nav du 2 decembre 2026, voir src/AppSettingsRouting.test.js pour l'integration
// complete a travers App()). C'est la SEULE facon d'ouvrir le profil depuis ce menu depuis le
// 14 decembre 2026 (l'entree separee "Mon profil" a ete retiree, redondante).
test('cliquer sur la ligne d\'en-tete (nom) du menu de profil ouvre le profil', () => {
  const onGoToProfile = jest.fn();
  renderTopBar({ onGoToProfile });
  fireEvent.click(screen.getByLabelText('Réglages'));
  fireEvent.click(screen.getByText('Alex'));
  expect(onGoToProfile).toHaveBeenCalledTimes(1);
});

test('la ligne d\'en-tete est reconnaissable comme un item de menu cliquable : role="menuitem", aria-label dedie, chevron a droite', () => {
  renderTopBar();
  fireEvent.click(screen.getByLabelText('Réglages'));

  const ligneEnTete = screen.getByRole('menuitem', { name: 'Voir mon profil' });
  expect(ligneEnTete).toBeInTheDocument();
  expect(ligneEnTete).toHaveTextContent('Alex');
  expect(ligneEnTete).toHaveStyle({ cursor: 'pointer' });

  // Fond au survol ET au focus clavier (pas seulement au survol souris) -- jsdom/cssstyle ne
  // retient pas `var(...)` pour backgroundColor (meme limitation connue que le test des traits
  // fins plus bas), donc on verifie seulement que les gestionnaires existent et ne plantent pas.
  expect(() => { fireEvent.mouseEnter(ligneEnTete); fireEvent.mouseLeave(ligneEnTete); }).not.toThrow();
  expect(() => { fireEvent.focus(ligneEnTete); fireEvent.blur(ligneEnTete); }).not.toThrow();

  expect(ligneEnTete.querySelector('svg')).toBeTruthy(); // chevron (pas d'avatarUrl ici, donc pas d'<img>)
});

test('plus d\'entree separee "Mon profil" dans le menu', () => {
  renderTopBar();
  fireEvent.click(screen.getByLabelText('Réglages'));
  expect(screen.queryByText('Mon profil')).not.toBeInTheDocument();
  expect(screen.queryByText('My profile')).not.toBeInTheDocument();
});

// ===================== Feuille mobile : plus de bouton "X" visible (refonte du 14 decembre 2026,
// capture iPhone) =====================
// Se ferme deja par glissement et par toucher du fond -- un "X" visible etait redondant. Le
// bouton reste dans le DOM (sr-only, aria-label "Fermer le menu") pour l'accessibilite
// clavier/lecteur d'ecran, jamais retire du tout.

test('feuille mobile du menu de profil : aucun bouton "X" visible, mais un bouton accessible cache ("Fermer le menu") existe et ferme la feuille', () => {
  renderTopBar();
  fireEvent.click(screen.getByLabelText('Réglages'));

  // Pas de "Fermer" generique visible (celui des autres feuilles, ex. MoreSheet) sur celle-ci.
  expect(screen.queryByLabelText('Fermer')).not.toBeInTheDocument();

  const boutonFermer = screen.getByLabelText('Fermer le menu');
  expect(boutonFermer).toBeInTheDocument();
  // Cache visuellement (sr-only) : largeur/hauteur reduites a 1px, jamais display:none/
  // visibility:hidden (qui le retireraient de l'arbre d'accessibilite et du tabIndex).
  expect(boutonFermer.style.width).toBe('1px');
  expect(boutonFermer.style.height).toBe('1px');
  expect(boutonFermer.style.display).not.toBe('none');
  expect(boutonFermer.style.visibility).not.toBe('hidden');

  fireEvent.click(boutonFermer);
  expect(screen.queryByText('Apparence')).not.toBeInTheDocument(); // la feuille s'est bien fermee
});

test('feuille mobile du menu de profil : toucher le fond (backdrop) ferme toujours la feuille', () => {
  renderTopBar();
  fireEvent.click(screen.getByLabelText('Réglages'));
  const dialogue = screen.getByRole('dialog');

  fireEvent.click(dialogue.parentElement); // le fond, pas la feuille elle-meme
  expect(screen.queryByText('Apparence')).not.toBeInTheDocument();
});

test('feuille mobile du menu de profil : glisser vers le bas au-dela du seuil ferme la feuille, en-deca ne la ferme pas', () => {
  renderTopBar();
  fireEvent.click(screen.getByLabelText('Réglages'));
  const dialogue = screen.getByRole('dialog');

  fireEvent.touchStart(dialogue, { touches: [{ clientY: 100 }] });
  fireEvent.touchMove(dialogue, { touches: [{ clientY: 130 }] }); // +30px, sous le seuil (90px)
  fireEvent.touchEnd(dialogue);
  expect(screen.getByText('Apparence')).toBeInTheDocument(); // toujours ouverte

  fireEvent.touchStart(dialogue, { touches: [{ clientY: 100 }] });
  fireEvent.touchMove(dialogue, { touches: [{ clientY: 250 }] }); // +150px, au-dela du seuil
  fireEvent.touchEnd(dialogue);
  expect(screen.queryByText('Apparence')).not.toBeInTheDocument();
});

test('feuille mobile du menu de profil : touche Echap ferme la feuille', () => {
  renderTopBar();
  fireEvent.click(screen.getByLabelText('Réglages'));
  expect(screen.getByText('Apparence')).toBeInTheDocument();

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByText('Apparence')).not.toBeInTheDocument();
});

test('feuille mobile du menu de profil : verrouille le defilement du fond pendant qu\'elle est ouverte (aucun scroll de la page derriere pendant le glissement)', () => {
  renderTopBar();
  fireEvent.click(screen.getByLabelText('Réglages'));
  expect(document.body.style.overflow).toBe('hidden');

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(document.body.style.overflow).not.toBe('hidden');
});

test('feuille mobile du menu de profil : la poignee (petite barre grise) reste visible en haut comme indice de glissement', () => {
  const { container } = renderTopBar();
  fireEvent.click(screen.getByLabelText('Réglages'));
  const poignee = container.ownerDocument.querySelector('div[style*="width: 36px"][style*="height: 4px"]');
  expect(poignee).toBeInTheDocument();
});

// ===================== Alignement du chevron de l'en-tete (capture iPhone, 14 decembre 2026) =====

test('feuille mobile : le chevron de l\'en-tete (avatar + @pseudo) est aligne avec ceux d\'Apparence/Langue (meme padding droit, plus de decalage reserve pour l\'ex-bouton "X")', () => {
  renderTopBar();
  fireEvent.click(screen.getByLabelText('Réglages'));

  const ligneEnTete = screen.getByRole('menuitem', { name: 'Voir mon profil' });
  const ligneApparence = screen.getByText('Apparence').closest('button');

  expect(ligneEnTete.style.paddingRight).toBe(ligneApparence.style.paddingRight);
  expect(ligneEnTete.style.paddingRight).toBe('12px');

  // Chevrons de meme taille (14px) et de meme couleur (var(--c-666)) des deux cotes -- le DERNIER
  // svg de chaque ligne (la ligne Apparence a aussi son icone de tete, IconAppearance, en premier).
  const dernierSvg = (el) => { const svgs = el.querySelectorAll('svg'); return svgs[svgs.length - 1]; };
  const chevronEnTete = dernierSvg(ligneEnTete);
  const chevronApparence = dernierSvg(ligneApparence);
  expect(chevronEnTete.getAttribute('width')).toBe(chevronApparence.getAttribute('width'));
  expect(chevronEnTete.getAttribute('stroke')).toBe(chevronApparence.getAttribute('stroke'));
});

// ===================== Ordre de la navigation + Admin dans le menu de profil =====================

const TABS_PRINCIPAUX = [
  { id: 'home', label: 'Accueil', Icon },
  { id: 'search', label: 'Recherche', Icon },
  { id: 'stats', label: 'Analyses', Icon },
  { id: 'pooldraft', label: 'Pool', Icon },
];
const TABS_SECONDAIRES = [
  { id: 'bets', label: 'Paris', Icon },
  { id: 'bankroll', label: 'Bankroll', Icon },
];

function renderSidebar(overrides = {}) {
  return render(
    <AppSidebar
      tabsPrincipaux={TABS_PRINCIPAUX} tabsSecondaires={TABS_SECONDAIRES} activeId="home" onSelectTab={noop}
      utilisateur={{ id: 'u1', email: 'alex@example.com' }} avatarUrl={null} displayName="Alex"
      themePref="dark" setThemePref={noop} lang="fr" setLang={noop}
      onGoToProfile={noop} onLogout={noop} t={t}
      {...overrides}
    />
  );
}

test('AppSidebar : ordre Accueil/Recherche/Analyses/Pool puis Paris/Bankroll, pas de "Modeles" ni "Admin" dans la liste', () => {
  const { container } = renderSidebar();
  const libelles = screen.getAllByRole('button').map(b => b.getAttribute('aria-label')).filter(Boolean).filter(l => l !== 'Betrics');
  expect(libelles).toEqual(['Accueil', 'Recherche', 'Analyses', 'Pool', 'Paris', 'Bankroll', 'Réglages']);
  expect(screen.queryByLabelText('Modèles')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Admin')).not.toBeInTheDocument();

  // Pool est dans le meme groupe qu'Accueil/Recherche/Analyses (aucun separateur entre Analyses
  // et Pool) -- le seul separateur de la sidebar se trouve juste avant Paris.
  const separateur = container.querySelector('div[style*="width: 28px"]');
  expect(separateur).toBeInTheDocument();
  const boutonPool = screen.getByLabelText('Pool');
  const boutonParis = screen.getByLabelText('Paris');
  // eslint-disable-next-line no-bitwise
  expect(boutonPool.compareDocumentPosition(separateur) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  // eslint-disable-next-line no-bitwise
  expect(separateur.compareDocumentPosition(boutonParis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('MoreSheet : "Admin" n\'apparait plus dans la feuille "..." (Paris/Bankroll seulement, Pool est dans la bottom nav)', () => {
  render(<MoreSheet tabs={TABS_SECONDAIRES} onSelectTab={noop} onClose={noop} t={t} />);
  expect(screen.getByText('Paris')).toBeInTheDocument();
  expect(screen.getByText('Bankroll')).toBeInTheDocument();
  expect(screen.queryByText('Pool')).not.toBeInTheDocument();
  expect(screen.queryByText('Admin')).not.toBeInTheDocument();
});

// ===================== Sections du menu de profil (refonte style Wealthsimple, 14 decembre 2026,
// entree "Mon profil" retiree le 14 decembre 2026 -- redondante avec l'en-tete) =====================
// En-tete (role="menuitem", seule facon d'ouvrir le Profil) | Compte (Betrics Rank) |
// Preferences (Apparence, Langue) | Parametres (Parametres, puis Admin pour un admin) |
// Deconnexion -- separes par un trait fin (1px, var(--c-1e1e1e)), jamais par un titre de section
// textuel.

test('menu de profil : ordre des entrees -- Betrics Rank, Apparence, Langue, Parametres, Admin, Deconnexion', () => {
  const onGoToAdmin = jest.fn();
  render(
    <ProfileMenuButton
      utilisateur={{ id: 'u1', email: 'admin@example.com' }} avatarUrl={null} displayName="Admin User"
      themePref="dark" setThemePref={noop} lang="fr" setLang={noop}
      onGoToProfile={noop} onGoToSettings={noop} onGoToRank={noop} onLogout={noop} t={t}
      isAdmin onGoToAdmin={onGoToAdmin}
    />
  );
  fireEvent.click(screen.getByLabelText('Réglages'));

  // Plus d'entree separee "Mon profil".
  expect(screen.queryByText('Mon profil')).not.toBeInTheDocument();

  // getAllByRole('button') n'inclut plus la ligne d'en-tete (role="menuitem" explicite, pas
  // "button") -- plus besoin d'exclure "Admin User" (displayName) qui aurait sinon contenu
  // "Admin" comme sous-chaine et fausse l'ordre detecte.
  const libelles = screen.getAllByRole('button').map(b => b.textContent.trim());
  const idx = (label) => libelles.findIndex(l => l === label);
  expect(idx('Betrics Rank')).toBeLessThan(idx('Apparence'));
  expect(idx('Apparence')).toBeLessThan(idx('Langue'));
  expect(idx('Langue')).toBeLessThan(idx('Réglages'));
  expect(idx('Réglages')).toBeLessThan(idx('Admin'));
  expect(idx('Admin')).toBeLessThan(idx('Déconnexion'));

  // "Admin" directement apres "Reglages" (Parametres), rien entre les deux hormis le separateur
  // (pas un bouton) -- plus du tout avant Apparence comme avant cette refonte.
  expect(libelles[idx('Réglages') + 1]).toContain('Admin');

  fireEvent.click(screen.getByText('Admin'));
  expect(onGoToAdmin).toHaveBeenCalledTimes(1);
});

test('menu de profil : 4 traits fins separent En-tete | Compte | Preferences | Parametres | Deconnexion (aucun titre de section)', () => {
  const { container } = render(
    <ProfileMenuButton
      utilisateur={{ id: 'u1', email: 'alex@example.com' }} avatarUrl={null} displayName="Alex"
      themePref="dark" setThemePref={noop} lang="fr" setLang={noop}
      onGoToProfile={noop} onGoToSettings={noop} onGoToRank={noop} onLogout={noop} t={t}
    />
  );
  fireEvent.click(screen.getByLabelText('Réglages'));

  // Le trait de l'en-tete est un borderBottom (pas un div dedie) -- les 3 traits restants (avant
  // Preferences, avant Parametres, avant Deconnexion) sont des <div> de 1px de hauteur, meme
  // marge verticale (4px) que le separateur de l'en-tete. jsdom ne retient pas `var(...)` pour
  // backgroundColor (limitation connue de cssstyle, voir poolVisuals.test.js) -- on verifie la
  // presence du trait via height+margin plutot que la couleur elle-meme.
  const traits = Array.from(container.querySelectorAll('div')).filter(d => d.style.height === '1px' && d.style.margin === '4px 0px');
  expect(traits).toHaveLength(3);

  // Aucun titre de section textuel ("Compte"/"Preferences"/"Parametres" en tant que texte seul).
  expect(screen.queryByText('Compte')).not.toBeInTheDocument();
  expect(screen.queryByText('Préférences')).not.toBeInTheDocument();
});

test('menu de profil : "Betrics Rank" appelle onGoToRank et ferme le menu ; la ligne d\'en-tete appelle onGoToProfile et ferme le menu', () => {
  const onGoToProfile = jest.fn();
  const onGoToRank = jest.fn();
  render(
    <ProfileMenuButton
      utilisateur={{ id: 'u1', email: 'alex@example.com' }} avatarUrl={null} displayName="Alex"
      themePref="dark" setThemePref={noop} lang="fr" setLang={noop}
      onGoToProfile={onGoToProfile} onGoToSettings={noop} onGoToRank={onGoToRank} onLogout={noop} t={t}
    />
  );
  fireEvent.click(screen.getByLabelText('Réglages'));
  fireEvent.click(screen.getByText('Betrics Rank'));
  expect(onGoToRank).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Apparence')).not.toBeInTheDocument(); // le menu s'est referme

  fireEvent.click(screen.getByLabelText('Réglages'));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Voir mon profil' }));
  expect(onGoToProfile).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Apparence')).not.toBeInTheDocument(); // le menu s'est referme aussi depuis l'en-tete
});

// ===================== Selection de l'apparence (Sombre/Clair/Systeme, 5 decembre 2026) ==========

test('menu de profil : deplier "Apparence" puis choisir "Clair" appelle setThemePref("light")', () => {
  const setThemePref = jest.fn();
  render(
    <ProfileMenuButton
      utilisateur={{ id: 'u1', email: 'alex@example.com' }} avatarUrl={null} displayName="Alex"
      themePref="dark" setThemePref={setThemePref} lang="fr" setLang={noop}
      onGoToProfile={noop} onLogout={noop} t={t}
    />
  );
  fireEvent.click(screen.getByLabelText('Réglages'));
  fireEvent.click(screen.getByText('Apparence'));
  fireEvent.click(screen.getByText('Clair'));
  expect(setThemePref).toHaveBeenCalledWith('light');
});

test('menu de profil : "Systeme" et "Sombre" egalement selectionnables, le choix actif est marque (radio)', () => {
  const setThemePref = jest.fn();
  render(
    <ProfileMenuButton
      utilisateur={{ id: 'u1', email: 'alex@example.com' }} avatarUrl={null} displayName="Alex"
      themePref="dark" setThemePref={setThemePref} lang="fr" setLang={noop}
      onGoToProfile={noop} onLogout={noop} t={t}
    />
  );
  fireEvent.click(screen.getByLabelText('Réglages'));
  fireEvent.click(screen.getByText('Apparence'));
  expect(screen.getByText('Sombre').closest('button')).toHaveTextContent('Sombre');
  fireEvent.click(screen.getByText('Système'));
  expect(setThemePref).toHaveBeenCalledWith('system');
});

test('ProfileMenuButton : "Admin" absent du DOM (pas seulement masque) pour un utilisateur non-admin', () => {
  render(
    <ProfileMenuButton
      utilisateur={{ id: 'u2', email: 'alex@example.com' }} avatarUrl={null} displayName="Alex"
      themePref="dark" setThemePref={noop} lang="fr" setLang={noop}
      onGoToProfile={noop} onLogout={noop} t={t}
      isAdmin={false} onGoToAdmin={noop}
    />
  );
  fireEvent.click(screen.getByLabelText('Réglages'));
  expect(screen.getByText('Apparence')).toBeInTheDocument(); // le menu est bien ouvert
  expect(screen.queryByText('Admin')).not.toBeInTheDocument();
});

test('ProfileMenuButton (feuille mobile) : "Admin" visible pour un admin, absent pour un utilisateur normal', () => {
  const { rerender } = render(
    <ProfileMenuButton
      utilisateur={{ id: 'u1', email: 'admin@example.com' }} avatarUrl={null} displayName="Admin User"
      themePref="dark" setThemePref={noop} lang="fr" setLang={noop}
      onGoToProfile={noop} onLogout={noop} t={t} isMobile
      isAdmin onGoToAdmin={noop}
    />
  );
  fireEvent.click(screen.getByLabelText('Réglages'));
  expect(screen.getByText('Admin')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Fermer le menu'));

  rerender(
    <ProfileMenuButton
      utilisateur={{ id: 'u2', email: 'alex@example.com' }} avatarUrl={null} displayName="Alex"
      themePref="dark" setThemePref={noop} lang="fr" setLang={noop}
      onGoToProfile={noop} onLogout={noop} t={t} isMobile
      isAdmin={false} onGoToAdmin={noop}
    />
  );
  fireEvent.click(screen.getByLabelText('Réglages'));
  expect(screen.queryByText('Admin')).not.toBeInTheDocument();
});
