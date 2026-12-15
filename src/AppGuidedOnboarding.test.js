import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// ===================== Parcours guide (guidedOnboarding) -- integration via App() =====================
// FEATURE_FLAGS.guidedOnboarding est ACTIF par defaut depuis le 16 decembre 2026
// (src/featureFlags.js) : TOUT nouvel utilisateur (admin ou non) voit desormais
// src/GuidedOnboarding.js a la place de ProfileSetup+OnboardingFlow, sans badge "Admin preview"
// (il n'est plus en apercu reserve aux admins). Le drapeau reste coupable instantanement via
// REACT_APP_FEATURE_GUIDED_ONBOARDING=false (voir docs/FEATURE_FLAGS.md) -- dans ce cas, TOUT LE
// MONDE sauf les admins retombe sur l'ancien parcours existant, intact (voir
// src/AppProfileSetup.test.js pour sa couverture complete) ; un admin continue de voir le
// parcours guide meme coupe (apercu admin toujours prioritaire, avec le badge cette fois).
// Un compte DEJA inscrit (profil complet) ne voit JAMAIS ce parcours, quel que soit l'etat du
// drapeau -- seule la creation d'un nouveau profil en depend.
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

const UTILISATEUR = { id: 'u1', email: 'alex@example.com', user_metadata: { given_name: 'Alex', family_name: 'Tremblay' } };

function mockSupabase({ isAdmin, profilesRow = null }) {
  let row = profilesRow;
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: UTILISATEUR } } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: UTILISATEUR } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.auth.signOut.mockResolvedValue({ error: null });
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
  // `row` (comme src/AppProfileSetup.test.js:mockSupabase) reflete l'upsert de
  // GuidedOnboarding.soumettre() -- sans ca, le SELECT declenche par onComplete()
  // (chargerProfil(), voir src/App.js) reverrait toujours "incomplet" et resterait bloque.
  supabase.rpc.mockImplementation((nom) => Promise.resolve({ data: nom === 'is_admin' ? isAdmin : true, error: null }));
  supabase.from.mockImplementation((table) => {
    if (table === 'profiles') {
      return {
        select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: row, error: null }) }) }),
        upsert: (payload) => { row = { ...(row || {}), ...payload }; return Promise.resolve({ error: null }); },
      };
    }
    if (table === 'saved_picks') {
      return { select: () => ({ eq: () => ({ eq: () => Promise.resolve({ count: 0 }) }) }) };
    }
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  });
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

const ORIGINAL_ENV = process.env;

beforeEach(() => {
  jest.clearAllMocks();
  process.env = { ...ORIGINAL_ENV };
  delete window.Audio;
  delete window.speechSynthesis;
  delete window.SpeechSynthesisUtterance;
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

afterAll(() => { process.env = ORIGINAL_ENV; });

test('drapeau actif par defaut, non-admin : voit le parcours guide (nouveau comportement, 16 decembre 2026), sans badge "Admin preview"', async () => {
  mockSupabase({ isAdmin: false });
  render(<App />);
  await screen.findByText("Let's build your Betrics");
  expect(screen.queryByText('Admin preview')).not.toBeInTheDocument();
  expect(screen.queryByText('Complete your profile')).not.toBeInTheDocument();
});

test('drapeau actif par defaut, admin : voit aussi le parcours guide, sans badge non plus (actif pour tout le monde, plus un apercu admin)', async () => {
  mockSupabase({ isAdmin: true });
  render(<App />);
  await screen.findByText("Let's build your Betrics");
  expect(screen.queryByText('Admin preview')).not.toBeInTheDocument();
});

test('drapeau coupe (REACT_APP_FEATURE_GUIDED_ONBOARDING=false), non-admin : retombe sur le parcours existant (ProfileSetup)', async () => {
  process.env.REACT_APP_FEATURE_GUIDED_ONBOARDING = 'false';
  mockSupabase({ isAdmin: false });
  render(<App />);
  await screen.findByText('Complete your profile');
  expect(screen.queryByText("Let's build your Betrics")).not.toBeInTheDocument();
});

test('drapeau coupe, admin : voit quand meme le parcours guide, CETTE FOIS avec le badge "Admin preview" (apercu admin toujours prioritaire)', async () => {
  process.env.REACT_APP_FEATURE_GUIDED_ONBOARDING = 'false';
  mockSupabase({ isAdmin: true });
  render(<App />);
  await screen.findByText("Let's build your Betrics");
  expect(screen.getByText('Admin preview')).toBeInTheDocument();
});

test('compte DEJA inscrit (profil et onboarding complets) : va directement a l\'app, jamais le parcours guide, meme drapeau actif', async () => {
  mockSupabase({
    isAdmin: false,
    profilesRow: { profile_completed_at: '2026-01-01T00:00:00.000Z', onboarding_completed: true, username: 'alex' },
  });
  render(<App />);
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(screen.queryByText("Let's build your Betrics")).not.toBeInTheDocument();
  expect(screen.queryByText('Complete your profile')).not.toBeInTheDocument();
});

test('parcours guide complet (nouvel utilisateur normal, pas admin) : ecrit sur profiles, marque onboarding_completed, puis atterrit sur l\'app', async () => {
  mockSupabase({ isAdmin: false });
  render(<App />);
  await screen.findByText("Let's build your Betrics");

  fireEvent.click(screen.getByText('Get started'));
  await screen.findByText('What should we call you?');
  const champs = screen.getAllByRole('textbox');
  fireEvent.change(champs[0], { target: { value: 'Alex' } });
  fireEvent.change(champs[1], { target: { value: 'Tremblay' } });
  fireEvent.change(champs[2], { target: { value: 'alextremblay' } });
  await waitFor(() => expect(screen.getByText('Available')).toBeInTheDocument(), { timeout: 2000 });
  fireEvent.click(screen.getByText('Continue'));

  await screen.findByText('Date of birth and location');
  const selects = document.querySelectorAll('select');
  fireEvent.change(selects[1], { target: { value: 'ON' } });
  const anneeAdulte = new Date().getFullYear() - 30;
  fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: `${anneeAdulte}-06-15` } });
  fireEvent.click(screen.getByText('Continue'));

  await screen.findByText('How do you manage your bankroll today?');
  fireEvent.click(screen.getByText('I bet occasionally'));
  fireEvent.click(screen.getByText('Continue'));

  await screen.findByText('Odds and leagues');
  fireEvent.click(screen.getByText('Continue'));

  await screen.findByText('Last step');
  fireEvent.click(screen.getByText('Enter Betrics'));

  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
});
