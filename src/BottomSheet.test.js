import { render, screen, fireEvent } from '@testing-library/react';
import { BottomSheet } from './BottomSheet';

test('rendu via portail (document.body), pas un descendant DOM du conteneur de rendu', () => {
  const { container } = render(<BottomSheet onClose={() => {}} title="Titre">contenu</BottomSheet>);
  const dialogue = screen.getByRole('dialog');
  expect(container.contains(dialogue)).toBe(false);
  expect(document.body.contains(dialogue)).toBe(true);
  expect(screen.getByText('Titre')).toBeInTheDocument();
  expect(screen.getByText('contenu')).toBeInTheDocument();
});

test('ferme au clic sur le fond, pas au clic a l\'interieur (stopPropagation)', () => {
  const onClose = jest.fn();
  render(<BottomSheet onClose={onClose} title="Titre">contenu</BottomSheet>);

  fireEvent.click(screen.getByText('contenu'));
  expect(onClose).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('dialog').parentElement);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('ferme avec le bouton X', () => {
  const onClose = jest.fn();
  render(<BottomSheet onClose={onClose} title="Titre">contenu</BottomSheet>);
  fireEvent.click(screen.getByLabelText('Fermer'));
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('ferme avec Echap', () => {
  const onClose = jest.fn();
  render(<BottomSheet onClose={onClose} title="Titre">contenu</BottomSheet>);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('ferme en glissant vers le bas (drag tactile) au-dela du seuil', () => {
  const onClose = jest.fn();
  render(<BottomSheet onClose={onClose} title="Titre">contenu</BottomSheet>);
  const dialogue = screen.getByRole('dialog');

  fireEvent.touchStart(dialogue, { touches: [{ clientY: 100 }] });
  fireEvent.touchMove(dialogue, { touches: [{ clientY: 250 }] }); // +150px, au-dela du seuil de fermeture
  fireEvent.touchEnd(dialogue);
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('un petit glissement sous le seuil ne ferme pas', () => {
  const onClose = jest.fn();
  render(<BottomSheet onClose={onClose} title="Titre">contenu</BottomSheet>);
  const dialogue = screen.getByRole('dialog');

  fireEvent.touchStart(dialogue, { touches: [{ clientY: 100 }] });
  fireEvent.touchMove(dialogue, { touches: [{ clientY: 130 }] }); // +30px, sous le seuil
  fireEvent.touchEnd(dialogue);
  expect(onClose).not.toHaveBeenCalled();
});

test('verrouille le defilement du fond pendant l\'ouverture, le restaure a la fermeture', () => {
  const { unmount } = render(<BottomSheet onClose={() => {}} title="Titre">contenu</BottomSheet>);
  expect(document.body.style.overflow).toBe('hidden');
  unmount();
  expect(document.body.style.overflow).not.toBe('hidden');
});

// ===================== hideCloseButton (14 decembre 2026, voir ProfileMenuButton) ==================
// Le bouton "X" reste toujours dans le DOM -- jamais retire -- seulement cache visuellement
// (sr-only) quand demande, pour ne jamais degrader l'accessibilite clavier/lecteur d'ecran.

test('hideCloseButton : le bouton "X" par defaut reste visible pour les autres feuilles (comportement inchange)', () => {
  render(<BottomSheet onClose={() => {}} title="Titre">contenu</BottomSheet>);
  const bouton = screen.getByLabelText('Fermer');
  expect(bouton.style.width).not.toBe('1px');
});

test('hideCloseButton=true : le bouton "X" est cache visuellement (sr-only) mais reste dans le DOM, focusable et cliquable', () => {
  const onClose = jest.fn();
  render(<BottomSheet onClose={onClose} title="Titre" hideCloseButton closeButtonLabel="Fermer le menu">contenu</BottomSheet>);

  expect(screen.queryByLabelText('Fermer')).not.toBeInTheDocument();
  const bouton = screen.getByLabelText('Fermer le menu');
  expect(bouton).toBeInTheDocument();
  expect(bouton.tagName).toBe('BUTTON'); // focusable nativement, aucun tabIndex="-1" necessaire
  expect(bouton.style.width).toBe('1px');
  expect(bouton.style.height).toBe('1px');
  expect(bouton.style.display).not.toBe('none');
  expect(bouton.style.visibility).not.toBe('hidden');

  fireEvent.click(bouton);
  expect(onClose).toHaveBeenCalledTimes(1);
});
