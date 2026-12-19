import {
  formatPhoneAsYouType, formatNordAmericainPendantLaFrappe, validatePhone, ressembleAInternational,
} from './phoneUtils';

// ===================== Formats courants acceptes (Amerique du Nord) =====================

test('validatePhone : accepte les 6 formats courants nord-americains, normalise vers E.164', () => {
  const formats = [
    '514-705-0399',
    '(514) 705-0399',
    '514 705 0399',
    '5147050399',
    '1-514-705-0399',
    '+1 514 705 0399',
  ];
  for (const brut of formats) {
    const resultat = validatePhone(brut, 'CA');
    expect(resultat).toEqual({ valid: true, e164: '+15147050399', errorCode: null });
  }
});

test('validatePhone : meme logique pour les Etats-Unis (country=US)', () => {
  expect(validatePhone('650-253-0000', 'US')).toEqual({ valid: true, e164: '+16502530000', errorCode: null });
});

// ===================== Champ optionnel =====================

test('validatePhone : champ vide toujours valide (optionnel), e164 null', () => {
  expect(validatePhone('', 'CA')).toEqual({ valid: true, e164: null, errorCode: null });
  expect(validatePhone('   ', 'CA')).toEqual({ valid: true, e164: null, errorCode: null });
  expect(validatePhone(null, 'CA')).toEqual({ valid: true, e164: null, errorCode: null });
});

// ===================== Cas invalides =====================

test('validatePhone : trop court -> invalide', () => {
  const r = validatePhone('12345', 'CA');
  expect(r.valid).toBe(false);
  expect(r.errorCode).toBe('invalid_na');
  expect(r.e164).toBeNull();
});

test('validatePhone : contient des lettres -> invalide', () => {
  const r = validatePhone('514-ABC-0399', 'CA');
  expect(r.valid).toBe(false);
  expect(r.e164).toBeNull();
});

test('validatePhone : indicatif regional commencant par 0 ou 1 -> invalide', () => {
  expect(validatePhone('014-705-0399', 'CA').valid).toBe(false);
  expect(validatePhone('114-705-0399', 'CA').valid).toBe(false);
});

test('validatePhone : echange (3 chiffres suivants) commencant par 0 ou 1 -> invalide', () => {
  expect(validatePhone('514-005-0399', 'CA').valid).toBe(false);
  expect(validatePhone('514-105-0399', 'CA').valid).toBe(false);
});

test('validatePhone : 11 chiffres sans le "1" de tete attendu -> invalide', () => {
  const r = validatePhone('25147050399', 'CA'); // 11 chiffres, ne commence pas par 1
  expect(r.valid).toBe(false);
});

// ===================== Region hors Amerique du Nord =====================

test('validatePhone : region hors CA/US sans "+" -> exige le format international', () => {
  const r = validatePhone('0612345678', 'FR');
  expect(r.valid).toBe(false);
  expect(r.errorCode).toBe('requires_plus');
});

test('validatePhone : region hors CA/US avec "+" -> valide, normalise', () => {
  const r = validatePhone('+33 6 12 34 56 78', 'FR');
  expect(r.valid).toBe(true);
  expect(r.e164).toBe('+33612345678');
});

// ===================== Formatage en direct =====================

test('formatNordAmericainPendantLaFrappe : groupes progressifs (xxx) xxx-xxxx', () => {
  expect(formatNordAmericainPendantLaFrappe('5')).toBe('(5');
  expect(formatNordAmericainPendantLaFrappe('514')).toBe('(514');
  expect(formatNordAmericainPendantLaFrappe('5147')).toBe('(514) 7');
  expect(formatNordAmericainPendantLaFrappe('514705')).toBe('(514) 705');
  expect(formatNordAmericainPendantLaFrappe('5147050399')).toBe('(514) 705-0399');
  expect(formatNordAmericainPendantLaFrappe('')).toBe('');
});

test('formatPhoneAsYouType : laisse un numero international explicite intact', () => {
  expect(ressembleAInternational('+33 6 12 34 56')).toBe(true);
  expect(formatPhoneAsYouType('+33 6 12 34 56 78')).toBe('+33 6 12 34 56 78');
});

test('formatPhoneAsYouType : reformate un "+1..." comme nord-americain', () => {
  expect(ressembleAInternational('+1 514 705 0399')).toBe(false);
  expect(formatPhoneAsYouType('+1 514 705 0399')).toBe('(514) 705-0399');
});
