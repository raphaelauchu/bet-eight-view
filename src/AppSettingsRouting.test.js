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
    auth: { getSession: jest.fn(), getUser: jest.fn(), onAuthStateChange: jest.fn(), signOut: jest.fn(), mfa: { getAuthenticatorAssuranceLevel: jest.fn(), listFactors: jest.fn() } },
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

test('rechargement direct sur /parametres/securite/2fa affiche directement l\'onglet 2FA', async () => {
  mockSupabaseConnecte();
  window.history.pushState({}, '', '/parametres/securite/2fa');
  render(<App />);
  await screen.findByText('Two-factor authentication');
  await screen.findByText('Disabled');
  // L'onglet "Sign-in" (pas 2FA) n'est pas affiche comme actif par erreur -- pas de champ mot de
  // passe ici (ce serait le contenu de l'onglet Connexion, pas celui de 2FA).
  expect(screen.queryByText('Change password')).not.toBeInTheDocument();
});

test('depuis l\'onglet 2FA, un premier retour navigateur depile seulement vers l\'onglet Connexion (pas l\'index de Reglages)', async () => {
  mockSupabaseConnecte();
  render(<App />);
  await ouvrirMenuProfil();
  fireEvent.click(screen.getByText('Settings'));
  await screen.findByText('Sign-in & security');
  fireEvent.click(screen.getByText('Sign-in & security'));
  await screen.findByText('Two-factor authentication');
  expect(window.location.pathname).toBe('/parametres/securite');

  fireEvent.click(screen.getByText('Two-factor authentication'));
  await waitFor(() => expect(window.location.pathname).toBe('/parametres/securite/2fa'));

  simulateBack();
  await waitFor(() => expect(window.location.pathname).toBe('/parametres/securite'));
  await screen.findByText('Sign-in method');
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
  await waitFor(() => expect(screen.getByText('Sign-in method')).toBeInTheDocument());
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
