import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import GuidedOnboarding from './GuidedOnboarding';

// ===================== Parcours guide -- mobile (refonte du 16 decembre 2026, Partie A) =========
// Fichier dedie (jest.mock statique de useIsMobile, meme convention que
// src/poolVisuals.flagOff.test.js). Mobile monte desormais le VRAI src/Home.js comme le bureau
// (src/GuidedOnboarding.test.js) -- plus de carte compacte repliable : toujours visible, sans
// bouton "+". Couvre aussi les specificites mobile de la Partie A (titre deux tons, bouton Retour
// rond, pas de grande carte autour du formulaire).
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
    insert: jest.fn().mockResolvedValue({ error: null }),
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

// Les titres d'etape sont rendus en deux tons sur mobile (voir titreDeuxTons dans
// src/GuidedOnboarding.js, `<span>` separes) -- un texte exact classique ne matche plus un titre
// coupe en deux elements, d'ou ce matcher par contenu textuel complet du titre.
function parTitre(texte) {
  return (_, element) => element?.tagName === 'H2' && element.textContent === texte;
}

// Plus d'ecran d'accueil (supprime le 22 decembre 2026) -- demarre directement sur la question 1.
async function allerAEtape1() {
  await screen.findByText(parTitre('What should we call you?'));
}

// ===================== Apercu : vrai dashboard, toujours visible =====================

test('mobile : le vrai dashboard (src/Home.js) est monte directement, toujours visible, aucun bouton pour le deplier/replier', async () => {
  setup();
  await allerAEtape1();
  const apercu = screen.getByTestId('go2-preview-mobile');
  expect(apercu).toBeInTheDocument();
  expect(apercu).toHaveTextContent('Bankroll');
  expect(apercu).toHaveTextContent('Example');
  expect(screen.queryByRole('button', { name: /Example/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '+' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { expanded: false })).not.toBeInTheDocument();
});

test('mobile : l\'apercu est place SOUS le formulaire (pas au-dessus)', async () => {
  setup();
  await allerAEtape1();
  const apercu = screen.getByTestId('go2-preview-mobile');
  const champPrenom = screen.getAllByRole('textbox')[0];
  // eslint-disable-next-line no-bitwise
  expect(champPrenom.compareDocumentPosition(apercu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('mobile : le prenom tape se reflete en direct dans le vrai dashboard (pas besoin de deplier quoi que ce soit)', async () => {
  setup();
  await allerAEtape1();
  const apercu = screen.getByTestId('go2-preview-mobile');
  expect(apercu).toHaveTextContent('there');
  fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Mathilde' } });
  expect(apercu).toHaveTextContent('Mathilde');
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
  await screen.findByText(parTitre('Date of birth and location'));
});

// ===================== Partie A : lisibilite, pas de grande carte, barre flottante mobile ======

test('mobile : le titre de chaque etape est rendu en deux tons (blanc pur + blanc attenue)', async () => {
  setup();
  await allerAEtape1();
  const titre = screen.getByText('What should we call you?'.split(' ')[0], { selector: '.go2-title-strong' });
  expect(titre).toBeInTheDocument();
  expect(document.querySelector('.go2-title-muted')).toBeInTheDocument();
});

test('mobile : pas de grande carte autour du formulaire (le panneau de l\'etape n\'a pas de fond propre en CSS, voir index.css)', async () => {
  setup();
  await allerAEtape1();
  // Le panneau existe toujours (structure), seule son habillage visuel "carte" est retire par la
  // media query mobile de src/index.css -- verifie juste que la classe/structure attendue par
  // cette regle CSS est bien presente (le rendu visuel lui-meme n'est pas testable par jsdom).
  expect(document.querySelector('.go2-panel')).toBeInTheDocument();
});

test('mobile : la barre flottante affiche un bouton Retour rond (icone) plutot que le texte "Back"', async () => {
  setup();
  await allerAEtape1();
  const retour = screen.getByRole('button', { name: 'Back' });
  expect(retour).toHaveClass('go2-btn-back-round');
  expect(retour).not.toHaveTextContent('Back');
});

test('mobile : le bouton Continuer est rendu en pastille (go2-btn-pill)', async () => {
  setup();
  await allerAEtape1();
  const champs = screen.getAllByRole('textbox');
  fireEvent.change(champs[0], { target: { value: 'Alex' } });
  fireEvent.change(champs[1], { target: { value: 'Tremblay' } });
  fireEvent.change(champs[2], { target: { value: 'alextremblay' } });
  await waitFor(() => expect(screen.getByText('Available')).toBeInTheDocument(), { timeout: 2000 });
  expect(screen.getByText('Continue').closest('button')).toHaveClass('go2-btn-pill');
});
