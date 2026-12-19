import { evaluerForceMotDePasse } from './passwordStrength';

test('mots de passe courants/suites -- tres faible', () => {
  expect(evaluerForceMotDePasse('123456').score).toBe(0);
  expect(evaluerForceMotDePasse('password').score).toBe(0);
  expect(evaluerForceMotDePasse('azerty123').score).toBeLessThanOrEqual(1);
});

test('moins de 8 caracteres -- toujours tres faible, meme avec de la variete', () => {
  expect(evaluerForceMotDePasse('Ab3!').score).toBe(0);
});

test('mot de passe long compose de plusieurs mots -- fort ou tres fort', () => {
  const resultat = evaluerForceMotDePasse('correcthorsebatterystaple');
  expect(resultat.score).toBeGreaterThanOrEqual(3);
  expect(['strong', 'very_strong']).toContain(resultat.label);
});

test('champ vide -- tres faible, jamais de crash', () => {
  expect(evaluerForceMotDePasse('')).toEqual({ score: 0, label: 'very_weak' });
  expect(evaluerForceMotDePasse(undefined)).toEqual({ score: 0, label: 'very_weak' });
});

test('penalise un mot de passe qui reutilise le courriel/prenom/pseudo deja saisis', () => {
  const sansContexte = evaluerForceMotDePasse('alexandre1990');
  const avecContexte = evaluerForceMotDePasse('alexandre1990', { firstName: 'Alexandre' });
  expect(avecContexte.score).toBeLessThan(sansContexte.score + 1);
  expect(avecContexte.score).toBeLessThanOrEqual(1);

  const avecCourriel = evaluerForceMotDePasse('monpseudo123', { email: 'monpseudo@example.com' });
  expect(avecCourriel.score).toBeLessThanOrEqual(1);
});

test('repetition d\'un seul caractere -- penalisee malgre la longueur/variete', () => {
  const resultat = evaluerForceMotDePasse('aaaaaaaaaaaa1A!');
  expect(resultat.score).toBeLessThanOrEqual(1);
});

test('score croissant avec la variete de classes de caracteres (a longueur egale)', () => {
  const faible = evaluerForceMotDePasse('abcdefgh');
  const fort = evaluerForceMotDePasse('aB3defgh');
  expect(fort.score).toBeGreaterThanOrEqual(faible.score);
});
