# Interrupteurs (feature flags)

Betrics se concentre sur l'analyse avancée des joueurs et la gestion de bankroll pour la bêta et
le lancement. Les Pools, les futurs outils de pooler, le fil d'actualité et les futurs sports
(NFL, MLB, NBA) existent déjà en partie dans le code — ou seront construits plus tard — mais ne
sont **pas** offerts aux utilisateurs pour l'instant. Rien de tout ça n'est supprimé : le code,
les tables, les migrations et les tests restent intacts. On les cache seulement derrière un
drapeau, pour pouvoir les livrer plus tard sans toucher au schéma ni réécrire la navigation.

Le système vit dans `src/featureFlags.js`.

## Ajouter un nouveau drapeau

1. Ajoute une entrée dans l'objet `FEATURE_FLAGS` (généralement à `false` par défaut — un
   drapeau qu'on ajoute est le plus souvent une fonctionnalité qu'on n'est pas encore prêt à
   montrer à tout le monde, visible seulement en admin-preview le temps de la valider) :

   ```js
   export const FEATURE_FLAGS = {
     pool: false,
     poolTools: false,
     newsFeed: false,
     guidedOnboarding: true,
     // nfl: false,
   };
   ```

   `guidedOnboarding` (`src/GuidedOnboarding.js`) est un bon exemple du cycle de vie complet d'un
   drapeau : il remplace entièrement un parcours existant (ProfileSetup + l'onboarding, voir
   `src/App.js`) plutôt que de cacher un simple bouton/une page — le composant écrit lui-même
   TOUS les champs que les deux étapes existantes auraient écrits, pour que l'état
   `profileCompleted`/`onboardingCompleted` lu par `src/App.js` reste cohérent quel que soit
   l'état du drapeau. Livré d'abord à `false` (admin-preview uniquement, le temps de la
   validation), puis passé à `true` le 16 décembre 2026 une fois prêt pour tout le monde — **un
   drapeau n'est pas forcément voué à rester `false` pour toujours**, le flipper dans
   `FEATURE_FLAGS` fait partie du cycle normal de livraison. L'ancien parcours
   (`src/ProfileSetup.js` + `src/Onboarding.js`) reste intact dans le code comme repli : couper
   le drapeau (localement, ou via `REACT_APP_FEATURE_GUIDED_ONBOARDING=false`, voir plus bas) y
   fait retomber tout le monde instantanément, sans redéploiement de code. Un compte **déjà
   inscrit** (profil et onboarding déjà complets) ne voit jamais ce parcours, quel que soit
   l'état du drapeau — seule la création d'un nouveau profil en dépend.

   Depuis la refonte du 16 décembre 2026, `guidedOnboarding` fonctionne aussi **avant** la
   création du compte (route `/commencer`, voir `onOpenAuth` dans `src/App.js` : "Get started"
   y mène directement dès que le drapeau est actif, au lieu de l'ancien onboarding pré-inscription)
   — un bon modèle si un futur drapeau doit lui aussi remplacer une étape pré-compte :
   - Les réponses restent en `localStorage` (`src/guidedOnboardingStorage.js`) tant qu'aucun
     compte n'existe (Loi 25 — rien envoyé au serveur avant la création réelle du compte), et sont
     appliquées à `profiles` par `src/App.js:chargerProfil()` à la toute première connexion
     (après une confirmation de courriel, ou un retour de Google OAuth) — même mécanisme que
     l'ancien `src/Onboarding.js`, clé `localStorage` différente pour ne jamais les mélanger.
   - Un utilisateur déjà authentifié avec un profil incomplet (reprise après Google, ou tout
     autre cas) reprend à la première étape qui lui manque, jamais depuis le début.
   - L'aperçu du tableau de bord à côté (bureau) ou sous (mobile) le parcours monte le **vrai**
     `src/Home.js` — et sur bureau, la **vraie** `src/AppNav.js:AppSidebar` (extraite d'`App.js`
     dans son propre fichier spécifiquement pour éviter un cycle d'import avec
     `GuidedOnboarding.js`) — alimentés par des données d'exemple injectées via une prop dédiée
     (`exampleData`) plutôt qu'une maquette séparée à maintenir à la main. Depuis la refonte
     mobile du 16 décembre 2026, l'aperçu mobile monte lui aussi ce vrai dashboard (sans chrome de
     navigation) directement à la largeur de l'écran, toujours visible — plus de carte compacte
     repliable.
   - L'étape "style de bankroll" a été remplacée le 16 décembre 2026 par une étape "Tes
     bookmakers" (`src/GuidedOnboarding.js:Step3Bookmakers`, catalogue dans
     `src/bookmakersCatalog.js`, à valider manuellement — voir `docs/BOOKMAKERS_CATALOG.md`) :
     grille par défaut filtrée par pays+région (étape 2), recherche couvrant tout le catalogue
     sans filtre de région, ajout d'un bookmaker personnalisé si introuvable. Étape passable sans
     rien cocher. Chaque bookmaker coché devient, à la création du compte, une ligne
     `user_bookmakers` (préférence, RLS par utilisateur — voir
     `supabase/migrations/20261216_user_bookmakers.sql`) **et** un compte Bankroll à 0$
     (`bankroll_accounts`, `kind` reconnu quand il existe sinon `'other'`) — même mécanisme de
     création de compte que l'ancien `src/Onboarding.js`. La colonne `profiles.bankroll_style`
     reste en place mais n'est plus écrite (règle des migrations additives, rien à supprimer).

2. Dans le composant qui doit cacher/montrer la fonctionnalité, utilise :
   - `isFeatureEnabled('monDrapeau', { isAdmin })` si le composant connaît déjà `isAdmin`
     (ex. `src/App.js:AppInner`, qui l'utilise par ailleurs pour la page `/admin` et le menu de
     profil) — **ne jamais** appeler `useFeature()` dans ce cas, ça dupliquerait l'abonnement à
     la session et l'appel RPC `is_admin()`.
   - `useFeature('monDrapeau')` si le composant n'a pas `isAdmin` sous la main (ex. le site
     public non connecté, `src/PublicSite.js`/`src/Navbar.js`). Le hook gère lui-même sa
     session et son statut admin.

3. Pour toute route/page qui ne doit plus être accessible : redirige proprement (pas de message
   d'erreur), voir le garde-fou de `/pool` dans `src/App.js` (effet qui appelle `irVersOnglet`
   une fois `profilCharge` vrai) comme modèle. **Attention** si la même URL sert à la fois le
   site public (non connecté) et l'app connectée (comme `/pool`) : ne jamais appeler
   `navigate()`/`pushState` dans le composant public pour ce genre de route — un utilisateur
   réellement connecté passe toujours brièvement par ce composant pendant que la session se
   charge (`utilisateur` encore `null`), et un `navigate()` à ce moment-là écraserait l'URL avant
   même que l'app connectée n'ait eu la chance de s'afficher. Contente-toi de changer le
   *contenu* affiché (voir `PublicSite.js`, la route `/pool`), jamais l'URL, pour ces cas-là.

4. Si un admin doit voir la fonctionnalité en avant-première, affiche le badge
   `AdminPreviewBadge` (`src/App.js`, clé i18n `admin_preview_badge`) à côté de l'entrée de menu
   ou en haut de la page — seulement quand la fonctionnalité n'est visible QUE grâce au statut
   admin (jamais quand le drapeau/la variable d'environnement l'active réellement pour tout le
   monde). Calcule cette condition dynamiquement (`!isFeatureEnabled('monDrapeau', { isAdmin:
   false })`, voir `src/App.js` pour `guidedOnboarding` et sa prop `showAdminPreviewBadge`) plutôt
   que de coder en dur "admin uniquement" : le badge disparaît alors tout seul le jour où le
   drapeau passe à `true` pour tout le monde (comme `guidedOnboarding` depuis le 16 décembre
   2026), sans toucher au composant qui l'affiche — et réapparaît tout seul si le drapeau est
   ensuite coupé pour tout le monde sauf les admins.

## Activer/désactiver un drapeau pour un aperçu Vercel (ou en production)

Chaque drapeau peut être forcé par une variable d'environnement, sans toucher à sa valeur par
défaut dans `FEATURE_FLAGS` :

```
REACT_APP_FEATURE_POOL=true
REACT_APP_FEATURE_GUIDED_ONBOARDING=false
```

Le nom suit `REACT_APP_FEATURE_<NOM_DU_DRAPEAU_EN_SNAKE_CASE>` : le nom du drapeau (camelCase
dans `FEATURE_FLAGS`, ex. `guidedOnboarding`) est automatiquement converti en SNAKE_CASE
(`GUIDED_ONBOARDING`, pas `GUIDEDONBOARDING`) avant de chercher la variable — un drapeau d'un
seul mot (`pool` → `POOL`) n'est pas affecté par cette conversion. Accepte `true` ou `1` pour
forcer l'activation, `false` ou `0` (ou toute autre valeur) pour forcer la désactivation — y
compris pour **couper** un drapeau qui vaut `true` par défaut dans `FEATURE_FLAGS` (c'est le cas
d'usage de `REACT_APP_FEATURE_GUIDED_ONBOARDING=false` ci-dessus : utile pour un rollback rapide
sans toucher au code, le temps d'investiguer un problème en production).

- `REACT_APP_` est le préfixe **obligatoire** de Create React App pour qu'une variable soit
  exposée au bundle client (voir `src/supabase.js` pour le même usage avec les clés Supabase) —
  elle est inlinée au moment du build, jamais lue dynamiquement à l'exécution. Il faut donc
  redéployer (ou relancer le build) après avoir changé sa valeur.
- Dans le dashboard Vercel, ajoute la variable sur l'environnement **Preview** (pas Production)
  pour que seuls les aperçus de branche/PR activent la fonctionnalité — la production garde la
  valeur par défaut de `FEATURE_FLAGS`.
- Un admin connecté voit toujours la fonctionnalité quel que soit l'environnement, sans avoir
  besoin de cette variable — elle sert à montrer la fonctionnalité à des personnes qui ne sont
  pas admin sur cet aperçu précis (ex. un client, un testeur externe).

## Règle des migrations additives

Pendant qu'une ancienne version de l'app est encore en ligne (déploiement progressif, aperçu
Vercel qui coexiste avec la production, rollback possible), **toute migration doit rester
compatible avec le code qui tourne encore côté client sans elle** :

- N'ajoute jamais une colonne/contrainte `NOT NULL` sans valeur par défaut sur une table déjà en
  production — l'ancien code qui insère des lignes sans cette colonne casserait.
- Ne renomme et ne supprime jamais une colonne, une table ou une fonction RPC encore utilisée par
  le code en ligne — ajoute la nouvelle version à côté, migre les lecteurs/écrivains, puis
  seulement là retire l'ancienne (dans une migration séparée, une fois sûr que plus aucune
  version déployée ne s'en sert).
- Une fonctionnalité derrière un drapeau peut très bien avoir sa migration déjà appliquée en
  production avant que le drapeau ne passe à `true` — c'est même l'idée : le schéma est prêt à
  l'avance, le drapeau contrôle uniquement ce que les utilisateurs *voient*. Voir
  `supabase/migrations/20261030_pools_foundation.sql` et les migrations `pool_*` suivantes,
  déjà appliquées alors que le Pool est aujourd'hui caché par `FEATURE_FLAGS.pool`.
- Une migration qui ajoute une table/colonne doit toujours utiliser `if not exists` /
  `add column if not exists` (voir n'importe quelle migration du dossier `supabase/migrations/`
  pour la convention) — une migration doit pouvoir être rejouée sans erreur.

## Mode liste d'attente (`WAITLIST_MODE`, 19 décembre 2026)

Avant le lancement public, tout nouvel inscrit crée un vrai compte vérifié mais n'a **pas** accès
au dashboard : il voit `src/WaitlistPage.js` à la place. Les comptes déjà inscrits **avant** ce
mode sont traités exactement pareil — aucun grandfathering, voir la migration
`supabase/migrations/20261219_waitlist.sql` qui repasse explicitement tous les profils existants à
`'waitlist'`. Seuls les admins (`is_admin()`) accèdent normalement tant que le mode est actif.

- Vit dans `src/securityConfig.js:isWaitlistModeEnabled()` — **volontairement une fonction**, pas
  une constante précalculée comme `TWO_FACTOR_TOTP_ENABLED` du même fichier : elle relit
  `process.env` à chaque appel (même raison que `isFeatureEnabled` dans `src/featureFlags.js`) pour
  qu'un test puisse la faire basculer dans son propre `beforeEach` sans réimporter le module. Coupée
  via `REACT_APP_WAITLIST_MODE=false` — **sans** le préfixe `FEATURE_` des autres drapeaux
  (`REACT_APP_FEATURE_...`) : volontairement **en dehors** du système `FEATURE_FLAGS`/
  `isFeatureEnabled`, dont la sémantique ("un admin voit toujours la fonctionnalité cachée") serait
  inversée ici — un admin doit au contraire toujours **contourner** la liste d'attente, jamais la
  "prévisualiser" comme une fonctionnalité à tester. Le contournement admin est vérifié séparément
  côté appelant (`src/App.js`, `!isAdmin && accessStatus !== 'approved'`).
- `src/setupTests.js` désactive ce drapeau par défaut pour **toute** la suite de tests (la quasi-
  totalité des tests existants simulent un utilisateur déjà approuvé) ; `src/AppWaitlist.test.js`
  le réactive explicitement dans son propre `beforeEach`.
- Statut d'accès : `profiles.access_status` (`'waitlist'` | `'approved'`), lu via le RPC
  `get_my_access()`. Un client ne peut jamais se l'attribuer lui-même — RLS "update own profile"
  existante le permettrait sinon (même risque que `profiles.is_admin` avant sa sécurisation, voir
  `supabase/migrations/20261119_2_profiles_is_admin.sql`) — protégé par un trigger
  (`protect_waitlist_columns()`) qui n'autorise le changement que si l'appelant est admin ou si
  `auth.uid()` est NULL (migration/éditeur SQL). Un admin passe `'approved'` via
  `admin_approve_user(email)` / `admin_approve_all_waitlist()` (page `/admin`, avec confirmation
  explicite pour la seconde).
- Parrainage : `profiles.referral_code` (généré, immuable) / `profiles.referred_by` (positionné
  une seule fois, uniquement via le RPC `claim_referral(code)` — jamais en écriture directe,
  protégé par un drapeau de transaction locale dans le même trigger). Paliers de récompense
  (`src/referralConfig.js`, un seul fichier à modifier) comptés uniquement sur les amis au courriel
  **vérifié** (`get_my_referrals()`, anti-abus). Le code `?ref=` est mémorisé en `localStorage` dès
  l'accueil public (`src/PublicSite.js`) et réclamé une seule fois à la toute première connexion
  (`src/App.js:chargerProfil()`), même mécanisme "appliqué une fois puis effacé" que les réponses
  du parcours guidé.
- La vérification du courriel par code (étape 5 du parcours guidé, `src/GuidedOnboarding.js`)
  utilise `supabase.auth.verifyOtp({ type: 'signup' })` — remplace l'ancien écran "Check your
  email" (lien de confirmation). Google reste sans code (courriel déjà vérifié par Google).
