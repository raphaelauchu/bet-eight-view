import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// ===================== Bouton retour du navigateur : Profil + Reglages (30 nov 2026) =====================
// Integration a travers App() en entier -- meme technique que src/AppAuthHistory.test.js :
// chaque OUVERTURE/AVANCEE (Profil, Reglages, sous-page de Reglages) pousse sa propre entree
// d'historique (voir src/App.js:goToProfile/goToSettings/openSettingsSub/closeSettingsSub/
// closeProfileOrSettings), le bouton retour du navigateur doit systematiquement revenir a
// l'ecran precedent -- jamais hors de l'app.
jest.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn(), getUser: jest.fn(), onAuthStateChange: jest.fn(), signOut: jest.fn(), mfa: { getAuthenticatorAssuranceLevel: jest.fn(), listFactors: jest.fn() }, passkey: { list: jest.fn(), update: jest.fn(), delete: jest.fn() }, registerPasskey: jest.fn() },
    from: jest.fn(),
    rpc: jest.fn(),
    channel: jest.fn(),
    removeChannel: jest.fn(),
  },
}));
const { supabase } = require('./supabase');

jest.mock('./Analyses', () => ({
  AnalysesFlux: () => <div>ANALYSES_MATCHS_STUB</div>,
  RechercheOverlay: () => null,
  FicheJoueurStats: () => null,
  FicheEquipeWS: () => null,
  WS_THEME: { dark: {}, light: {} },
  useWSTheme: () => ['dark', jest.fn(), 'system', jest.fn()],
  useIsMobile: jest.fn(() => false),
}));
jest.mock('./Modeles', () => () => <div>MODELES_STUB</div>);
jest.mock('./Home', () => ({
  HomeDashboard: () => <div>HOME_STUB</div>,
  readHideAmounts: () => false,
  writeHideAmounts: () => {},
  MaskedDots: () => null,
}));

function simulateBack() {
  window.history.back();
  fireEvent(window, new PopStateEvent('popstate'));
}

const UTILISATEUR = { id: 'u1', email: 'alex@example.com', created_at: '2026-01-01T00:00:00.000Z', app_metadata: { provider: 'email' } };

function mockSupabaseConnecte() {
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: UTILISATEUR } } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: UTILISATEUR } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.auth.signOut.mockResolvedValue({ error: null });
  supabase.from.mockImplementation((table) => {
    if (table === 'profiles') {
      return {
        select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: {
          avatar_url: null, username: 'alex', first_name: 'Alex', last_name: 'T',
          is_admin: false, onboarding_completed: true, profile_completed_at: '2026-01-01T00:00:00.000Z',
          country: 'CA', region: 'QC', birth_date: '2000-05-15', odds_format: 'decimal', currency: 'CAD',
        } }) }) }),
        upsert: () => Promise.resolve({ error: null }),
      };
    }
    if (table === 'saved_picks') {
      return { select: () => ({ eq: () => ({ eq: () => Promise.resolve({ count: 0 }) }) }) };
    }
    if (table === 'bankroll_accounts') {
      return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
    }
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  });
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

beforeEach(() => {
  jest.clearAllMocks();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [], all: [] }, error: null });
  supabase.rpc.mockResolvedValue({ data: [], error: null }); // get_my_sessions, voir src/SecurityPage.js
  supabase.auth.passkey.list.mockResolvedValue({ data: [], error: null });
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

async function ouvrirMenuProfil() {
  await screen.findByLabelText('Settings');
  fireEvent.click(screen.getByLabelText('Settings'));
}

test('ouvrir le profil depuis la ligne d\'en-tete du menu (@pseudo), puis retour du navigateur = accueil', async () => {
  mockSupabaseConnecte();
  render(<App />);
  await ouvrirMenuProfil();
  fireEvent.click(screen.getByText('@alex'));

  await screen.findByText('My activity');
  expect(window.location.pathname).toBe('/profil');

  simulateBack();
  await waitFor(() => expect(window.location.pathname).toBe('/'));
  await waitFor(() => expect(screen.queryByText('My activity')).not.toBeInTheDocument());
});

test('ouvrir "Settings" (Reglages), ouvrir une sous-page, puis depiler avec le bouton retour du navigateur', async () => {
  mockSupabaseConnecte();
  render(<App />);
  await ouvrirMenuProfil();
  fireEvent.click(screen.getByText('Settings'));

  await screen.findByText('Personal information');
  expect(window.location.pathname).toBe('/parametres');

  fireEvent.click(screen.getByText('Personal information'));
  await waitFor(() => expect(screen.getByText('@alex')).toBeInTheDocument());
  expect(window.location.pathname).toBe('/parametres/informations');

  // Un premier retour depile seulement la sous-page (retombe sur l'index de Reglages).
  simulateBack();
  await waitFor(() => expect(window.location.pathname).toBe('/parametres'));
  await screen.findByText('Sign-in & security');

  // Un second retour quitte entierement Reglages (retombe sur l'accueil).
  simulateBack();
  await waitFor(() => expect(window.location.pathname).toBe('/'));
  await waitFor(() => expect(screen.queryByText('Sign-in & security')).not.toBeInTheDocument());
});

test('rechargement direct sur /parametres/informations affiche directement cette sous-page', async () => {
  mockSupabaseConnecte();
  window.history.pushState({}, '', '/parametres/informations');
  render(<App />);
  await screen.findByText('@alex');
  expect(screen.getAllByText('Alex T').length).toBe(2);
});

// L'authentification a deux facteurs TOTP (onglets) est mise de cote derriere
// TWO_FACTOR_TOTP_ENABLED=false (voir src/securityConfig.js) -- la page "Connexion et securite"
// n'a donc plus d'onglets par defaut, seulement les 3 sections (Cles d'acces, Mot de passe,
// Connexions recentes). Les deux tests suivants couvrent desormais le routage de la nouvelle
// sous-page plein ecran des cles d'acces (/parametres/securite/cle-acces), equivalent du
// scenario original avec l'ancien onglet 2FA. Voir src/SecurityPageTotpFlag.test.js pour la
// preuve que l'ancienne UI a onglets fonctionne toujours si le drapeau est reactive.
test('rechargement direct sur /parametres/securite/cle-acces affiche directement la page plein ecran des cles d\'acces', async () => {
  mockSupabaseConnecte();
  window.history.pushState({}, '', '/parametres/securite/cle-acces');
  render(<App />);
  await screen.findByText('Get started');
  expect(screen.queryByText('Personal information')).not.toBeInTheDocument();
});

test('depuis la page plein ecran des cles d\'acces, un premier retour navigateur depile seulement vers Connexion et securite (pas l\'index de Reglages)', async () => {
  mockSupabaseConnecte();
  render(<App />);
  await ouvrirMenuProfil();
  fireEvent.click(screen.getByText('Settings'));
  await screen.findByText('Sign-in & security');
  fireEvent.click(screen.getByText('Sign-in & security'));
  await screen.findByText('Add a passkey →');
  expect(window.location.pathname).toBe('/parametres/securite');

  fireEvent.click(screen.getByText('Add a passkey →'));
  await waitFor(() => expect(window.location.pathname).toBe('/parametres/securite/cle-acces'));
  await screen.findByText('Get started');

  simulateBack();
  await waitFor(() => expect(window.location.pathname).toBe('/parametres/securite'));
  await screen.findByText('Passkeys');
});

// ===================== Cles d'acces (singulier) : bout en bout ajout/suppression (15 decembre
// 2026) =====================
// Un utilisateur gere AU PLUS une cle d'acces depuis cette UI -- "Connexion et securite" doit
// refleter l'etat reel au retour de la page plein ecran : "Add a passkey" (0 cle) devient "Manage
// my passkey" (singulier) des qu'une cle existe, et redevient "Add a passkey" des qu'elle est
// supprimee. Contrairement a src/SettingsPage.test.js (unites isolees avec une liste fixe), ces
// deux tests re-montent reellement SecurityPage via la navigation (comme en production) pour
// prouver que le lien se met a jour sans rechargement de page.
test('ajouter une premiere cle d\'acces : "Connexion et securite" passe de "Add a passkey" a "Manage my passkey" au retour', async () => {
  mockSupabaseConnecte();
  supabase.auth.registerPasskey.mockResolvedValue({ data: { id: 'p1', friendly_name: null, created_at: '2026-12-01T00:00:00Z' }, error: null });
  render(<App />);
  await ouvrirMenuProfil();
  fireEvent.click(screen.getByText('Settings'));
  await screen.findByText('Sign-in & security');
  fireEvent.click(screen.getByText('Sign-in & security'));
  await screen.findByText('Add a passkey →');

  fireEvent.click(screen.getByText('Add a passkey →'));
  await screen.findByText('Get started');

  // Des que registerPasskey reussit, chargerListe() refait l'appel -- il renvoie desormais une
  // cle. Ce meme mock persistant sert aussi au nouveau montage de SecurityPage apres le retour.
  supabase.auth.passkey.list.mockResolvedValue({ data: [{ id: 'p1', friendly_name: null, created_at: '2026-12-01T00:00:00Z' }], error: null });
  fireEvent.click(screen.getByText('Get started'));
  await screen.findByText('My passkey'); // titre singulier, page plein ecran en mode gestion

  simulateBack();
  await waitFor(() => expect(window.location.pathname).toBe('/parametres/securite'));
  await screen.findByText('Manage my passkey →');
  expect(screen.queryByText('Add a passkey →')).not.toBeInTheDocument();
});

test('supprimer l\'unique cle d\'acces : "Connexion et securite" revient de "Manage my passkey" a "Add a passkey" au retour', async () => {
  mockSupabaseConnecte();
  supabase.auth.passkey.list.mockResolvedValue({ data: [{ id: 'p1', friendly_name: 'MacBook', created_at: '2026-12-01T00:00:00Z' }], error: null });
  supabase.auth.passkey.delete.mockResolvedValue({ data: null, error: null });
  window.history.pushState({}, '', '/parametres/securite');
  render(<App />);
  await screen.findByText('Manage my passkey →');

  fireEvent.click(screen.getByText('Manage my passkey →'));
  await screen.findByText('MacBook');
  expect(screen.getByText('My passkey')).toBeInTheDocument();

  fireEvent.click(screen.getByText('Delete'));
  await screen.findByText(/Delete this passkey/);

  // Des que passkey.delete reussit, chargerListe() refait l'appel -- il renvoie desormais une
  // liste vide. Ce meme mock persistant sert aussi au nouveau montage de SecurityPage au retour.
  supabase.auth.passkey.list.mockResolvedValue({ data: [], error: null });
  fireEvent.click(screen.getByText('Yes, delete'));
  await screen.findByText('Get started'); // page plein ecran revient au flux d'ajout

  simulateBack();
  await waitFor(() => expect(window.location.pathname).toBe('/parametres/securite'));
  await screen.findByText('Add a passkey →');
  expect(screen.queryByText('Manage my passkey →')).not.toBeInTheDocument();
});

test('la suppression de compte reste accessible depuis Reglages > Informations personnelles (plus sur Connexion et securite)', async () => {
  mockSupabaseConnecte();
  render(<App />);
  await ouvrirMenuProfil();
  fireEvent.click(screen.getByText('Settings'));
  await screen.findByText('Personal information');
  fireEvent.click(screen.getByText('Personal information'));
  await screen.findByText('Delete profile');
  fireEvent.click(screen.getByText('Delete profile'));
  expect(screen.getByText('Delete your account?')).toBeInTheDocument();

  // Plus sur Connexion et securite.
  fireEvent.click(screen.getByText('Cancel'));
  simulateBack();
  await screen.findByText('Sign-in & security');
  fireEvent.click(screen.getByText('Sign-in & security'));
  await waitFor(() => expect(screen.getByText('Passkeys')).toBeInTheDocument());
  expect(screen.queryByText('Delete my account')).not.toBeInTheDocument();
  expect(screen.queryByText('Danger zone')).not.toBeInTheDocument();
});

// ===================== Correctif du 1er decembre 2026 : rechargement pendant que Reglages/Profil
// est ouvert renvoyait a tort sur Reglages/Profil au lieu de l'onglet reellement affiche
// (changer d'onglet ne mettait jamais a jour l'URL -- voir src/App.js:CHEMIN_PAR_ONGLET/
// irVersOnglet) =====================

test('quitter Reglages vers Accueil met a jour l\'URL ("/"), un rechargement reste sur Accueil (pas Reglages)', async () => {
  mockSupabaseConnecte();
  const premier = render(<App />);
  await ouvrirMenuProfil();
  fireEvent.click(screen.getByText('Settings'));
  await screen.findByText('Personal information');
  expect(window.location.pathname).toBe('/parametres');

  fireEvent.click(screen.getByLabelText('Home'));
  await waitFor(() => expect(window.location.pathname).toBe('/'));
  await waitFor(() => expect(screen.queryByText('Personal information')).not.toBeInTheDocument());

  // Rechargement = nouveau montage de App() qui relit l'URL courante.
  premier.unmount();
  render(<App />);
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(screen.queryByText('Personal information')).not.toBeInTheDocument();
});

test('quitter Reglages vers l\'onglet Paris met a jour l\'URL, un rechargement reste sur Paris (pas Reglages)', async () => {
  mockSupabaseConnecte();
  const premier = render(<App />);
  await ouvrirMenuProfil();
  fireEvent.click(screen.getByText('Settings'));
  await screen.findByText('Personal information');

  fireEvent.click(screen.getByLabelText('Bets'));
  await waitFor(() => expect(window.location.pathname).toBe('/paris'));

  premier.unmount();
  render(<App />);
  await waitFor(() => expect(window.location.pathname).toBe('/paris'));
  expect(screen.queryByText('Personal information')).not.toBeInTheDocument();
});

test('bouton retour depuis Reglages ramene a l\'onglet precedent (Paris), pas toujours a l\'accueil', async () => {
  mockSupabaseConnecte();
  render(<App />);
  fireEvent.click(await screen.findByLabelText('Bets'));
  await waitFor(() => expect(window.location.pathname).toBe('/paris'));

  await ouvrirMenuProfil();
  fireEvent.click(screen.getByText('Settings'));
  await screen.findByText('Personal information');
  expect(window.location.pathname).toBe('/parametres');

  simulateBack();
  await waitFor(() => expect(window.location.pathname).toBe('/paris'));
  await waitFor(() => expect(screen.queryByText('Personal information')).not.toBeInTheDocument());
});

test('non connecte : la landing/l\'ecran d\'authentification restent inchanges (rien ne redirige vers Reglages)', async () => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.from.mockImplementation(() => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }));
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });

  render(<App />);
  await waitFor(() => expect(screen.queryByText('Personal information')).not.toBeInTheDocument());
  expect(window.location.pathname).toBe('/');
});
