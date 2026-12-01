import { formatOdds, parseOdds, formatCurrency } from './oddsFormat';

// ===================== Format des cotes : decimal <-> americain =====================

test('formatOdds : decimal -- toujours 2 decimales', () => {
  expect(formatOdds(1.91, 'decimal')).toBe('1.91');
  expect(formatOdds(2, 'decimal')).toBe('2.00');
  expect(formatOdds(10, 'decimal')).toBe('10.00');
});

test('formatOdds : americain -- valeurs limites exactes demandees', () => {
  expect(formatOdds(1.01, 'american')).toBe('-10000');
  expect(formatOdds(1.91, 'american')).toBe('-110');
  expect(formatOdds(2.0, 'american')).toBe('+100'); // frontiere exacte : >= 2.00 -> positif
  expect(formatOdds(2.5, 'american')).toBe('+150');
  expect(formatOdds(10, 'american')).toBe('+900');
  expect(formatOdds(101, 'american')).toBe('+10000');
});

test('formatOdds : juste sous la frontiere de 2.00 reste negatif', () => {
  expect(formatOdds(1.99, 'american')).toBe('-101');
});

test('formatOdds : valeurs invalides -> tiret, jamais NaN/exception', () => {
  expect(formatOdds(null, 'decimal')).toBe('—');
  expect(formatOdds(undefined, 'american')).toBe('—');
  expect(formatOdds(NaN, 'decimal')).toBe('—');
  expect(formatOdds(1, 'decimal')).toBe('—'); // 1.00 : aucun gain possible, invalide
  expect(formatOdds(0, 'american')).toBe('—');
  expect(formatOdds(-5, 'decimal')).toBe('—');
  expect(formatOdds('pas-un-nombre', 'decimal')).toBe('—');
});

test('parseOdds : decimal -- nombre direct, arrondi a 2 decimales, invalide -> null', () => {
  expect(parseOdds('1.91', 'decimal')).toBe(1.91);
  expect(parseOdds('2', 'decimal')).toBe(2);
  expect(parseOdds('1.916', 'decimal')).toBe(1.92);
  expect(parseOdds('1', 'decimal')).toBeNull();
  expect(parseOdds('', 'decimal')).toBeNull();
  expect(parseOdds(null, 'decimal')).toBeNull();
  expect(parseOdds('abc', 'decimal')).toBeNull();
});

test('parseOdds : americain -- signe explicite respecte, signe absent = positif, invalide -> null', () => {
  expect(parseOdds('+150', 'american')).toBe(2.5);
  expect(parseOdds('150', 'american')).toBe(2.5); // sans signe -> positif
  expect(parseOdds('-110', 'american')).toBeCloseTo(1.91, 2);
  expect(parseOdds('-10000', 'american')).toBe(1.01);
  expect(parseOdds('0', 'american')).toBeNull();
  expect(parseOdds('', 'american')).toBeNull();
  expect(parseOdds('abc', 'american')).toBeNull();
});

test('aller-retour decimal -> americain -> decimal, tolerance d\'arrondi inherente au format americain (entier le plus proche)', () => {
  [1.01, 1.5, 1.91, 2.0, 2.5, 3.0, 5.0, 10, 101].forEach(decimal => {
    const american = formatOdds(decimal, 'american');
    const reconverti = parseOdds(american, 'american');
    expect(Math.abs(reconverti - decimal)).toBeLessThanOrEqual(0.02);
  });
});

// ===================== Devise =====================

test('formatCurrency : CAD/USD, locales fr-CA/en-CA, aucune conversion de taux (le nombre fourni est affiche tel quel)', () => {
  expect(formatCurrency(496.4, 'CAD', 'fr')).toMatch(/496,40/);
  expect(formatCurrency(496.4, 'USD', 'en')).toMatch(/496\.40/);
  expect(formatCurrency(null, 'CAD', 'fr')).toBe('—');
  expect(formatCurrency('abc', 'CAD', 'fr')).toBe('—');
});
