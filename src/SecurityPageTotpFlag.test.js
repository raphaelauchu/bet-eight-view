import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SettingsPage } from './SettingsPage';

// ===================== Preuve que le code TOTP est PRESERVE (pas supprime), 6 decembre 2026 =====
// TWO_FACTOR_TOTP_ENABLED=false par defaut (src/securityConfig.js) -- cette authentification a
// deux facteurs par application est mise de cote, PAS retiree. Ce fichier mocke le drapeau a
// `true` pour verifier que l'ancienne UI a onglets (Connexion/2FA, voir
// src/SecurityPage.js:SecurityPageAvecOngletsTotp/LoginTab/TwoFactorTab) se reaffiche A
// L'IDENTIQUE si le drapeau est un jour reactive. Voir src/SettingsPage.test.js pour la page par
// defaut (drapeau a `false`, le cas reel actuel) et src/AppTwoFactorGate.test.js pour la porte
// MFA a la connexion (aal1 -> aal2), qui elle N'EST PAS geree par ce drapeau et reste active
// quel que soit son etat.
jest.mock('./securityConfig', () => ({ TWO_FACTOR_TOTP_ENABLED: true }));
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

beforeEach(() => {
  jest.clearAllMocks();
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [], all: [] }, error: null });
});

function setup(props = {}) {
  const onOpenSub = jest.fn();
  const onCloseSub = jest.fn();
  const utils = render(
    <SettingsPage utilisateur={UTILISATEUR} lang="en" setLang={jest.fn()} onBack={jest.fn()}
      subPage="securite" onOpenSub={onOpenSub} onCloseSub={onCloseSub}
      onLogout={jest.fn()} onDeleteAccount={jest.fn()} onOpenLegal={jest.fn()} {...props} />
  );
  return { ...utils, onOpenSub, onCloseSub };
}

test('drapeau active : les deux onglets-pastilles (Connexion/2FA) sont de retour', async () => {
  setup();
  await screen.findByText('Sign-in');
  expect(screen.getByText('Two-factor authentication')).toBeInTheDocument();
});

test('basculer vers l\'onglet 2FA appelle onOpenSub("securite/2fa")', async () => {
  const { onOpenSub } = setup();
  await screen.findByText('Two-factor authentication');
  fireEvent.click(screen.getByText('Two-factor authentication'));
  expect(onOpenSub).toHaveBeenCalledWith('securite/2fa');
});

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

test('drapeau active : methode de connexion + changement de mot de passe + deconnexion des autres appareils (ancienne UI)', async () => {
  supabase.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
  supabase.auth.updateUser.mockResolvedValue({ data: {}, error: null });
  setup({ subPage: 'securite' });
  await screen.findByText('Email');
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'ancien123' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'nouveau456' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'nouveau456' } });
  fireEvent.click(screen.getByText('Update password'));
  await screen.findByText('Password updated.');
});
