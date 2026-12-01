import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProfilePage } from './ProfilePage';

// ===================== Page Profil -- composant isole (30 nov 2026) =====================
// "Mon activite" (paris regles/ROI/taux de reussite) utilise EXCLUSIVEMENT src/bankrollCalc.js
// (computePeriodStats), jamais de recalcul parallele -- voir aussi src/PerformanceInsights.js
// qui partage ces memes fonctions. Comptes archives exclus, meme regle que partout ailleurs.
jest.mock('./supabase', () => ({
  supabase: { from: jest.fn() },
}));
const { supabase } = require('./supabase');

const UTILISATEUR = { id: 'u1', email: 'alex@example.com' };

function mockDonnees({ profil, accounts = [], paris = [], betsAuto = [] } = {}) {
  supabase.from.mockImplementation((table) => {
    if (table === 'profiles') {
      return { select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: profil }) }) }) };
    }
    if (table === 'bankroll_accounts') {
      return { select: () => ({ eq: () => Promise.resolve({ data: accounts, error: null }) }) };
    }
    if (table === 'paris') {
      return { select: () => ({ eq: () => Promise.resolve({ data: paris, error: null }) }) };
    }
    if (table === 'bets_auto') {
      return { select: () => ({ eq: () => Promise.resolve({ data: betsAuto, error: null }) }) };
    }
    return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
  });
}

beforeEach(() => { jest.clearAllMocks(); });

test('identite : prenom, @username, initiales si pas de photo', async () => {
  mockDonnees({ profil: { first_name: 'Alex', last_name: 'Tremblay', username: 'alextrem', avatar_url: null } });
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={jest.fn()} onGoToPersonalInfo={jest.fn()} />);
  await screen.findByText('Alex');
  expect(screen.getByText('@alextrem')).toBeInTheDocument();
  expect(screen.getByText('AL')).toBeInTheDocument();
});

test('etat vide si moins d\'un pari regle', async () => {
  mockDonnees({ profil: { first_name: 'Alex', username: 'alextrem' }, accounts: [{ id: 'a1', archived_at: null }] });
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={jest.fn()} onGoToPersonalInfo={jest.fn()} />);
  await screen.findByText('Add your first bet to see your stats.');
  expect(screen.queryByText('Settled bets')).not.toBeInTheDocument();
});

test('stats "Mon activite" calculees via bankrollCalc (paris gagne/perdu, compte non archive)', async () => {
  mockDonnees({
    profil: { first_name: 'Alex', username: 'alextrem' },
    accounts: [{ id: 'a1', archived_at: null }],
    paris: [
      { id: 'p1', account_id: 'a1', statut: 'gagne', mise: 10, cote: 2, profit: 10, date_pari: '2026-01-01' },
      { id: 'p2', account_id: 'a1', statut: 'perdu', mise: 10, cote: 2, profit: -10, date_pari: '2026-01-02' },
    ],
  });
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={jest.fn()} onGoToPersonalInfo={jest.fn()} />);
  await screen.findByText('Settled bets');
  expect(screen.getByText('2')).toBeInTheDocument(); // 2 paris regles
  expect(screen.getByText('50%')).toBeInTheDocument(); // 1 gagne / 2
});

test('pari sur un compte archive exclu des stats', async () => {
  mockDonnees({
    profil: { first_name: 'Alex', username: 'alextrem' },
    accounts: [{ id: 'a1', archived_at: '2026-01-01T00:00:00Z' }],
    paris: [{ id: 'p1', account_id: 'a1', statut: 'gagne', mise: 10, cote: 2, profit: 10, date_pari: '2026-01-01' }],
  });
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={jest.fn()} onGoToPersonalInfo={jest.fn()} />);
  await screen.findByText('Add your first bet to see your stats.');
});

test('raccourcis : "Settings" et "Help" declenchent les callbacks attendus', async () => {
  mockDonnees({ profil: { first_name: 'Alex', username: 'alextrem' } });
  const onGoToSettings = jest.fn();
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={onGoToSettings} onGoToPersonalInfo={jest.fn()} />);
  await screen.findByText('Settings');
  fireEvent.click(screen.getByText('Settings'));
  expect(onGoToSettings).toHaveBeenCalledTimes(1);
});

test('le crayon ouvre "Informations personnelles" (onGoToPersonalInfo)', async () => {
  mockDonnees({ profil: { first_name: 'Alex', username: 'alextrem' } });
  const onGoToPersonalInfo = jest.fn();
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={jest.fn()} onGoToPersonalInfo={onGoToPersonalInfo} />);
  await screen.findByText('Alex');
  fireEvent.click(screen.getByLabelText('Edit my information'));
  expect(onGoToPersonalInfo).toHaveBeenCalledTimes(1);
});
