import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// ===================== Parcours guide -- integration via App() (refonte premium, 16 decembre
// 2026) =====================
// FEATURE_FLAGS.guidedOnboarding est ACTIF par defaut (src/featureFlags.js) : "Get early access" sur
// l'accueil public ouvre desormais /commencer (src/GuidedOnboarding.js) SANS creer de compte au
// prealable, plutot que l'ancien onboarding pre-inscription. Coupable instantanement via
// REACT_APP_FEATURE_GUIDED_ONBOARDING=false (voir docs/FEATURE_FLAGS.md) -- dans ce cas, TOUT LE
// MONDE sauf les admins retombe sur l'ancien parcours existant, intact.
jest.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn(), getUser: jest.fn(), onAuthStateChange: jest.fn(), signOut: jest.fn(), signUp: jest.fn(), signInWithOAuth: jest.fn(), verifyOtp: jest.fn(), resend: jest.fn(), mfa: { getAuthenticatorAssuranceLevel: jest.fn() } },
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

function mockSupabaseNonConnecte() {
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.rpc.mockResolvedValue({ data: [], error: null });
  supabase.from.mockImplementation(() => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }));
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

function mockSupabaseConnecte({ isAdmin, profilesRow = null }) {
  let row = profilesRow;
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: UTILISATEUR } } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: UTILISATEUR } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.auth.signOut.mockResolvedValue({ error: null });
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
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
    if (table === 'user_bookmakers' || table === 'bankroll_accounts') {
      return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }), insert: () => Promise.resolve({ error: null }) };
    }
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  });
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
  return { getRow: () => row };
}

const ORIGINAL_ENV = process.env;

beforeEach(() => {
  jest.clearAllMocks();
  process.env = { ...ORIGINAL_ENV };
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

afterAll(() => { process.env = ORIGINAL_ENV; });

// "Get early access" existe aussi sur la landing publique elle-meme (en-tete ET hero, voir
// src/AppOnboarding.test.js pour le meme constat) -- toujours ambigu pour une requete simple,
// prendre le premier. Renomme depuis "Get started" le 19 decembre 2026 (mode liste d'attente,
// voir src/securityConfig.js:WAITLIST_MODE) -- ne pas confondre avec le bouton "Get started" DE
// L'ECRAN D'ACCUEIL DU PARCOURS LUI-MEME (go_start_btn, inchange, voir plus bas dans ce fichier).
async function cliquerGetStarted() {
  const boutons = await screen.findAllByText('Get early access');
  fireEvent.click(boutons[0]);
}

// ===================== Accueil public toujours visible hors connexion =====================

test('visiteur non connecte : voit l\'accueil public normal ("Sign in"/"Get early access"), jamais le parcours guide d\'emblee', async () => {
  mockSupabaseNonConnecte();
  render(<App />);
  await screen.findAllByText('Get early access');
  expect(screen.getAllByText('Sign in').length).toBeGreaterThan(0);
  expect(screen.queryByText("Let's build your Betrics")).not.toBeInTheDocument();
  expect(window.location.pathname).toBe('/');
});

test('"Get early access" ouvre /commencer (parcours guide) SANS creer de compte', async () => {
  mockSupabaseNonConnecte();
  render(<App />);
  await cliquerGetStarted();
  await screen.findByText("Let's build your Betrics");
  expect(window.location.pathname).toBe('/commencer');
  expect(supabase.auth.signUp).not.toHaveBeenCalled();
  expect(supabase.auth.signInWithOAuth).not.toHaveBeenCalled();
});

test('"Connexion" ouvre toujours l\'ecran de connexion existant, inchange (pas le parcours guide)', async () => {
  mockSupabaseNonConnecte();
  render(<App />);
  await screen.findAllByText('Get early access');
  fireEvent.click(screen.getAllByText('Sign in')[0]);
  await screen.findByText('Welcome');
  expect(screen.getByText('Continue with Google')).toBeInTheDocument();
  expect(screen.getByText('Continue with email')).toBeInTheDocument();
});

test('parcours sans compte complet : ecrit sur Supabase SEULEMENT a la creation du compte (signUp), ecran "Entre le code"', async () => {
  mockSupabaseNonConnecte();
  supabase.auth.signUp.mockResolvedValue({ data: { session: null, user: { id: 'u9' } }, error: null });
  render(<App />);
  await cliquerGetStarted();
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

  await screen.findByText('Where do you bet?');
  fireEvent.click(screen.getByText('Continue')); // etape passable, rien coche

  await screen.findByText('Odds and leagues');
  fireEvent.click(screen.getByText('Continue'));

  await screen.findByText('Create your account');
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'tigre9chat' } });
  fireEvent.click(screen.getByText('Create my account'));

  await screen.findByText('Enter the code');
  expect(supabase.auth.signUp).toHaveBeenCalledWith({ email: 'alex@example.com', password: 'tigre9chat' });
});

// ===================== Application des reponses locales a la premiere connexion (confirmation
// de courriel) =====================

test('reponses locales du parcours guide : appliquees a la premiere connexion (apres confirmation de courriel), jamais re-affiche le parcours', async () => {
  window.localStorage.setItem('betrics_guided_onboarding_pending_v1', JSON.stringify({
    firstName: 'Alex', lastName: 'Tremblay', username: 'alextremblay', country: 'CA', region: 'ON',
    birthDate: '1995-06-15', bookmakers: [{ name: 'Bet99', slug: 'bet99', kind: 'bet99', isCustom: false }],
    oddsFormat: 'decimal', phone: '', marketingConsent: true,
  }));
  const mocks = mockSupabaseConnecte({ isAdmin: false, profilesRow: null });
  render(<App />);
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(screen.queryByText("Let's build your Betrics")).not.toBeInTheDocument();
  expect(mocks.getRow().onboarding_completed).toBe(true);
  expect(window.localStorage.getItem('betrics_guided_onboarding_pending_v1')).toBeNull();
});

test('reponses locales perimees (compte deja configure) : jamais reappliquees, effacees silencieusement', async () => {
  window.localStorage.setItem('betrics_guided_onboarding_pending_v1', JSON.stringify({ firstName: 'Quelquun', lastName: 'Dautre', username: 'intrus' }));
  mockSupabaseConnecte({
    isAdmin: false,
    profilesRow: { profile_completed_at: '2026-01-01T00:00:00.000Z', onboarding_completed: true, username: 'alex', first_name: 'Alex', last_name: 'Tremblay' },
  });
  render(<App />);
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(window.localStorage.getItem('betrics_guided_onboarding_pending_v1')).toBeNull();
});

// ===================== Drapeau coupe : repli sur l'ancien parcours =====================

test('drapeau coupe (REACT_APP_FEATURE_GUIDED_ONBOARDING=false) : "Get early access" retombe sur l\'ancien parcours existant', async () => {
  process.env.REACT_APP_FEATURE_GUIDED_ONBOARDING = 'false';
  mockSupabaseNonConnecte();
  render(<App />);
  await cliquerGetStarted();
  await screen.findByText('1 OF 5');
  expect(screen.queryByText("Let's build your Betrics")).not.toBeInTheDocument();
});

test('drapeau coupe, admin deja connecte avec profil incomplet : voit quand meme le parcours guide (apercu admin), des la premiere etape manquante', async () => {
  process.env.REACT_APP_FEATURE_GUIDED_ONBOARDING = 'false';
  mockSupabaseConnecte({ isAdmin: true, profilesRow: null });
  render(<App />);
  // Deja authentifie -- jamais l'ecran d'accueil du parcours (reserve au pre-compte), reprend
  // directement a la premiere etape manquante (ici l'etape 1, profil totalement vide).
  await screen.findByText('What should we call you?');
  expect(screen.getByText('Admin preview')).toBeInTheDocument();
  expect(screen.queryByText("Let's build your Betrics")).not.toBeInTheDocument();
});

// ===================== Compte deja inscrit : jamais touche =====================

test('compte DEJA inscrit (profil et onboarding complets) : va directement a l\'app, jamais le parcours guide', async () => {
  mockSupabaseConnecte({
    isAdmin: false,
    profilesRow: { profile_completed_at: '2026-01-01T00:00:00.000Z', onboarding_completed: true, username: 'alex' },
  });
  render(<App />);
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(screen.queryByText("Let's build your Betrics")).not.toBeInTheDocument();
});
