import { playOnboardingVoice, VOICE_TEXTS, ONBOARDING_VOICE_ENABLED } from './onboardingVoice';

// ===================== Voix du parcours guide -- mise de cote (16 decembre 2026) =====================
// ONBOARDING_VOICE_ENABLED=false : AUCUN son ne doit jamais jouer, meme si un mp3 existe/est
// jouable. Le repli speechSynthesis a ete entierement retire (plus de voix robotique) -- voir
// docs/ONBOARDING_VOICE.md pour la reactivation future.

function mockAudioQuiReussit() {
  const instances = [];
  window.Audio = function MockAudio(src) {
    this.src = src;
    this.listeners = {};
    this.addEventListener = (evt, fn) => { this.listeners[evt] = fn; };
    this.play = jest.fn(() => Promise.resolve());
    this.pause = jest.fn();
    instances.push(this);
  };
  return instances;
}

const audioOriginal = window.Audio;
afterEach(() => { window.Audio = audioOriginal; delete window.Audio; });

test('ONBOARDING_VOICE_ENABLED est desactive (voix mise de cote)', () => {
  expect(ONBOARDING_VOICE_ENABLED).toBe(false);
});

test('drapeau desactive : aucun son ne joue, meme si un mp3 est present et jouable', () => {
  const instances = mockAudioQuiReussit();
  playOnboardingVoice('welcome');
  expect(instances).toHaveLength(0);
});

test('drapeau desactive : ne leve aucune exception, pour n\'importe quelle etape', () => {
  expect(() => playOnboardingVoice('welcome')).not.toThrow();
  expect(() => playOnboardingVoice('step3')).not.toThrow();
  expect(() => playOnboardingVoice('inconnue')).not.toThrow();
});

test('drapeau desactive : arreter() retourne est un no-op sur, jamais une exception', () => {
  const arreter = playOnboardingVoice('step2');
  expect(() => arreter()).not.toThrow();
});

test('les 7 textes de VOICE_TEXTS restent exacts (identiques a docs/ONBOARDING_VOICE.md), aucune promesse de gains', () => {
  expect(VOICE_TEXTS.welcome).toBe("Welcome to Betrics. I'll help you set things up in about a minute.");
  expect(VOICE_TEXTS.step1).toBe('First, tell me who you are, and pick a username.');
  expect(VOICE_TEXTS.step2).toBe('Now, your date of birth and where you live. This helps us keep Betrics responsible.');
  expect(VOICE_TEXTS.step3).toBe("How do you manage your bankroll today? There's no wrong answer. It just shapes your starting view.");
  expect(VOICE_TEXTS.step4).toBe('Pick how you like to read odds, and the leagues you follow.');
  expect(VOICE_TEXTS.step5).toBe("Last step. Confirm your contact details, and you're in.");
  expect(VOICE_TEXTS.done).toBe("You're all set. Let's get to work.");
  Object.values(VOICE_TEXTS).forEach(texte => {
    expect(texte.toLowerCase()).not.toMatch(/guarantee|win|profit|money back/);
  });
});
