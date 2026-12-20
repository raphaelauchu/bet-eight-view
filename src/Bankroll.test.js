import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BankrollPage } from './Bankroll';

jest.mock('./useIsMobile', () => ({ useIsMobile: jest.fn(() => false), useMinWidth: jest.fn(() => true) }));

jest.mock('./imageUtils', () => ({ fichierVersJpegBase64: jest.fn() }));
jest.mock('./nhlGameLookup', () => ({ trouverGameId: jest.fn() }));

jest.mock('./supabase', () => ({
  supabase: { from: jest.fn(), auth: { getUser: jest.fn() }, functions: { invoke: jest.fn() } },
}));

const { useIsMobile, useMinWidth } = require('./useIsMobile');
const { supabase } = require('./supabase');
const { fichierVersJpegBase64 } = require('./imageUtils');
const { trouverGameId } = require('./nhlGameLookup');

function mockQuery(result) {
  const q = {
    select: () => q, eq: () => q, order: () => q, neq: () => q, is: () => q,
    single: () => Promise.resolve(result),
    maybeSingle: () => Promise.resolve(result),
    insert: () => q, update: () => q, delete: () => q,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return q;
}

const ACCOUNTS = [
  { id: 'acc-autre', user_id: 'u1', name: 'Épargne', kind: 'other', created_at: '2026-01-01', archived_at: null },
  { id: 'acc-betway', user_id: 'u1', name: 'Betway', kind: 'betway', created_at: '2026-01-02', archived_at: null },
];
const TRANSACTIONS = [
  { id: 'tx1', user_id: 'u1', account_id: 'acc-autre', type: 'deposit', amount: 500, occurred_on: '2026-01-01', note: null },
  { id: 'tx2', user_id: 'u1', account_id: 'acc-betway', type: 'deposit', amount: 200, occurred_on: '2026-01-02', note: null },
];
const PARIS = [];
const BETS_AUTO = [
  { id: 'b1', user_id: 'u1', account_id: 'acc-betway', bookmaker: 'Betway', mise: 50, cote: 2, statut: 'gagne', resultat: 50, verified_at: '2026-02-01', created_at: '2026-01-15', equipe: 'MTL', adversaire: 'TOR' },
];

function setupSupabase({ accounts = ACCOUNTS, transactions = TRANSACTIONS, paris = PARIS, betsAuto = BETS_AUTO } = {}) {
  supabase.from.mockImplementation((table) => {
    if (table === 'bankroll_accounts') return mockQuery({ data: accounts, error: null });
    if (table === 'bankroll_transactions') return mockQuery({ data: transactions, error: null });
    if (table === 'paris') return mockQuery({ data: paris, error: null });
    if (table === 'bets_auto') return mockQuery({ data: betsAuto, error: null });
    return mockQuery({ data: [], error: null });
  });
}

const noop = () => {};

beforeEach(() => {
  useIsMobile.mockReturnValue(false);
  useMinWidth.mockReturnValue(true);
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
  fichierVersJpegBase64.mockResolvedValue('data:image/jpeg;base64,xx');
  trouverGameId.mockResolvedValue(null);
  setupSupabase();
});

describe('vue d\'ensemble', () => {
  test('affiche la bankroll globale (somme des comptes) et une carte par compte', async () => {
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    // Épargne : 500 (depot) + 0 (aucun pari) = 500. Betway : 200 (depot) + 50 (profit) = 250.
    // Global = 750.
    await waitFor(() => expect(screen.getByText('$750.00')).toBeInTheDocument());
    expect(screen.getByText('Épargne')).toBeInTheDocument();
    expect(screen.getByText('Betway')).toBeInTheDocument();
    expect(screen.getByText('$500.00')).toBeInTheDocument();
    expect(screen.getByText('$250.00')).toBeInTheDocument();
  });

  test('etat vide quand l\'utilisateur n\'a aucun compte', async () => {
    setupSupabase({ accounts: [], transactions: [], betsAuto: [] });
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Ajoute ton premier compte')).toBeInTheDocument());
    expect(screen.getAllByText('+ Ajouter un compte').length).toBeGreaterThan(0);
  });

  test('clic sur une carte de compte ouvre la page de ce compte', async () => {
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByText('Paris récents')).toBeInTheDocument());
    expect(screen.getByText('Ajouter de l’argent')).toBeInTheDocument();
    expect(screen.getByText('Retirer')).toBeInTheDocument();
  });
});

describe('nouvel utilisateur (aucun compte -- plus de "Principal" auto-cree)', () => {
  beforeEach(() => {
    setupSupabase({ accounts: [], transactions: [], paris: [], betsAuto: [] });
  });

  test('total a 0$ et etat vide soigne avec la pilule "+ Ajouter un compte"', async () => {
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('$0.00')).toBeInTheDocument());
    expect(screen.getByText('Ajoute ton premier compte')).toBeInTheDocument();
    expect(screen.getAllByText('+ Ajouter un compte').length).toBeGreaterThan(0);
    // Aucune trace d'un compte "Principal" nulle part dans la page.
    expect(screen.queryByText('Principal')).not.toBeInTheDocument();
  });

  test('"+ Ajouter un compte" cree exactement le compte choisi par l\'utilisateur, jamais un "Principal" automatique', async () => {
    const insertedAccounts = [];
    supabase.from.mockImplementation((table) => {
      if (table === 'bankroll_accounts') {
        return {
          select: () => mockQuery({ data: insertedAccounts.map((p, i) => ({ id: `new-acc-${i}`, archived_at: null, ...p })), error: null }),
          insert: (payload) => {
            insertedAccounts.push(payload);
            return { select: () => ({ single: () => Promise.resolve({ data: { id: `new-acc-${insertedAccounts.length - 1}`, ...payload, archived_at: null }, error: null }) }) };
          },
        };
      }
      if (table === 'bankroll_transactions') return mockQuery({ data: [], error: null });
      if (table === 'paris') return mockQuery({ data: [], error: null });
      if (table === 'bets_auto') return mockQuery({ data: [], error: null });
      return mockQuery({ data: [], error: null });
    });

    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Ajoute ton premier compte')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('+ Ajouter un compte')[0]);
    await waitFor(() => expect(screen.getByText('Betway', { selector: 'button' })).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway', { selector: 'button' }));
    await waitFor(() => expect(screen.getByText('Créer le compte')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Créer le compte'));

    await waitFor(() => expect(insertedAccounts.length).toBe(1));
    expect(insertedAccounts[0].name).toBe('Betway');
    expect(insertedAccounts[0].name).not.toBe('Principal');
    await waitFor(() => expect(screen.getByText('Comptes')).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByText('Ajoute ton premier compte')).not.toBeInTheDocument());
  });

  test('"Mise-o-jeu+" cree un compte de kind \'mise_o_jeu\', place juste avant "Autre" dans la liste', async () => {
    const insertedAccounts = [];
    supabase.from.mockImplementation((table) => {
      if (table === 'bankroll_accounts') {
        return {
          select: () => mockQuery({ data: insertedAccounts.map((p, i) => ({ id: `new-acc-${i}`, archived_at: null, ...p })), error: null }),
          insert: (payload) => {
            insertedAccounts.push(payload);
            return { select: () => ({ single: () => Promise.resolve({ data: { id: `new-acc-${insertedAccounts.length - 1}`, ...payload, archived_at: null }, error: null }) }) };
          },
        };
      }
      if (table === 'bankroll_transactions') return mockQuery({ data: [], error: null });
      if (table === 'paris') return mockQuery({ data: [], error: null });
      if (table === 'bets_auto') return mockQuery({ data: [], error: null });
      return mockQuery({ data: [], error: null });
    });

    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Ajoute ton premier compte')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('+ Ajouter un compte')[0]);
    await waitFor(() => expect(screen.getByText('Mise-o-jeu+', { selector: 'button' })).toBeInTheDocument());

    // L'option "Mise-o-jeu+" precede immediatement le bouton "Autre" (dernier des sportsbooks
    // reconnus avant le bouton pointille, voir ACCOUNT_KIND_OPTIONS dans src/AddAccountBody.js).
    const boutons = screen.getAllByRole('button').filter(b => ['bet365', 'Betway', 'BET99', 'Sports Interaction', 'Mise-o-jeu+', 'Autre'].includes(b.textContent));
    expect(boutons[boutons.length - 2].textContent).toBe('Mise-o-jeu+');
    expect(boutons[boutons.length - 1].textContent).toBe('Autre');

    fireEvent.click(screen.getByText('Mise-o-jeu+', { selector: 'button' }));
    await waitFor(() => expect(screen.getByText('Créer le compte')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Créer le compte'));

    await waitFor(() => expect(insertedAccounts.length).toBe(1));
    expect(insertedAccounts[0].name).toBe('Mise-o-jeu+');
    expect(insertedAccounts[0].kind).toBe('mise_o_jeu');
  });
});

describe('page de compte', () => {
  async function ouvrirCompteBetway() {
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByText('Paris récents')).toBeInTheDocument());
  }

  test('affiche le solde du compte, disponible/en jeu, depots nets et le pari regle', async () => {
    await ouvrirCompteBetway();
    expect(screen.getByText('MTL vs TOR')).toBeInTheDocument();
    expect(screen.getAllByText('$250.00').length).toBeGreaterThan(0); // solde + disponible (aucun pari en attente)
  });

  test('le bouton retour revient a la vue d\'ensemble (pas a l\'accueil)', async () => {
    await ouvrirCompteBetway();
    fireEvent.click(screen.getAllByText('← Retour')[0]);
    await waitFor(() => expect(screen.getByText('Comptes')).toBeInTheDocument());
  });
});

describe('page de compte : nouvelle regle du solde (mise en cours deja retiree) + libelle partage', () => {
  test('solde = depot - mise en cours (pas depot complet), Total Staked inclut la mise en cours, meme libelle "Actif" + titre complet qu\'a l\'accueil', async () => {
    setupSupabase({
      accounts: [{ id: 'acc-betway', user_id: 'u1', name: 'Betway', kind: 'betway', created_at: '2026-01-02', archived_at: null }],
      transactions: [{ id: 'tx1', user_id: 'u1', account_id: 'acc-betway', type: 'deposit', amount: 50, occurred_on: '2026-01-02', note: null }],
      paris: [],
      betsAuto: [
        { id: 'b1', user_id: 'u1', account_id: 'acc-betway', bookmaker: 'Betway', mise: 50, cote: 1.8, statut: 'pending', joueur_nom: 'Alexandre Texier', stat_type: 'Goals', ligne: 1, created_at: '2026-02-01' },
      ],
    });
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByText('Paris récents')).toBeInTheDocument());

    // Solde = 50 (depot) - 50 (mise en cours) = 0$ -- la mise est deja retiree, pas seulement "en jeu" en plus.
    expect(screen.getAllByText('$0.00').length).toBeGreaterThan(0);
    // Total Staked doit refleter la mise en cours (ne plus afficher 0$ alors qu'un pari est en jeu)
    // -- apparait aussi dans "En jeu" et la sous-ligne du pari, donc plusieurs occurrences attendues.
    expect(screen.getAllByText('$50.00').length).toBeGreaterThanOrEqual(2);
    // Meme libelle de titre que l'accueil (joueur + ligne statistique, pas juste le nom).
    expect(screen.getByText('Alexandre Texier — Goals 1')).toBeInTheDocument();
    // Meme libelle de statut que l'accueil ("Actif"), plus jamais "En attente" ici.
    expect(screen.getByText('Actif')).toBeInTheDocument();
    expect(screen.queryByText('En attente')).not.toBeInTheDocument();
  });
});

describe('page de compte : mise en page responsive (>= 1024px grille, < 1024px liste ordonnee)', () => {
  const BLOCS = ['bank-block-hero', 'bank-block-money-buttons', 'bank-block-calendar', 'bank-block-recent-bets', 'bank-block-available-at-risk', 'bank-block-net-deposits', 'bank-block-stats'];

  function ordreBlocs(container) {
    return Array.from(container.querySelectorAll('[data-testid^="bank-block-"]')).map(el => el.getAttribute('data-testid'));
  }

  test('le bouton "+ Ajouter un pari" a une marge droite (16-24px) et ne chevauche plus Recent bets (plus de marge negative)', async () => {
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByTestId('bank-block-recent-bets')).toBeInTheDocument());

    const boutonAjouterPari = screen.getByText('+ Ajouter un pari'); // le <button> lui-meme
    const ligneBouton = boutonAjouterPari.parentElement; // le conteneur flex qui porte la marge
    const paddingRight = parseInt(ligneBouton.style.paddingRight, 10);
    expect(paddingRight).toBeGreaterThanOrEqual(16);
    expect(paddingRight).toBeLessThanOrEqual(24);
    const marginBottom = parseInt(ligneBouton.style.marginBottom, 10);
    expect(marginBottom).toBeGreaterThan(0); // jamais negatif (chevauchement avec Recent bets)
  });

  test('>= 1024px : en-tete seul en haut sur toute la largeur, hors de la grille 2 colonnes ; colonnes alignees en haut', async () => {
    useMinWidth.mockReturnValue(true); // >= 1024px pour CETTE page (seuil propre a AccountDetail)
    const { container } = render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByTestId('bank-block-hero')).toBeInTheDocument());

    const grille = container.querySelector('.bankroll-grid');
    expect(grille).not.toBeNull();
    // L'en-tete (Back/selecteur/...) n'est PAS un enfant de la grille : les deux colonnes
    // demarrent donc au meme niveau que la carte bankroll, pas a la hauteur de l'en-tete.
    expect(screen.getByTestId('bank-block-header').closest('.bankroll-grid')).toBeNull();
    const colonneGauche = grille.querySelector('.bankroll-main-col');
    const colonneDroite = grille.querySelector('.bankroll-side-col');
    expect(colonneGauche.contains(screen.getByTestId('bank-block-hero'))).toBe(true);
    expect(colonneDroite.contains(screen.getByTestId('bank-block-money-buttons'))).toBe(true);
    // Colonne gauche : carte bankroll, calendrier, paris recents (dans cet ordre).
    const gaucheOrdre = Array.from(colonneGauche.querySelectorAll('[data-testid^="bank-block-"]')).map(el => el.getAttribute('data-testid'));
    expect(gaucheOrdre).toEqual(['bank-block-hero', 'bank-block-calendar', 'bank-block-recent-bets']);
    // Colonne droite : depot/retrait, disponible/en jeu, depots nets, stats (dans cet ordre).
    const droiteOrdre = Array.from(colonneDroite.querySelectorAll('[data-testid^="bank-block-"]')).map(el => el.getAttribute('data-testid'));
    expect(droiteOrdre).toEqual(['bank-block-money-buttons', 'bank-block-available-at-risk', 'bank-block-net-deposits', 'bank-block-stats']);
  });

  test('< 1024px : ordre vertical exact des blocs (en-tete, bankroll, depot/retrait, calendrier, paris recents, disponible/en jeu, depots nets, stats)', async () => {
    useMinWidth.mockReturnValue(false); // < 1024px pour CETTE page
    const { container } = render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByTestId('bank-block-hero')).toBeInTheDocument());

    // Aucune grille 2 colonnes sous 1024px pour cette page.
    expect(container.querySelector('.bankroll-grid')).toBeNull();
    expect(ordreBlocs(container)).toEqual(['bank-block-header', ...BLOCS]);
  });

  test('< 1024px : la page porte la classe qui degage la barre de navigation flottante du bas', async () => {
    useMinWidth.mockReturnValue(false);
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByTestId('bank-block-stats')).toBeInTheDocument());

    const page = screen.getByTestId('bank-block-header').parentElement;
    expect(page.className).toBe('bankroll-account-mobile');
  });

  test('>= 1024px : la page n\'a pas besoin de ce degagement (pas de nav flottante en bas sur desktop), en-tete et grille partagent la meme marge horizontale', async () => {
    useMinWidth.mockReturnValue(true);
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByTestId('bank-block-stats')).toBeInTheDocument());

    const page = screen.getByTestId('bank-block-header').closest('.bankroll-page-shell');
    expect(page).not.toBeNull();
    expect(page.className).not.toMatch(/bankroll-account-mobile/);
    // L'en-tete et la grille sont tous deux des enfants DIRECTS du meme shell (meme marge
    // horizontale partagee) -- l'en-tete n'est toujours pas un enfant de la grille elle-meme.
    expect(screen.getByTestId('bank-block-header').closest('.bankroll-header-row').parentElement).toBe(page);
    expect(page.querySelector('.bankroll-grid').parentElement).toBe(page);
  });
});

describe('ajouter un pari depuis la page de compte', () => {
  test('le pari cree est rattache au compte courant meme si le formulaire ne fournit aucun compte (ordre du spread)', async () => {
    supabase.functions.invoke.mockResolvedValue({
      data: { data: { mise: 25, cote: 1.8, bookmaker: 'Betway', equipe: 'MTL', adversaire: 'TOR' } },
      error: null,
    });
    const insertedPayloads = [];
    supabase.from.mockImplementation((table) => {
      if (table === 'bankroll_accounts') return mockQuery({ data: ACCOUNTS, error: null });
      if (table === 'bankroll_transactions') return mockQuery({ data: TRANSACTIONS, error: null });
      if (table === 'paris') return mockQuery({ data: PARIS, error: null });
      if (table === 'bets_auto') {
        return {
          select: () => mockQuery({ data: BETS_AUTO, error: null }),
          insert: (payload) => {
            insertedPayloads.push(payload);
            return { select: () => ({ single: () => Promise.resolve({ data: { id: 'new-bet', ...payload }, error: null }) }) };
          },
        };
      }
      return mockQuery({ data: [], error: null });
    });

    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByText('+ Ajouter un pari')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Ajouter un pari'));
    const fileInput = document.querySelector('input[type="file"]');
    const fichier = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [fichier] } });

    await waitFor(() => expect(screen.getByText('Confirmer et enregistrer')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Confirmer et enregistrer'));

    await waitFor(() => expect(insertedPayloads.length).toBe(1));
    expect(insertedPayloads[0].account_id).toBe('acc-betway');
  });

  test('refuse une mise superieure au disponible du compte, avec un lien pour ajouter de l\'argent', async () => {
    // Disponible du compte Betway (fixture ACCOUNTS/TRANSACTIONS/BETS_AUTO) = 200 (depot) - 50
    // (mise du pari deja regle) + 100 (retourne, gagnant) = 250. Une mise de 9999 doit etre refusee.
    supabase.functions.invoke.mockResolvedValue({
      data: { data: { mise: 9999, cote: 1.8, bookmaker: 'Betway', equipe: 'MTL', adversaire: 'TOR' } },
      error: null,
    });
    const insertedPayloads = [];
    supabase.from.mockImplementation((table) => {
      if (table === 'bankroll_accounts') return mockQuery({ data: ACCOUNTS, error: null });
      if (table === 'bankroll_transactions') return mockQuery({ data: TRANSACTIONS, error: null });
      if (table === 'paris') return mockQuery({ data: PARIS, error: null });
      if (table === 'bets_auto') {
        return {
          select: () => mockQuery({ data: BETS_AUTO, error: null }),
          insert: (payload) => {
            insertedPayloads.push(payload);
            return { select: () => ({ single: () => Promise.resolve({ data: { id: 'new-bet', ...payload }, error: null }) }) };
          },
        };
      }
      return mockQuery({ data: [], error: null });
    });

    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByText('+ Ajouter un pari')).toBeInTheDocument());

    fireEvent.click(screen.getByText('+ Ajouter un pari'));
    const fileInput = document.querySelector('input[type="file"]');
    const fichier = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [fichier] } });

    await waitFor(() => expect(screen.getByText('Confirmer et enregistrer')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Confirmer et enregistrer'));

    await waitFor(() => expect(screen.getByText(/dépasse le disponible du compte/)).toBeInTheDocument());
    expect(insertedPayloads.length).toBe(0); // aucun enregistrement

    // Le lien ouvre directement la feuille de depot du compte.
    fireEvent.click(screen.getByText('Ajouter de l’argent', { selector: 'button' }));
    await waitFor(() => expect(screen.getByText(/Montant/)).toBeInTheDocument());
  });
});

describe('mobile', () => {
  test('une seule colonne, tuiles depot/retrait visibles', async () => {
    useIsMobile.mockReturnValue(true);
    useMinWidth.mockReturnValue(false);
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Betway'));
    await waitFor(() => expect(screen.getByText('Ajouter de l’argent')).toBeInTheDocument());
  });
});

// ===================== Fusion "Bets" -> section "My Bets" (20 decembre 2026) =====================
// L'ancien onglet de navigation "Bets" (src/Bets.js, anciennement BetsPage) vit desormais comme
// section de la vue d'ensemble Bankroll, juste sous "Comptes" -- plus de page/onglet dedie.

describe('section "My Bets" (fusion de l\'ancien onglet Bets)', () => {
  test('la section "Mes Paris" apparait sous "Comptes", avec le pari existant et le bouton "Ajouter un pari"', async () => {
    const { container } = render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Betway')).toBeInTheDocument());
    // MyBetsSection fait son propre chargement reseau, independant de celui de BankrollPage
    // (voir src/Bets.js) -- attendre son contenu specifiquement, pas seulement les comptes.
    await waitFor(() => expect(screen.getByText('Mes Paris')).toBeInTheDocument());

    expect(screen.getByText('MTL vs TOR')).toBeInTheDocument();
    expect(screen.getAllByText('Ajouter un pari').length).toBeGreaterThan(0);

    // Ordre dans le DOM : "Comptes" avant "Mes Paris" (juste en dessous, jamais au-dessus).
    const texte = container.textContent;
    expect(texte.indexOf('Comptes')).toBeLessThan(texte.indexOf('Mes Paris'));
  });

  test('"Ajouter un pari" depuis Bankroll declenche bien le flux d\'import (choix d\'une capture)', async () => {
    const { container } = render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);
    await waitFor(() => expect(screen.getByText('Mes Paris')).toBeInTheDocument());

    fireEvent.click(screen.getAllByText('Ajouter un pari')[0]);
    const fileInput = container.querySelector('input[type="file"]');
    expect(fileInput).toBeTruthy();

    const fichier = new File(['x'], 'bet.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [fichier] } });

    await waitFor(() => expect(screen.getByAltText('screenshot')).toBeInTheDocument());
  });

  test('masquer le solde (bouton unique, en-tete bankroll) masque aussi les comptes ET "My Bets" simultanement', async () => {
    render(<BankrollPage utilisateur={{ id: 'u1' }} onBack={noop} lang="fr" />);

    // Avant masquage : solde global et solde des comptes visibles en $, aucun point masque.
    // Attend aussi "Mes Paris" (chargement reseau independant, voir src/Bets.js) avant de
    // basculer, sinon le compte de points masques ci-dessous pourrait ignorer ce bloc.
    await waitFor(() => expect(screen.getByText('$750.00')).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText('Mes Paris')).toBeInTheDocument());
    expect(screen.getByText('$500.00')).toBeInTheDocument(); // carte Épargne
    expect(screen.getByText('$250.00')).toBeInTheDocument(); // carte Betway
    expect(screen.queryByLabelText('Montant masqué')).not.toBeInTheDocument();

    // Clic sur le bouton de l'en-tete bankroll (le premier dans le DOM) -- My Bets a son propre
    // bouton visible (comme avant la fusion) mais les DEUX pilotent la MEME preference partagee :
    // cliquer celui du haut doit aussi masquer My Bets, jamais besoin de cliquer les deux.
    fireEvent.click(screen.getAllByLabelText('Masquer le solde')[0]);

    expect(screen.queryByText('$750.00')).not.toBeInTheDocument();
    expect(screen.queryByText('$500.00')).not.toBeInTheDocument();
    expect(screen.queryByText('$250.00')).not.toBeInTheDocument();
    // Les 3 blocs (bankroll, comptes, My Bets) affichent desormais chacun des points masques.
    expect(screen.getAllByLabelText('Montant masqué').length).toBeGreaterThanOrEqual(3);
  });
});
