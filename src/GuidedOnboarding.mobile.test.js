import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import GuidedOnboarding from './GuidedOnboarding';

// ===================== Parcours guide -- apercu mobile (16 decembre 2026) =====================
// Fichier dedie (jest.mock statique de useIsMobile, meme convention que
// src/poolVisuals.flagOff.test.js) : sur mobile, l'apercu devient une carte COMPACTE repliable
// au-dessus du formulaire -- PAS le vrai src/Home.js (voir src/GuidedOnboarding.test.js pour le
// cas desktop, qui lui monte le vrai dashboard).
jest.mock('./useIsMobile', () => ({ useIsMobile: () => true }));
jest.mock('./supabase', () => ({
  supabase: {
    rpc: jest.fn(),
    from: jest.fn(),
    auth: { signUp: jest.fn(), signInWithOAuth: jest.fn() },
  },
}));
const { supabase } = require('./supabase');

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  supabase.rpc.mockResolvedValue({ data: true, error: null });
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }),
    upsert: jest.fn().mockResolvedValue({ error: null }),
  }));
});

function setup(props = {}) {
  const onComplete = jest.fn();
  const onOpenLegal = jest.fn();
  const utils = render(
    <GuidedOnboarding utilisateur={null} lang="en" onComplete={onComplete} onOpenLegal={onOpenLegal} {...props} />
  );
  return { ...utils, onComplete, onOpenLegal };
}

async function allerAEtape1() {
  fireEvent.click(screen.getByText('Get started'));
  await screen.findByText('What should we call you?');
}

test('mobile : l\'apercu compact (carte repliable) remplace le vrai dashboard, jamais la vraie navigation montee', async () => {
  setup();
  await allerAEtape1();
  expect(screen.getByTestId('go2-preview-mobile')).toBeInTheDocument();
  expect(screen.queryByTestId('go2-preview-desktop')).not.toBeInTheDocument();
});

test('mobile : l\'apercu est replie par defaut (pas de solde visible), un clic le deplie', async () => {
  setup();
  await allerAEtape1();
  expect(screen.queryByText('Bankroll')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Example/ }));
  await waitFor(() => expect(screen.getByText('Bankroll')).toBeInTheDocument());
});

test('mobile : le prenom tape se reflete en direct une fois l\'apercu deplie', async () => {
  setup();
  await allerAEtape1();
  fireEvent.click(screen.getByRole('button', { name: /Example/ }));
  await screen.findByText('Bankroll');
  const champs = screen.getAllByRole('textbox');
  fireEvent.change(champs[0], { target: { value: 'Mathilde' } });
  expect(screen.getByTestId('go2-preview-mobile')).toHaveTextContent('Mathilde');
});

test('mobile : navigation complete toujours fonctionnelle (une seule colonne)', async () => {
  setup();
  await allerAEtape1();
  const champs = screen.getAllByRole('textbox');
  fireEvent.change(champs[0], { target: { value: 'Alex' } });
  fireEvent.change(champs[1], { target: { value: 'Tremblay' } });
  fireEvent.change(champs[2], { target: { value: 'alextremblay' } });
  await waitFor(() => expect(screen.getByText('Available')).toBeInTheDocument(), { timeout: 2000 });
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Date of birth and location');
});
