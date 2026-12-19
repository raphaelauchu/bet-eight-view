// ===================== Validation/normalisation du telephone (22 decembre 2026) =====================
// Petite fonction pure plutot qu'une dependance (libphonenumber-js n'est pas installe dans ce
// projet, et le besoin reel se limite a Amerique du Nord + un repli international generique) --
// couvre les saisies courantes nord-americaines : "514-705-0399", "(514) 705-0399",
// "514 705 0399", "5147050399", "1-514-705-0399", "+1 514 705 0399". Le champ reste optionnel
// partout ou il est utilise (src/GuidedOnboarding.js) : une valeur vide est TOUJOURS valide.
//
// src/profileConfig.js:COUNTRIES n'offre aujourd'hui que CA/US -- la branche "hors Amerique du
// Nord" ci-dessous reste un garde-fou pret a l'emploi si d'autres pays s'ajoutent plus tard,
// jamais atteignable autrement pour l'instant.

const CODES_PAYS_NORD_AMERICAINS = new Set(['CA', 'US']);

export function estPaysNordAmericain(codePays) {
  return CODES_PAYS_NORD_AMERICAINS.has(codePays);
}

// Vrai si la saisie RESSEMBLE a un numero international explicite (commence par "+" avec un
// indicatif pays different de 1) -- un "+1..." reste traite comme nord-americain (memes 10
// chiffres), jamais reformate/valide comme "international generique".
export function ressembleAInternational(brut) {
  const t = (brut || '').trim();
  if (!t.startsWith('+')) return false;
  const chiffres = t.replace(/\D/g, '');
  return !(chiffres.startsWith('1') && chiffres.length <= 11);
}

// Formatage "pendant la frappe" nord-americain : (514) 705-0399. Ignore tout caractere non
// numerique, retire un "1" de tete (indicatif implicite) avant de decouper en groupes de 3/3/4.
export function formatNordAmericainPendantLaFrappe(brut) {
  let chiffres = (brut || '').replace(/\D/g, '');
  if (chiffres.startsWith('1') && chiffres.length > 10) chiffres = chiffres.slice(1);
  chiffres = chiffres.slice(0, 10);
  if (chiffres.length === 0) return '';
  if (chiffres.length < 4) return `(${chiffres}`;
  if (chiffres.length < 7) return `(${chiffres.slice(0, 3)}) ${chiffres.slice(3)}`;
  return `(${chiffres.slice(0, 3)}) ${chiffres.slice(3, 6)}-${chiffres.slice(6)}`;
}

// Fonction utilisee par l'input (onChange) -- un numero qui ressemble a de l'international est
// laisse tel quel (jamais mutile en "(xxx) xxx-xxxx"), tout le reste est reformate en direct.
export function formatPhoneAsYouType(brut) {
  if (!brut) return '';
  return ressembleAInternational(brut) ? brut : formatNordAmericainPendantLaFrappe(brut);
}

// Valide ET normalise vers E.164 -- SEUL format jamais envoye a Supabase (profiles.phone). Un
// numero nord-americain valide a 10 chiffres (indicatif regional + echange ne commencant ni par 0
// ni par 1), optionnellement precede d'un "1" -- sinon, hors Amerique du Nord, exige le "+" suivi
// de l'indicatif pays explicite.
export function validatePhone(brut, pays) {
  const t = (brut || '').trim();
  if (t === '') return { valid: true, e164: null, errorCode: null };

  if (estPaysNordAmericain(pays) && !ressembleAInternational(t)) {
    let chiffres = t.replace(/\D/g, '');
    if (chiffres.length === 11 && chiffres.startsWith('1')) chiffres = chiffres.slice(1);
    if (chiffres.length !== 10) {
      return { valid: false, e164: null, errorCode: 'invalid_na' };
    }
    const indicatifRegional = chiffres.slice(0, 3);
    const echange = chiffres.slice(3, 6);
    if (/^[01]/.test(indicatifRegional) || /^[01]/.test(echange)) {
      return { valid: false, e164: null, errorCode: 'invalid_na' };
    }
    return { valid: true, e164: `+1${chiffres}`, errorCode: null };
  }

  if (!t.startsWith('+')) {
    return { valid: false, e164: null, errorCode: 'requires_plus' };
  }
  const chiffresIntl = t.replace(/\D/g, '');
  if (!/^[1-9]\d{6,14}$/.test(chiffresIntl)) {
    return { valid: false, e164: null, errorCode: 'invalid_intl' };
  }
  return { valid: true, e164: `+${chiffresIntl}`, errorCode: null };
}
