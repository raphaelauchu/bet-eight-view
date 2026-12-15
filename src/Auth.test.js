import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Auth from './Auth';

// ===================== Ecran de connexion/inscription (src/Auth.js, refonte du 27 nov 2026) =====
// Ecran de choix (Google/courriel) avant le formulaire courriel+mot de passe existant -- voir
// Auth.googleOff.test.js/Auth.emailOff.test.js pour le comportement des drapeaux
// src/authConfig.js desactives (fichiers dedies, meme convention que poolVisuals.flagOff.test.js).
jest.mock('./supabase', () => ({
  supabase: {
    auth: {
      signInWithOAuth: jest.fn(),
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      signInWithPasskey: jest.fn(),
    },
    from: jest.fn(),
  },
}));
const { supabase } = require('./supabase');

function setup(props = {}) {
  const onConnexion = jest.fn();
  const onBackToHome = jest.fn();
  const onOpenLegal = jest.fn();
  const utils = render(<Auth onConnexion={onConnexion} onBackToHome={onBackToHome} onOpenLegal={onOpenLegal} lang="fr" initialMode="login" {...props} />);
  return { ...utils, onConnexion, onBackToHome, onOpenLegal };
}

// `react-scripts` active `resetMocks: true` : toute implementation passee a jest.fn(impl) dans la
// factory jest.mock ci-dessus serait effacee AVANT CHAQUE test -- le comportement par defaut de
// supabase.from doit donc etre (re)pose ici via mockImplementation, jamais dans la factory.
beforeEach(() => {
  supabase.from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null, error: { message: 'not found' } }) }) }),
    upsert: () => Promise.resolve({ error: null }),
  }));
});

// ===================== Ecran de choix : affichage selon les drapeaux (cas par defaut, les deux actifs) ====

test('ecran de choix (connexion) : boutons Google et courriel, separateur "ou", mentions legales et jeu responsable', () => {
  setup();
  expect(screen.getByText('Bienvenue')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Continuer avec Google' })).toBeInTheDocument();
  expect(screen.getByText('Continuer avec courriel')).toBeInTheDocument();
  expect(screen.getByText('ou')).toBeInTheDocument();
  expect(screen.getByText('Conditions d\'utilisation')).toBeInTheDocument();
  expect(screen.getByText('Politique de confidentialité')).toBeInTheDocument();
  expect(screen.getByText('18+ · Jeu responsable')).toBeInTheDocument();
});

test('ecran de choix (inscription) : titre et sous-titre adaptes', () => {
  setup({ initialMode: 'signup' });
  expect(screen.getByText('Crée ton compte')).toBeInTheDocument();
});

// ===================== Google OAuth =====================

test('"Continuer avec Google" appelle signInWithOAuth avec le provider google et redirectTo = origine du site', async () => {
  supabase.auth.signInWithOAuth.mockResolvedValue({ data: {}, error: null });
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Continuer avec Google' }));
  await waitFor(() => expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  }));
});

test('Google : erreur affichee clairement, bouton reactive (pas d\'ecran casse)', async () => {
  supabase.auth.signInWithOAuth.mockResolvedValue({ data: null, error: { message: 'oauth down' } });
  setup();
  const bouton = screen.getByRole('button', { name: 'Continuer avec Google' });
  fireEvent.click(bouton);
  await waitFor(() => expect(screen.getByText('La connexion avec Google a échoué. Réessaie dans un instant.')).toBeInTheDocument());
  expect(bouton).not.toBeDisabled();
});

// ===================== Formulaire courriel =====================

test('"Continuer avec courriel" affiche le formulaire de connexion (courriel/utilisateur + mot de passe)', () => {
  setup();
  fireEvent.click(screen.getByText('Continuer avec courriel'));
  expect(screen.getByText('Courriel ou nom d\'utilisateur')).toBeInTheDocument();
  expect(screen.getByText('Mot de passe')).toBeInTheDocument();
  expect(screen.getByText('Mot de passe oublié?')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Continuer avec Google' })).not.toBeInTheDocument();
});

test('formulaire de connexion : soumission reussie appelle onConnexion', async () => {
  supabase.auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
  const { onConnexion } = setup();
  fireEvent.click(screen.getByText('Continuer avec courriel'));
  fireEvent.change(screen.getByPlaceholderText('ton@courriel.com ou nom d\'utilisateur'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'secret123' } });
  fireEvent.click(screen.getByText('Se connecter →'));
  await waitFor(() => expect(onConnexion).toHaveBeenCalled());
  expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'alex@example.com', password: 'secret123' });
});

test('formulaire de connexion : identifiants incorrects affiches clairement, onConnexion jamais appele', async () => {
  supabase.auth.signInWithPassword.mockResolvedValue({ data: null, error: { message: 'invalid' } });
  const { onConnexion } = setup();
  fireEvent.click(screen.getByText('Continuer avec courriel'));
  fireEvent.change(screen.getByPlaceholderText('ton@courriel.com ou nom d\'utilisateur'), { target: { value: 'alex@example.com' } });
  fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'wrong' } });
  fireEvent.click(screen.getByText('Se connecter →'));
  await waitFor(() => expect(screen.getByText('Courriel/nom d\'utilisateur ou mot de passe incorrect.')).toBeInTheDocument());
  expect(onConnexion).not.toHaveBeenCalled();
});

test('formulaire d\'inscription : courriel seul (pas de champ utilisateur), signUp + upsert du profil, ecran de confirmation', async () => {
  supabase.auth.signUp.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
  setup({ initialMode: 'signup' });
  fireEvent.click(screen.getByText('Continuer avec courriel'));
  expect(screen.getByText('Courriel')).toBeInTheDocument();
  expect(screen.queryByText('Courriel ou nom d\'utilisateur')).not.toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText('ton@courriel.com'), { target: { value: 'nouveau@example.com' } });
  fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'secret123' } });
  fireEvent.click(screen.getByText('Créer mon compte →'));
  await waitFor(() => expect(screen.getByText(/nouveau@example.com/)).toBeInTheDocument());
  expect(supabase.auth.signUp).toHaveBeenCalledWith({ email: 'nouveau@example.com', password: 'secret123' });
});

test('mot de passe oublie : soumission appelle resetPasswordForEmail, affiche l\'ecran "lien envoye"', async () => {
  supabase.auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  setup();
  fireEvent.click(screen.getByText('Continuer avec courriel'));
  fireEvent.click(screen.getByText('Mot de passe oublié?'));
  fireEvent.change(screen.getByPlaceholderText('ton@courriel.com ou nom d\'utilisateur'), { target: { value: 'alex@example.com' } });
  fireEvent.click(screen.getByText('Envoyer le lien'));
  await waitFor(() => expect(screen.getByText('Lien envoyé!')).toBeInTheDocument());
  expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('alex@example.com', { redirectTo: window.location.origin });
});

// ===================== Bascule connexion/inscription =====================

test('bascule : "Créer un compte" puis "Se connecter" changent le titre et le mode', () => {
  setup();
  fireEvent.click(screen.getByText('Créer un compte'));
  expect(screen.getByText('Crée ton compte')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Se connecter'));
  expect(screen.getByText('Bienvenue')).toBeInTheDocument();
});

// ===================== Retour arriere (fleche d'en-tete) =====================

test('fleche retour : depuis l\'ecran de choix, appelle onBackToHome', () => {
  const { onBackToHome } = setup();
  fireEvent.click(screen.getByLabelText('Retour à l\'accueil'));
  expect(onBackToHome).toHaveBeenCalledTimes(1);
});

test('fleche retour : depuis le formulaire courriel, revient a l\'ecran de choix (n\'appelle PAS onBackToHome)', () => {
  const { onBackToHome } = setup();
  fireEvent.click(screen.getByText('Continuer avec courriel'));
  fireEvent.click(screen.getByLabelText('Retour'));
  expect(onBackToHome).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Continuer avec Google' })).toBeInTheDocument();
});

// ===================== Liens legaux =====================

test('liens legaux : "Conditions d\'utilisation" et "Politique de confidentialité" appellent onOpenLegal', () => {
  const { onOpenLegal } = setup();
  fireEvent.click(screen.getByText('Conditions d\'utilisation'));
  expect(onOpenLegal).toHaveBeenLastCalledWith('terms');
  fireEvent.click(screen.getByText('Politique de confidentialité'));
  expect(onOpenLegal).toHaveBeenLastCalledWith('privacy');
});

// ===================== Accessibilite =====================

test('accessibilite : boutons principaux focusables au clavier', () => {
  setup();
  const google = screen.getByRole('button', { name: 'Continuer avec Google' });
  google.focus();
  expect(document.activeElement).toBe(google);
});

// ===================== Refonte "split" (6 decembre 2026) : panneau de marque =====================
// Le formulaire lui-meme (textes/placeholders/aria-labels/logique) est deja entierement couvert
// par les tests ci-dessus, inchange -- ici, uniquement le nouveau panneau de marque (logo,
// animation, slogan), present dans les DEUX modes, et le fait que l'animation ne depend d'aucune
// condition JS (le repli prefers-reduced-motion est gere entierement en CSS, voir src/index.css).

test('panneau de marque (connexion) : logo, slogan et pastilles generiques (aucun chiffre) presents', () => {
  const { container } = setup();
  expect(container.querySelector('img.auth-brand-logo')).toBeInTheDocument();
  expect(screen.getByText('Stats LNH et suivi de bankroll dans une seule app.')).toBeInTheDocument();
  // Pastilles : des mots generiques deja traduits ailleurs dans l'app, jamais un chiffre invente.
  expect(screen.getByText('Bankroll')).toBeInTheDocument();
  expect(screen.getByText('Betrics Rank')).toBeInTheDocument();
  expect(screen.getByText('Prop joueur')).toBeInTheDocument();
  expect(screen.getByText('ROI')).toBeInTheDocument();
  expect(container.textContent).not.toMatch(/[0-9]+\s?%/);
});

test('panneau de marque (inscription) : memes elements affiches qu\'en connexion', () => {
  const { container } = setup({ initialMode: 'signup' });
  expect(container.querySelector('img.auth-brand-logo')).toBeInTheDocument();
  expect(screen.getByText('Stats LNH et suivi de bankroll dans une seule app.')).toBeInTheDocument();
  expect(screen.getByText('Bankroll')).toBeInTheDocument();
});

test('animation du panneau de marque : memes elements rendus quelle que soit prefers-reduced-motion (repli gere en CSS, jamais en supprimant les elements en JS)', () => {
  // Le composant n'appelle jamais matchMedia lui-meme -- le repli "statique" vient entierement de
  // src/index.css (@media (prefers-reduced-motion: no-preference) { ... animation ... }), donc le
  // DOM doit etre IDENTIQUE que la preference systeme soit mockee ou non.
  const { container, unmount } = setup();
  const courbe = container.querySelector('.auth-anim-curve');
  const barres = container.querySelectorAll('.auth-bar');
  const pastillesFlottantes = container.querySelectorAll('.auth-badge');
  expect(courbe).toBeInTheDocument();
  expect(barres.length).toBe(4);
  expect(pastillesFlottantes.length).toBe(4);
  unmount();

  const matchMediaOriginal = window.matchMedia;
  window.matchMedia = jest.fn().mockImplementation(query => ({
    matches: query.includes('reduce'), media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
  const { container: container2 } = setup();
  expect(container2.querySelectorAll('.auth-bar').length).toBe(4);
  expect(container2.querySelectorAll('.auth-badge').length).toBe(4);
  expect(container2.querySelector('.auth-anim-curve')).toBeInTheDocument();
  window.matchMedia = matchMediaOriginal;
});

test('l\'animation du panneau de marque est decorative (aria-hidden, jamais lue par un lecteur d\'ecran)', () => {
  const { container } = setup();
  expect(container.querySelector('.auth-anim')).toHaveAttribute('aria-hidden', 'true');
});

// ===================== Connexion par cle d'acces (15 decembre 2026) =====================
// jsdom ne definit PAS window.PublicKeyCredential par defaut -- supportePasskey() (src/Auth.js)
// renvoie donc false et les boutons sont absents dans TOUS les tests ci-dessus (navigateur non
// compatible). mockNavigateurCompatibleWebAuthn() simule ici un navigateur qui supporte WebAuthn,
// SANS mocker PublicKeyCredential.isConditionalMediationAvailable -- l'effet de remplissage
// automatique en arriere-plan reste donc inactif (typeof !== 'function'), pour des tests
// deterministes qui n'exercent que le flux declenche par clic.
function mockNavigateurCompatibleWebAuthn() {
  window.PublicKeyCredential = function PublicKeyCredential() {};
  if (!('credentials' in navigator)) {
    Object.defineProperty(navigator, 'credentials', { value: {}, configurable: true, writable: true });
  }
  navigator.credentials.create = jest.fn();
  navigator.credentials.get = jest.fn();
}

afterEach(() => {
  delete window.PublicKeyCredential;
});

test('navigateur non compatible WebAuthn : aucun bouton "cle d\'acces" nulle part (ecran de choix ni formulaire)', () => {
  setup();
  expect(screen.queryByText('Se connecter avec Face ID / Touch ID')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Continuer avec courriel'));
  expect(screen.queryByText('Se connecter avec une clé d\'accès')).not.toBeInTheDocument();
});

test('ecran de choix : bouton "Se connecter avec Face ID / Touch ID" appelle signInWithPasskey et onConnexion', async () => {
  mockNavigateurCompatibleWebAuthn();
  supabase.auth.signInWithPasskey.mockResolvedValue({ data: {}, error: null });
  const { onConnexion } = setup();
  fireEvent.click(screen.getByText('Se connecter avec Face ID / Touch ID'));
  await waitFor(() => expect(onConnexion).toHaveBeenCalled());
  expect(supabase.auth.signInWithPasskey).toHaveBeenCalledWith();
});

test('formulaire courriel : separateur "ou" puis bouton "Se connecter avec une cle d\'acces" (ne depend pas du champ courriel)', async () => {
  mockNavigateurCompatibleWebAuthn();
  supabase.auth.signInWithPasskey.mockResolvedValue({ data: {}, error: null });
  const { onConnexion } = setup();
  fireEvent.click(screen.getByText('Continuer avec courriel'));
  expect(screen.getByText('ou')).toBeInTheDocument();
  // Champ courriel/utilisateur laisse vide -- le bouton reste actif et appelle quand meme signInWithPasskey.
  fireEvent.click(screen.getByText('Se connecter avec une clé d\'accès'));
  await waitFor(() => expect(onConnexion).toHaveBeenCalled());
});

test('cle d\'acces : annulation par l\'utilisateur (NotAllowedError) -- aucun message d\'erreur affiche', async () => {
  mockNavigateurCompatibleWebAuthn();
  supabase.auth.signInWithPasskey.mockResolvedValue({
    data: null,
    error: { name: 'WebAuthnError', code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY', message: 'NotAllowedError: the user cancelled the request' },
  });
  const { onConnexion } = setup();
  fireEvent.click(screen.getByText('Se connecter avec Face ID / Touch ID'));
  await waitFor(() => expect(supabase.auth.signInWithPasskey).toHaveBeenCalled());
  expect(onConnexion).not.toHaveBeenCalled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('cle d\'acces : erreur serveur invalid_credentials affiche "aucune cle d\'acces trouvee"', async () => {
  mockNavigateurCompatibleWebAuthn();
  supabase.auth.signInWithPasskey.mockResolvedValue({
    data: null,
    error: { name: 'AuthApiError', code: 'invalid_credentials', message: 'Invalid login credentials' },
  });
  setup();
  fireEvent.click(screen.getByText('Se connecter avec Face ID / Touch ID'));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Aucune clé d\'accès trouvée pour cet appareil. Connecte-toi avec ton courriel.'));
});

test('champ identifiant : autocomplete="username webauthn" en connexion, pour le remplissage automatique des cles d\'acces', () => {
  setup();
  fireEvent.click(screen.getByText('Continuer avec courriel'));
  expect(screen.getByPlaceholderText('ton@courriel.com ou nom d\'utilisateur')).toHaveAttribute('autocomplete', 'username webauthn');
});
