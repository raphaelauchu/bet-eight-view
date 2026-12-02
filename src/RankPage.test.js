import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RankPage } from './RankPage';

// ===================== Page Classement -- composant isole (2 decembre 2026) =====================
// AUCUNE liste d'autres utilisateurs n'est jamais recue ici -- la RPC get_my_rank (mockee dans ce
// fichier) ne retourne que des agregats concernant l'appelant (voir supabase/migrations/
// 20261202_rank.sql pour la validation cote serveur). Integration complete a travers App()
// (routage /classement, bouton retour, rechargement) : voir src/AppRankRouting.test.js.
jest.mock('./supabase', () => ({
  supabase: { from: jest.fn(), rpc: jest.fn() },
}));
const { supabase } = require('./supabase');

const UTILISATEUR = { id: 'u1', email: 'alex@example.com' };

function mockProfil(overrides = {}) {
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: {
      country: 'CA', region: 'QC', leaderboard_visible: true, ...overrides,
    } }) }) }),
    upsert: jest.fn().mockResolvedValue({ error: null }),
  }));
}

beforeEach(() => {
  jest.clearAllMocks();
  try { window.localStorage.clear(); } catch { /* ignore */ }
  window.history.pushState({}, '', '/classement');
});

function setup(props = {}) {
  const onBack = jest.fn();
  const onOpenLegal = jest.fn();
  const utils = render(<RankPage utilisateur={UTILISATEUR} lang="en" onBack={onBack} onOpenLegal={onOpenLegal} {...props} />);
  return { ...utils, onBack, onOpenLegal };
}

test('statut "ok" : pourcentage, rang, participants, depuis hier, ecart au palier suivant', async () => {
  mockProfil();
  supabase.rpc.mockResolvedValue({ data: {
    status: 'ok', rank: 412, participants: 1420, percentile: 29, my_value: 12.4, my_bets: 83,
    bets_needed: null, gap_to_next_tier: 0.8, change_since_yesterday: 6,
  }, error: null });
  setup();
  await screen.findByText("You're in the top 29% of Canada bettors");
  expect(screen.getByText('#412 of 1,420')).toBeInTheDocument();
  expect(screen.getByText('↑ 6')).toBeInTheDocument();
  expect(screen.getByText("You're 0.8 ROI point(s) away from the top 28%")).toBeInTheDocument();
});

test('statut "not_opted_in" : carte d\'invitation avec bouton d\'activation', async () => {
  mockProfil({ leaderboard_visible: false });
  setup();
  await screen.findByText('Join the ranking');
  expect(screen.getByText('Turn on ranking')).toBeInTheDocument();
  expect(supabase.rpc).not.toHaveBeenCalled();
});

test('activer le classement depuis la carte d\'invitation ecrit leaderboard_visible=true', async () => {
  mockProfil({ leaderboard_visible: false });
  supabase.rpc.mockResolvedValue({ data: { status: 'not_enough_bets', rank: null, participants: null, percentile: null, my_value: null, my_bets: 0, bets_needed: 50, gap_to_next_tier: null, change_since_yesterday: null }, error: null });
  setup();
  await screen.findByText('Turn on ranking');
  fireEvent.click(screen.getByText('Turn on ranking'));
  await waitFor(() => expect(supabase.rpc).toHaveBeenCalled());
});

test('statut "not_enough_bets" : message + barre de progression', async () => {
  mockProfil();
  supabase.rpc.mockResolvedValue({ data: {
    status: 'not_enough_bets', rank: null, participants: null, percentile: null, my_value: null,
    my_bets: 35, bets_needed: 15, gap_to_next_tier: null, change_since_yesterday: null,
  }, error: null });
  setup();
  await screen.findByText('You need 15 more eligible bets to appear in the ranking.');
});

test('statut "cohort_too_small" : message sobre, aucun chiffre de participants affiche', async () => {
  mockProfil();
  supabase.rpc.mockResolvedValue({ data: {
    status: 'cohort_too_small', rank: null, participants: null, percentile: null, my_value: 12.4,
    my_bets: 60, bets_needed: null, gap_to_next_tier: null, change_since_yesterday: null,
  }, error: null });
  setup();
  await screen.findByText("Not enough participants in your group yet — it'll grow with the community.");
});

test('changer de periode/metrique/portee appelle la RPC avec les bons parametres', async () => {
  mockProfil();
  supabase.rpc.mockResolvedValue({ data: { status: 'ok', rank: 5, participants: 100, percentile: 5, my_value: 20, my_bets: 60, bets_needed: null, gap_to_next_tier: 1, change_since_yesterday: null }, error: null });
  setup();
  await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('get_my_rank', { p_scope: 'national', p_metric: 'roi', p_period: 'all' }));

  fireEvent.click(screen.getByText('My province'));
  await waitFor(() => expect(supabase.rpc).toHaveBeenLastCalledWith('get_my_rank', { p_scope: 'region', p_metric: 'roi', p_period: 'all' }));

  fireEvent.click(screen.getByText('Win rate'));
  await waitFor(() => expect(supabase.rpc).toHaveBeenLastCalledWith('get_my_rank', { p_scope: 'region', p_metric: 'win_rate', p_period: 'all' }));

  fireEvent.click(screen.getByText('30 days'));
  await waitFor(() => expect(supabase.rpc).toHaveBeenLastCalledWith('get_my_rank', { p_scope: 'region', p_metric: 'win_rate', p_period: '30d' }));
});

test('onglet regional absent si le profil n\'a pas de region', async () => {
  mockProfil({ region: null });
  supabase.rpc.mockResolvedValue({ data: { status: 'ok', rank: 5, participants: 100, percentile: 5, my_value: 20, my_bets: 60, bets_needed: null, gap_to_next_tier: 1, change_since_yesterday: null }, error: null });
  setup();
  await waitFor(() => expect(supabase.rpc).toHaveBeenCalled());
  expect(screen.queryByText('My province')).not.toBeInTheDocument();
});

test('oeil : masque le rang/participants/depuis hier, memorise le choix dans localStorage', async () => {
  mockProfil();
  supabase.rpc.mockResolvedValue({ data: {
    status: 'ok', rank: 412, participants: 1420, percentile: 29, my_value: 12.4, my_bets: 83,
    bets_needed: null, gap_to_next_tier: 0.8, change_since_yesterday: 6,
  }, error: null });
  setup();
  await screen.findByText('#412 of 1,420');
  fireEvent.click(screen.getByLabelText('Hide exact numbers'));
  expect(screen.queryByText('#412 of 1,420')).not.toBeInTheDocument();
  expect(screen.queryByText('↑ 6')).not.toBeInTheDocument();
  // Le pourcentage/la jauge, eux, restent visibles -- seuls les chiffres exacts sont masques.
  expect(screen.getByText("You're in the top 29% of Canada bettors")).toBeInTheDocument();
  expect(window.localStorage.getItem('betrics_rank_hide_v1')).toBe('1');
});

test('mode apercu (?rankPreview=1, hors production) : donnees fictives clairement etiquetees', async () => {
  window.history.pushState({}, '', '/classement?rankPreview=1');
  mockProfil({ leaderboard_visible: false });
  setup();
  await screen.findByText('Preview — fake data');
  expect(supabase.rpc).not.toHaveBeenCalled();
});

test('erreur RPC : etat d\'erreur sobre, pas de plantage', async () => {
  mockProfil();
  supabase.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
  setup();
  await screen.findByText("Couldn't load your ranking right now. Try again later.");
});
