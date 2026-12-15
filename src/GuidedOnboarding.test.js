import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import GuidedOnboarding from './GuidedOnboarding';

// ===================== Parcours guide (guidedOnboarding, 16 decembre 2026) =====================
// Composant isole (pas de montage de App() ici -- voir src/AppGuidedOnboarding.test.js pour
// l'integration du drapeau/du badge admin). `window.Audio`/`speechSynthesis` sont supprimes dans
// beforeEach : src/onboardingVoice.js retombe alors sur le repli SILENCIEUX, qui appelle son
// callback `onEnd` de maniere SYNCHRONE -- ideal pour des tests deterministes qui n'ont pas besoin
// d'attendre une vraie lecture audio pour avancer de l'ecran d'accueil a l'etape 1 (voir
// src/onboardingVoice.test.js pour la couverture complete des 3 niveaux de repli).
jest.mock('./supabase', () => ({
  supabase: {
    rpc: jest.fn(),
    from: jest.fn(),
  },
}));
const { supabase } = require('./supabase');

const UTILISATEUR = { id: 'u1', email: 'alex@example.com' };

beforeEach(() => {
  jest.clearAllMocks();
  delete window.Audio;
  delete window.speechSynthesis;
  delete window.SpeechSynthesisUtterance;
  supabase.rpc.mockResolvedValue({ data: true, error: null }); // is_username_available
  supabase.from.mockImplementation(() => ({ upsert: jest.fn().mockResolvedValue({ error: null }) }));
});

function setup(props = {}) {
  const onComplete = jest.fn();
  const onLogout = jest.fn();
  const onOpenLegal = jest.fn();
  const utils = render(
    <GuidedOnboarding utilisateur={UTILISATEUR} lang="en" onComplete={onComplete} onLogout={onLogout} onOpenLegal={onOpenLegal} {...props} />
  );
  return { ...utils, onComplete, onLogout, onOpenLegal };
}

async function allerAEtape1() {
  fireEvent.click(screen.getByText('Get started'));
  await screen.findByText('What should we call you?');
}

function champsEtape1() {
  const champs = screen.getAllByRole('textbox');
  return { prenom: champs[0], nom: champs[1], pseudo: champs[2] };
}

async function remplirEtape1(valeurs = {}) {
  const { prenom, nom, pseudo } = champsEtape1();
  fireEvent.change(prenom, { target: { value: valeurs.prenom ?? 'Alex' } });
  fireEvent.change(nom, { target: { value: valeurs.nom ?? 'Tremblay' } });
  fireEvent.change(pseudo, { target: { value: valeurs.pseudo ?? 'alextremblay' } });
  if (valeurs.pseudo !== '') {
    await waitFor(() => expect(screen.getByText('Available')).toBeInTheDocument(), { timeout: 2000 });
  }
}

// ===================== Ecran d'accueil =====================

test('ecran d\'accueil : orbe, titre, bouton "Get started", interrupteur son, sous-titres toujours affiches', () => {
  setup();
  expect(screen.getByText("Let's build your Betrics")).toBeInTheDocument();
  expect(screen.getByText('Get started')).toBeInTheDocument();
  expect(screen.getByText('Sound on')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent("Welcome to Betrics. I'll help you set things up in about a minute.");
  // Pas de barre de progression ni de bouton Retour/Continuer sur l'accueil.
  expect(screen.queryByText('Back')).not.toBeInTheDocument();
});

test('"Get started" avance a l\'etape 1 (son coupe au prealable : pas de voix a attendre, juste le delai fixe)', async () => {
  setup();
  fireEvent.click(screen.getByText('Sound on'));
  fireEvent.click(screen.getByText('Get started'));
  await screen.findByText('What should we call you?', {}, { timeout: 3000 });
});

// ===================== Navigation : 5 etapes, barre de progression, Retour/Continuer =====================

test('navigation : Continuer desactive tant que l\'etape 1 n\'est pas valide, puis avance etape par etape avec Retour fonctionnel', async () => {
  setup();
  await allerAEtape1();
  expect(screen.getByText('Step 1 of 5')).toBeInTheDocument();
  const continuer = screen.getByText('Continue').closest('button');
  expect(continuer).toBeDisabled();

  await remplirEtape1();
  expect(continuer).not.toBeDisabled();
  fireEvent.click(continuer);
  await screen.findByText('Date of birth and location');
  expect(screen.getByText('Step 2 of 5')).toBeInTheDocument();

  fireEvent.click(screen.getByText('Back'));
  await screen.findByText('What should we call you?');
  expect(screen.getByText('Step 1 of 5')).toBeInTheDocument();
  // Les valeurs restent remplies (navigation en arriere, pas une reinitialisation).
  expect(champsEtape1().prenom.value).toBe('Alex');
});

test('derniere etape : le bouton affiche "Enter Betrics" (pas "Continue")', async () => {
  setup();
  await allerAEtape1();
  await remplirEtape1();
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Date of birth and location');
  const selects = document.querySelectorAll('select');
  fireEvent.change(selects[1], { target: { value: 'ON' } });
  const anneeAdulte = new Date().getFullYear() - 30;
  fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: `${anneeAdulte}-06-15` } });
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('How do you manage your bankroll today?');
  fireEvent.click(screen.getByText('I bet occasionally'));
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Odds and leagues');
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Last step');
  expect(screen.getByText('Enter Betrics')).toBeInTheDocument();
  expect(screen.queryByText('Continue')).not.toBeInTheDocument();
});

// ===================== Accessibilite clavier : Entree = Continuer =====================

test('accessibilite clavier : Entree sur l\'accueil demarre le parcours, Entree sur une etape valide avance', async () => {
  setup();
  fireEvent.keyDown(window, { key: 'Enter' });
  await screen.findByText('What should we call you?');

  await remplirEtape1();
  fireEvent.keyDown(window, { key: 'Enter' });
  await screen.findByText('Date of birth and location');
});

test('accessibilite clavier : Entree n\'avance PAS tant que l\'etape courante n\'est pas valide', async () => {
  setup();
  await allerAEtape1();
  fireEvent.keyDown(window, { key: 'Enter' });
  // Toujours sur l'etape 1 -- rien de rempli, Continuer reste desactive.
  expect(screen.getByText('What should we call you?')).toBeInTheDocument();
});

// ===================== Apercu en direct (prenom, pseudo) =====================

test('apercu en direct : le prenom tape a l\'etape 1 met a jour "Hello, {prenom}" immediatement', async () => {
  setup();
  await allerAEtape1();
  const preview = screen.getByTestId('go-preview');
  expect(preview).toHaveTextContent('Hello, there');
  fireEvent.change(champsEtape1().prenom, { target: { value: 'Mathilde' } });
  expect(preview).toHaveTextContent('Hello, Mathilde');
});

test('apercu en direct : le pseudo tape a l\'etape 1 apparait avec @ dans l\'apercu (menu avatar)', async () => {
  setup();
  await allerAEtape1();
  const preview = screen.getByTestId('go-preview');
  expect(preview).not.toHaveTextContent('@mathilde99');
  fireEvent.change(champsEtape1().pseudo, { target: { value: 'mathilde99' } });
  expect(preview).toHaveTextContent('@mathilde99');
});

test('apercu : donnees TOUJOURS etiquetees "Example", jamais presentees comme reelles', async () => {
  setup();
  await allerAEtape1();
  expect(screen.getByTestId('go-preview')).toHaveTextContent('Example');
});

// ===================== Regles d'age (etape 2) =====================

test('regle d\'age : moins de 18 ans en Alberta -> bloque, message clair, Continuer desactive', async () => {
  setup();
  await allerAEtape1();
  await remplirEtape1();
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Date of birth and location');

  const selects = document.querySelectorAll('select');
  fireEvent.change(selects[1], { target: { value: 'AB' } });
  const anneeMineur = new Date().getFullYear() - 17;
  fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: `${anneeMineur}-01-01` } });

  expect(screen.getByText('You must be at least 18 to use Betrics in your region.')).toBeInTheDocument();
  expect(screen.getByText('Continue').closest('button')).toBeDisabled();
});

test('regle d\'age : 18 ans pile en Alberta -> autorise (Continuer actif)', async () => {
  setup();
  await allerAEtape1();
  await remplirEtape1();
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Date of birth and location');

  const selects = document.querySelectorAll('select');
  fireEvent.change(selects[1], { target: { value: 'AB' } });
  const anneeDix8Ans = new Date().getFullYear() - 18;
  fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: `${anneeDix8Ans}-01-01` } });

  expect(screen.queryByText(/must be at least/)).not.toBeInTheDocument();
  expect(screen.getByText('Continue').closest('button')).not.toBeDisabled();
});

test('regle d\'age : 18 ans en Ontario (minimum 19 hors QC/AB/MB) -> toujours bloque', async () => {
  setup();
  await allerAEtape1();
  await remplirEtape1();
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Date of birth and location');

  const selects = document.querySelectorAll('select');
  fireEvent.change(selects[1], { target: { value: 'ON' } });
  const anneeDix8Ans = new Date().getFullYear() - 18;
  fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: `${anneeDix8Ans}-01-01` } });

  expect(screen.getByText('You must be at least 19 to use Betrics in your region.')).toBeInTheDocument();
});

test('mention de jeu responsable visible a l\'etape 2', async () => {
  setup();
  await allerAEtape1();
  await remplirEtape1();
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Date of birth and location');
  // Affichee a la fois dans le formulaire ET dans l'apercu (qui reste coherent avec l'etape
  // courante, voir PreviewDashboard) -- jamais absente des deux.
  expect(screen.getAllByText('18+ · Gambling awareness').length).toBeGreaterThanOrEqual(1);
});

// ===================== Etape 5 : telephone, consentement =====================

async function allerAEtape5() {
  await allerAEtape1();
  await remplirEtape1();
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Date of birth and location');
  const selects = document.querySelectorAll('select');
  fireEvent.change(selects[1], { target: { value: 'ON' } });
  const anneeAdulte = new Date().getFullYear() - 30;
  fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: `${anneeAdulte}-06-15` } });
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('How do you manage your bankroll today?');
  fireEvent.click(screen.getByText('I bet occasionally'));
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Odds and leagues');
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Last step');
}

test('etape 5 : courriel prerempli et non modifiable, telephone optionnel vide par defaut valide', async () => {
  setup();
  await allerAEtape5();
  const courriel = screen.getByDisplayValue('alex@example.com');
  expect(courriel).toBeDisabled();
  expect(screen.getByText('Enter Betrics').closest('button')).not.toBeDisabled();
});

test('etape 5 : telephone invalide -> message d\'erreur, "Enter Betrics" desactive', async () => {
  setup();
  await allerAEtape5();
  const telephone = screen.getByPlaceholderText('+1 555 123 4567');
  fireEvent.change(telephone, { target: { value: '12345' } });
  expect(screen.getByText('Invalid phone format.')).toBeInTheDocument();
  expect(screen.getByText('Enter Betrics').closest('button')).toBeDisabled();
});

test('etape 5 : telephone valide (E.164, avec espaces de saisie) -> accepte, bouton actif', async () => {
  setup();
  await allerAEtape5();
  const telephone = screen.getByPlaceholderText('+1 555 123 4567');
  fireEvent.change(telephone, { target: { value: '+1 555 123 4567' } });
  expect(screen.queryByText('Invalid phone format.')).not.toBeInTheDocument();
  expect(screen.getByText('Enter Betrics').closest('button')).not.toBeDisabled();
});

test('etape 5 : case "J\'accepte de recevoir des courriels" DECOCHEE par defaut (LCAP/CASL)', async () => {
  setup();
  await allerAEtape5();
  expect(screen.getByRole('checkbox')).not.toBeChecked();
});

test('etape 5 : lien vers la politique de confidentialite', async () => {
  const { onOpenLegal } = setup();
  await allerAEtape5();
  fireEvent.click(screen.getByText('Privacy policy'));
  expect(onOpenLegal).toHaveBeenCalledWith('privacy');
});

// ===================== Soumission finale =====================

test('soumission : ecrit tous les champs sur profiles (bankroll_style, marketing_consent inclus), onboarding_completed=true', async () => {
  const upsertSpy = jest.fn().mockResolvedValue({ error: null });
  supabase.from.mockImplementation(() => ({ upsert: upsertSpy }));
  const { onComplete } = setup();
  await allerAEtape5();
  fireEvent.click(screen.getByRole('checkbox')); // accepte les courriels marketing
  fireEvent.click(screen.getByText('Enter Betrics'));

  await waitFor(() => expect(upsertSpy).toHaveBeenCalled());
  const payload = upsertSpy.mock.calls[0][0];
  expect(payload).toMatchObject({
    id: 'u1', first_name: 'Alex', last_name: 'Tremblay', username: 'alextremblay',
    country: 'CA', region: 'ON', bankroll_style: 'casual', odds_format: 'decimal',
    onboarding_completed: true, marketing_consent: true,
  });
  expect(payload.profile_completed_at).toBeTruthy();
  expect(payload.marketing_consent_at).toBeTruthy();
  await waitFor(() => expect(onComplete).toHaveBeenCalled());
});

// ===================== Repli de la voix (integration composant) =====================
// Couverture complete des 3 niveaux dans src/onboardingVoice.test.js -- ici, seulement la preuve
// que GuidedOnboarding appelle bien le module avec la bonne cle/le bon texte a chaque etape.

test('voix : fichier mp3 absent -> bascule sur window.speechSynthesis avec le texte exact de l\'etape', async () => {
  window.Audio = function MockAudio() {
    this.addEventListener = (evt, fn) => { if (evt === 'error') setTimeout(fn, 0); };
    this.play = () => undefined;
    this.pause = () => {};
  };
  const speak = jest.fn();
  window.speechSynthesis = { speak, cancel: jest.fn() };
  window.SpeechSynthesisUtterance = function MockUtterance(text) { this.text = text; };

  setup();
  fireEvent.click(screen.getByText('Get started'));
  await waitFor(() => expect(speak).toHaveBeenCalled());
  expect(speak.mock.calls[0][0].text).toBe("Welcome to Betrics. I'll help you set things up in about a minute.");
});

test('voix : ni mp3 ni speechSynthesis -> silencieux, l\'ecran d\'accueil ne plante pas et avance quand meme', async () => {
  // beforeEach a deja supprime window.Audio/speechSynthesis -- confirme juste l'absence de crash
  // et l'avancee automatique (deja exercee par d'autres tests, verifie explicitement ici).
  setup();
  expect(() => fireEvent.click(screen.getByText('Get started'))).not.toThrow();
  await screen.findByText('What should we call you?');
});
