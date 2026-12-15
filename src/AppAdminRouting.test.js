import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// ===================== Routage /admin (refonte securisee cote base, 14 decembre 2026) ============
// Meme technique que src/AppRankRouting.test.js/AppSettingsRouting.test.js. isAdmin vient
// desormais UNIQUEMENT du RPC is_admin() (voir src/App.js:useIsAdmin et
// supabase/migrations/20261214_admin.sql) -- jamais d'un champ `profiles.is_admin` lu par le
// client.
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

const UTILISATEUR = { id: 'u1', email: 'alex@example.com', created_at: '2026-01-01T00:00:00.000Z', app_metadata: { provider: 'email' } };

const OVERVIEW = {
  total_users: 42, signups_7d: 3, signups_30d: 11, total_bets: 980, bets_7d: 54, total_pools: 6, rank_opted_in_users: 9,
};

function mockSupabaseConnecte({ isAdmin = false, overviewResult = { data: OVERVIEW, error: null } } = {}) {
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: UTILISATEUR } } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: UTILISATEUR } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.auth.signOut.mockResolvedValue({ error: null });
  supabase.from.mockImplementation((table) => {
    if (table === 'profiles') {
      return {
        select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: {
          avatar_url: null, username: 'alex', first_name: 'Alex', last_name: 'T',
          onboarding_completed: true, profile_completed_at: '2026-01-01T00:00:00.000Z',
        } }) }) }),
        upsert: () => Promise.resolve({ error: null }),
      };
    }
    if (table === 'saved_picks') {
      return { select: () => ({ eq: () => ({ eq: () => Promise.resolve({ count: 0 }) }) }) };
    }
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  });
  supabase.rpc.mockImplementation((fn) => {
    if (fn === 'is_admin') return Promise.resolve({ data: isAdmin, error: null });
    if (fn === 'admin_overview') return Promise.resolve(overviewResult);
    return Promise.resolve({ data: [], error: null });
  });
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

beforeEach(() => {
  jest.clearAllMocks();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

async function ouvrirMenuProfil() {
  await screen.findByLabelText('Settings');
  fireEvent.click(screen.getByLabelText('Settings'));
}

test('non-admin : "Admin" absent du menu, et un acces direct a /admin redirige vers l\'accueil sans message', async () => {
  mockSupabaseConnecte({ isAdmin: false });
  window.history.pushState({}, '', '/admin');
  render(<App />);

  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(window.location.pathname).toBe('/');

  await ouvrirMenuProfil();
  expect(screen.queryByText('Admin')).not.toBeInTheDocument();
});

test('admin : "Admin" apparait dans le menu (apres une courte attente du RPC is_admin), y mene et pousse /admin', async () => {
  mockSupabaseConnecte({ isAdmin: true });
  render(<App />);
  await ouvrirMenuProfil();

  await screen.findByText('Admin');
  fireEvent.click(screen.getByText('Admin'));

  await waitFor(() => expect(window.location.pathname).toBe('/admin'));
  await screen.findByText('Admin', { selector: 'h2' });
});

test('page /admin : etat de chargement puis cartes de chiffres alimentees par admin_overview()', async () => {
  let resoudre;
  mockSupabaseConnecte({ isAdmin: true });
  supabase.rpc.mockImplementation((fn) => {
    if (fn === 'is_admin') return Promise.resolve({ data: true, error: null });
    if (fn === 'admin_overview') return new Promise((r) => { resoudre = r; });
    return Promise.resolve({ data: [], error: null });
  });

  window.history.pushState({}, '', '/admin');
  render(<App />);

  await screen.findByText('Loading...');
  resoudre({ data: OVERVIEW, error: null });

  await waitFor(() => expect(screen.getByText('42')).toBeInTheDocument());
  expect(screen.getByText('980')).toBeInTheDocument();
  expect(screen.getByText('6')).toBeInTheDocument();
  expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  // Page sans aucun bouton d'ecriture -- seule la fleche retour est un bouton sur cette section.
  expect(screen.queryByRole('button', { name: /save|enregistrer|delete|supprimer/i })).not.toBeInTheDocument();
});

test('page /admin : etat d\'erreur si admin_overview() echoue (ex. forbidden), jamais de crash', async () => {
  mockSupabaseConnecte({ isAdmin: true, overviewResult: { data: null, error: { message: 'forbidden' } } });
  window.history.pushState({}, '', '/admin');
  render(<App />);

  await screen.findByText('Could not load data.');
});

test('rechargement direct sur /admin reste sur Admin pour un admin', async () => {
  mockSupabaseConnecte({ isAdmin: true });
  window.history.pushState({}, '', '/admin');
  render(<App />);
  await screen.findByText('42');
  expect(window.location.pathname).toBe('/admin');
});

test('la fleche retour depuis /admin ramene a l\'accueil', async () => {
  mockSupabaseConnecte({ isAdmin: true });
  window.history.pushState({}, '', '/admin');
  render(<App />);
  await screen.findByText('42');

  fireEvent.click(screen.getByText('←'));
  await waitFor(() => expect(window.location.pathname).toBe('/'));
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
});
