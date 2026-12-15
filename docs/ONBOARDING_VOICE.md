# Voix du parcours guidé (`guidedOnboarding`)

**Mise de côté depuis le 16 décembre 2026** (`ONBOARDING_VOICE_ENABLED = false` dans
`src/onboardingVoice.js`) : aucun son ne joue actuellement dans le parcours guidé, et il n'y a
plus de pastille/interrupteur de son dans l'interface. Le module reste en place, textes et noms
de fichiers inchangés, prêt à être réactivé une fois de vrais mp3 enregistrés — voir la section
« Comment réactiver » plus bas.

Le parcours guidé de configuration du compte (`src/GuidedOnboarding.js`, derrière le drapeau
`guidedOnboarding` dans `src/featureFlags.js`) est conçu pour être accompagné d'une voix IA **en
anglais**, indépendante de la langue de l'interface. Une phrase par étape, jouée à l'entrée de
l'étape, coupée dès que l'utilisateur avance.

La logique de lecture (fichier mp3 → silence si absent) vit dans `src/onboardingVoice.js`. Le
repli `speechSynthesis` (voix robotique du navigateur) a été **retiré** le 16 décembre 2026 — un
mp3 manquant rend simplement l'étape silencieuse, plus de voix de repli. Ce document existe pour
que les textes restent **identiques** entre le code (`VOICE_TEXTS`) et les fichiers audio
enregistrés — ne modifie jamais l'un sans l'autre.

## Comment réactiver

1. Enregistre les 7 fichiers mp3 (voir les consignes plus bas) dans
   `public/audio/onboarding/en/`.
2. Repasse `ONBOARDING_VOICE_ENABLED` à `true` dans `src/onboardingVoice.js`.
3. Si des sous-titres/un interrupteur de son sont voulus à nouveau dans l'interface, il faut les
   réintroduire dans `src/GuidedOnboarding.js` (retirés le 16 décembre 2026 avec le repli
   `speechSynthesis`) — ce ne sont plus seulement un drapeau à activer.

## Textes exacts

| Clé | Fichier attendu | Texte |
|---|---|---|
| `welcome` | `public/audio/onboarding/en/welcome.mp3` | "Welcome to Betrics. I'll help you set things up in about a minute." |
| `step1` | `public/audio/onboarding/en/step-1.mp3` | "First, tell me who you are, and pick a username." |
| `step2` | `public/audio/onboarding/en/step-2.mp3` | "Now, your date of birth and where you live. This helps us keep Betrics responsible." |
| `step3` | `public/audio/onboarding/en/step-3.mp3` | "How do you manage your bankroll today? There's no wrong answer. It just shapes your starting view." |
| `step4` | `public/audio/onboarding/en/step-4.mp3` | "Pick how you like to read odds, and the leagues you follow." |
| `step5` | `public/audio/onboarding/en/step-5.mp3` | "Last step. Confirm your contact details, and you're in." |
| `done` | `public/audio/onboarding/en/done.mp3` | "You're all set. Let's get to work." |

Aucune phrase ne promet de gains, de profit ni de garantie — à préserver dans toute future
révision des textes.

## Comment générer les fichiers mp3

But : une voix chaleureuse, un rythme calme — jamais une voix de pub excitée ou pressée. Ce
parcours remplace une étape administrative (inscription) par quelque chose d'accueillant ; le ton
doit rassurer, pas vendre.

Consignes pour la personne (ou l'outil de synthèse vocale) qui enregistre :

1. **Voix** : anglais américain (`en-US`), timbre chaud et posé — pense à un·e guide qui
   accueille quelqu'un, pas à un·e animateur·rice de promotion. Évite les voix synthétiques trop
   énergiques ou monocordes.
2. **Rythme** : lent à modéré (~140-150 mots/minute), avec de légères pauses après les virgules.
   Jamais pressé — l'utilisateur doit sentir qu'il a le temps.
3. **Ponctuation = respiration** : chaque phrase ci-dessus contient volontairement des phrases
   courtes séparées par un point — respecte ces coupures à l'enregistrement plutôt que de tout
   lire d'un seul souffle.
4. **Aucune improvisation** : lis le texte exact de la colonne "Texte" ci-dessus, rien de plus
   (pas de "Hey there!", pas de nom de marque supplémentaire, pas de promesse). Le sous-titre
   affiché à l'écran doit correspondre mot pour mot à ce qui est entendu.
5. **Format de fichier** : `.mp3`, mono ou stéréo, 44.1 kHz, débit raisonnable (~96-128 kbps —
   c'est de la voix, pas de la musique, pas besoin d'un débit plus élevé). Normalise le volume
   (autour de -16 LUFS) pour qu'aucune étape ne soit plus forte/discrète qu'une autre.
6. **Nommage** : respecte exactement les noms de fichiers du tableau ci-dessus
   (`welcome.mp3`, `step-1.mp3` … `step-5.mp3`, `done.mp3`), dans `public/audio/onboarding/en/`.
   Un fichier manquant n'est PAS une erreur : `src/onboardingVoice.js` reste simplement
   silencieux pour cette étape précise (plus de repli `speechSynthesis`, retiré le 16 décembre
   2026) — jamais d'erreur visible pour l'utilisateur.

Si tu utilises un service de synthèse vocale IA (ElevenLabs, Play.ht, Azure/Google TTS, etc.),
choisis un préréglage "narration"/"conversational" plutôt que "advertisement"/"energetic", et
vérifie une phrase de test avant de générer les sept fichiers pour garder un ton cohérent entre
elles.

## Musique de fond

Point d'extension prévu mais **désactivé pour l'instant** : `BACKGROUND_MUSIC_ENABLED` (export de
`src/onboardingVoice.js`) vaut `false`. Si une piste d'ambiance est ajoutée plus tard, elle devra
rester nettement en retrait du volume de la voix (jamais plus forte que la narration) et respecter
`prefers-reduced-motion`/le choix "son coupé" de l'utilisateur exactement comme la voix.
