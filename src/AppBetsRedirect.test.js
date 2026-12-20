import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// ===================== Fusion "Bets" -> Bankroll (20 decembre 2026) =====================
// L'onglet de navigation "Bets" n'existe plus (voir src/App.js) -- toute ancienne reference
// (adresse /paris, ancien alias ?page=bets, callback onGoToBets depuis Home) doit retomber sur
// Bankroll et defiler jusqu'a la section "My Bets" (id="mybets-section", voir
// src/Bets.js:MyBetsSection), jamais une page vide ni une erreur.
jest.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn(), getUser: jest.fn(), onAuthStateChange: jest.fn(), signOut: jest.fn(), mfa: { getAuthenticatorAssuranceLevel: jest.fn() }, passkey: { list: jest.fn(), update: jest.fn(), delete: jest.fn() }, registerPasskey: jest.fn() },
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
  getDateStr: (d) => d.toISOString().slice(0, 10),
}));
jest.mock('./Modeles', () => () => <div>MODELES_STUB</div>);
// Home.js reste reel pour tester le vrai cablage de onGoToBets (voir src/App.js) depuis le
// bouton "Voir tout" de Recent Bets -- seule sa carte Recent Bets nous interesse ici, le reste
// (calendrier, matchs du soir, idees) peut rester reel aussi, les reseaux necessaires sont
// couverts par le mock global de fetch ci-dessous.
global.fetch = jest.fn(() => Promise.resolve({ json: () => Promise.resolve({ gameWeek: [], standings: [] }) }));

// jsdom n'implemente pas scrollIntoView (voir src/Bankroll.js:BankrollOverview, l'effet de
// defilement vers "My Bets").
window.HTMLElement.prototype.scrollIntoView = jest.fn();

const UTILISATEUR = { id: 'u1', email: 'alex@example.com' };

const ACCOUNTS = [
  { id: 'acc1', user_id: 'u1', name: 'Betway', kind: 'betway', created_at: '2026-01-01', archived_at: null },
];
const TRANSACTIONS = [
  { id: 'tx1', account_id: 'acc1', type: 'deposit', amount: 500, occurred_on: '2026-01-01' },
];
const BETS_AUTO = [
  { id: 'b1', account_id: 'acc1', bookmaker: 'Betway', mise: 50, cote: 2, statut: 'gagne', resultat: 50, verified_at: '2026-02-01', created_at: '2026-01-15', equipe: 'MTL', adversaire: 'TOR' },
];

function mockQuery(result) {
  const q = {
    select: () => q, eq: () => q, order: () => q, neq: () => q, in: () => q, gt: () => q, gte: () => q, is: () => q,
    single: () => Promise.resolve(result),
    maybeSingle: () => Promise.resolve(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return q;
}

function mockConnecte() {
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: UTILISATEUR } } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: UTILISATEUR } });
  supabase.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
  supabase.from.mockImplementation((table) => {
    if (table === 'profiles') {
      const resultat = { data: { avatar_url: null, username: 'Alex', first_name: null, last_name: null, profile_completed_at: '2026-01-01T00:00:00.000Z' } };
      return { select: () => ({ eq: () => ({ single: () => Promise.resolve(resultat), maybeSingle: () => Promise.resolve(resultat) }) }) };
    }
    if (table === 'bankroll_accounts') return mockQuery({ data: ACCOUNTS, error: null });
    if (table === 'bankroll_transactions') return mockQuery({ data: TRANSACTIONS, error: null });
    if (table === 'paris') return mockQuery({ data: [], error: null });
    if (table === 'bets_auto') return mockQuery({ data: BETS_AUTO, error: null });
    return mockQuery({ data: [], error: null });
  });
  supabase.rpc.mockResolvedValue({ data: false, error: null });
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

beforeEach(() => {
  jest.clearAllMocks();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

test('plus d\'onglet "Bets" dans la navigation (fusionne dans Bankroll)', async () => {
  mockConnecte();
  render(<App />);
  await waitFor(() => expect(screen.getByLabelText('Home')).toBeInTheDocument());
  expect(screen.queryByLabelText('Bets')).not.toBeInTheDocument();
});

test('ancienne adresse /paris redirige vers Bankroll et defile jusqu\'a "My Bets"', async () => {
  mockConnecte();
  window.history.pushState({}, '', '/paris');
  render(<App />);

  await waitFor(() => expect(window.location.pathname).toBe('/bankroll'));
  await waitFor(() => expect(screen.getByText('My Bets')).toBeInTheDocument());
  await waitFor(() => expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalled());
  // L'icone Bankroll reste active (surlignee) sur cette section -- jamais d'onglet "Bets"
  // distinct a activer. Sidebar desktop : pas d'aria-current (reserve a la bottom nav mobile,
  // voir AppNav.js), l'etat actif se lit sur le fond orange translucide du bouton.
  expect(screen.getByLabelText('Bankroll')).toHaveStyle({ backgroundColor: 'rgba(249, 115, 22, 0.12)' });
});

test('ancien alias "?page=bets" redirige aussi vers Bankroll (jamais de page vide ni d\'erreur)', async () => {
  mockConnecte();
  window.history.pushState({}, '', '/?page=bets');
  render(<App />);

  await waitFor(() => expect(window.location.pathname).toBe('/bankroll'));
  await waitFor(() => expect(screen.getByText('My Bets')).toBeInTheDocument());
});

test('"Voir tout" de Recent Bets (accueil) ouvre Bankroll a la section "My Bets"', async () => {
  mockConnecte();
  render(<App />);

  await waitFor(() => expect(screen.getByText('See all →')).toBeInTheDocument());
  fireEvent.click(screen.getByText('See all →'));

  await waitFor(() => expect(window.location.pathname).toBe('/bankroll'));
  await waitFor(() => expect(screen.getByText('My Bets')).toBeInTheDocument());
  await waitFor(() => expect(window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalled());
});
