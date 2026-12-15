// ===================== Donnees d'EXEMPLE pour l'apercu du vrai dashboard (16 decembre 2026) =======
// src/GuidedOnboarding.js monte le VRAI src/Home.js dans son apercu (pas une maquette) -- ces
// lignes sont au format BRUT exact que Supabase renverrait (memes noms de colonnes que
// bankroll_accounts/bankroll_transactions/paris), pour traverser le VRAI pipeline de calcul
// (src/bankrollCalc.js : normalizeAllBets/computeGlobalBankroll/computeAccountBalance...) sans le
// court-circuiter -- un futur changement de ce calcul se reflete donc automatiquement dans
// l'apercu, comme pour un vrai compte. AUCUN appel reseau/Supabase : tout est fabrique ici,
// cote client, jamais ecrit nulle part. Toujours etiquete "Exemple" dans le rendu (voir
// onboarding_example_badge et le nom du compte ci-dessous) -- jamais presente comme une
// statistique reelle.
const ACCOUNT_ID = 'exemple-apercu';

function ilYA(jours) {
  return new Date(Date.now() - jours * 86400000).toISOString().slice(0, 10);
}

export function buildExampleAccounts() {
  return [{ id: ACCOUNT_ID, name: 'Exemple', kind: 'other', archived_at: null }];
}

export function buildExampleTransactions() {
  return [
    { id: 'extx-1', account_id: ACCOUNT_ID, type: 'deposit', amount: 500, occurred_on: ilYA(30) },
  ];
}

export function buildExampleParis() {
  return [
    { id: 'exp-1', account_id: ACCOUNT_ID, date_pari: ilYA(25), statut: 'gagne', mise: 50, cote: 1.95, profit: 47.5, bookmaker: 'Exemple', match: 'MTL @ TOR' },
    { id: 'exp-2', account_id: ACCOUNT_ID, date_pari: ilYA(18), statut: 'perdu', mise: 40, cote: 2.1, profit: -40, bookmaker: 'Exemple', match: 'BOS @ NYR' },
    { id: 'exp-3', account_id: ACCOUNT_ID, date_pari: ilYA(10), statut: 'gagne', mise: 60, cote: 1.8, profit: 48, bookmaker: 'Exemple', match: 'EDM @ CGY' },
    { id: 'exp-4', account_id: ACCOUNT_ID, date_pari: ilYA(2), statut: 'actif', mise: 35, cote: 2.4, profit: null, bookmaker: 'Exemple', match: 'VAN @ SEA' },
  ];
}

// Construit l'objet `exampleData` complet attendu par src/Home.js:HomeDashboard -- `firstName`
// est le SEUL champ qui change en direct pendant le parcours (voir src/GuidedOnboarding.js), le
// reste est fixe.
export function buildExampleHomeData(firstName) {
  return {
    firstName: (firstName || '').trim(),
    accounts: buildExampleAccounts(),
    transactions: buildExampleTransactions(),
    paris: buildExampleParis(),
    betsAuto: [],
  };
}
