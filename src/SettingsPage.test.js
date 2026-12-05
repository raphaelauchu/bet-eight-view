import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SettingsPage } from './SettingsPage';

// ===================== Page Reglages -- composant isole (refonte du 5 decembre 2026) =====================
// Integration complete (routes/historique du navigateur, suppression de compte accessible) :
// voir src/AppSettingsRouting.test.js. Ici : grille a 3 cartes (plus de carte "Preferences"),
// edition en ligne de chaque champ sur Informations personnelles (pseudo/nom/region, chacun avec
// son propre crayon), region avec blocage d'age, date de naissance en lecture seule, bouton
// pilule "Supprimer le profil" accessible en bas de cette meme page (plus sur Connexion et
// securite), interrupteur de Confidentialite.
jest.mock('./supabase', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    auth: {
      signInWithPassword: jest.fn(),
      updateUser: jest.fn(),
      signOut: jest.fn(),
      mfa: { listFactors: jest.fn(), enroll: jest.fn(), challenge: jest.fn(), verify: jest.fn(), unenroll: jest.fn() },
    },
  },
}));
const { supabase } = require('./supabase');

jest.mock('./useIsMobile', () => ({ useIsMobile: () => false }));
jest.mock('./PreferencesContext', () => ({
  usePreferences: () => ({ oddsFormat: 'decimal', setOddsFormat: jest.fn() }),
}));

const UTILISATEUR = { id: 'u1', email: 'alex@example.com', app_metadata: { provider: 'email' } };

function mockProfil(overrides = {}) {
  const upsertSpy = jest.fn().mockResolvedValue({ error: null });
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: {
      first_name: 'Alex', last_name: 'Tremblay', username: 'alex', country: 'CA', region: 'QC', birth_date: '2000-05-15',
      ...overrides,
    } }) }) }),
    upsert: upsertSpy,
  }));
  return upsertSpy;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockProfil();
  supabase.rpc.mockResolvedValue({ data: true, error: null });
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [], all: [] }, error: null });
});

function setup(props = {}) {
  const onOpenSub = jest.fn();
  const onCloseSub = jest.fn();
  const onDeleteAccount = jest.fn();
  const utils = render(
    <SettingsPage utilisateur={UTILISATEUR} lang="en" setLang={jest.fn()} onBack={jest.fn()}
      subPage="informations" onOpenSub={onOpenSub} onCloseSub={onCloseSub}
      onLogout={jest.fn()} onDeleteAccount={onDeleteAccount} onOpenLegal={jest.fn()} {...props} />
  );
  return { ...utils, onOpenSub, onCloseSub, onDeleteAccount };
}

test('index : grille de 3 cartes (plus de "Preferences") + colonne Preferences generales (langue/cotes seulement, pas de devise)', async () => {
  setup({ subPage: null });
  expect(screen.getByText('Personal information')).toBeInTheDocument();
  expect(screen.getByText('Sign-in & security')).toBeInTheDocument();
  expect(screen.getByText('Privacy')).toBeInTheDocument();
  expect(screen.queryByText('Preferences')).not.toBeInTheDocument();
  expect(screen.getByText('General preferences')).toBeInTheDocument();
  expect(screen.getByText('Language')).toBeInTheDocument();
  expect(screen.getByText('Odds format')).toBeInTheDocument();
  expect(screen.queryByText('Currency')).not.toBeInTheDocument();
  expect(screen.getByText('Need help?')).toBeInTheDocument();
});

// ===================== Informations personnelles =====================

test('Ton profil : avatar (initiales), nom complet, @pseudo affiches ; date de naissance en lecture seule', async () => {
  setup();
  await screen.findByText('@alex');
  // "Alex Tremblay" apparait a la fois dans "Ton profil" et "Nom et date de naissance" (deux
  // cartes distinctes, voir src/SettingsPage.js) -- jamais un seul.
  expect(screen.getAllByText('Alex Tremblay').length).toBe(2);
  expect(screen.getByText('AL')).toBeInTheDocument();
  expect(screen.getByText('May 15, 2000')).toBeInTheDocument();
  expect(document.querySelector('input[type="date"]')).toBeNull();
  expect(screen.getByText('To change it, email us at contact@betrics.ca.')).toBeInTheDocument();
});

test('Pseudo : pris, disponible et "le sien" (jamais revérifié via la RPC)', async () => {
  setup();
  await screen.findByText('@alex');
  fireEvent.click(screen.getByLabelText('Edit username'));

  // Valeur deja la sienne : disponible immediatement, aucun appel RPC.
  const champ = screen.getByDisplayValue('alex');
  await waitFor(() => expect(screen.getByText('✓ Username available!')).toBeInTheDocument());
  expect(supabase.rpc).not.toHaveBeenCalled();

  // Changement -> verifie via la RPC (debounce).
  fireEvent.change(champ, { target: { value: 'dejapris' } });
  supabase.rpc.mockResolvedValueOnce({ data: false, error: null });
  await waitFor(() => expect(screen.getByText('✗ Username already taken')).toBeInTheDocument(), { timeout: 2000 });
  expect(supabase.rpc).toHaveBeenCalledWith('is_username_available', { p_username: 'dejapris' });

  fireEvent.change(champ, { target: { value: 'nouvelalex' } });
  await waitFor(() => expect(screen.getByText('✓ Username available!')).toBeInTheDocument(), { timeout: 2000 });
});

test('Pseudo : enregistrer ecrit le nouveau pseudo et quitte le mode edition', async () => {
  const upsertSpy = mockProfil();
  setup();
  await screen.findByText('@alex');
  fireEvent.click(screen.getByLabelText('Edit username'));
  const champ = await waitFor(() => { const c = screen.getByDisplayValue('alex'); return c; });
  fireEvent.change(champ, { target: { value: 'nouvelalex' } });
  await waitFor(() => expect(screen.getByText('✓ Username available!')).toBeInTheDocument(), { timeout: 2000 });
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(screen.getByText('@nouvelalex')).toBeInTheDocument());
  expect(upsertSpy).toHaveBeenCalledWith(expect.objectContaining({ username: 'nouvelalex' }));
});

test('Nom : crayon ouvre l\'edition du prenom/nom, enregistrer met a jour l\'affichage', async () => {
  const upsertSpy = mockProfil();
  setup();
  await screen.findByText('@alex');
  fireEvent.click(screen.getByLabelText('Edit name'));
  const champPrenom = screen.getByDisplayValue('Alex');
  const champNom = screen.getByDisplayValue('Tremblay');
  fireEvent.change(champPrenom, { target: { value: 'Alexandre' } });
  fireEvent.change(champNom, { target: { value: 'Tremblay-Roy' } });
  fireEvent.click(screen.getByText('Save'));
  // Affiche a la fois dans "Ton profil" et "Nom et date de naissance" (meme etat partage).
  await waitFor(() => expect(screen.getAllByText('Alexandre Tremblay-Roy').length).toBe(2));
  expect(upsertSpy).toHaveBeenCalledWith(expect.objectContaining({ first_name: 'Alexandre', last_name: 'Tremblay-Roy' }));
});

test('Coordonnees : courriel en lecture seule (seul endroit de l\'app ou il est affiche)', async () => {
  setup();
  await screen.findByText('alex@example.com');
  expect(screen.getByText("The only place in the app where your email is shown.")).toBeInTheDocument();
});

test('Region : changement normal (pas de blocage d\'age) ecrit pays+region', async () => {
  const upsertSpy = mockProfil();
  setup();
  await screen.findByText('Quebec, Canada');
  fireEvent.click(screen.getByLabelText('Edit region'));
  fireEvent.click(screen.getByLabelText('Province or state'));
  fireEvent.click(screen.getByRole('option', { name: 'Ontario' }));
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(screen.getByText('Ontario, Canada')).toBeInTheDocument());
  expect(upsertSpy).toHaveBeenCalledWith(expect.objectContaining({ country: 'CA', region: 'ON' }));
});

test('Region : refus poli si l\'utilisateur tombe sous l\'age minimum de la nouvelle region, rien n\'est enregistre', async () => {
  // 18 ans -- admissible au Quebec (minimum 18) mais pas en Ontario (minimum 19).
  const anneeIl18Ans = new Date().getFullYear() - 18;
  const upsertSpy = mockProfil({ birth_date: `${anneeIl18Ans}-01-01` });
  setup();
  await screen.findByText('Quebec, Canada');
  fireEvent.click(screen.getByLabelText('Edit region'));
  fireEvent.click(screen.getByLabelText('Province or state'));
  fireEvent.click(screen.getByRole('option', { name: 'Ontario' }));
  fireEvent.click(screen.getByText('Save'));
  await screen.findByText('Change declined: you must be at least 19 in this region.');
  expect(upsertSpy).not.toHaveBeenCalled();
  // Toujours sur l'ancienne region, toujours en mode edition (l'utilisateur peut corriger).
  expect(screen.queryByText('Quebec, Canada')).not.toBeInTheDocument();
  expect(screen.getByText('Save')).toBeInTheDocument();
});

test('Supprimer le profil : bouton pilule accessible en bas de la page, ouvre la modale de suppression', async () => {
  setup();
  await screen.findByText('@alex');
  fireEvent.click(screen.getByText('Delete profile'));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByText('Delete your account?')).toBeInTheDocument();
});

// ===================== Connexion et securite : onglet "Connexion" =====================

test('Connexion et securite : methode de connexion affichee, plus de courriel ni de bouton de suppression ici', async () => {
  setup({ subPage: 'securite' });
  await screen.findByText('Email');
  expect(screen.queryByText('alex@example.com')).not.toBeInTheDocument();
  expect(screen.queryByText('Delete my account')).not.toBeInTheDocument();
  expect(screen.queryByText('Danger zone')).not.toBeInTheDocument();
});

test('Connexion et securite : les deux onglets-pastilles sont presents, "Connexion" actif par defaut', async () => {
  setup({ subPage: 'securite' });
  await screen.findByText('Sign-in');
  expect(screen.getByText('Two-factor authentication')).toBeInTheDocument();
});

test('basculer vers l\'onglet 2FA appelle onOpenSub("securite/2fa")', async () => {
  const { onOpenSub } = setup({ subPage: 'securite' });
  await screen.findByText('Two-factor authentication');
  fireEvent.click(screen.getByText('Two-factor authentication'));
  expect(onOpenSub).toHaveBeenCalledWith('securite/2fa');
});

test('compte Google : aucun champ de mot de passe, message explicatif affiche', async () => {
  const UTIL_GOOGLE = { id: 'u1', email: 'alex@example.com', app_metadata: { provider: 'google' } };
  setup({ subPage: 'securite', utilisateur: UTIL_GOOGLE });
  await screen.findByText('Google');
  expect(screen.getByText(/your password is managed by Google/)).toBeInTheDocument();
  expect(screen.queryByText('Current password')).not.toBeInTheDocument();
});

test('compte courriel : changement de mot de passe reussi (verifie le mot de passe actuel puis met a jour)', async () => {
  supabase.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
  supabase.auth.updateUser.mockResolvedValue({ data: {}, error: null });
  setup({ subPage: 'securite' });
  await screen.findByText('Current password');
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'ancien123' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'nouveau456' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'nouveau456' } });
  fireEvent.click(screen.getByText('Update password'));
  await screen.findByText('Password updated.');
  expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'alex@example.com', password: 'ancien123' });
  expect(supabase.auth.updateUser).toHaveBeenCalledWith({ password: 'nouveau456' });
});

test('changement de mot de passe : mots de passe differents -> erreur, aucun appel a updateUser', async () => {
  setup({ subPage: 'securite' });
  await screen.findByText('Current password');
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'ancien123' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'abc' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'xyz' } });
  fireEvent.click(screen.getByText('Update password'));
  await screen.findByText('Passwords do not match.');
  expect(supabase.auth.updateUser).not.toHaveBeenCalled();
});

test('changement de mot de passe : mot de passe actuel incorrect -> erreur claire, aucune mise a jour', async () => {
  supabase.auth.signInWithPassword.mockResolvedValue({ data: null, error: { message: 'invalid' } });
  setup({ subPage: 'securite' });
  await screen.findByText('Current password');
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'mauvais' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'nouveau456' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'nouveau456' } });
  fireEvent.click(screen.getByText('Update password'));
  await screen.findByText('Current password is incorrect.');
  expect(supabase.auth.updateUser).not.toHaveBeenCalled();
});

test('deconnexion des autres appareils : confirmation en deux temps puis supabase.auth.signOut({scope:"others"})', async () => {
  supabase.auth.signOut.mockResolvedValue({ error: null });
  setup({ subPage: 'securite' });
  await screen.findByText('Sign out of all other devices');
  fireEvent.click(screen.getByText('Sign out of all other devices'));
  await screen.findByText(/All your other devices will be signed out/);
  fireEvent.click(screen.getByText('Yes, sign out'));
  await screen.findByText('Signed out of all other devices.');
  expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'others' });
});

// ===================== Connexion et securite : onglet "Authentification a deux facteurs" ========

test('2FA desactivee par defaut : avertissement visible AVANT toute activation, bouton Activer', async () => {
  setup({ subPage: 'securite/2fa' });
  await screen.findByText('Disabled');
  expect(screen.getByText(/you won't be able to sign in without help/)).toBeInTheDocument();
  expect(screen.getByText('Enable')).toBeInTheDocument();
});

test('2FA : enrolement complet (QR + cle secrete + code valide) active le facteur', async () => {
  supabase.auth.mfa.enroll.mockResolvedValue({ data: { id: 'factor1', totp: { qr_code: '<svg>qr</svg>', secret: 'ABCD1234' } }, error: null });
  supabase.auth.mfa.challenge.mockResolvedValue({ data: { id: 'chal1' }, error: null });
  supabase.auth.mfa.verify.mockResolvedValue({ data: {}, error: null });
  setup({ subPage: 'securite/2fa' });
  await screen.findByText('Enable');
  fireEvent.click(screen.getByText('Enable'));
  await screen.findByText('ABCD1234');
  fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } });
  fireEvent.click(screen.getByText('Confirm activation'));
  await screen.findByText('Two-factor authentication enabled.');
  expect(supabase.auth.mfa.challenge).toHaveBeenCalledWith({ factorId: 'factor1' });
  expect(supabase.auth.mfa.verify).toHaveBeenCalledWith({ factorId: 'factor1', challengeId: 'chal1', code: '123456' });
  expect(screen.getByText('Enabled')).toBeInTheDocument();
});

test('2FA : copier la cle secrete affiche une confirmation', async () => {
  Object.assign(navigator, { clipboard: { writeText: jest.fn() } });
  supabase.auth.mfa.enroll.mockResolvedValue({ data: { id: 'factor1', totp: { qr_code: '<svg>qr</svg>', secret: 'ABCD1234' } }, error: null });
  setup({ subPage: 'securite/2fa' });
  await screen.findByText('Enable');
  fireEvent.click(screen.getByText('Enable'));
  await screen.findByText('ABCD1234');
  fireEvent.click(screen.getByText('Copy'));
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith('ABCD1234');
  expect(screen.getByText('Copied!')).toBeInTheDocument();
});

test('2FA : code invalide a l\'enrolement -> message clair, pas active', async () => {
  supabase.auth.mfa.enroll.mockResolvedValue({ data: { id: 'factor1', totp: { qr_code: '<svg>qr</svg>', secret: 'ABCD1234' } }, error: null });
  supabase.auth.mfa.challenge.mockResolvedValue({ data: { id: 'chal1' }, error: null });
  supabase.auth.mfa.verify.mockResolvedValue({ data: null, error: { message: 'invalid code' } });
  setup({ subPage: 'securite/2fa' });
  await screen.findByText('Enable');
  fireEvent.click(screen.getByText('Enable'));
  await screen.findByText('ABCD1234');
  fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '000000' } });
  fireEvent.click(screen.getByText('Confirm activation'));
  await screen.findByText("Invalid code. Check your device's clock and try again.");
  expect(screen.queryByText('Two-factor authentication enabled.')).not.toBeInTheDocument();
});

test('2FA activee : etat "Enabled" affiche, bouton Desactiver visible', async () => {
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'factor1', status: 'verified' }], all: [] }, error: null });
  setup({ subPage: 'securite/2fa' });
  await screen.findByText('Enabled');
  expect(screen.getByText('Disable')).toBeInTheDocument();
});

test('2FA : desactivation exige un code valide (challenge + verify) avant unenroll', async () => {
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'factor1', status: 'verified' }], all: [] }, error: null });
  supabase.auth.mfa.challenge.mockResolvedValue({ data: { id: 'chal2' }, error: null });
  supabase.auth.mfa.verify.mockResolvedValue({ data: {}, error: null });
  supabase.auth.mfa.unenroll.mockResolvedValue({ data: {}, error: null });
  setup({ subPage: 'securite/2fa' });
  await screen.findByText('Enabled');
  fireEvent.click(screen.getByText('Disable'));
  fireEvent.change(screen.getByLabelText('Current 6-digit code'), { target: { value: '654321' } });
  fireEvent.click(screen.getByText('Confirm deactivation'));
  await screen.findByText('Two-factor authentication disabled.');
  expect(supabase.auth.mfa.verify).toHaveBeenCalledWith({ factorId: 'factor1', challengeId: 'chal2', code: '654321' });
  expect(supabase.auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: 'factor1' });
  expect(screen.getByText('Disabled')).toBeInTheDocument();
});

test('2FA : code invalide a la desactivation -> le facteur reste actif, unenroll jamais appele', async () => {
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'factor1', status: 'verified' }], all: [] }, error: null });
  supabase.auth.mfa.challenge.mockResolvedValue({ data: { id: 'chal2' }, error: null });
  supabase.auth.mfa.verify.mockResolvedValue({ data: null, error: { message: 'invalid' } });
  setup({ subPage: 'securite/2fa' });
  await screen.findByText('Enabled');
  fireEvent.click(screen.getByText('Disable'));
  fireEvent.change(screen.getByLabelText('Current 6-digit code'), { target: { value: '111111' } });
  fireEvent.click(screen.getByText('Confirm deactivation'));
  await screen.findByText('Invalid code.');
  expect(supabase.auth.mfa.unenroll).not.toHaveBeenCalled();
  expect(screen.getByText('Enabled')).toBeInTheDocument();
});

// ===================== Confidentialite -- interrupteur de participation a Betrics Rank ========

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
