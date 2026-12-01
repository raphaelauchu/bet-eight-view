import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PreferencesProvider, usePreferences } from './PreferencesContext';

// ===================== Contexte global de preferences (format des cotes/devise) =====================
// Le choix vient du profil, est mis en cache dans localStorage (anti-flash) et propage via
// React Context -- un changement doit s'appliquer PARTOUT instantanement, sans rechargement de
// page (voir src/BetRow.js/src/LineShopping.js/src/PerformanceInsights.js, qui lisent tous ce
// meme contexte).
jest.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn(), onAuthStateChange: jest.fn() },
    from: jest.fn(),
  },
}));
const { supabase } = require('./supabase');

const LOCAL_KEY = 'betrics_preferences_v1';

function ConsommateurA() {
  const { oddsFormat, currency, setOddsFormat, setCurrency } = usePreferences();
  return (
    <div>
      <span data-testid="odds-a">{oddsFormat}</span>
      <span data-testid="currency-a">{currency}</span>
      <button onClick={() => setOddsFormat('american')}>passer-americain</button>
      <button onClick={() => setCurrency('USD')}>passer-usd</button>
    </div>
  );
}

// Deuxieme consommateur, ailleurs dans l'arbre -- verifie que la propagation n'est pas limitee
// au composant qui a declenche le changement.
function ConsommateurB() {
  const { oddsFormat, currency } = usePreferences();
  return (
    <div>
      <span data-testid="odds-b">{oddsFormat}</span>
      <span data-testid="currency-b">{currency}</span>
    </div>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  try { window.localStorage.clear(); } catch { /* ignore */ }
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: { odds_format: 'decimal', currency: 'CAD' } }) }) }),
    upsert: jest.fn().mockResolvedValue({ error: null }),
  }));
});

test('valeurs par defaut (decimal/CAD) sans utilisateur connecte', () => {
  render(<PreferencesProvider><ConsommateurA /></PreferencesProvider>);
  expect(screen.getByTestId('odds-a')).toHaveTextContent('decimal');
  expect(screen.getByTestId('currency-a')).toHaveTextContent('CAD');
});

test('un changement de preference s\'applique immediatement, sans rechargement, a TOUS les composants qui lisent le contexte', async () => {
  render(<PreferencesProvider><ConsommateurA /><ConsommateurB /></PreferencesProvider>);
  fireEvent.click(screen.getByText('passer-americain'));

  await waitFor(() => expect(screen.getByTestId('odds-a')).toHaveTextContent('american'));
  // ConsommateurB n'a rien declenche lui-meme -- la propagation vient bien du Context, pas d'un
  // etat local au composant qui a cliqué.
  expect(screen.getByTestId('odds-b')).toHaveTextContent('american');

  fireEvent.click(screen.getByText('passer-usd'));
  await waitFor(() => expect(screen.getByTestId('currency-a')).toHaveTextContent('USD'));
  expect(screen.getByTestId('currency-b')).toHaveTextContent('USD');
});

test('un changement est mis en cache dans localStorage (anti-flash au prochain chargement)', async () => {
  render(<PreferencesProvider><ConsommateurA /></PreferencesProvider>);
  fireEvent.click(screen.getByText('passer-americain'));
  await waitFor(() => {
    const cache = JSON.parse(window.localStorage.getItem(LOCAL_KEY));
    expect(cache.oddsFormat).toBe('american');
  });
});

test('charge la preference deja en cache localStorage au montage (avant meme la reponse Supabase)', () => {
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify({ oddsFormat: 'american', currency: 'USD' }));
  render(<PreferencesProvider><ConsommateurA /></PreferencesProvider>);
  expect(screen.getByTestId('odds-a')).toHaveTextContent('american');
  expect(screen.getByTestId('currency-a')).toHaveTextContent('USD');
});

test('utilisateur connecte : la preference chargee depuis profiles ecrase le cache local perime', async () => {
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify({ oddsFormat: 'american', currency: 'USD' }));
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: { odds_format: 'decimal', currency: 'CAD' } }) }) }),
  }));
  render(<PreferencesProvider><ConsommateurA /></PreferencesProvider>);
  await waitFor(() => expect(screen.getByTestId('odds-a')).toHaveTextContent('decimal'));
  expect(screen.getByTestId('currency-a')).toHaveTextContent('CAD');
});
