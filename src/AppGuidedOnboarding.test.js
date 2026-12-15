import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// ===================== Parcours guide (guidedOnboarding) -- integration via App() (16 decembre
// 2026) =====================
// FEATURE_FLAGS.guidedOnboarding est desactive par defaut (src/featureFlags.js) -- un non-admin
// garde EXACTEMENT le parcours existant (ProfileSetup puis OnboardingFlow, voir
// src/AppProfileSetup.test.js pour cette couverture complete). Ici : seulement le branchement
// isFeatureEnabled('guidedOnboarding', { isAdmin }) lui-meme -- un admin voit
// src/GuidedOnboarding.js A LA PLACE des deux etapes existantes, un non-admin ne le voit jamais,
// meme avec un profil incomplet.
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

function mockSupabase({ isAdmin }) {
  let row = null;
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: UTILISATEUR } } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: UTILISATEUR } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.auth.signOut.mockResolvedValue({ error: null });
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
  // Profil INCOMPLET au depart (aucune ligne) -- condition necessaire pour que la porte d'entree
  // (profil ou le nouveau parcours guide) s'affiche du tout, voir src/App.js. `row` (comme
  // src/AppProfileSetup.test.js:mockSupabase) reflete l'upsert de GuidedOnboarding.soumettre() --
  // sans ca, le SELECT declenche par onComplete() (chargerProfil(), voir src/App.js) reverrait
  // toujours "incomplet" et resterait bloque sur le parcours guide indefiniment.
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

test('drapeau desactive, non-admin : garde le parcours existant (ProfileSetup), jamais le parcours guide', async () => {
  mockSupabase({ isAdmin: false });
  render(<App />);
  await screen.findByText('Complete your profile');
  expect(screen.queryByText("Let's build your Betrics")).not.toBeInTheDocument();
});

test('drapeau desactive, admin : voit le parcours guide (apercu admin) a la place de ProfileSetup', async () => {
  mockSupabase({ isAdmin: true });
  render(<App />);
  await screen.findByText("Let's build your Betrics");
  expect(screen.getByText('Admin preview')).toBeInTheDocument();
  expect(screen.queryByText('Complete your profile')).not.toBeInTheDocument();
});

test('variable d\'environnement REACT_APP_FEATURE_GUIDEDONBOARDING=true : active le parcours guide pour un non-admin, SANS le badge "Admin preview"', async () => {
  process.env.REACT_APP_FEATURE_GUIDEDONBOARDING = 'true';
  mockSupabase({ isAdmin: false });
  render(<App />);
  await screen.findByText("Let's build your Betrics");
  expect(screen.queryByText('Admin preview')).not.toBeInTheDocument();
});

test('parcours guide complet (admin) : ecrit sur profiles, marque onboarding_completed, puis atterrit sur l\'app', async () => {
  mockSupabase({ isAdmin: true });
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
