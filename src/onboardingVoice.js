// ===================== Voix du parcours guide (src/GuidedOnboarding.js, 16 decembre 2026) =======
// Une phrase ANGLAISE par etape (jamais traduite -- "voix IA en anglais", independante de la
// langue de l'interface, qui pilote seulement les sous-titres affiches a l'ecran). Textes exacts
// documentes dans docs/ONBOARDING_VOICE.md (a garder IDENTIQUES ici et la-bas) -- generes en mp3
// dans public/audio/onboarding/en/{welcome,step-1..5,done}.mp3 quand ils existent.
//
// Repli en trois temps, jamais d'erreur visible pour l'utilisateur :
//   1. Fichier mp3 existe -- joue (new Audio().play()).
//   2. Fichier absent/injouable (404, decodage impossible...) -- window.speechSynthesis, voix
//      en-US, meme texte exact.
//   3. speechSynthesis indisponible non plus (navigateur trop ancien, environnement sans audio) --
//      reste completement silencieux, ne leve jamais d'exception.
// `playOnboardingVoice` retourne toujours une fonction `arreter()` a appeler quand l'utilisateur
// avance d'etape ou quitte le parcours (coupe le son en cours, qu'il vienne du fichier ou de la
// synthese).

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
// docs/ONBOARDING_VOICE.md) -- src/GuidedOnboarding.js peut lire ce drapeau une fois une piste
// disponible, sans toucher a la logique de voix ci-dessus.
export const BACKGROUND_MUSIC_ENABLED = false;

function supportsSpeechSynthesis() {
  return (
    typeof window !== 'undefined' &&
    !!window.speechSynthesis &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

// Exporte separement pour les tests (et un eventuel reglage "lire a nouveau" plus tard) --
// `onEnd` est appele a la fin de la phrase (jamais a l'erreur/l'annulation, le repli silencieux
// n'a rien a notifier).
export function speakWithBrowserVoice(text, { onEnd } = {}) {
  if (!supportsSpeechSynthesis()) return null;
  const utterance = new window.SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  if (onEnd) utterance.onend = onEnd;
  window.speechSynthesis.speak(utterance);
  return utterance;
}

export function stopAllVoice() {
  try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* ignore */ }
}

// Joue la voix d'une etape ('welcome' | 'step1'..'step5' | 'done'). Ne fait RIEN avant le premier
// clic de l'utilisateur -- src/GuidedOnboarding.js n'appelle cette fonction qu'apres "Commencer"
// (politique de lecture automatique des navigateurs + consigne explicite "pas d'autoplay avant le
// premier clic"). Retourne une fonction `arreter()` idempotente.
export function playOnboardingVoice(stepKey, { onEnd } = {}) {
  const texte = VOICE_TEXTS[stepKey];
  if (!texte) return () => {};

  let arrete = false;
  const AudioCtor = typeof window !== 'undefined' ? window.Audio : undefined;

  function lireAvecSynthese() {
    if (arrete) return;
    const utterance = speakWithBrowserVoice(texte, { onEnd });
    if (!utterance && onEnd) onEnd();
  }

  if (typeof AudioCtor === 'function') {
    let bascule = false;
    function basculerSurSynthese() {
      if (arrete || bascule) return;
      bascule = true;
      lireAvecSynthese();
    }

    let audio;
    try {
      audio = new AudioCtor(AUDIO_FILES[stepKey]);
    } catch {
      lireAvecSynthese();
      return function arreter() { arrete = true; stopAllVoice(); };
    }
    audio.addEventListener('error', basculerSurSynthese);
    if (onEnd) audio.addEventListener('ended', onEnd, { once: true });

    let resultatLecture;
    try {
      resultatLecture = audio.play();
    } catch {
      basculerSurSynthese();
    }
    if (resultatLecture && typeof resultatLecture.catch === 'function') {
      resultatLecture.catch(basculerSurSynthese);
    }

    return function arreter() {
      arrete = true;
      try { audio.pause(); } catch { /* ignore */ }
      stopAllVoice();
    };
  }

  lireAvecSynthese();
  return function arreter() { arrete = true; stopAllVoice(); };
}
