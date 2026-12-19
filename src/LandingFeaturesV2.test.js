import { render, screen, fireEvent } from '@testing-library/react';
import LandingFeaturesV2 from './LandingFeaturesV2';

// ===================== Section "Fonctions" -- orchestration (src/LandingFeaturesV2.js) =====
// Integration complete des 2 cartes (interactions propres a chacune testees dans leurs fichiers
// dedies : LandingPlayerPropCard.test.js, LandingBankrollCard.test.js) -- ici : structure de la
// section (separateurs, un h2 par bloc, bande CTA finale). La 3e carte (comparateur de cotes,
// src/LandingOddsCard.js) a ete retiree avec le comparateur.

function setup(lang = 'fr') {
  const onOpenAuth = jest.fn();
  const utils = render(<LandingFeaturesV2 lang={lang} onOpenAuth={onOpenAuth} />);
  return { ...utils, onOpenAuth };
}

test('rendu FR : id="fonctions", 2 separateurs en pointilles (FONCTIONS, COMMENCER), un h2 par bloc', () => {
  setup('fr');
  expect(document.getElementById('fonctions')).toBeInTheDocument();
  expect(screen.getByText('FONCTIONS')).toBeInTheDocument();
  expect(screen.getByText('COMMENCER')).toBeInTheDocument();
  expect(screen.getAllByRole('heading', { level: 2 }).length).toBe(2);
  expect(screen.getByText('Vois combien de fois ça passe')).toBeInTheDocument();
  expect(screen.getByText('Chaque dollar, à sa place')).toBeInTheDocument();
});

test('rendu EN : libelles traduits', () => {
  setup('en');
  expect(screen.getByText('FEATURES')).toBeInTheDocument();
  expect(screen.getByText('GET STARTED')).toBeInTheDocument();
  expect(screen.getByText('See how often it hits')).toBeInTheDocument();
});

test('bande CTA finale : "Accéder en avant-première" et "Se connecter" appellent onOpenAuth avec le bon mode', () => {
  const { onOpenAuth } = setup('fr');
  const boutons = screen.getAllByText('Accéder en avant-première');
  fireEvent.click(boutons[boutons.length - 1]); // bande CTA = dernier "Accéder en avant-première" du DOM
  expect(onOpenAuth).toHaveBeenLastCalledWith('signup');
  fireEvent.click(screen.getByText('Se connecter'));
  expect(onOpenAuth).toHaveBeenLastCalledWith('login');
});

test('aucune promesse de gains, aucun chiffre d\'utilisateurs invente, jamais le mot "arbitrage"', () => {
  setup('fr');
  const texte = document.body.textContent;
  expect(texte).not.toMatch(/arbitrage/i);
  expect(texte).not.toMatch(/profit garanti/i);
  expect(screen.queryByText(/témoignage/i)).not.toBeInTheDocument();
});
