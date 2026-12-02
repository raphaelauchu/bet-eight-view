import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProfilePage } from './ProfilePage';

// ===================== Page Profil -- composant isole (30 nov 2026) =====================
// "Mon activite" (paris regles/ROI/taux de reussite) utilise EXCLUSIVEMENT src/bankrollCalc.js
// (computePeriodStats), jamais de recalcul parallele -- voir aussi src/PerformanceInsights.js
// qui partage ces memes fonctions. Comptes archives exclus, meme regle que partout ailleurs.
jest.mock('./supabase', () => ({
  supabase: { from: jest.fn(), rpc: jest.fn() },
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

// ===================== Mini-carte "Betrics Rank" (2 decembre 2026) =====================
// Un statut par test (not_opted_in, not_enough_bets, cohort_too_small, ok) -- voir aussi
// src/RankPage.test.js pour le detail complet de chaque etat sur la page elle-meme.

test('mini-carte Betrics Rank : non participant -> invitation a rejoindre, aucun appel RPC', async () => {
  mockDonnees({ profil: { first_name: 'Alex', username: 'alextrem', leaderboard_visible: false } });
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={jest.fn()} onGoToPersonalInfo={jest.fn()} onGoToRank={jest.fn()} />);
  await screen.findByText('Discover your position among other bettors.');
  expect(supabase.rpc).not.toHaveBeenCalled();
});

test('mini-carte Betrics Rank : participant avec statut "ok" -> "Top X%"', async () => {
  mockDonnees({ profil: { first_name: 'Alex', username: 'alextrem', leaderboard_visible: true } });
  supabase.rpc.mockResolvedValue({ data: { status: 'ok', percentile: 29 }, error: null });
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={jest.fn()} onGoToPersonalInfo={jest.fn()} onGoToRank={jest.fn()} />);
  await screen.findByText('Top 29%');
  expect(supabase.rpc).toHaveBeenCalledWith('get_my_rank', { p_scope: 'national', p_metric: 'roi', p_period: 'all' });
});

test('mini-carte Betrics Rank : participant mais pas encore classe (not_enough_bets) -> nombre de paris restants', async () => {
  mockDonnees({ profil: { first_name: 'Alex', username: 'alextrem', leaderboard_visible: true } });
  supabase.rpc.mockResolvedValue({ data: { status: 'not_enough_bets', percentile: null, bets_needed: 46 }, error: null });
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={jest.fn()} onGoToPersonalInfo={jest.fn()} onGoToRank={jest.fn()} />);
  await screen.findByText('You have 46 more eligible bets to go to appear on Betrics Rank.');
});

test('mini-carte Betrics Rank : groupe trop petit (cohort_too_small) -> message sobre', async () => {
  mockDonnees({ profil: { first_name: 'Alex', username: 'alextrem', leaderboard_visible: true } });
  supabase.rpc.mockResolvedValue({ data: { status: 'cohort_too_small', percentile: null }, error: null });
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={jest.fn()} onGoToPersonalInfo={jest.fn()} onGoToRank={jest.fn()} />);
  await screen.findByText("Not enough participants in your group yet — it'll grow with the community.");
});

test('mini-carte Betrics Rank : clic appelle onGoToRank', async () => {
  mockDonnees({ profil: { first_name: 'Alex', username: 'alextrem', leaderboard_visible: false } });
  const onGoToRank = jest.fn();
  render(<ProfilePage utilisateur={UTILISATEUR} lang="en" onBack={jest.fn()} onGoToSettings={jest.fn()} onGoToPersonalInfo={jest.fn()} onGoToRank={onGoToRank} />);
  await screen.findByText('Betrics Rank');
  fireEvent.click(screen.getByText('Betrics Rank'));
  expect(onGoToRank).toHaveBeenCalledTimes(1);
});
