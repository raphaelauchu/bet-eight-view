const fs = require('fs');
const path = require('path');

// ===================== Garde-fou anti-couleurs blanc/noir codees en dur (19 decembre 2026) ======
// Objectif : empecher qu'un futur changement reintroduise le bogue trouve pendant l'audit du
// mode clair (src/Analyses.js:CarteMatchJoueurs -- un `color: '#fff'` fige rendait les noms
// d'equipe invisibles une fois la carte du calendrier passee en blanc par le theme clair).
//
// Portee : fichiers "ecrans de l'app connectee" qui DOIVENT suivre le theme (voir la liste
// FICHIERS_COUVERTS plus bas). Les pages marketing/parcours guide (src/GuidedOnboarding.js,
// src/Landing*.js, src/PublicFooter.js, src/PublicShared.js, src/PublicSite.js,
// src/WaitlistPage.js) sont des designs DELIBEREMENT toujours sombres (confirme pendant
// l'audit : aucune de ces pages ne lit var(--c-*)/var(--color-*), construites sur leur propre
// systeme --ws-*/.go2-* jamais redefini en theme clair) -- hors-perimetre, exception de fichier
// justifiee, pas une negligence. src/ShareStats.js dessine une image de partage sur <canvas>
// (ctx.fillStyle) : l'API canvas ne lit jamais les proprietes CSS color/backgroundColor visees
// par ce test, donc rien a exclure explicitement la-bas.
//
// Detection : litteral EXACT blanc/noir ('#fff', '#ffffff', '#000', '#000000', 'white', 'black',
// insensible a la casse) comme valeur de color/backgroundColor/borderColor/background (objets de
// style inline) ou d'un attribut JSX stroke=/fill= (icones SVG). Les variantes translucides
// (rgba(255,255,255,x)/rgba(0,0,0,x)) ne sont PAS couvertes ici par choix : elles servent tres
// majoritairement a des usages legitimes et deja theme-independants (scrim d'arriere-plan de
// modale, ombres portees) -- un garde-fou "simple" sur ces variantes produirait trop de bruit
// pour sa valeur ; le bogue reel trouve etait toujours un litteral plein, jamais translucide.
//
// Exception generique (pas une liste par fichier) : un blanc/noir sur la MEME ligne qu'une
// couleur d'accent (#f97316 ou son degrade #ea580c) est accepte sans etre liste individuellement
// -- l'accent ne change jamais de theme, donc un texte/icone blanc dessus reste correct dans les
// deux themes (ex. boutons CTA orange, badges, pastilles actives). Les quelques exceptions
// restantes (non liees a l'accent) sont listees explicitement ci-dessous avec leur raison.

const FICHIERS_COUVERTS = [
  'Analyses.js', 'HockeyTicker.js', 'DropdownPill.js',
  'Home.js', 'BetRow.js', 'Bankroll.js', 'BankrollCalendar.js', 'WealthsimpleChart.js',
  'AddAccountBody.js', 'AddAccountSheet.js', 'Bets.js', 'BetAutoForm.js', 'BetDetailSheet.js', 'BetImportFlow.js',
  'Favoris.js',
  'SettingsPage.js', 'SecurityPage.js', 'ProfilePage.js', 'ProfileSetup.js',
  'TwoFactorChallenge.js', 'DeleteAccountModal.js',
  'AppNav.js', 'Navbar.js',
  'RankPage.js',
  'BottomSheet.js', 'ShareStats.js',
  'SportsbookWaitlist.js',
];

// Exceptions explicites, non liees a l'accent orange : substring unique de la ligne -> raison.
// Si une ligne signalee contient une de ces sous-chaines, elle est consideree justifiee.
const EXCEPTIONS_EXPLICITES = [
  {
    sousChaine: "backgroundColor: 'white', position: 'absolute', top: '3px'",
    fichier: 'SettingsPage.js',
    raison: 'Bouton a bascule (switch) : le rond blanc glisse sur une piste orange/grise -- '
      + 'toujours blanc, quel que soit le theme, meme principe que les interrupteurs iOS.',
  },
  {
    sousChaine: "backgroundColor: 'white', padding: '12px', borderRadius: '12px', display: 'inline-block'",
    fichier: 'SecurityPage.js',
    raison: 'Conteneur du QR code TOTP (SVG genere par la librairie 2FA) : doit rester blanc '
      + 'pour que le QR code reste scannable, quel que soit le theme de l\'app.',
  },
  {
    sousChaine: 'fontWeight: \'800\', color: \'white\' }}>{r}</span>',
    fichier: 'Analyses.js',
    raison: 'Lettre W/L a l\'interieur du rond vert/rouge (var(--color-positive/negative)) de '
      + 'la sequence de forme recente : toujours blanche, lisible sur un rond plein quel que '
      + 'soit le theme (meme logique que le texte blanc sur l\'accent orange).',
  },
  {
    sousChaine: 'data-testid="analyse-forme-pastille"',
    fichier: 'Analyses.js',
    raison: 'Lettre V/D (carte de match riche, accueil Analyse, 2 janvier 2027) a l\'interieur '
      + 'du rond vert/rouge (var(--color-positive/negative)) de la sequence de forme recente : '
      + 'meme logique que la pastille W/L existante ci-dessus, toujours blanche sur un rond '
      + 'plein quel que soit le theme.',
  },
  {
    sousChaine: 'd="M0.823242 0.435547L32.7559 0.435547V3.42923H0.823242V0.435547Z" fill="black"',
    fichier: 'Analyses.js',
    raison: 'Trait de la ligne de but du mini-diagramme de patinoire (zones EDGE) : illustration '
      + 'a palette fixe (glace blanche/bleutee, bandes bleu marine, traits noirs) independante '
      + 'du theme de l\'app, comme un schema d\'arbitrage -- jamais destinee a s\'inverser.',
  },
  {
    sousChaine: 'strokeWidth="2.99369" strokeMiterlimit="10"',
    fichier: 'Analyses.js',
    raison: 'Contours de zones du meme mini-diagramme de patinoire (EDGE) que ci-dessus -- '
      + 'meme illustration a palette fixe, meme raison.',
  },
];

// Constantes locales reconnues comme "accent orange" ou "rouge destructif" meme quand la ligne
// signalee ne contient pas le litteral hex directement (ex. `backgroundColor: ORANGE` dans
// src/ProfileSetup.js/src/GuidedOnboarding.js, `backgroundColor: RED` dans
// src/DeleteAccountModal.js) -- un texte/icone blanc par-dessus reste correct dans les deux
// themes puisque ces boutons pleins (CTA accent, ou action destructive deja exclue du sweep
// positif/negatif par ailleurs) ne changent jamais de couleur de fond selon le theme.
const IDENTIFIANTS_FOND_FIXE = ['ORANGE', 'RED'];

const PROPRIETES_COULEUR = ['color', 'backgroundColor', 'borderColor', 'background'];
const VALEURS_INTERDITES = ['#fff', '#ffffff', '#000', '#000000', 'white', 'black'];

function construireRegexStyle() {
  const props = PROPRIETES_COULEUR.join('|');
  const valeurs = VALEURS_INTERDITES.map(v => v.replace('#', '\\#')).join('|');
  return new RegExp(`\\b(?:${props})\\s*:\\s*['"](?:${valeurs})['"]`, 'gi');
}

function construireRegexSvg() {
  const valeurs = VALEURS_INTERDITES.map(v => v.replace('#', '\\#')).join('|');
  return new RegExp(`\\b(?:stroke|fill)=['"](?:${valeurs})['"]`, 'gi');
}

const REGEX_STYLE = construireRegexStyle();
const REGEX_SVG = construireRegexSvg();
// #f97316/ea580c (accent orange, degrade inclus) et #ef4444 (rouge destructif deja exclu du
// sweep positif/negatif par ailleurs, voir Bankroll.js/SecurityPage.js/DeleteAccountModal.js) :
// un texte/icone blanc sur l'un de ces fonds pleins reste correct dans les deux themes.
const FOND_FIXE_RE = /#f97316|ea580c|#ef4444/i;
const IDENTIFIANT_FOND_FIXE_RE = new RegExp(`\\b(?:${IDENTIFIANTS_FOND_FIXE.join('|')})\\b`);

function trouverViolations(fichier, contenu) {
  const violations = [];
  const lignes = contenu.split('\n');
  lignes.forEach((ligne, i) => {
    const matches = [...ligne.matchAll(REGEX_STYLE), ...ligne.matchAll(REGEX_SVG)];
    if (matches.length === 0) return;
    if (FOND_FIXE_RE.test(ligne) || IDENTIFIANT_FOND_FIXE_RE.test(ligne)) return; // fond fixe (accent/destructif) : exception generique
    const exception = EXCEPTIONS_EXPLICITES.find(e => e.fichier === fichier && ligne.includes(e.sousChaine));
    if (exception) return;
    violations.push({ numero: i + 1, texte: ligne.trim() });
  });
  return violations;
}

describe('Garde-fou theme clair/sombre : pas de blanc/noir code en dur', () => {
  FICHIERS_COUVERTS.forEach(fichier => {
    test(`${fichier} : aucun litteral blanc/noir non justifie dans color/backgroundColor/borderColor/background/stroke/fill`, () => {
      const chemin = path.join(__dirname, fichier);
      const contenu = fs.readFileSync(chemin, 'utf8');
      const violations = trouverViolations(fichier, contenu);
      if (violations.length > 0) {
        const detail = violations.map(v => `  L${v.numero}: ${v.texte}`).join('\n');
        throw new Error(
          `${fichier} contient ${violations.length} couleur(s) blanc/noir codee(s) en dur, `
          + `probablement invisible(s) en theme clair ou sombre selon le fond. Remplacer par `
          + `var(--color-text)/var(--color-bg)/var(--color-card)/var(--c-xxx), ou ajouter une `
          + `exception justifiee dans EXCEPTIONS_EXPLICITES si c'est voulu :\n${detail}`
        );
      }
    });
  });
});
