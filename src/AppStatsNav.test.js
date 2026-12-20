import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

// Test d'integration leger de App() (seule fois dans ce projet qu'un test rend App() en entier
// -- rendu possible a cout raisonnable en remplacant AnalysesFlux/ModelesFlux/HomeDashboard par
// des stubs : leurs propres arbres de dependances (Analyses.js ~6800 lignes, appels reseau NHL,
// etc.) ne sont alors jamais evalues). Couvre specifiquement la fusion Modeles -> onglet
// "Matchs/Modeles" segmente dans Analyses et la redirection de l'ancienne route ?page=props.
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

// Mock de requete chainable (select/eq/order/...) qui se resout en `result` -- meme pattern que
// Bankroll.test.js/Home.test.js -- pour que BankrollPage (rendue en entier quand on navigue vers
// "Bankroll" depuis le sheet "More", voir plus bas -- inclut desormais sa section "My Bets",
// src/Bets.js:MyBetsSection, fusionnee le 20 decembre 2026) ne plante jamais sur un enchainement
// de methodes non mocke (ex. .eq().order()), meme si le resultat reste vide.
function mockQuery(result) {
  const q = {
    select: () => q, eq: () => q, order: () => q, neq: () => q, in: () => q, gt: () => q, gte: () => q, is: () => q,
    single: () => Promise.resolve(result),
    maybeSingle: () => Promise.resolve(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return q;
}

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
// BankrollPage (rendue en entier quand on navigue vers "Bankroll", voir plus bas -- importe
// aussi MyBetsSection depuis src/Bets.js pour sa section "My Bets") importe egalement
// readHideAmounts/writeHideAmounts/MaskedDots de ce module -- il faut les reexporter ici, sinon
// le mock de HomeDashboard les rend undefined.
jest.mock('./Home', () => ({
  HomeDashboard: () => <div>HOME_STUB</div>,
  readHideAmounts: () => false,
  writeHideAmounts: () => {},
  MaskedDots: () => null,
}));

const { useIsMobile } = require('./Analyses');

const UTILISATEUR = { id: 'u1', email: 'alex@example.com' };

function mockConnecte({ isAdmin = false } = {}) {
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: UTILISATEUR } } });
  supabase.auth.getUser.mockResolvedValue({ data: { user: UTILISATEUR } });
  supabase.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
  supabase.from.mockImplementation((table) => {
    if (table === 'profiles') {
      const resultat = { data: { avatar_url: null, username: 'Alex', first_name: null, last_name: null, profile_completed_at: '2026-01-01T00:00:00.000Z' } };
      return { select: () => ({ eq: () => ({ single: () => Promise.resolve(resultat), maybeSingle: () => Promise.resolve(resultat) }) }) };
    }
    return mockQuery({ data: [], error: null });
  });
  // is_admin() (useIsAdmin, voir src/App.js) : `data` compare strictement a `true` -- un simple
  // booleen ici, pas un tableau, pour refleter fidelement ce que renvoie le RPC reel.
  supabase.rpc.mockImplementation((fn) => (fn === 'is_admin' ? Promise.resolve({ data: isAdmin, error: null }) : Promise.resolve({ data: [], error: null })));
  supabase.channel.mockReturnValue({ on: () => ({ subscribe: () => ({}) }) });
}

beforeEach(() => {
  jest.clearAllMocks();
  supabase.auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
  useIsMobile.mockReturnValue(false); // repli deterministe (desktop) entre les tests
  window.history.pushState({}, '', '/');
  try { window.localStorage.clear(); } catch { /* ignore */ }
});

test('onglet Analyses, ADMIN : controle segmente Matchs/Modeles, bascule sans changer de page, memorise le dernier choix', async () => {
  mockConnecte({ isAdmin: true });
  render(<App />);

  await waitFor(() => expect(screen.getByLabelText('Analyses')).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText('Analyses'));

  await waitFor(() => expect(screen.getByText('ANALYSES_MATCHS_STUB')).toBeInTheDocument());
  expect(screen.getByText('Games')).toBeInTheDocument();
  expect(screen.getByText('Models')).toBeInTheDocument();

  fireEvent.click(screen.getByText('Models'));
  await waitFor(() => expect(screen.getByText('MODELES_STUB')).toBeInTheDocument());
  expect(screen.queryByText('ANALYSES_MATCHS_STUB')).not.toBeInTheDocument();
  // Toujours sur l'onglet Analyses (pas de changement de page) : la sidebar et son bouton
  // "Analyses" restent affiches, pas de retour a l'accueil.
  expect(screen.getByLabelText('Analyses')).toBeInTheDocument();

  expect(window.localStorage.getItem('betrics_stats_sous_onglet')).toBe('modeles');

  fireEvent.click(screen.getByText('Games'));
  await waitFor(() => expect(screen.getByText('ANALYSES_MATCHS_STUB')).toBeInTheDocument());
  expect(window.localStorage.getItem('betrics_stats_sous_onglet')).toBe('matchs');
});

test('?page=props (ancienne route Modeles, liens/signets existants) redirige vers Analyses > Modeles, ADMIN', async () => {
  mockConnecte({ isAdmin: true });
  window.history.pushState({}, '', '/?page=props');
  render(<App />);

  await waitFor(() => expect(screen.getByText('MODELES_STUB')).toBeInTheDocument());
  expect(screen.queryByText('ANALYSES_MATCHS_STUB')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Analyses')).toBeInTheDocument(); // bien sur l'onglet Analyses, pas une page a part
});

test('le dernier onglet Matchs/Modeles choisi est memorise d\'une visite a l\'autre (localStorage), ADMIN', async () => {
  window.localStorage.setItem('betrics_stats_sous_onglet', 'modeles');
  mockConnecte({ isAdmin: true });
  render(<App />);

  await waitFor(() => expect(screen.getByLabelText('Analyses')).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText('Analyses'));
  await waitFor(() => expect(screen.getByText('MODELES_STUB')).toBeInTheDocument());
});

// ===================== Modeles reserve aux admins (19 decembre 2026, meme mecanisme que Pool) ====
test('onglet Analyses, utilisateur normal : pas de controle segmente Matchs/Modeles, matchs affiches directement', async () => {
  mockConnecte();
  render(<App />);

  await waitFor(() => expect(screen.getByLabelText('Analyses')).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText('Analyses'));

  await waitFor(() => expect(screen.getByText('ANALYSES_MATCHS_STUB')).toBeInTheDocument());
  expect(screen.queryByText('Games')).not.toBeInTheDocument();
  expect(screen.queryByText('Models')).not.toBeInTheDocument();
  // La puce NHL / "NFL - Bientot" reste affichee (inchangee), seule la bascule est cachee.
  expect(screen.getByText('NHL')).toBeInTheDocument();
});

test('?page=props, utilisateur normal : retombe sur Games, jamais de rendu de Modeles (meme en forcant l\'ancienne route)', async () => {
  mockConnecte();
  window.history.pushState({}, '', '/?page=props');
  render(<App />);

  await waitFor(() => expect(screen.getByText('ANALYSES_MATCHS_STUB')).toBeInTheDocument());
  expect(screen.queryByText('MODELES_STUB')).not.toBeInTheDocument();
});

test('utilisateur normal, statsSousOnglet="modeles" force via localStorage (ex-admin, etat manipule) : retombe sur Games', async () => {
  window.localStorage.setItem('betrics_stats_sous_onglet', 'modeles');
  mockConnecte();
  render(<App />);

  await waitFor(() => expect(screen.getByLabelText('Analyses')).toBeInTheDocument());
  fireEvent.click(screen.getByLabelText('Analyses'));
  await waitFor(() => expect(screen.getByText('ANALYSES_MATCHS_STUB')).toBeInTheDocument());
  expect(screen.queryByText('MODELES_STUB')).not.toBeInTheDocument();
});

test('plus d\'onglet "Models" dans la navigation principale (fusionne dans Analyses)', async () => {
  mockConnecte();
  render(<App />);
  await waitFor(() => expect(screen.getByLabelText('Analyses')).toBeInTheDocument());
  expect(screen.queryByLabelText('Models')).not.toBeInTheDocument();
});

// ===================== Navigation principale (refonte du 14 decembre 2026, corrigee le
// 18 decembre 2026) =====================
// Betrics se concentre sur l'analyse avancee des joueurs et la gestion de bankroll pour la
// beta/le lancement (voir src/featureFlags.js), mais la navigation elle-meme reste celle
// d'avant cette refonte, Pool en moins : Accueil, Recherche, Analyses, Paris, Bankroll, dans cet
// ordre, memes intitules, sur bureau ET mobile -- Paris/Bankroll sont desormais directement
// visibles sur mobile aussi (plus caches dans "Plus"). Seul Pool est cache (jamais supprime)
// derriere le drapeau `pool`, visible seulement pour un admin (avec le badge "Admin preview").

test('sidebar desktop, utilisateur normal : Accueil/Recherche/Analyses/Bankroll directement visibles (ordre d\'avant la refonte), pas de Pool, pas de separateur', async () => {
  mockConnecte();
  const { container } = render(<App />);
  await waitFor(() => expect(screen.getByLabelText('Home')).toBeInTheDocument());

  expect(screen.queryByLabelText('Pool')).not.toBeInTheDocument();

  const libelles = screen.getAllByRole('button').map(b => b.getAttribute('aria-label')).filter(Boolean).filter(l => l !== 'Betrics');
  expect(libelles).toEqual(['Home', 'Search', 'Analyses', 'Bankroll', 'Settings']);

  // Aucun separateur (tabsSecondaires vide pour un utilisateur normal -- rien a separer).
  expect(container.querySelector('div[style*="width: 28px"]')).not.toBeInTheDocument();
});

test('sidebar desktop, ADMIN : Pool reapparait (groupe secondaire, separateur) avec le badge "Admin preview"', async () => {
  mockConnecte({ isAdmin: true });
  const { container } = render(<App />);
  await waitFor(() => expect(screen.getByLabelText('Pool')).toBeInTheDocument());

  const libelles = screen.getAllByRole('button').map(b => b.getAttribute('aria-label')).filter(Boolean).filter(l => l !== 'Betrics');
  expect(libelles).toEqual(['Home', 'Search', 'Analyses', 'Bankroll', 'Pool', 'Settings']);

  const separateur = container.querySelector('div[style*="width: 28px"]');
  expect(separateur).toBeInTheDocument();
  const boutonPool = screen.getByLabelText('Pool');
  // eslint-disable-next-line no-bitwise
  expect(separateur.compareDocumentPosition(boutonPool) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  // Icone etoile (ex-icone de Modeles, inchangee) + indicateur "Admin preview" (pastille sur
  // l'icone + suffixe dans l'infobulle).
  expect(boutonPool.querySelector('svg path[d^="M12 2.5"]')).toBeInTheDocument();
  expect(boutonPool.closest('.sb-item').querySelector('.sb-tooltip')).toHaveTextContent('Admin preview');
});

test('bottom nav mobile, utilisateur normal : Accueil/Recherche/Analyses/Bankroll directement visibles (meme ordre qu\'avant la refonte), pas de "More"', async () => {
  useIsMobile.mockReturnValue(true);
  mockConnecte();
  render(<App />);
  await waitFor(() => expect(screen.getByLabelText('Home')).toBeInTheDocument());

  const libelles = screen.getAllByRole('button').map(b => b.getAttribute('aria-label')).filter(Boolean).filter(l => l !== 'Betrics' && l !== 'Settings');
  expect(libelles).toEqual(['Home', 'Search', 'Analyses', 'Bankroll']);
  expect(screen.queryByLabelText('More')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Pool')).not.toBeInTheDocument();

  expect(screen.getByLabelText('Home')).toHaveAttribute('aria-current', 'page');
});

test('bottom nav mobile : l\'icone "Recherche" ouvre toujours l\'overlay de recherche (jamais une page), comme avant la refonte', async () => {
  useIsMobile.mockReturnValue(true);
  mockConnecte();
  render(<App />);
  await waitFor(() => expect(screen.getByLabelText('Search')).toBeInTheDocument());

  fireEvent.click(screen.getByLabelText('Search'));
  expect(screen.getByLabelText('Home')).toHaveAttribute('aria-current', 'page'); // page courante inchangee (Accueil)
  expect(screen.getByLabelText('Search')).not.toHaveAttribute('aria-current'); // jamais "actif" comme un onglet de page
});

test('bottom nav mobile, ADMIN : un 6e onglet "More" reapparait ; son sheet contient Pool avec le badge "Admin preview"', async () => {
  useIsMobile.mockReturnValue(true);
  mockConnecte({ isAdmin: true });
  render(<App />);
  await waitFor(() => expect(screen.getByLabelText('More')).toBeInTheDocument());

  const libelles = screen.getAllByRole('button').map(b => b.getAttribute('aria-label')).filter(l => ['Home', 'Search', 'Analyses', 'Bankroll', 'More'].includes(l));
  expect(libelles).toEqual(['Home', 'Search', 'Analyses', 'Bankroll', 'More']);
  expect(screen.getByLabelText('More').querySelector('svg line')).toBeInTheDocument(); // icone hamburger (3 lignes), pas 3 points

  fireEvent.click(screen.getByLabelText('More'));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByText('Pool')).toBeInTheDocument();
  expect(screen.getByText('Admin preview')).toBeInTheDocument();
});

test('bottom nav mobile, ADMIN : fermeture du sheet "More" via le bouton cache ("Close menu") ou le fond, sans naviguer', async () => {
  useIsMobile.mockReturnValue(true);
  mockConnecte({ isAdmin: true });
  render(<App />);
  await waitFor(() => expect(screen.getByLabelText('More')).toBeInTheDocument());

  fireEvent.click(screen.getByLabelText('More'));
  fireEvent.click(screen.getByLabelText('Fermer'));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByLabelText('More')).not.toHaveAttribute('aria-current'); // aucune navigation
  expect(screen.getByLabelText('Home')).toHaveAttribute('aria-current', 'page');

  fireEvent.click(screen.getByLabelText('More'));
  const dialog = screen.getByRole('dialog');
  fireEvent.click(dialog.parentElement); // le fond semi-transparent, pas le contenu du sheet
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('bottom nav mobile, ADMIN : clic sur "Pool" dans le sheet "More" navigue vers Pool, ferme le sheet et active "More"', async () => {
  useIsMobile.mockReturnValue(true);
  mockConnecte({ isAdmin: true });
  render(<App />);
  await waitFor(() => expect(screen.getByLabelText('More')).toBeInTheDocument());

  fireEvent.click(screen.getByLabelText('More'));
  fireEvent.click(screen.getByText('Pool'));

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); // sheet ferme apres la navigation
  await waitFor(() => expect(screen.getByLabelText('More')).toHaveAttribute('aria-current', 'page'));
  expect(screen.getByLabelText('Home')).not.toHaveAttribute('aria-current');
});
