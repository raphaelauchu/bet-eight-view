import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import GuidedOnboarding, { isValidEmail } from './GuidedOnboarding';
import { readGuidedOnboardingAnswers } from './guidedOnboardingStorage';

// ===================== Parcours guide -- refonte premium (16 decembre 2026) =====================
// Composant isole (desktop par defaut -- jsdom simule une largeur >=768px, voir
// src/GuidedOnboarding.mobile.test.js pour l'apercu compact mobile). Fonctionne SANS compte
// (utilisateur=null) : les reponses des etapes 1-4 restent en localStorage (Loi 25), jamais
// envoyees au serveur avant la creation reelle du compte. Voir src/AppGuidedOnboarding.test.js
// pour l'integration complete (route /commencer, accueil public, drapeau).
jest.mock('./supabase', () => ({
  supabase: {
    rpc: jest.fn(),
    from: jest.fn(),
    auth: { signUp: jest.fn(), signInWithOAuth: jest.fn(), verifyOtp: jest.fn(), resend: jest.fn() },
  },
}));
const { supabase } = require('./supabase');

// Capture des lignes "inserees" par table (user_bookmakers/bankroll_accounts, voir
// src/guidedOnboardingStorage.js:ecrireBookmakersChoisis) -- remis a zero avant chaque test.
let insertedRows;

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  insertedRows = { user_bookmakers: [], bankroll_accounts: [] };
  supabase.rpc.mockResolvedValue({ data: true, error: null }); // is_username_available
  supabase.from.mockImplementation((table) => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: null }) }) }),
    upsert: jest.fn().mockResolvedValue({ error: null }),
    insert: jest.fn((payload) => {
      (insertedRows[table] || (insertedRows[table] = [])).push(payload);
      return Promise.resolve({ error: null });
    }),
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

// Plus d'ecran d'accueil separe (supprime le 22 decembre 2026) -- le composant demarre
// directement sur l'etape 1, ce "helper" attend simplement que l'effet d'initialisation
// (localStorage/profil) se soit resolu. Garde le MEME nom qu'avant pour ne pas devoir toucher
// chacun des tres nombreux appels existants plus bas.
async function allerAEtape1() {
  await screen.findByText('What should we call you?');
}

function champsEtape1() {
  const champs = screen.getAllByRole('textbox');
  return { prenom: champs[0], nom: champs[1], pseudo: champs[2] };
}

async function remplirEtape1() {
  const { prenom, nom, pseudo } = champsEtape1();
  fireEvent.change(prenom, { target: { value: 'Alex' } });
  fireEvent.change(nom, { target: { value: 'Tremblay' } });
  fireEvent.change(pseudo, { target: { value: 'alextremblay' } });
  await waitFor(() => expect(screen.getByText('Available')).toBeInTheDocument(), { timeout: 2000 });
}

// Amene et S'ARRETE a l'etape 3 (bookmakers), region Ontario par defaut (CA/ON).
async function allerAEtape3() {
  await allerAEtape1();
  await remplirEtape1();
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Date of birth and location');
  const selects = document.querySelectorAll('select');
  fireEvent.change(selects[1], { target: { value: 'ON' } });
  const anneeAdulte = new Date().getFullYear() - 30;
  fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: `${anneeAdulte}-06-15` } });
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Where do you bet?');
}

// Coche les bookmakers fournis (doivent etre visibles dans la grille par defaut) puis continue
// vers l'etape 4.
async function allerAEtape4(bookmakersACocher = []) {
  await allerAEtape3();
  for (const nom of bookmakersACocher) fireEvent.click(screen.getByText(nom));
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Odds and leagues');
}

async function allerAEtape5(bookmakersACocher = []) {
  await allerAEtape4(bookmakersACocher);
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Create your account');
}

// ===================== Plus d'ecran d'accueil =====================

test('demarre directement sur la question 1 (identite) -- aucun ecran d\'accueil, aucun bouton Google ici, AUCUNE pastille/interrupteur de son', async () => {
  setup();
  await screen.findByText('What should we call you?');
  expect(screen.queryByText("Let's build your Betrics")).not.toBeInTheDocument();
  expect(screen.queryByText('Get started')).not.toBeInTheDocument();
  expect(screen.queryByText('Continue with Google')).not.toBeInTheDocument();
  expect(screen.queryByText('Sound on')).not.toBeInTheDocument();
  expect(screen.queryByText('Sound off')).not.toBeInTheDocument();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('barre de progression : 5 etapes, la question 1 est deja la premiere (segment 1 rempli)', async () => {
  setup();
  await screen.findByText('What should we call you?');
  const barre = screen.getByRole('progressbar');
  expect(barre).toHaveAttribute('aria-valuemin', '1');
  expect(barre).toHaveAttribute('aria-valuemax', '5');
  expect(barre).toHaveAttribute('aria-valuenow', '1');
});

test('"Back" sur la question 1 (pre-compte) ramene a la landing (onBackToHome)', async () => {
  const onBackToHome = jest.fn();
  setup({ onBackToHome });
  await screen.findByText('What should we call you?');
  fireEvent.click(screen.getByText('Back'));
  expect(onBackToHome).toHaveBeenCalledTimes(1);
});

test('"Back" sur la question 1 : sans onBackToHome fourni, ne plante pas et reste sur la question 1', async () => {
  setup();
  await screen.findByText('What should we call you?');
  fireEvent.click(screen.getByText('Back'));
  expect(screen.getByText('What should we call you?')).toBeInTheDocument();
});

// ===================== Aucun son joue =====================

test('aucun son ne joue a aucun moment du parcours (voix mise de cote)', async () => {
  const audioSpy = jest.fn();
  window.Audio = function MockAudio(...args) { audioSpy(...args); };
  setup();
  await allerAEtape5();
  expect(audioSpy).not.toHaveBeenCalled();
  delete window.Audio;
});

// ===================== Apercu = vrai Home + vraie navigation, donnees d'exemple =====================

test('apercu : le vrai composant Home est monte (pas une maquette), donnees etiquetees "Example"', async () => {
  setup();
  await allerAEtape1();
  const apercu = screen.getByTestId('go2-preview-desktop');
  expect(apercu).toHaveTextContent('Example');
  // Carte bankroll du vrai src/Home.js (texte propre au composant reel, jamais ecrit a la main
  // dans une maquette) -- confirme que c'est bien HomeDashboard qui est rendu.
  expect(apercu).toHaveTextContent('Bankroll');
});

test('apercu en direct : le prenom tape a l\'etape 1 met a jour "Hello, {prenom}" immediatement dans le vrai Home', async () => {
  setup();
  await allerAEtape1();
  const apercu = screen.getByTestId('go2-preview-desktop');
  // Nom du vrai src/Home.js:GreetingBanner ("Good morning/afternoon/evening" + le nom, deux
  // elements distincts) -- "there" est le repli par defaut de Home.js quand aucun prenom n'est
  // encore connu.
  expect(apercu).toHaveTextContent('there');
  fireEvent.change(champsEtape1().prenom, { target: { value: 'Mathilde' } });
  expect(apercu).toHaveTextContent('Mathilde');
});

test('apercu en direct : le pseudo tape a l\'etape 1 apparait avec @ dans le menu avatar de la vraie navigation', async () => {
  setup();
  await allerAEtape1();
  const apercu = screen.getByTestId('go2-preview-desktop');
  fireEvent.change(champsEtape1().pseudo, { target: { value: 'mathilde99' } });
  expect(apercu).toHaveTextContent('@mathilde99');
});

// ===================== Navigation =====================

test('navigation : Continuer desactive tant que l\'etape 1 n\'est pas valide, puis avance, Retour fonctionne', async () => {
  setup();
  await allerAEtape1();
  const continuer = screen.getByText('Continue').closest('button');
  expect(continuer).toBeDisabled();
  await remplirEtape1();
  expect(continuer).not.toBeDisabled();
  fireEvent.click(continuer);
  await screen.findByText('Date of birth and location');
  fireEvent.click(screen.getByText('Back'));
  await screen.findByText('What should we call you?');
  expect(champsEtape1().prenom.value).toBe('Alex');
});

test('accessibilite clavier : Entree avance quand l\'etape est valide', async () => {
  setup();
  await allerAEtape1();
  await remplirEtape1();
  fireEvent.keyDown(window, { key: 'Enter' });
  await screen.findByText('Date of birth and location');
});

// ===================== Blocage d'age AVANT tout compte =====================

test('blocage d\'age : moins de 18 ans en Alberta -- bloque le parcours AVANT la moindre creation de compte', async () => {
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
  // Aucun appel reseau declenche par le simple fait de taper une date bloquante.
  expect(supabase.auth.signUp).not.toHaveBeenCalled();
});

// ===================== Etape 5 (pas de compte) : courriel + mot de passe =====================

test('etape 5 (courriel) : mot de passe tres faible (< 8 caracteres) bloque la creation', async () => {
  setup();
  await allerAEtape5();
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'abc' } });
  expect(screen.getByText('Very weak password')).toBeInTheDocument();
  expect(screen.getByText('Add more words, numbers, or length.')).toBeInTheDocument();
  expect(screen.getByText('Create my account').closest('button')).toBeDisabled();
});

test('etape 5 (courriel) : mot de passe courant (dictionnaire) reste faible malgre 8+ caracteres', async () => {
  setup();
  await allerAEtape5();
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
  expect(screen.getByText('Very weak password')).toBeInTheDocument();
  expect(screen.getByText('Create my account').closest('button')).toBeDisabled();
});

test('etape 5 (courriel) : mot de passe correct (8+ caracteres, 2 classes) debloque la creation', async () => {
  setup();
  await allerAEtape5();
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'tigre9chat' } });
  expect(screen.getByText('Decent password')).toBeInTheDocument();
  expect(screen.getByText('Create my account').closest('button')).not.toBeDisabled();
});

test('etape 5 (courriel) : bouton afficher/masquer le mot de passe, autocomplete=new-password', async () => {
  setup();
  await allerAEtape5();
  const champ = screen.getByLabelText('Password');
  fireEvent.change(champ, { target: { value: 'tigre9chat' } });
  expect(champ).toHaveAttribute('type', 'password');
  expect(champ).toHaveAttribute('autoComplete', 'new-password');
  fireEvent.click(screen.getByText('Show'));
  expect(champ).toHaveAttribute('type', 'text');
  fireEvent.click(screen.getByText('Hide'));
  expect(champ).toHaveAttribute('type', 'password');
});

test('etape 5 (courriel) : telephone invalide -- bloque la creation, mais n\'affiche l\'erreur qu\'apres le blur', async () => {
  setup();
  await allerAEtape5();
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'tigre9chat' } });
  const champTelephone = screen.getByPlaceholderText('(514) 555-0123');
  fireEvent.change(champTelephone, { target: { value: '12345' } });
  // Pendant la frappe : pas encore d'erreur affichee.
  expect(screen.queryByText('Enter your number with the area code, e.g. 514 555 0123.')).not.toBeInTheDocument();
  expect(screen.getByText('Create my account').closest('button')).toBeDisabled();
  fireEvent.blur(champTelephone);
  expect(screen.getByText('Enter your number with the area code, e.g. 514 555 0123.')).toBeInTheDocument();
});

test('etape 5 (courriel) : telephone valide (formats courants) debloque la creation, formate en direct', async () => {
  setup();
  await allerAEtape5();
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'tigre9chat' } });
  const champTelephone = screen.getByPlaceholderText('(514) 555-0123');
  fireEvent.change(champTelephone, { target: { value: '5147050399' } });
  expect(champTelephone.value).toBe('(514) 705-0399');
  expect(screen.getByText('Create my account').closest('button')).not.toBeDisabled();
});

test('etape 5 (courriel) : champ telephone vide -- inscription reussit sans bloquer', async () => {
  supabase.auth.signUp.mockResolvedValue({ data: { session: {}, user: { id: 'u1' } }, error: null });
  const { onComplete } = setup();
  await allerAEtape5();
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'tigre9chat' } });
  expect(screen.getByText('Create my account').closest('button')).not.toBeDisabled();
  fireEvent.click(screen.getByText('Create my account'));
  await waitFor(() => expect(onComplete).toHaveBeenCalled());
});

test('etape 5 (courriel) : case de consentement DECOCHEE par defaut', async () => {
  setup();
  await allerAEtape5();
  expect(screen.getByRole('checkbox')).not.toBeChecked();
});

// ===================== Donnees locales : persistance + effacement =====================

test('donnees locales : les reponses sont persistees en localStorage au fil de la saisie (Loi 25, rien envoye avant la creation du compte)', async () => {
  setup();
  await allerAEtape1();
  fireEvent.change(champsEtape1().prenom, { target: { value: 'Alex' } });
  await waitFor(() => expect(readGuidedOnboardingAnswers()?.firstName).toBe('Alex'));
  expect(supabase.auth.signUp).not.toHaveBeenCalled();
});

test('donnees locales : effacees des que le profil est enregistre (compte cree avec session immediate)', async () => {
  supabase.auth.signUp.mockResolvedValue({ data: { session: {}, user: { id: 'u1' } }, error: null });
  const { onComplete } = await (async () => { const u = setup(); await allerAEtape5(); return u; })();
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'tigre9chat' } });
  fireEvent.click(screen.getByText('Create my account'));
  await waitFor(() => expect(onComplete).toHaveBeenCalled());
  expect(readGuidedOnboardingAnswers()).toBeNull();
});

// ===================== Verification du courriel par code (19 decembre 2026) =====================

async function creerCompteEtArriverAuCode() {
  supabase.auth.signUp.mockResolvedValue({ data: { session: null, user: { id: 'u1' } }, error: null });
  setup();
  await allerAEtape5();
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'tigre9chat' } });
  fireEvent.click(screen.getByText('Create my account'));
  await screen.findByText('Enter the code');
}

test('creation de compte sans session immediate : affiche l\'ecran "Entre le code", garde les reponses locales', async () => {
  await creerCompteEtArriverAuCode();
  expect(screen.getByText('alex@example.com')).toBeInTheDocument();
  // Reponses de profil toujours en localStorage -- src/App.js les applique a la premiere connexion.
  expect(readGuidedOnboardingAnswers()).not.toBeNull();
  expect(readGuidedOnboardingAnswers().firstName).toBe('Alex');
});

test('code correct : verifyOtp(type signup) puis ecrit le profil et termine, efface le localStorage', async () => {
  await creerCompteEtArriverAuCode();
  supabase.auth.verifyOtp.mockResolvedValue({ data: { session: {}, user: { id: 'u1' } }, error: null });
  fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '123456' } });
  fireEvent.click(screen.getByText('Verify'));
  await waitFor(() => expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({ email: 'alex@example.com', token: '123456', type: 'signup' }));
  await waitFor(() => expect(readGuidedOnboardingAnswers()).toBeNull());
});

test('code incorrect : message d\'erreur clair, reste sur l\'ecran de code', async () => {
  await creerCompteEtArriverAuCode();
  supabase.auth.verifyOtp.mockResolvedValue({ data: null, error: { message: 'Token has expired or is invalid' } });
  fireEvent.change(screen.getByPlaceholderText('123456'), { target: { value: '000000' } });
  fireEvent.click(screen.getByText('Verify'));
  await screen.findByText('Incorrect or expired code.');
  expect(screen.getByText('Enter the code')).toBeInTheDocument();
});

test('renvoi du code : bloque pendant le delai de 60s (bouton absent)', async () => {
  await creerCompteEtArriverAuCode();
  expect(screen.getByText('Resend in 60s')).toBeInTheDocument();
  expect(screen.queryByText('Resend code')).not.toBeInTheDocument();
});

test('renvoi du code : une fois le delai ecoule, appelle resend(type signup) et relance le compte a rebours', async () => {
  // Reprend deja a l'etape 5 (reponses locales completes) : evite le debounce reel de
  // useUsernameAvailability sur l'etape 1, pour pouvoir passer en horloge simulee des le debut
  // du test sans melanger timers reels/simules sur un AUTRE minuteur que celui du renvoi.
  window.localStorage.setItem('betrics_guided_onboarding_pending_v1', JSON.stringify({
    firstName: 'Alex', lastName: 'Tremblay', username: 'alextremblay', country: 'CA', region: 'ON',
    birthDate: '1995-06-15', bookmakers: [], oddsFormat: 'decimal', phone: '', marketingConsent: false,
  }));
  supabase.auth.signUp.mockResolvedValue({ data: { session: null, user: { id: 'u1' } }, error: null });
  jest.useFakeTimers();
  setup();
  await screen.findByText('Create your account');
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'tigre9chat' } });
  fireEvent.click(screen.getByText('Create my account'));
  await screen.findByText('Enter the code');

  act(() => { jest.advanceTimersByTime(60000); });
  expect(screen.getByText('Resend code')).toBeInTheDocument();
  jest.useRealTimers();

  supabase.auth.resend.mockResolvedValue({ error: null });
  fireEvent.click(screen.getByText('Resend code'));
  await waitFor(() => expect(supabase.auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'alex@example.com' }));
  await screen.findByText('New code sent.');
  expect(screen.getByText('Resend in 60s')).toBeInTheDocument();
});

test('saisie du code : filtre les caracteres non numeriques, plafonne a 6 chiffres', async () => {
  await creerCompteEtArriverAuCode();
  const champ = screen.getByPlaceholderText('123456');
  fireEvent.change(champ, { target: { value: 'ab12cd34ef' } });
  expect(champ.value).toBe('1234');
  expect(champ).toHaveAttribute('autoComplete', 'one-time-code');
  expect(champ).toHaveAttribute('inputMode', 'numeric');
});

// ===================== Chemin Google : deja authentifie, SANS etape mot de passe =====================

test('chemin Google (deja authentifie, profil incomplet) : reprend a l\'etape manquante, PAS d\'etape mot de passe', async () => {
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({
      data: { first_name: 'Alex', last_name: 'Tremblay', username: 'alextremblay', country: 'CA', region: 'ON', birth_date: '1995-06-15', bankroll_style: 'casual', odds_format: 'decimal', phone: null, marketing_consent: false },
      error: null,
    }) }) }),
    upsert: jest.fn().mockResolvedValue({ error: null }),
  }));
  const UTILISATEUR = { id: 'u1', email: 'alex@gmail.com', user_metadata: { given_name: 'Alex', family_name: 'Tremblay' } };
  setup({ utilisateur: UTILISATEUR });
  // Toutes les etapes 1-4 sont deja completes dans le profil -- reprend directement a l'etape 5.
  await screen.findByText('Last step');
  // Courriel affiche en lecture seule (deja connu, compte deja authentifie) -- PAS de champ
  // mot de passe ni de bouton Google (plus besoin, deja authentifie).
  expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
  expect(screen.queryByText('Continue with Google')).not.toBeInTheDocument();
  const courriel = screen.getByDisplayValue('alex@gmail.com');
  expect(courriel).toBeDisabled();
  expect(screen.getByText('Enter Betrics')).toBeInTheDocument();
});

test('chemin Google (deja authentifie, profil VRAIMENT incomplet) : reprend a l\'etape qui manque (ici l\'etape 1, pre-remplie par les metadonnees Google)', async () => {
  const UTILISATEUR = { id: 'u2', email: 'nouveau@gmail.com', user_metadata: { given_name: 'Sam', family_name: 'Roy' } };
  setup({ utilisateur: UTILISATEUR });
  await screen.findByText('What should we call you?');
  const champs = screen.getAllByRole('textbox');
  expect(champs[0].value).toBe('Sam');
  expect(champs[1].value).toBe('Roy');
});

test('utilisateur deja authentifie : termine en ecrivant directement sur profiles (pas de localStorage necessaire)', async () => {
  const upsertSpy = jest.fn().mockResolvedValue({ error: null });
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({
      data: { first_name: 'Alex', last_name: 'Tremblay', username: 'alextremblay', country: 'CA', region: 'ON', birth_date: '1995-06-15', bankroll_style: 'casual', odds_format: 'decimal', phone: null, marketing_consent: false },
      error: null,
    }) }) }),
    upsert: upsertSpy,
  }));
  const UTILISATEUR = { id: 'u1', email: 'alex@gmail.com' };
  const { onComplete } = setup({ utilisateur: UTILISATEUR });
  await screen.findByText('Last step');
  fireEvent.click(screen.getByText('Enter Betrics'));
  await waitFor(() => expect(upsertSpy).toHaveBeenCalledWith(expect.objectContaining({
    id: 'u1', onboarding_completed: true,
  })));
  expect(upsertSpy.mock.calls[0][0]).not.toHaveProperty('bankroll_style');
  await waitFor(() => expect(onComplete).toHaveBeenCalled());
});

// ===================== Etape 3 : bookmakers (remplace l'ancienne etape "style de bankroll") =====

test('bookmakers : grille par defaut filtree par province (Ontario) -- PROLINE+ visible, Mise-o-jeu+ (Quebec) absent', async () => {
  setup();
  await allerAEtape3();
  expect(screen.getByText('PROLINE+')).toBeInTheDocument();
  expect(screen.queryByText('Mise-o-jeu+')).not.toBeInTheDocument();
});

test('bookmakers : grille par defaut filtree par Etat americain (New Jersey) -- operateurs US/CA-et-US visibles, operateurs 100% canadiens absents', async () => {
  setup();
  await allerAEtape1();
  await remplirEtape1();
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Date of birth and location');
  const selects = document.querySelectorAll('select');
  fireEvent.change(selects[0], { target: { value: 'US' } });
  fireEvent.change(selects[1], { target: { value: 'NJ' } });
  const anneeAdulte = new Date().getFullYear() - 30;
  fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: `${anneeAdulte}-06-15` } });
  fireEvent.click(screen.getByText('Continue'));
  await screen.findByText('Where do you bet?');
  expect(screen.getByText('FanDuel')).toBeInTheDocument();
  expect(screen.queryByText('PROLINE+')).not.toBeInTheDocument();
  expect(screen.queryByText('Mise-o-jeu+')).not.toBeInTheDocument();
});

test('bookmakers : la recherche retrouve un bookmaker hors de la region par defaut (Mise-o-jeu+ alors que la province choisie est l\'Ontario)', async () => {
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
  await screen.findByText('Where do you bet?');
  expect(screen.queryByText('Mise-o-jeu+')).not.toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText('Search for a bookmaker…'), { target: { value: 'Mise' } });
  expect(screen.getByText('Mise-o-jeu+')).toBeInTheDocument();
});

test('bookmakers : ajout d\'un bookmaker personnalise introuvable dans le catalogue', async () => {
  setup();
  await allerAEtape3();
  fireEvent.change(screen.getByPlaceholderText('Search for a bookmaker…'), { target: { value: 'Mon Super Book' } });
  const boutonAjout = screen.getByText('Add "Mon Super Book"');
  fireEvent.click(boutonAjout);
  expect(screen.getByText('Mon Super Book')).toBeInTheDocument();
  expect(screen.queryByText('Add "Mon Super Book"')).not.toBeInTheDocument();
});

test('bookmakers : etape passable sans rien cocher (Continuer deja actif)', async () => {
  setup();
  await allerAEtape4();
  await screen.findByText('Odds and leagues');
});

test('bookmakers coches : crees comme preference (user_bookmakers) ET compte Bankroll a 0$ (bankroll_accounts) a la creation du compte', async () => {
  supabase.auth.signUp.mockResolvedValue({ data: { session: {}, user: { id: 'u1' } }, error: null });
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
  await screen.findByText('Where do you bet?');
  fireEvent.click(screen.getByText('bet365'));
  fireEvent.change(screen.getByPlaceholderText('Search for a bookmaker…'), { target: { value: 'Mon Super Book' } });
  fireEvent.click(screen.getByText('Add "Mon Super Book"'));
  fireEvent.click(screen.getByText('Continue')); // etape 3 -> 4
  await screen.findByText('Odds and leagues');
  fireEvent.click(screen.getByText('Continue')); // etape 4 -> 5
  await screen.findByText('Create your account');
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'tigre9chat' } });
  fireEvent.click(screen.getByText('Create my account'));
  await waitFor(() => expect(insertedRows.user_bookmakers).toHaveLength(2));
  expect(insertedRows.user_bookmakers).toEqual(expect.arrayContaining([
    expect.objectContaining({ user_id: 'u1', name: 'bet365', is_custom: false }),
    expect.objectContaining({ user_id: 'u1', name: 'Mon Super Book', is_custom: true }),
  ]));
  expect(insertedRows.bankroll_accounts).toEqual(expect.arrayContaining([
    expect.objectContaining({ user_id: 'u1', name: 'bet365', kind: 'bet365' }),
    expect.objectContaining({ user_id: 'u1', name: 'Mon Super Book', kind: 'other' }),
  ]));
});

// Isolation entre utilisateurs (chaque utilisateur ne voit/modifie que ses propres lignes) : non
// testable depuis le client (RLS vit cote Postgres, le mock supabase ne l'applique pas) -- verifie
// directement contre un cluster PG16 local le temps de cette tache (insert croise rejete avec
// "new row violates row-level security policy", voir les policies de
// supabase/migrations/20261216_user_bookmakers.sql).

// ===================== Utilitaires exportes =====================
// Validation telephone (src/phoneUtils.js) et robustesse du mot de passe
// (src/passwordStrength.js) ont chacune leur propre fichier de tests dedie.

test('isValidEmail', () => {
  expect(isValidEmail('alex@example.com')).toBe(true);
  expect(isValidEmail('pas-un-courriel')).toBe(false);
});
