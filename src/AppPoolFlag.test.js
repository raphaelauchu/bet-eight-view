import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// ===================== Pool cache pour la beta/le lancement (14 decembre 2026) =====================
// Meme technique que src/AppAdminRouting.test.js/AppRankRouting.test.js. Le Pool reste du code
// VIVANT (src/Pool.js et les tables/migrations associees, intacts) -- seulement cache derriere
// isFeatureEnabled('pool', { isAdmin }), voir src/featureFlags.js. Un admin le voit toujours,
// avec le badge "Admin preview".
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

// Chainable generique (select/eq/order/...) qui se resout toujours en une liste vide -- Pool.js
// (rendu en entier pour un admin, voir plus bas) enchaine des methodes variees
// (ex. .select().eq().order()) sur des tables sans rapport avec ce test (pools, pool_members...).
function mockQueryVide() {
  const q = {
    select: () => q, eq: () => q, order: () => q, neq: () => q, in: () => q, gt: () => q, gte: () => q, is: () => q, limit: () => q,
    single: () => Promise.resolve({ data: null, error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then: (resolve, reject) => Promise.resolve({ data: [], error: null }).then(resolve, reject),
  };
  return q;
}

function mockSupabaseConnecte({ isAdmin = false } = {}) {
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: UTILISATEUR } } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: UTILISATEUR } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.auth.signOut.mockResolvedValue({ error: null });
  supabase.from.mockImplementation((table) => {
    if (table === 'profiles') {
      const resultat = { data: {
        avatar_url: null, username: 'alex', first_name: 'Alex', last_name: 'T',
        onboarding_completed: true, profile_completed_at: '2026-01-01T00:00:00.000Z',
      } };
      return {
        select: () => ({ eq: () => ({ single: () => Promise.resolve(resultat), maybeSingle: () => Promise.resolve(resultat) }) }),
        upsert: () => Promise.resolve({ error: null }),
      };
    }
    if (table === 'saved_picks') {
      return { select: () => ({ eq: () => ({ eq: () => Promise.resolve({ count: 0 }) }) }) };
    }
    return mockQueryVide();
  });
  supabase.rpc.mockImplementation((fn) => (fn === 'is_admin' ? Promise.resolve({ data: isAdmin, error: null }) : Promise.resolve({ data: [], error: null })));
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

function mockSupabaseDeconnecte() {
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.from.mockImplementation(() => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }));
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

beforeEach(() => {
  jest.clearAllMocks();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

test('utilisateur normal : un acces direct a /pool redirige vers l\'accueil sans aucun message d\'erreur', async () => {
  mockSupabaseConnecte({ isAdmin: false });
  window.history.pushState({}, '', '/pool');
  render(<App />);

  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(window.location.pathname).toBe('/');
  expect(screen.queryByText(/error|erreur/i)).not.toBeInTheDocument();
});

test('utilisateur normal, connecte : un lien d\'invitation existant (/pool/join/:code) n\'a plus d\'effet special, atterrit sur l\'accueil sans erreur', async () => {
  mockSupabaseConnecte({ isAdmin: false });
  window.history.pushState({}, '', '/pool/join/ABC123');
  render(<App />);

  // Le drapeau `pool` etant desactive, poolJoinCode (src/App.js) n'est plus detecte du tout --
  // cette adresse inconnue retombe sur l'accueil comme n'importe quel chemin non reconnu (meme
  // comportement existant que pour toute URL invalide une fois connecte, voir pageFromPathname),
  // jamais force vers l'ecran de connexion ni vers Pool, jamais d'erreur.
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(screen.queryByText(/error|erreur/i)).not.toBeInTheDocument();
});

test('visiteur NON connecte : un lien d\'invitation existant (/pool/join/:code) n\'a plus d\'effet special, atterrit sur la landing normale', async () => {
  mockSupabaseDeconnecte();
  window.history.pushState({}, '', '/pool/join/ABC123');
  render(<App />);

  // Pas force vers l'ecran de connexion : la landing publique normale s'affiche (hero V2,
  // puce de ligue unique sur la page).
  await waitFor(() => expect(screen.getByText('Live · NHL')).toBeInTheDocument());
  expect(screen.queryByText(/error|erreur/i)).not.toBeInTheDocument();
});

test('ADMIN : /pool affiche PoolHub avec le badge "Admin preview", jamais de redirection', async () => {
  mockSupabaseConnecte({ isAdmin: true });
  window.history.pushState({}, '', '/pool');
  render(<App />);

  await waitFor(() => expect(screen.getByText('Admin preview')).toBeInTheDocument());
  expect(window.location.pathname).toBe('/pool');
});

test('ADMIN : l\'onglet Pool de la sidebar mene a /pool (historique du navigateur)', async () => {
  mockSupabaseConnecte({ isAdmin: true });
  render(<App />);
  await waitFor(() => expect(screen.getByLabelText('Pool')).toBeInTheDocument());

  fireEvent.click(screen.getByLabelText('Pool'));
  await waitFor(() => expect(window.location.pathname).toBe('/pool'));
});
