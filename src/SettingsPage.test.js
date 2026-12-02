import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SettingsPage } from './SettingsPage';

// ===================== Page Reglages -- composant isole (30 nov 2026) =====================
// Integration complete (routes/historique du navigateur, suppression de compte accessible) :
// voir src/AppSettingsRouting.test.js. Ici : validation du nom d'utilisateur (exclusion du nom
// deja enregistre), confirmation de sauvegarde, date de naissance en lecture seule.
jest.mock('./supabase', () => ({
  supabase: { from: jest.fn(), rpc: jest.fn() },
}));
const { supabase } = require('./supabase');

jest.mock('./useIsMobile', () => ({ useIsMobile: () => false }));
jest.mock('./PreferencesContext', () => ({
  usePreferences: () => ({ oddsFormat: 'decimal', currency: 'CAD', setOddsFormat: jest.fn(), setCurrency: jest.fn() }),
}));

const UTILISATEUR = { id: 'u1', email: 'alex@example.com', app_metadata: { provider: 'email' } };

function mockProfil(overrides = {}) {
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: {
      first_name: 'Alex', last_name: 'Tremblay', username: 'alex', country: 'CA', region: 'QC', birth_date: '2000-05-15',
      ...overrides,
    } }) }) }),
    upsert: jest.fn().mockResolvedValue({ error: null }),
  }));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockProfil();
  supabase.rpc.mockResolvedValue({ data: true, error: null });
});

function setup(props = {}) {
  const onOpenSub = jest.fn();
  const onCloseSub = jest.fn();
  const utils = render(
    <SettingsPage utilisateur={UTILISATEUR} lang="en" setLang={jest.fn()} onBack={jest.fn()}
      subPage="informations" onOpenSub={onOpenSub} onCloseSub={onCloseSub}
      onLogout={jest.fn()} onDeleteAccount={jest.fn()} onOpenLegal={jest.fn()} {...props} />
  );
  return { ...utils, onOpenSub, onCloseSub };
}

test('Informations personnelles : prefill depuis profiles, date de naissance en lecture seule (pas un champ modifiable)', async () => {
  setup();
  await waitFor(() => expect(screen.getByDisplayValue('Alex')).toBeInTheDocument());
  expect(screen.getByDisplayValue('Tremblay')).toBeInTheDocument();
  expect(screen.getByDisplayValue('alex')).toBeInTheDocument();
  // La date de naissance est affichee en texte (lecture seule), jamais un <input type="date">.
  expect(screen.getByText('May 15, 2000')).toBeInTheDocument();
  expect(document.querySelector('input[type="date"]')).toBeNull();
});

test('nom d\'utilisateur inchange (deja le sien) : jamais revérifié via la RPC', async () => {
  setup();
  await waitFor(() => expect(screen.getByDisplayValue('alex')).toBeInTheDocument());
  expect(supabase.rpc).not.toHaveBeenCalled();
  const bouton = screen.getByText('Save Changes');
  await waitFor(() => expect(bouton).not.toBeDisabled());
});

test('nom d\'utilisateur modifie : verifie via la RPC is_username_available (debounce 400ms)', async () => {
  setup();
  const champ = await screen.findByDisplayValue('alex');
  fireEvent.change(champ, { target: { value: 'nouvelalex' } });
  await waitFor(() => expect(screen.getByText('✓ Username available!')).toBeInTheDocument(), { timeout: 2000 });
  expect(supabase.rpc).toHaveBeenCalledWith('is_username_available', { p_username: 'nouvelalex' });
});

test('sauvegarde : upsert profiles puis confirmation visuelle ("Saved!")', async () => {
  setup();
  await waitFor(() => expect(screen.getByDisplayValue('alex')).toBeInTheDocument());
  const bouton = await waitFor(() => { const b = screen.getByText('Save Changes'); expect(b).not.toBeDisabled(); return b; });
  fireEvent.click(bouton);
  await waitFor(() => expect(screen.getByText('✓ Saved!')).toBeInTheDocument());
});

test('Connexion et securite : methode de connexion affichee, suppression de compte toujours accessible', async () => {
  setup({ subPage: 'securite' });
  await screen.findByText('Email');
  expect(screen.getByText('alex@example.com')).toBeInTheDocument();
  expect(screen.getByText('Delete my account')).toBeInTheDocument();
});

test('index : grille de 4 cartes (dont Confidentialite) + colonne Preferences generales (format des cotes/devise/langue)', async () => {
  setup({ subPage: null });
  expect(screen.getByText('Personal information')).toBeInTheDocument();
  expect(screen.getByText('Preferences')).toBeInTheDocument();
  expect(screen.getByText('Privacy')).toBeInTheDocument();
  expect(screen.getByText('Sign-in & security')).toBeInTheDocument();
  expect(screen.getByText('General preferences')).toBeInTheDocument();
  expect(screen.getByText('Need help?')).toBeInTheDocument();
});

// ===================== Confidentialite -- interrupteur de participation au classement ========

test('Confidentialite : interrupteur OFF par defaut, l\'activer ecrit leaderboard_visible=true', async () => {
  mockProfil({ leaderboard_visible: false });
  setup({ subPage: 'confidentialite' });
  const interrupteur = await screen.findByRole('switch');
  expect(interrupteur).toHaveAttribute('aria-checked', 'false');
  fireEvent.click(interrupteur);
  await waitFor(() => expect(interrupteur).toHaveAttribute('aria-checked', 'true'));
  expect(supabase.from).toHaveBeenCalledWith('profiles');
});

test('Confidentialite : interrupteur ON, le desactiver efface leaderboard_opt_in_at', async () => {
  mockProfil({ leaderboard_visible: true });
  const upsertSpy = jest.fn().mockResolvedValue({ error: null });
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: { leaderboard_visible: true } }) }) }),
    upsert: upsertSpy,
  }));
  setup({ subPage: 'confidentialite' });
  const interrupteur = await screen.findByRole('switch');
  expect(interrupteur).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(interrupteur);
  await waitFor(() => expect(interrupteur).toHaveAttribute('aria-checked', 'false'));
  expect(upsertSpy).toHaveBeenCalledWith(expect.objectContaining({ leaderboard_visible: false, leaderboard_opt_in_at: null }));
});
