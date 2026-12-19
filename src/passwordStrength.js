// ===================== Robustesse du mot de passe (22 decembre 2026) =====================
// Evaluation maison plutot qu'une dependance (zxcvbn est lourd -- dictionnaires volumineux --
// meme en chargement differe ; @zxcvbn-ts/core aurait exige une dependance + un import
// asynchrone pour un gain marginal ici) -- couvre les memes familles de faiblesses que zxcvbn a un
// niveau raisonnable : mots de passe/suites clavier courants, repetitions, suites alphanumeriques,
// et contenu reutilise (courriel/prenom/pseudo deja saisis a l'etape 1).
//
// 5 niveaux (0-4) : very_weak, weak, medium, strong, very_strong -- cles i18n go2_password_<label>
// (src/i18n.js). Les etapes 0-1 (very_weak/weak) BLOQUENT la creation du compte (voir
// src/GuidedOnboarding.js:peutCreerCompte, score >= 2).

const MOTS_DE_PASSE_COURANTS = [
  'password', 'passw0rd', '123456', '12345678', '123456789', '1234567890', '1234567',
  'qwerty', 'qwertyuiop', 'azerty', 'azertyuiop', 'asdfghjkl', 'zaq12wsx',
  'letmein', 'iloveyou', 'admin', 'welcome', 'monkey', 'dragon', 'football', 'baseball',
  'master', 'login', 'princess', 'solo', 'starwars', 'trustno1', 'sunshine', 'shadow',
  'superman', 'batman', 'abc123', '000000', '111111', '123123', '121212', 'motdepasse',
  'bonjour', 'soleil',
];

function contientMotDePasseCourant(minuscule) {
  return MOTS_DE_PASSE_COURANTS.some(m => minuscule.includes(m));
}

// Suite de 4+ caracteres consecutifs (ascendante ou descendante) sur les codes de caracteres --
// couvre aussi bien "1234"/"4321" que "abcd"/"dcba".
function contientSuite(minuscule) {
  for (let i = 0; i <= minuscule.length - 4; i++) {
    const a = minuscule.charCodeAt(i);
    const b = minuscule.charCodeAt(i + 1);
    const c = minuscule.charCodeAt(i + 2);
    const d = minuscule.charCodeAt(i + 3);
    if (b === a + 1 && c === a + 2 && d === a + 3) return true;
    if (b === a - 1 && c === a - 2 && d === a - 3) return true;
  }
  return false;
}

// 4 fois ou plus le meme caractere d'affilee (ex. "aaaa", "1111").
function contientRepetition(minuscule) {
  return /(.)\1{3,}/.test(minuscule);
}

// Penalise un mot de passe qui reutilise le courriel (partie avant @), le prenom ou le pseudo deja
// saisis -- ignore les fragments de moins de 3 caracteres (trop de faux positifs sinon).
function contientInfoPersonnelle(minuscule, { email, firstName, username } = {}) {
  const candidats = [email ? email.split('@')[0] : '', firstName, username]
    .map(v => (v || '').toLowerCase())
    .filter(v => v.length >= 3);
  return candidats.some(c => minuscule.includes(c));
}

const LABELS = ['very_weak', 'weak', 'medium', 'strong', 'very_strong'];

export function evaluerForceMotDePasse(motDePasse, contexte = {}) {
  const mdp = motDePasse || '';
  if (mdp.length === 0) return { score: 0, label: LABELS[0] };

  const minuscule = mdp.toLowerCase();

  let points = Math.min(mdp.length, 20) * 4; // longueur : jusqu'a 80
  if (mdp.length >= 12) points += 10;
  if (mdp.length >= 16) points += 10;

  let classes = 0;
  if (/[a-z]/.test(mdp)) classes++;
  if (/[A-Z]/.test(mdp)) classes++;
  if (/[0-9]/.test(mdp)) classes++;
  if (/[^a-zA-Z0-9]/.test(mdp)) classes++;
  points += classes * 12; // variete : jusqu'a 48

  if (contientMotDePasseCourant(minuscule)) points -= 70;
  if (contientSuite(minuscule)) points -= 30;
  if (contientRepetition(minuscule)) points -= 25;
  if (contientInfoPersonnelle(minuscule, contexte)) points -= 50;

  // Peu de caracteres DISTINCTS (ex. "aaaaaaaaaaaa1A!") : le bonus de longueur ci-dessus est
  // artificiel, rien ne remplace une vraie variete de contenu -- penalite independante de
  // contientRepetition (qui ne detecte que des repetitions consecutives, pas un alphabet pauvre
  // etale sur toute la longueur, ex. "ababababab").
  const caracteresDistincts = new Set(minuscule).size;
  if (caracteresDistincts <= 3) points -= 60;
  else if (caracteresDistincts <= 5) points -= 25;

  points = Math.max(0, points);

  let score;
  if (mdp.length < 8 || points < 30) score = 0;
  else if (points < 55) score = 1;
  else if (points < 80) score = 2;
  else if (points < 105) score = 3;
  else score = 4;

  return { score, label: LABELS[score] };
}
