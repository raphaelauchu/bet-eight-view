import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// ===================== Routage /classement : navigation, retour, rechargement (2 decembre 2026)
// =====================
// Meme technique que src/AppSettingsRouting.test.js. "Classement" vit dans tabsSecondaires (sidebar
// desktop + feuille "Plus" mobile), route via irVersOnglet (src/App.js) comme Paris/Bankroll.
jest.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn(), getUser: jest.fn(), onAuthStateChange: jest.fn(), signOut: jest.fn() },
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
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  });
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

beforeEach(() => {
  jest.clearAllMocks();
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

test('ouvrir "Rankings" depuis la sidebar met l\'URL a jour ("/classement")', async () => {
  mockSupabaseConnecte();
  render(<App />);
  fireEvent.click(await screen.findByLabelText('Rankings'));
  await waitFor(() => expect(window.location.pathname).toBe('/classement'));
  await screen.findByText('Join the ranking');
});

test('quitter Classement vers Accueil met a jour l\'URL, un rechargement reste sur Accueil', async () => {
  mockSupabaseConnecte();
  const premier = render(<App />);
  fireEvent.click(await screen.findByLabelText('Rankings'));
  await waitFor(() => expect(window.location.pathname).toBe('/classement'));

  fireEvent.click(screen.getByLabelText('Home'));
  await waitFor(() => expect(window.location.pathname).toBe('/'));
  await waitFor(() => expect(screen.queryByText('Join the ranking')).not.toBeInTheDocument());

  premier.unmount();
  render(<App />);
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(screen.queryByText('Join the ranking')).not.toBeInTheDocument();
});

test('rechargement direct sur /classement reste sur Classement', async () => {
  mockSupabaseConnecte();
  window.history.pushState({}, '', '/classement');
  render(<App />);
  await screen.findByText('Join the ranking');
  expect(window.location.pathname).toBe('/classement');
});

test('bouton retour depuis Classement ramene a l\'onglet precedent (Paris)', async () => {
  mockSupabaseConnecte();
  render(<App />);
  fireEvent.click(await screen.findByLabelText('Bets'));
  await waitFor(() => expect(window.location.pathname).toBe('/paris'));

  fireEvent.click(screen.getByLabelText('Rankings'));
  await waitFor(() => expect(window.location.pathname).toBe('/classement'));

  simulateBack();
  await waitFor(() => expect(window.location.pathname).toBe('/paris'));
  await waitFor(() => expect(screen.queryByText('Join the ranking')).not.toBeInTheDocument());
});

test('non connecte : la landing/l\'ecran d\'authentification restent inchanges', async () => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.from.mockImplementation(() => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }));
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });

  render(<App />);
  await waitFor(() => expect(screen.queryByText('Join the ranking')).not.toBeInTheDocument());
  expect(window.location.pathname).toBe('/');
});
