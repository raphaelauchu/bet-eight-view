import { playOnboardingVoice, VOICE_TEXTS, speakWithBrowserVoice, stopAllVoice } from './onboardingVoice';

// ===================== Repli en 3 temps de la voix du parcours guide =====================
// mp3 jouable -> joue le fichier ; mp3 absent/injouable -> window.speechSynthesis (repli) ;
// rien de disponible -> silencieux, jamais d'exception. Voir docs/ONBOARDING_VOICE.md pour les
// textes exacts (doivent rester identiques a VOICE_TEXTS).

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

function mockAudioQuiEchoue() {
  const instances = [];
  window.Audio = function MockAudio(src) {
    this.src = src;
    this.listeners = {};
    this.addEventListener = (evt, fn) => { this.listeners[evt] = fn; };
    this.play = jest.fn(() => Promise.reject(new Error('404')));
    this.pause = jest.fn();
    instances.push(this);
  };
  return instances;
}

function mockSpeechSynthesis() {
  const speak = jest.fn();
  const cancel = jest.fn();
  window.speechSynthesis = { speak, cancel };
  window.SpeechSynthesisUtterance = function MockUtterance(text) {
    this.text = text;
    this.lang = '';
  };
  return { speak, cancel };
}

const audioOriginal = window.Audio;
const speechSynthesisOriginal = window.speechSynthesis;
const utteranceOriginal = window.SpeechSynthesisUtterance;

afterEach(() => {
  window.Audio = audioOriginal;
  window.speechSynthesis = speechSynthesisOriginal;
  window.SpeechSynthesisUtterance = utteranceOriginal;
  delete window.Audio;
  delete window.speechSynthesis;
  delete window.SpeechSynthesisUtterance;
});

test('fichier mp3 jouable : joue le fichier, n\'utilise jamais la synthese vocale', async () => {
  const instances = mockAudioQuiReussit();
  const { speak } = mockSpeechSynthesis();
  playOnboardingVoice('welcome');
  expect(instances).toHaveLength(1);
  expect(instances[0].src).toBe('/audio/onboarding/en/welcome.mp3');
  expect(instances[0].play).toHaveBeenCalledTimes(1);
  await Promise.resolve(); // laisse la promesse resolue de play() se propager
  expect(speak).not.toHaveBeenCalled();
});

test('fichier mp3 absent/injouable : bascule sur window.speechSynthesis avec le texte exact', async () => {
  mockAudioQuiEchoue();
  const { speak } = mockSpeechSynthesis();
  playOnboardingVoice('step1');
  // play() rejette de maniere asynchrone -- laisse le microtask se resoudre.
  await Promise.resolve();
  await Promise.resolve();
  expect(speak).toHaveBeenCalledTimes(1);
  const utterance = speak.mock.calls[0][0];
  expect(utterance.text).toBe(VOICE_TEXTS.step1);
  expect(utterance.lang).toBe('en-US');
});

test('mp3 absent ET speechSynthesis indisponible : reste silencieux, ne leve aucune exception', () => {
  mockAudioQuiEchoue();
  // Ni window.speechSynthesis ni window.SpeechSynthesisUtterance.
  expect(() => playOnboardingVoice('done')).not.toThrow();
});

test('aucune API audio du tout (ni Audio, ni speechSynthesis) : silencieux', () => {
  expect(() => playOnboardingVoice('step5')).not.toThrow();
});

test('arreter() coupe le fichier en cours de lecture', () => {
  const instances = mockAudioQuiReussit();
  const arreter = playOnboardingVoice('step2');
  arreter();
  expect(instances[0].pause).toHaveBeenCalledTimes(1);
});

test('arreter() annule la synthese vocale en cours', () => {
  const { cancel } = mockSpeechSynthesis();
  // Pas de window.Audio -- lecture directe via la synthese.
  const arreter = playOnboardingVoice('step3');
  arreter();
  expect(cancel).toHaveBeenCalled();
});

test('cle d\'etape inconnue : ne fait rien, aucune exception', () => {
  mockAudioQuiReussit();
  expect(() => playOnboardingVoice('etape-inexistante')).not.toThrow();
});

test('speakWithBrowserVoice/stopAllVoice fonctionnent isolement (sans API disponible)', () => {
  expect(speakWithBrowserVoice('test')).toBeNull();
  expect(() => stopAllVoice()).not.toThrow();
});

test('les 7 textes de VOICE_TEXTS sont exactement ceux de docs/ONBOARDING_VOICE.md (aucune promesse de gains)', () => {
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
