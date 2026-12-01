// ===================== Format d'affichage/saisie des cotes (decimal <-> americain) =====================
// La cote CANONIQUE reste et reste decimale PARTOUT en base (paris.cote, bets_auto.cote,
// pool_picks...) -- ce module ne fait QUE convertir pour l'AFFICHAGE/la SAISIE cote client, selon
// la preference de l'utilisateur (profiles.odds_format, voir src/PreferencesContext.js). Aucune
// donnee existante n'est jamais modifiee par ce module.
//
// Convention americaine standard : cote decimale >= 2.00 -> americaine positive (+XXX, "outsider"
// -- gagner XXX$ pour 100$ mises) ; < 2.00 -> americaine negative (-XXX, "favori" -- miser XXX$
// pour gagner 100$). Round-trip decimal -> americain -> decimal : exact ou a 0.01 pres (arrondi
// americain a l'entier le plus proche, inherent au format lui-meme, pas une imprecision de ce
// module -- voir oddsFormat.test.js).

const DECIMAL_MINIMUM = 1; // une cote decimale doit toujours etre > 1 (sinon aucun gain possible).

export function formatOdds(decimalOdds, format = 'decimal') {
  const o = Number(decimalOdds);
  if (!Number.isFinite(o) || o <= DECIMAL_MINIMUM) return '—';
  if (format === 'american') {
    const american = o >= 2 ? Math.round((o - 1) * 100) : -Math.round(100 / (o - 1));
    return american > 0 ? `+${american}` : `${american}`;
  }
  return o.toFixed(2);
}

// `input` : chaine (ou nombre) saisie par l'utilisateur, dans le format choisi -- toujours
// convertie en DECIMAL avant enregistrement (voir src/BetAutoForm.js). null si vide/invalide,
// jamais une exception. Americain sans signe explicite ("150") : interprete comme positif
// (+150, convention la plus courante cote saisie utilisateur) -- utiliser "-150" pour un favori.
export function parseOdds(input, format = 'decimal') {
  if (input === null || input === undefined) return null;
  const str = String(input).trim();
  if (str === '') return null;

  if (format === 'american') {
    const n = parseFloat(str.replace(/^\+/, ''));
    if (!Number.isFinite(n) || n === 0) return null;
    const decimal = n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n);
    return Math.round(decimal * 100) / 100;
  }

  const n = parseFloat(str);
  if (!Number.isFinite(n) || n <= DECIMAL_MINIMUM) return null;
  return Math.round(n * 100) / 100;
}

// Montant formate selon la devise (profiles.currency) et la langue -- AUCUNE conversion de taux
// de change, jamais : affiche simplement le nombre deja dans sa devise avec le bon symbole/la
// bonne locale (voir le commentaire de tete de src/PreferencesContext.js pour la regle complete
// sur les comptes bankroll a devises differentes).
export function formatCurrency(amount, currency = 'CAD', lang = 'fr') {
  if (amount === null || amount === undefined || amount === '') return '—';
  const n = Number(amount);
  if (!Number.isFinite(n)) return '—';
  const locale = lang === 'fr' ? 'fr-CA' : 'en-CA';
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  } catch {
    return `$${n.toFixed(2)}`;
  }
}
