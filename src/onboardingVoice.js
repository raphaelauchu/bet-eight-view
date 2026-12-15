// ===================== Voix du parcours guide (src/GuidedOnboarding.js) =====================
// Mise de cote le 16 decembre 2026 (demande explicite : "la VOIX est mise de cote pour le
// moment") -- ONBOARDING_VOICE_ENABLED=false coupe TOUTE lecture (aucun son ne joue), mais le
// module reste en place, textes et noms de fichiers inchanges, pret a etre reactive plus tard
// avec de vrais mp3 (voir docs/ONBOARDING_VOICE.md). Le repli speechSynthesis (voix robotique du
// navigateur) a ete entierement RETIRE -- plus de pastille de voix ni d'interrupteur son dans le
// rendu (src/GuidedOnboarding.js) : si ce module est un jour reactive sans fichier mp3 present
// pour une etape, cette etape reste simplement silencieuse, pas de repli vers une voix robotique.
export const ONBOARDING_VOICE_ENABLED = false;

// Une phrase ANGLAISE par etape (jamais traduite -- "voix IA en anglais", independante de la
// langue de l'interface, qui pilote les sous-titres a l'ecran si le drapeau ci-dessus repasse a
// `true`). Textes exacts documentes dans docs/ONBOARDING_VOICE.md -- a garder IDENTIQUES ici et
// la-bas. Generes en mp3 dans public/audio/onboarding/en/{welcome,step-1..5,done}.mp3.
export const VOICE_TEXTS = {
  welcome: "Welcome to Betrics. I'll help you set things up in about a minute.",
  step1: 'First, tell me who you are, and pick a username.',
  step2: 'Now, your date of birth and where you live. This helps us keep Betrics responsible.',
  step3: "How do you manage your bankroll today? There's no wrong answer. It just shapes your starting view.",
  step4: 'Pick how you like to read odds, and the leagues you follow.',
  step5: "Last step. Confirm your contact details, and you're in.",
  done: "You're all set. Let's get to work.",
};

const AUDIO_FILES = {
  welcome: '/audio/onboarding/en/welcome.mp3',
  step1: '/audio/onboarding/en/step-1.mp3',
  step2: '/audio/onboarding/en/step-2.mp3',
  step3: '/audio/onboarding/en/step-3.mp3',
  step4: '/audio/onboarding/en/step-4.mp3',
  step5: '/audio/onboarding/en/step-5.mp3',
  done: '/audio/onboarding/en/done.mp3',
};

// Point d'extension pour une future musique de fond (desactivee pour l'instant, voir
// docs/ONBOARDING_VOICE.md).
export const BACKGROUND_MUSIC_ENABLED = false;

// Joue la voix d'une etape ('welcome' | 'step1'..'step5' | 'done') si ONBOARDING_VOICE_ENABLED
// est actif ET que le fichier mp3 correspondant existe et est jouable -- sinon NE FAIT RIEN,
// silencieusement, jamais d'exception. Retourne toujours une fonction `arreter()` idempotente.
export function playOnboardingVoice(stepKey, { onEnd } = {}) {
  if (!ONBOARDING_VOICE_ENABLED) return () => {};
  const texte = VOICE_TEXTS[stepKey];
  if (!texte) return () => {};
  const AudioCtor = typeof window !== 'undefined' ? window.Audio : undefined;
  if (typeof AudioCtor !== 'function') return () => {};

  let audio;
  try {
    audio = new AudioCtor(AUDIO_FILES[stepKey]);
  } catch {
    return () => {};
  }
  if (onEnd) audio.addEventListener('ended', onEnd, { once: true });
  try {
    const resultatLecture = audio.play();
    if (resultatLecture && typeof resultatLecture.catch === 'function') {
      resultatLecture.catch(() => { /* fichier absent/injouable -- silencieux */ });
    }
  } catch { /* ignore */ }

  return function arreter() {
    try { audio.pause(); } catch { /* ignore */ }
  };
}
