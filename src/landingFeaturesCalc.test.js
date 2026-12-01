import { filterPlayerGames, computeHitStats } from './landingFeaturesCalc';

// ===================== Carte "Fiches joueur" =====================

const GAMES = [1, 2, 3, 4, 5, 6, 7, 8].map((n, i) => ({ value: n % 5, date: `j${n}`, home: i % 2 === 0 }));
// valeurs : [1,2,3,4,0,1,2,3] (n%5), home alternant true/false a partir de l'indice 0.

test('filterPlayerGames : last5/last10/home/away/aucun filtre', () => {
  expect(filterPlayerGames(GAMES, 'last5').length).toBe(5);
  expect(filterPlayerGames(GAMES, 'last5')).toEqual(GAMES.slice(-5));
  expect(filterPlayerGames(GAMES, 'last10')).toEqual(GAMES); // moins de 10 matchs -> liste complete
  expect(filterPlayerGames(GAMES, 'home').every(g => g.home)).toBe(true);
  expect(filterPlayerGames(GAMES, 'away').every(g => !g.home)).toBe(true);
  expect(filterPlayerGames(GAMES, 'home').length + filterPlayerGames(GAMES, 'away').length).toBe(GAMES.length);
  expect(filterPlayerGames(GAMES, 'aucun-filtre-connu')).toEqual(GAMES);
  expect(filterPlayerGames(null, 'last5')).toEqual([]);
});

test('computeHitStats : compte les matchs >= ligne, moyenne correcte, egalite a la ligne = succes', () => {
  const games = [{ value: 1 }, { value: 2 }, { value: 2 }, { value: 3 }];
  const stats = computeHitStats(games, 2);
  expect(stats.hits).toBe(3); // 2,2,3 >= 2
  expect(stats.total).toBe(4);
  expect(stats.rate).toBe(75);
  expect(stats.average).toBe(2); // (1+2+2+3)/4
});

test('computeHitStats : liste vide -> zeros, jamais de division par 0', () => {
  expect(computeHitStats([], 2.5)).toEqual({ hits: 0, total: 0, rate: 0, average: 0 });
  expect(computeHitStats(null, 2.5)).toEqual({ hits: 0, total: 0, rate: 0, average: 0 });
});

test('computeHitStats : jeu de donnees reel de la carte (18 matchs, ligne 2.5) -> 83% (15/18)', () => {
  const values = [3, 4, 2, 5, 3, 4, 1, 3, 5, 4, 3, 6, 4, 3, 5, 2, 4, 3];
  const stats = computeHitStats(values.map(value => ({ value })), 2.5);
  expect(stats.total).toBe(18);
  expect(stats.hits).toBe(15);
  expect(stats.rate).toBe(83);
});
