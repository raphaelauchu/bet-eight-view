import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TwoFactorChallenge } from './TwoFactorChallenge';

// ===================== Porte MFA a la connexion -- composant isole (6 decembre 2026) =====================
// Integration complete (depuis App(), getAuthenticatorAssuranceLevel -> ce composant -> app) :
// voir src/AppTwoFactorGate.test.js. Ici : le challenge+verify lui-meme.
jest.mock('./supabase', () => ({
  supabase: { auth: { mfa: { listFactors: jest.fn(), challenge: jest.fn(), verify: jest.fn() } } },
}));
const { supabase } = require('./supabase');

function setup(props = {}) {
  const onVerified = jest.fn();
  const onLogout = jest.fn();
  const utils = render(<TwoFactorChallenge lang="en" onVerified={onVerified} onLogout={onLogout} {...props} />);
  return { ...utils, onVerified, onLogout };
}

beforeEach(() => {
  jest.clearAllMocks();
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'factor1', status: 'verified' }], all: [] }, error: null });
});

test('demande le code a 6 chiffres', async () => {
  setup();
  await screen.findByText('Two-step verification');
  expect(screen.getByLabelText('6-digit code')).toBeInTheDocument();
});

test('code valide : challenge puis verify avec le factorId trouve via listFactors, puis onVerified', async () => {
  supabase.auth.mfa.challenge.mockResolvedValue({ data: { id: 'chal1' }, error: null });
  supabase.auth.mfa.verify.mockResolvedValue({ data: {}, error: null });
  const { onVerified } = setup();
  const champ = await screen.findByLabelText('6-digit code');
  fireEvent.change(champ, { target: { value: '123456' } });
  fireEvent.click(screen.getByText('Verify'));
  await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1));
  expect(supabase.auth.mfa.challenge).toHaveBeenCalledWith({ factorId: 'factor1' });
  expect(supabase.auth.mfa.verify).toHaveBeenCalledWith({ factorId: 'factor1', challengeId: 'chal1', code: '123456' });
});

test('code invalide : message clair, onVerified jamais appele', async () => {
  supabase.auth.mfa.challenge.mockResolvedValue({ data: { id: 'chal1' }, error: null });
  supabase.auth.mfa.verify.mockResolvedValue({ data: null, error: { message: 'Invalid TOTP code entered' } });
  const { onVerified } = setup();
  const champ = await screen.findByLabelText('6-digit code');
  fireEvent.change(champ, { target: { value: '000000' } });
  fireEvent.click(screen.getByText('Verify'));
  await screen.findByText('Invalid code. Try again.');
  expect(onVerified).not.toHaveBeenCalled();
});

test('trop de tentatives : message distinct', async () => {
  supabase.auth.mfa.challenge.mockResolvedValue({ data: { id: 'chal1' }, error: null });
  supabase.auth.mfa.verify.mockResolvedValue({ data: null, error: { message: 'Too many requests, please try again later' } });
  setup();
  const champ = await screen.findByLabelText('6-digit code');
  fireEvent.change(champ, { target: { value: '000000' } });
  fireEvent.click(screen.getByText('Verify'));
  await screen.findByText('Too many attempts. Wait a moment before trying again.');
});

test('lien discret "Se deconnecter" appelle onLogout', async () => {
  const { onLogout } = setup();
  await screen.findByText('Two-step verification');
  fireEvent.click(screen.getByText('Sign out'));
  expect(onLogout).toHaveBeenCalledTimes(1);
});

test('erreur generique si aucun facteur verifie trouve (listFactors vide/en erreur)', async () => {
  supabase.auth.mfa.listFactors.mockResolvedValue({ data: { totp: [], all: [] }, error: null });
  setup();
  await screen.findByText("Couldn't verify your code right now. Try again.");
});
