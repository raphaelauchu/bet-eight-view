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
      registerPasskey: jest.fn(),
      passkey: { list: jest.fn(), update: jest.fn(), delete: jest.fn() },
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
  // Defaut "0 cle" -- src/SecurityPage.js:SecurityPageUnifiee charge desormais la liste des cles
  // au montage de la page "securite" elle-meme (pas seulement sur /securite/cle-acces), pour
  // choisir entre le lien "Add a passkey" et "Manage my passkey" (singulier). Sans valeur par
  // defaut ici, chaque test qui monte subPage="securite" plante (destructuring de `undefined`).
  supabase.auth.passkey.list.mockResolvedValue({ data: [], error: null });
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

// ===================== Connexion et securite -- refonte sans onglets (6 decembre 2026) ========
// L'authentification a deux facteurs TOTP est derriere TWO_FACTOR_TOTP_ENABLED=false (voir
// src/securityConfig.js) -- son UI (onglets, enrolement...) est testee separement, avec le
// drapeau mocke a `true`, dans src/SecurityPageTotpFlag.test.js (preuve que le code est
// preserve, pas supprime). Ici : la page par defaut (drapeau a `false`, cas reel actuel).

function mockSessionsVide() {
  supabase.rpc.mockImplementation((nom) => nom === 'get_my_sessions' ? Promise.resolve({ data: [], error: null }) : Promise.resolve({ data: null, error: null }));
}

test('Connexion et securite : plus de courriel, plus de bouton de suppression, plus d\'onglet 2FA ici', async () => {
  mockSessionsVide();
  setup({ subPage: 'securite' });
  await screen.findByText('Passkeys');
  expect(screen.queryByText('alex@example.com')).not.toBeInTheDocument();
  expect(screen.queryByText('Delete my account')).not.toBeInTheDocument();
  expect(screen.queryByText('Danger zone')).not.toBeInTheDocument();
  expect(screen.queryByText('Two-factor authentication')).not.toBeInTheDocument();
  expect(screen.queryByText('Sign-in')).not.toBeInTheDocument(); // plus d'onglet-pastille du tout
});

test('Cles d\'acces : lien "Add a passkey" ouvre /parametres/securite/cle-acces', async () => {
  mockSessionsVide();
  const { onOpenSub } = setup({ subPage: 'securite' });
  await screen.findByText('Passkeys');
  fireEvent.click(screen.getByText('Add a passkey →'));
  expect(onOpenSub).toHaveBeenCalledWith('securite/cle-acces');
});

// ===================== Cles d'acces (singulier) -- 0/1 cle, chargement (15 decembre 2026) ======
// Un utilisateur a AU PLUS une cle d'acces geree depuis cette UI : 0 -> "Add a passkey" (lien vers
// l'inscription) ; >=1 -> "Manage my passkey" (singulier, PAS "Manage my passkeys") qui ouvre la
// meme route en mode gestion. Pendant le chargement de la liste, aucun des deux liens n'apparait
// (jamais de flash du mauvais libelle).

test('Cles d\'acces : 0 cle -> "Add a passkey" affiche, "Manage my passkey" absent', async () => {
  mockSessionsVide();
  supabase.auth.passkey.list.mockResolvedValue({ data: [], error: null });
  setup({ subPage: 'securite' });
  await screen.findByText('Add a passkey →');
  expect(screen.queryByText('Manage my passkey →')).not.toBeInTheDocument();
});

test('Cles d\'acces : 1 cle -> "Manage my passkey" affiche (singulier), "Add a passkey" absent', async () => {
  mockSessionsVide();
  supabase.auth.passkey.list.mockResolvedValue({ data: [{ id: 'p1', friendly_name: 'MacBook', created_at: '2026-12-01T00:00:00Z' }], error: null });
  setup({ subPage: 'securite' });
  await screen.findByText('Manage my passkey →');
  expect(screen.queryByText('Add a passkey →')).not.toBeInTheDocument();
});

test('Cles d\'acces : pendant le chargement de la liste, ni "Add a passkey" ni "Manage my passkey"', async () => {
  mockSessionsVide();
  let resoudreListe;
  supabase.auth.passkey.list.mockImplementation(() => new Promise(resolve => { resoudreListe = resolve; }));
  setup({ subPage: 'securite' });
  await screen.findByText('Passkeys'); // le reste de la page (titre de section) s'affiche deja
  expect(screen.queryByText('Add a passkey →')).not.toBeInTheDocument();
  expect(screen.queryByText('Manage my passkey →')).not.toBeInTheDocument();

  resoudreListe({ data: [], error: null });
  await screen.findByText('Add a passkey →');
});

test('Cles d\'acces : clic sur "Manage my passkey" ouvre /parametres/securite/cle-acces (meme route que "Add a passkey")', async () => {
  mockSessionsVide();
  supabase.auth.passkey.list.mockResolvedValue({ data: [{ id: 'p1', friendly_name: 'MacBook', created_at: '2026-12-01T00:00:00Z' }], error: null });
  const { onOpenSub } = setup({ subPage: 'securite' });
  await screen.findByText('Manage my passkey →');
  fireEvent.click(screen.getByText('Manage my passkey →'));
  expect(onOpenSub).toHaveBeenCalledWith('securite/cle-acces');
});

test('Cles d\'acces : compte Google -> message explicatif a la place du lien', async () => {
  mockSessionsVide();
  const UTIL_GOOGLE = { id: 'u1', email: 'alex@example.com', app_metadata: { provider: 'google' } };
  setup({ subPage: 'securite', utilisateur: UTIL_GOOGLE });
  await screen.findByText('Passkeys');
  expect(screen.getByText('Passkeys are not available for accounts signed in with Google.')).toBeInTheDocument();
  expect(screen.queryByText('Add a passkey →')).not.toBeInTheDocument();
  // Meme chose pour le mot de passe.
  expect(screen.getByText(/your password is managed by Google/)).toBeInTheDocument();
  expect(screen.queryByText('Change password →')).not.toBeInTheDocument();
});

test('Mot de passe : le lien ouvre une fenetre MODALE (pas une page)', async () => {
  mockSessionsVide();
  setup({ subPage: 'securite' });
  await screen.findByText('Passkeys');
  fireEvent.click(screen.getByText('Change password →'));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByText('At least 6 characters.')).toBeInTheDocument();
});

test('Mot de passe : bouton "Change" grise tant que le formulaire n\'est pas valide', async () => {
  mockSessionsVide();
  setup({ subPage: 'securite' });
  await screen.findByText('Passkeys');
  fireEvent.click(screen.getByText('Change password →'));
  const bouton = screen.getByText('Change').closest('button');
  expect(bouton).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'ancien123' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'nouveau456' } });
  expect(bouton).toBeDisabled(); // confirmation pas encore remplie
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'nouveau456' } });
  expect(bouton).not.toBeDisabled();
});

test('Mot de passe : soumission valide verifie le mot de passe actuel puis met a jour', async () => {
  mockSessionsVide();
  supabase.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
  supabase.auth.updateUser.mockResolvedValue({ data: {}, error: null });
  setup({ subPage: 'securite' });
  await screen.findByText('Passkeys');
  fireEvent.click(screen.getByText('Change password →'));
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'ancien123' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'nouveau456' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'nouveau456' } });
  fireEvent.click(screen.getByText('Change'));
  await screen.findByText('Password updated.');
  expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'alex@example.com', password: 'ancien123' });
  expect(supabase.auth.updateUser).toHaveBeenCalledWith({ password: 'nouveau456' });
});

test('Mot de passe : mot de passe actuel incorrect -> erreur claire, aucune mise a jour', async () => {
  mockSessionsVide();
  supabase.auth.signInWithPassword.mockResolvedValue({ data: null, error: { message: 'invalid' } });
  setup({ subPage: 'securite' });
  await screen.findByText('Passkeys');
  fireEvent.click(screen.getByText('Change password →'));
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'mauvais' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'nouveau456' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'nouveau456' } });
  fireEvent.click(screen.getByText('Change'));
  await screen.findByText('Current password is incorrect.');
  expect(supabase.auth.updateUser).not.toHaveBeenCalled();
});

// ===================== Connexions recentes =====================

test('Connexions recentes : tableau Date/Appareil, user-agent converti en "Navigateur, systeme" lisible', async () => {
  supabase.rpc.mockImplementation((nom) => nom === 'get_my_sessions' ? Promise.resolve({ data: [
    { id: 's1', created_at: '2026-12-01T10:00:00Z', refreshed_at: '2026-12-05T08:00:00Z', user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', is_current: true },
    { id: 's2', created_at: '2026-11-20T10:00:00Z', refreshed_at: '2026-11-28T08:00:00Z', user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36', is_current: false },
  ], error: null }) : Promise.resolve({ data: null, error: null }));
  setup({ subPage: 'securite' });
  await screen.findByText('Safari, Mac');
  expect(screen.getByText('Only active sessions are listed.')).toBeInTheDocument();
  expect(screen.getByText('Chrome, Windows')).toBeInTheDocument();
  expect(screen.getByText(/This device/)).toBeInTheDocument();
  // Pas de ville ni d'adresse IP.
  expect(screen.queryByText(/\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/)).not.toBeInTheDocument();
});

test('Connexions recentes : aucune session active -> message sobre', async () => {
  mockSessionsVide();
  setup({ subPage: 'securite' });
  await screen.findByText('No active sessions.');
});

test('deconnexion des autres appareils : confirmation en deux temps puis supabase.auth.signOut({scope:"others"})', async () => {
  mockSessionsVide();
  supabase.auth.signOut.mockResolvedValue({ error: null });
  setup({ subPage: 'securite' });
  await screen.findByText('Sign out of all other devices');
  fireEvent.click(screen.getByText('Sign out of all other devices'));
  await screen.findByText(/All your other devices will be signed out/);
  fireEvent.click(screen.getByText('Yes, sign out'));
  await screen.findByText('Signed out of all other devices.');
  expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'others' });
});

test('Connexions recentes : get_my_sessions echoue -> message d\'erreur + bouton "Try again" qui relance la RPC', async () => {
  const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  supabase.rpc.mockImplementation((nom) => nom === 'get_my_sessions'
    ? Promise.resolve({ data: null, error: { message: 'structure of query does not match function result type', code: '42804' } })
    : Promise.resolve({ data: null, error: null }));
  setup({ subPage: 'securite' });
  await screen.findByText("Couldn't load your recent sign-ins right now.");
  const bouton = screen.getByText('Try again');
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  // Erreur reelle loggee pour diagnostic (voir supabase/migrations/20261215_fix_my_sessions.sql).
  expect(consoleSpy).toHaveBeenCalledWith('get_my_sessions a echoue :', 'structure of query does not match function result type', '42804');

  mockSessionsVide();
  fireEvent.click(bouton);
  await screen.findByText('No active sessions.');
  expect(screen.queryByText("Couldn't load your recent sign-ins right now.")).not.toBeInTheDocument();
  consoleSpy.mockRestore();
});

test('Page Connexion et securite : plus de gros bouton "Sign out" en bas (reste disponible dans le menu de l\'avatar uniquement)', async () => {
  mockSessionsVide();
  setup({ subPage: 'securite' });
  await screen.findByText('Passkeys');
  // "Sign out of all other devices" reste present -- seul le gros bouton "Sign out" seul disparait.
  expect(screen.getByText('Sign out of all other devices')).toBeInTheDocument();
  expect(screen.queryByText('Sign out')).not.toBeInTheDocument();
});

// ===================== Page plein ecran : cles d'acces (/parametres/securite/cle-acces) ========

test('Cles d\'acces (plein ecran) : 3 points, bouton noir "Get started" lance registerPasskey()', async () => {
  supabase.auth.passkey.list.mockResolvedValue({ data: [], error: null });
  supabase.auth.registerPasskey.mockResolvedValue({ data: { id: 'p1', friendly_name: null, created_at: '2026-12-01T00:00:00Z' }, error: null });
  setup({ subPage: 'securite/cle-acces' });
  const bouton = await screen.findByText('Get started');
  expect(screen.getByText(/face, fingerprint, or device passcode/)).toBeInTheDocument();
  fireEvent.click(bouton);
  await waitFor(() => expect(supabase.auth.registerPasskey).toHaveBeenCalledTimes(1));
});

test('Cles d\'acces : apres succes, affiche la liste (nom, creee le, derniere utilisation)', async () => {
  supabase.auth.passkey.list
    .mockResolvedValueOnce({ data: [], error: null })
    .mockResolvedValueOnce({ data: [{ id: 'p1', friendly_name: 'MacBook pro', created_at: '2026-12-01T00:00:00Z', last_used_at: '2026-12-04T00:00:00Z' }], error: null });
  supabase.auth.registerPasskey.mockResolvedValue({ data: { id: 'p1' }, error: null });
  setup({ subPage: 'securite/cle-acces' });
  await screen.findByText('Get started');
  fireEvent.click(screen.getByText('Get started'));
  await screen.findByText('MacBook pro');
  expect(screen.getByText(/Created on/)).toBeInTheDocument();
  expect(screen.getByText(/Last used/)).toBeInTheDocument();
});

test('Cles d\'acces (plein ecran) : titre singulier "My passkey" des qu\'au moins une cle existe, aucun bouton d\'ajout', async () => {
  supabase.auth.passkey.list.mockResolvedValue({ data: [{ id: 'p1', friendly_name: 'MacBook', created_at: '2026-12-01T00:00:00Z' }], error: null });
  setup({ subPage: 'securite/cle-acces' });
  await screen.findByText('My passkey');
  expect(screen.queryByText('Sign in with a passkey')).not.toBeInTheDocument();
  expect(screen.queryByText('Get started')).not.toBeInTheDocument();
});

test('Cles d\'acces : liste existante -> Renommer met a jour le nom', async () => {
  const updateSpy = jest.fn().mockResolvedValue({ data: { id: 'p1', friendly_name: 'Nouveau nom' }, error: null });
  supabase.auth.passkey.list.mockResolvedValue({ data: [{ id: 'p1', friendly_name: 'Ancien nom', created_at: '2026-12-01T00:00:00Z' }], error: null });
  supabase.auth.passkey.update = updateSpy;
  setup({ subPage: 'securite/cle-acces' });
  await screen.findByText('Ancien nom');
  fireEvent.click(screen.getByText('Rename'));
  fireEvent.change(screen.getByPlaceholderText('Passkey name'), { target: { value: 'Nouveau nom' } });
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(updateSpy).toHaveBeenCalledWith({ passkeyId: 'p1', friendlyName: 'Nouveau nom' }));
});

test('Cles d\'acces : Supprimer demande confirmation, appelle passkey.delete, puis revient a l\'etat "Ajouter" (titre generique, bouton Get started)', async () => {
  const deleteSpy = jest.fn().mockResolvedValue({ data: null, error: null });
  supabase.auth.passkey.list
    .mockResolvedValueOnce({ data: [{ id: 'p1', friendly_name: 'MacBook', created_at: '2026-12-01T00:00:00Z' }], error: null })
    .mockResolvedValueOnce({ data: [], error: null });
  supabase.auth.passkey.delete = deleteSpy;
  setup({ subPage: 'securite/cle-acces' });
  await screen.findByText('MacBook');
  expect(screen.getByText('My passkey')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Delete'));
  await screen.findByText(/Delete this passkey/);
  fireEvent.click(screen.getByText('Yes, delete'));
  await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith({ passkeyId: 'p1' }));
  // Plus de cle -> retour a l'etat "Ajouter" (titre generique d'inscription, bouton Get started).
  await screen.findByText('Get started');
  expect(screen.queryByText('My passkey')).not.toBeInTheDocument();
  expect(screen.getByText('Sign in with a passkey')).toBeInTheDocument();
});

test('Cles d\'acces : erreur d\'enrolement (origine non autorisee) affiche un message clair', async () => {
  supabase.auth.passkey.list.mockResolvedValue({ data: [], error: null });
  supabase.auth.registerPasskey.mockResolvedValue({ data: null, error: { code: 'ERROR_INVALID_RP_ID', message: 'bad origin' } });
  setup({ subPage: 'securite/cle-acces' });
  await screen.findByText('Get started');
  fireEvent.click(screen.getByText('Get started'));
  await screen.findByText(/not available from this address/);
});

test('Cles d\'acces : creation echouee car deja existante (InvalidStateError) -> message clair, pas le code technique', async () => {
  supabase.auth.passkey.list.mockResolvedValue({ data: [], error: null });
  supabase.auth.registerPasskey.mockResolvedValue({
    data: null,
    error: { code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED', message: 'The authenticator was previously registered' },
  });
  setup({ subPage: 'securite/cle-acces' });
  await screen.findByText('Get started');
  fireEvent.click(screen.getByText('Get started'));
  await screen.findByText('This passkey is already registered for this account.');
  expect(screen.queryByText('The authenticator was previously registered')).not.toBeInTheDocument();
  expect(screen.queryByText(/ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED/)).not.toBeInTheDocument();
});

test('Cles d\'acces : annulation par l\'utilisateur -> aucun message d\'erreur affiche', async () => {
  supabase.auth.passkey.list.mockResolvedValue({ data: [], error: null });
  supabase.auth.registerPasskey.mockResolvedValue({ data: null, error: { code: 'ERROR_CEREMONY_ABORTED', message: 'aborted' } });
  setup({ subPage: 'securite/cle-acces' });
  await screen.findByText('Get started');
  fireEvent.click(screen.getByText('Get started'));
  await waitFor(() => expect(supabase.auth.registerPasskey).toHaveBeenCalled());
  // Annulation = silencieuse : toujours sur l'ecran "Get started", aucun message d'erreur.
  expect(screen.getByText('Get started')).toBeInTheDocument();
  expect(screen.queryByText(/not available|couldn't add|doesn't support/i)).not.toBeInTheDocument();
});

test('Cles d\'acces : navigateur non compatible -> message clair', async () => {
  supabase.auth.passkey.list.mockResolvedValue({ data: [], error: null });
  supabase.auth.registerPasskey.mockResolvedValue({ data: null, error: { name: 'AuthUnknownError', message: 'Browser does not support WebAuthn' } });
  setup({ subPage: 'securite/cle-acces' });
  await screen.findByText('Get started');
  fireEvent.click(screen.getByText('Get started'));
  await screen.findByText("Your browser doesn't support passkeys.");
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
