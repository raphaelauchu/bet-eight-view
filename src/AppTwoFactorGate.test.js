import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// ===================== Porte MFA a la connexion -- integration via App() (6 decembre 2026) ========
// getAuthenticatorAssuranceLevel() currentLevel==='aal1' && nextLevel==='aal2' -> ecran "Entre ton
// code a 6 chiffres" (src/TwoFactorChallenge.js), AVANT ProfileSetup/l'app -- fonctionne a
// l'identique pour une connexion par courriel OU un retour de Google (meme effet, declenche par
// le meme changement de `utilisateur`, aucune branche speciale). Un compte sans 2FA (aal1/aal1,
// cas par defaut de tous les AUTRES tests App() de ce projet) ne voit jamais cet ecran.
jest.mock('./supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(), getUser: jest.fn(), onAuthStateChange: jest.fn(), signOut: jest.fn(),
      mfa: { getAuthenticatorAssuranceLevel: jest.fn(), listFactors: jest.fn(), challenge: jest.fn(), verify: jest.fn() },
    },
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
        } }) }) }),
        upsert: () => Promise.resolve({ error: null }),
      };
    }
    if (table === 'saved_picks') {
      return { select: () => ({ eq: () => ({ eq: () => Promise.resolve({ count: 0 }) }) }) };
    }
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  });
  supabase.rpc.mockResolvedValue({ data: [], error: null }); // is_admin() (useIsAdmin) : jamais admin par defaut ici
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

beforeEach(() => {
  jest.clearAllMocks();
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

test('aal1 -> aal2 requis : ecran "Entre ton code" s\'affiche AVANT le dashboard, jamais de flash', async () => {
  mockSupabaseConnecte();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'factor1', status: 'verified' }], all: [] }, error: null });
  render(<App />);
  await screen.findByText('Two-step verification');
  // Jamais le tableau de bord pendant que la verification est en attente.
  expect(screen.queryByText('HOME_STUB')).not.toBeInTheDocument();
});

test('code valide : verify reussi -> acces normal a l\'app (plus de nouvelle verification au meme rendu)', async () => {
  mockSupabaseConnecte();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'factor1', status: 'verified' }], all: [] }, error: null });
  supabase.auth.mfa.challenge.mockResolvedValue({ data: { id: 'chal1' }, error: null });
  supabase.auth.mfa.verify.mockResolvedValue({ data: {}, error: null });
  render(<App />);
  const champ = await screen.findByLabelText('6-digit code');
  fireEvent.change(champ, { target: { value: '123456' } });
  fireEvent.click(screen.getByText('Verify'));
  await screen.findByText('HOME_STUB');
  expect(screen.queryByText('Two-step verification')).not.toBeInTheDocument();
});

test('code invalide : reste sur l\'ecran de verification, message clair, app jamais accessible', async () => {
  mockSupabaseConnecte();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'factor1', status: 'verified' }], all: [] }, error: null });
  supabase.auth.mfa.challenge.mockResolvedValue({ data: { id: 'chal1' }, error: null });
  supabase.auth.mfa.verify.mockResolvedValue({ data: null, error: { message: 'invalid' } });
  render(<App />);
  const champ = await screen.findByLabelText('6-digit code');
  fireEvent.change(champ, { target: { value: '000000' } });
  fireEvent.click(screen.getByText('Verify'));
  await screen.findByText('Invalid code. Try again.');
  expect(screen.queryByText('HOME_STUB')).not.toBeInTheDocument();
});

test('lien "Se deconnecter" depuis l\'ecran de verification appelle bien signOut', async () => {
  mockSupabaseConnecte();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'factor1', status: 'verified' }], all: [] }, error: null });
  render(<App />);
  await screen.findByText('Two-step verification');
  fireEvent.click(screen.getByText('Sign out'));
  await waitFor(() => expect(supabase.auth.signOut).toHaveBeenCalled());
});

test('compte sans 2FA (aal1/aal1) : aucun changement, acces direct au tableau de bord', async () => {
  mockSupabaseConnecte();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
  render(<App />);
  await screen.findByText('HOME_STUB');
  expect(screen.queryByText('Two-step verification')).not.toBeInTheDocument();
});
