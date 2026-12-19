import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import { REFERRAL_LOCAL_KEY } from './referralConfig';

// ===================== Mode liste d'attente (19 decembre 2026) =====================
// src/setupTests.js coupe REACT_APP_WAITLIST_MODE par defaut pour TOUTE la suite (la plupart des
// tests existants simulent un utilisateur deja approuve/avant ce mode) -- ce fichier le reactive
// explicitement dans son propre beforeEach (isWaitlistModeEnabled relit process.env a chaque
// appel, voir src/securityConfig.js, donc sans effet de bord sur les autres fichiers de test).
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

const UTILISATEUR = { id: 'u1', email: 'alex@example.com', created_at: '2020-01-01T00:00:00.000Z', app_metadata: { provider: 'email' } };

const PROFIL_COMPLET = {
  avatar_url: null, username: 'alex', first_name: 'Alex', last_name: 'Tremblay',
  onboarding_completed: true, profile_completed_at: '2020-01-01T00:00:00.000Z', referral_code: 'ABCD1234',
};

function mockSupabaseConnecte({ isAdmin = false, accessStatus = 'waitlist', profilesRow = PROFIL_COMPLET, verifiedCount = 0 } = {}) {
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: UTILISATEUR } } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: UTILISATEUR } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.auth.signOut.mockResolvedValue({ error: null });
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
  supabase.from.mockImplementation((table) => {
    if (table === 'profiles') {
      return {
        select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: profilesRow, error: null }) }) }),
        upsert: () => Promise.resolve({ error: null }),
      };
    }
    if (table === 'saved_picks') {
      return { select: () => ({ eq: () => ({ eq: () => Promise.resolve({ count: 0 }) }) }) };
    }
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  });
  supabase.rpc.mockImplementation((fn, args) => {
    if (fn === 'is_admin') return Promise.resolve({ data: isAdmin, error: null });
    if (fn === 'get_my_access') return Promise.resolve({ data: { access_status: accessStatus, is_admin: isAdmin }, error: null });
    if (fn === 'get_my_referrals') return Promise.resolve({ data: { verified_count: verifiedCount }, error: null });
    if (fn === 'claim_referral') return Promise.resolve({ data: { ok: true }, error: null, args });
    return Promise.resolve({ data: [], error: null });
  });
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

const ORIGINAL_ENV = process.env;

beforeEach(() => {
  jest.clearAllMocks();
  process.env = { ...ORIGINAL_ENV, REACT_APP_WAITLIST_MODE: 'true' };
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

afterAll(() => { process.env = ORIGINAL_ENV; });

// ===================== Portier =====================

test('compte en liste d\'attente (non admin) : voit UNIQUEMENT la page de liste d\'attente, aucune navigation', async () => {
  mockSupabaseConnecte({ isAdmin: false, accessStatus: 'waitlist' });
  render(<App />);
  await screen.findByText("You're on the list.");
  expect(screen.queryByText('HOME_STUB')).not.toBeInTheDocument();
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
});

test('admin : contourne le portier meme avec access_status waitlist', async () => {
  mockSupabaseConnecte({ isAdmin: true, accessStatus: 'waitlist' });
  render(<App />);
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(screen.queryByText("You're on the list.")).not.toBeInTheDocument();
});

test('compte approuve (access_status approved) : acces normal au dashboard', async () => {
  mockSupabaseConnecte({ isAdmin: false, accessStatus: 'approved' });
  render(<App />);
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(screen.queryByText("You're on the list.")).not.toBeInTheDocument();
});

test('drapeau coupe (REACT_APP_WAITLIST_MODE=false) : acces normal meme en liste d\'attente', async () => {
  process.env.REACT_APP_WAITLIST_MODE = 'false';
  mockSupabaseConnecte({ isAdmin: false, accessStatus: 'waitlist' });
  render(<App />);
  await waitFor(() => expect(screen.getByText('HOME_STUB')).toBeInTheDocument());
  expect(screen.queryByText("You're on the list.")).not.toBeInTheDocument();
});

test('utilisateur deja inscrit avant ce mode (profil ancien, onboarding deja complet) : traite comme liste d\'attente, donnees de profil toujours chargees', async () => {
  mockSupabaseConnecte({ isAdmin: false, accessStatus: 'waitlist', profilesRow: PROFIL_COMPLET });
  render(<App />);
  await screen.findByText("You're on the list.");
  // Le profil (code de parrainage, derive du reste de la ligne `profiles`) a bien ete charge
  // malgre le portier -- aucune donnee perdue, juste l'acces au dashboard qui reste bloque.
  expect(screen.getByDisplayValue('betrics.ca/?ref=ABCD1234')).toBeInTheDocument();
});

test('le portier ne bloque jamais l\'ecran de connexion (visiteur non connecte)', async () => {
  supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
  supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }));
  supabase.rpc.mockResolvedValue({ data: [], error: null });
  supabase.from.mockImplementation(() => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }));
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
  render(<App />);
  await screen.findAllByText('Sign in');
  expect(screen.queryByText("You're on the list.")).not.toBeInTheDocument();
  expect(supabase.rpc).not.toHaveBeenCalledWith('get_my_access');
});

// ===================== Page de liste d'attente =====================

test('page de liste d\'attente : lien de parrainage, nombre d\'amis verifies, Se deconnecter', async () => {
  mockSupabaseConnecte({ isAdmin: false, accessStatus: 'waitlist', verifiedCount: 2 });
  render(<App />);
  await screen.findByText("You're on the list.");
  expect(screen.getByDisplayValue('betrics.ca/?ref=ABCD1234')).toBeInTheDocument();
  await screen.findByText('2 verified friends');
  fireEvent.click(screen.getByText('Sign out'));
  await waitFor(() => expect(supabase.auth.signOut).toHaveBeenCalled());
});

test('page de liste d\'attente : lien "Reward terms" ouvre la page de conditions', async () => {
  mockSupabaseConnecte({ isAdmin: false, accessStatus: 'waitlist' });
  render(<App />);
  await screen.findByText("You're on the list.");
  fireEvent.click(screen.getByText('Reward terms'));
  await screen.findByText('[À CONFIRMER]');
});

// ===================== Reclamation du code de parrainage =====================

test('code de parrainage memorise : reclame automatiquement a la premiere connexion, puis efface', async () => {
  window.localStorage.setItem(REFERRAL_LOCAL_KEY, 'FRIEND99');
  mockSupabaseConnecte({ isAdmin: false, accessStatus: 'waitlist' });
  render(<App />);
  await screen.findByText("You're on the list.");
  await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('claim_referral', { p_code: 'FRIEND99' }));
  expect(window.localStorage.getItem(REFERRAL_LOCAL_KEY)).toBeNull();
});

test('aucun code memorise : claim_referral jamais appele', async () => {
  mockSupabaseConnecte({ isAdmin: false, accessStatus: 'waitlist' });
  render(<App />);
  await screen.findByText("You're on the list.");
  expect(supabase.rpc).not.toHaveBeenCalledWith('claim_referral', expect.anything());
});

// ===================== Admin : approuver un courriel / toute la liste =====================

test('/admin : approuver un courriel appelle admin_approve_user puis affiche une confirmation', async () => {
  mockSupabaseConnecte({ isAdmin: true, accessStatus: 'approved' });
  supabase.rpc.mockImplementation((fn, args) => {
    if (fn === 'is_admin') return Promise.resolve({ data: true, error: null });
    if (fn === 'get_my_access') return Promise.resolve({ data: { access_status: 'approved', is_admin: true }, error: null });
    if (fn === 'admin_overview') return Promise.resolve({ data: { waitlist_count: 5, approved_count: 2 }, error: null });
    if (fn === 'admin_approve_user') return Promise.resolve({ data: { ok: true, user_id: 'u2' }, error: null, args });
    return Promise.resolve({ data: [], error: null });
  });
  window.history.pushState({}, '', '/admin');
  render(<App />);
  await screen.findByText('5'); // waitlist_count
  fireEvent.change(screen.getByLabelText('Email to approve'), { target: { value: 'sam@example.com' } });
  fireEvent.click(screen.getByText('Approve'));
  await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('admin_approve_user', { p_email: 'sam@example.com' }));
  await screen.findByText('Account approved.');
});

test('/admin : approbation refusee (not_found) affiche un message d\'erreur clair', async () => {
  mockSupabaseConnecte({ isAdmin: true, accessStatus: 'approved' });
  supabase.rpc.mockImplementation((fn) => {
    if (fn === 'is_admin') return Promise.resolve({ data: true, error: null });
    if (fn === 'get_my_access') return Promise.resolve({ data: { access_status: 'approved', is_admin: true }, error: null });
    if (fn === 'admin_overview') return Promise.resolve({ data: { waitlist_count: 5, approved_count: 2 }, error: null });
    if (fn === 'admin_approve_user') return Promise.resolve({ data: null, error: { message: 'not_found' } });
    return Promise.resolve({ data: [], error: null });
  });
  window.history.pushState({}, '', '/admin');
  render(<App />);
  await screen.findByText('5');
  fireEvent.change(screen.getByLabelText('Email to approve'), { target: { value: 'inconnu@example.com' } });
  fireEvent.click(screen.getByText('Approve'));
  await screen.findByText('No account with that email.');
});

test('/admin : "Ouvrir l\'acces a toute la liste" exige une confirmation explicite avant d\'appeler admin_approve_all_waitlist', async () => {
  mockSupabaseConnecte({ isAdmin: true, accessStatus: 'approved' });
  supabase.rpc.mockImplementation((fn) => {
    if (fn === 'is_admin') return Promise.resolve({ data: true, error: null });
    if (fn === 'get_my_access') return Promise.resolve({ data: { access_status: 'approved', is_admin: true }, error: null });
    if (fn === 'admin_overview') return Promise.resolve({ data: { waitlist_count: 5, approved_count: 2 }, error: null });
    if (fn === 'admin_approve_all_waitlist') return Promise.resolve({ data: { ok: true, approved_count: 5 }, error: null });
    return Promise.resolve({ data: [], error: null });
  });
  window.history.pushState({}, '', '/admin');
  render(<App />);
  await screen.findByText('5');
  fireEvent.click(screen.getByText('Open access to entire waitlist'));
  // Pas encore appele : la confirmation explicite doit d'abord s'afficher.
  expect(supabase.rpc).not.toHaveBeenCalledWith('admin_approve_all_waitlist');
  await screen.findByText(/Confirm: open access to ALL waitlisted accounts/);
  fireEvent.click(screen.getByText('Yes, approve everyone'));
  await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('admin_approve_all_waitlist'));
  await screen.findByText('5 accounts approved.');
});
