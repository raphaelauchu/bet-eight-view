# Interrupteurs (feature flags)

Betrics se concentre sur l'analyse avancée des joueurs et la gestion de bankroll pour la bêta et
le lancement. Les Pools, les futurs outils de pooler, le fil d'actualité et les futurs sports
(NFL, MLB, NBA) existent déjà en partie dans le code — ou seront construits plus tard — mais ne
sont **pas** offerts aux utilisateurs pour l'instant. Rien de tout ça n'est supprimé : le code,
les tables, les migrations et les tests restent intacts. On les cache seulement derrière un
drapeau, pour pouvoir les livrer plus tard sans toucher au schéma ni réécrire la navigation.

Le système vit dans `src/featureFlags.js`.

## Ajouter un nouveau drapeau

1. Ajoute une entrée dans l'objet `FEATURE_FLAGS` (toujours à `false` par défaut — un drapeau
   qu'on ajoute est une fonctionnalité qu'on n'est pas encore prêt à montrer à tout le monde) :

   ```js
   export const FEATURE_FLAGS = {
     pool: false,
     poolTools: false,
     newsFeed: false,
     guidedOnboarding: false,
     // nfl: false,
   };
   ```

   `guidedOnboarding` (src/GuidedOnboarding.js, 16 décembre 2026) est un bon exemple d'un drapeau
   qui remplace entièrement un parcours existant (ProfileSetup + l'onboarding, voir
   `src/App.js`) plutôt que de cacher un simple bouton/une page : le composant écrit lui-même
   TOUS les champs que les deux étapes existantes auraient écrits, pour que l'état
   `profileCompleted`/`onboardingCompleted` lu par `src/App.js` reste cohérent une fois le
   drapeau désactivé à nouveau ou pour un utilisateur qui n'est pas admin.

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
   monde).

## Activer un drapeau pour un aperçu Vercel

Chaque drapeau peut être forcé par une variable d'environnement, sans toucher à sa valeur par
défaut dans `FEATURE_FLAGS` (donc sans affecter la production) :

```
REACT_APP_FEATURE_POOL=true
```

Le nom suit toujours `REACT_APP_FEATURE_<NOM_DU_DRAPEAU_EN_MAJUSCULES>`. Accepte `true` ou `1`
pour forcer l'activation, `false` ou `0` (ou toute autre valeur) pour forcer la désactivation.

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
