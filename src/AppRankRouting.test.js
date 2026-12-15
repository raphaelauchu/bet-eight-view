import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// ===================== Routage /profil/rank : navigation, retour, rechargement (2 decembre 2026)
// =====================
// Meme technique que src/AppSettingsRouting.test.js. Betrics Rank n'est PLUS un onglet de la
// sidebar/feuille "Plus" (refonte nav du 2 decembre 2026) -- seul point d'entree : la carte dediee
// de la page Profil (src/ProfilePage.js:onGoToRank), qui pousse /profil/rank via irVersOnglet.
// L'ancienne adresse /classement redirige vers /profil/rank au chargement (voir src/App.js).
jest.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn(), getUser: jest.fn(), onAuthStateChange: jest.fn(), signOut: jest.fn(), mfa: { getAuthenticatorAssuranceLevel: jest.fn() } },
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
          leaderboard_visible: false,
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
    if (table === 'paris' || table === 'bets_auto') {
      return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
    }
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  });
  supabase.rpc.mockResolvedValue({ data: [], error: null }); // is_admin()/get_my_rank : jamais admin par defaut ici
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

beforeEach(() => {
  jest.clearAllMocks();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

// Ouvre le Profil depuis la ligne d'en-tete du menu (@pseudo) -- seul chemin existant depuis la
// refonte nav (plus d'entree "My Profile" separee, voir src/AppSettingsRouting.test.js).
async function ouvrirProfil() {
  await screen.findByLabelText('Settings');
  fireEvent.click(screen.getByLabelText('Settings'));
  fireEvent.click(screen.getByText('@alex'));
  await screen.findByText('Betrics Rank');
}

test('ouvrir "Betrics Rank" depuis la carte du Profil met l\'URL a jour ("/profil/rank")', async () => {
  mockSupabaseConnecte();
  render(<App />);
  await ouvrirProfil();
  fireEvent.click(screen.getByText('Betrics Rank'));
  await waitFor(() => expect(window.location.pathname).toBe('/profil/rank'));
  await screen.findByText('Join Betrics Rank');
});

test('plus d\'entree "Betrics Rank" dans la sidebar ni la feuille "Plus"', async () => {
  mockSupabaseConnecte();
  render(<App />);
  await screen.findByLabelText('Home');
  expect(screen.queryByLabelText('Rankings')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Betrics Rank')).not.toBeInTheDocument();
});

test('la fleche retour depuis Betrics Rank ramene toujours a /profil (sous-page, jamais l\'accueil)', async () => {
  mockSupabaseConnecte();
  render(<App />);
  await ouvrirProfil();
  fireEvent.click(screen.getByText('Betrics Rank'));
  await waitFor(() => expect(window.location.pathname).toBe('/profil/rank'));

  fireEvent.click(screen.getByText('←'));
  await waitFor(() => expect(window.location.pathname).toBe('/profil'));
  await screen.findByText('Betrics Rank'); // la carte du hub est toujours visible
  expect(screen.queryByText('Join Betrics Rank')).not.toBeInTheDocument();
});

test('quitter Betrics Rank vers Accueil met a jour l\'URL, un rechargement reste sur Accueil', async () => {
  mockSupabaseConnecte();
  const premier = render(<App />);
  await ouvrirProfil();
  fireEvent.click(screen.getByText('Betrics Rank'));
  await waitFor(() => expect(window.location.pathname).toBe('/profil/rank'));

  fireEvent.click(screen.getByLabelText('Home'));
  await waitFor(() => expect(window.location.pathname).toBe('/'));
  await waitFor(() => expect(screen.queryByText('Join Betrics Rank')).not.toBeInTheDocument());

  premier.unmount();
  render(<App />);
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(screen.queryByText('Join Betrics Rank')).not.toBeInTheDocument();
});

test('rechargement direct sur /profil/rank reste sur Betrics Rank', async () => {
  mockSupabaseConnecte();
  window.history.pushState({}, '', '/profil/rank');
  render(<App />);
  await screen.findByText('Join Betrics Rank');
  expect(window.location.pathname).toBe('/profil/rank');
});

test('l\'ancienne adresse /classement redirige vers /profil/rank au chargement', async () => {
  mockSupabaseConnecte();
  window.history.pushState({}, '', '/classement');
  render(<App />);
  await screen.findByText('Join Betrics Rank');
  await waitFor(() => expect(window.location.pathname).toBe('/profil/rank'));
});

test('non connecte : la landing/l\'ecran d\'authentification restent inchanges', async () => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.from.mockImplementation(() => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }));
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });

  render(<App />);
  await waitFor(() => expect(screen.queryByText('Join Betrics Rank')).not.toBeInTheDocument());
  expect(window.location.pathname).toBe('/');
});

// simulateBack conserve pour d'eventuels tests futurs sur l'historique du navigateur -- la fleche
// retour interne (ci-dessus) pousse toujours une NOUVELLE entree /profil plutot que d'utiliser
// history.back(), voir src/App.js:closeProfilRank.
test('bouton retour du navigateur depuis /profil/rank (atteint via la carte du Profil) revient a /profil', async () => {
  mockSupabaseConnecte();
  render(<App />);
  await ouvrirProfil();
  fireEvent.click(screen.getByText('Betrics Rank'));
  await waitFor(() => expect(window.location.pathname).toBe('/profil/rank'));

  simulateBack();
  await waitFor(() => expect(window.location.pathname).toBe('/profil'));
});
