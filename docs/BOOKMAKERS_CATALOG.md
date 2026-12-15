# Catalogue des bookmakers (à valider avant le lancement public)

Ce document liste le contenu de `src/bookmakersCatalog.js`, utilisé par l'étape "Tes bookmakers"
du parcours guidé (`src/GuidedOnboarding.js`). **Chaque entrée est marquée `verified: false`** :
la disponibilité exacte par province/État ci-dessous n'a pas été validée par un humain — elle sert
de point de départ raisonnable (notoriété publique) pour ne pas lancer avec une grille vide, pas
une affirmation légale. Merci de valider (ou corriger) chaque ligne avant d'activer cette étape
pour tout le monde.

Aucun lien d'affiliation nulle part dans le catalogue ni dans le composant qui l'affiche.

## Déjà utilisés dans les données/le code de Betrics

| Nom | Slug | `kind` (bankroll_accounts) | Pays | Régions par défaut |
|---|---|---|---|---|
| bet365 | `bet365` | `bet365` | CA, US | Toutes |
| Betway | `betway` | `betway` | CA, US | Toutes |
| Bet99 | `bet99` | `bet99` | CA | Toutes |
| Sports Interaction | `sports-interaction` | `sports_interaction` | CA | Toutes |
| Mise-o-jeu+ | `mise-o-jeu` | `mise_o_jeu` | CA | Québec seulement |
| DraftKings | `draftkings` | — (compte "Autre") | CA, US | Toutes |

## Autres opérateurs connus — Canada

| Nom | Slug | Pays | Régions par défaut |
|---|---|---|---|
| FanDuel | `fanduel` | CA, US | Toutes |
| BetMGM | `betmgm` | CA, US | Toutes |
| Caesars Sportsbook | `caesars` | CA, US | Toutes |
| PointsBet | `pointsbet` | CA, US | Toutes |
| PROLINE+ | `proline` | CA | Ontario seulement |
| theScore Bet | `thescore-bet` | CA | Ontario seulement |
| PlayNow | `playnow` | CA | Colombie-Britannique, Manitoba |
| Rivalry | `rivalry` | CA | Toutes |
| NorthStar Bets | `nordicbet` | CA | Ontario seulement |

## Autres opérateurs connus — États-Unis

| Nom | Slug | Pays | Régions par défaut |
|---|---|---|---|
| ESPN BET | `espnbet` | US | Toutes |
| Fanatics Sportsbook | `fanatics` | US | Toutes |
| Hard Rock Bet | `hardrock` | US | Toutes |
| Bally Bet | `bally-bet` | US | Toutes |

## Comment ça s'utilise

- **Grille par défaut** (`bookmakersForRegion`) : filtrée par le pays + la province/l'État choisis
  à l'étape 2 du parcours. Un utilisateur du Québec voit Mise-o-jeu+ en premier ; un utilisateur de
  l'Ontario voit PROLINE+/theScore Bet/NorthStar Bets en plus des opérateurs nationaux.
- **Recherche** (`searchBookmakers`) : couvre tout le catalogue, sans filtre de région — un
  utilisateur peut toujours retrouver un bookmaker qui n'est pas dans sa grille par défaut.
- **Bookmaker introuvable** : l'utilisateur peut ajouter un bookmaker personnalisé (texte libre,
  `is_custom: true`), stocké dans `user_bookmakers` comme n'importe quel autre choix.
- **À la création du compte** : chaque bookmaker coché crée une ligne dans `user_bookmakers`
  (préférence) **et** un compte Bankroll à 0 $ (`bankroll_accounts`, `kind` reconnu si disponible,
  sinon `'other'` avec le nom tel quel) — visible immédiatement dans Bankroll et dans le formulaire
  d'ajout d'un pari, sans aucune action supplémentaire.

## Pour ajouter/corriger une entrée

Modifier `BOOKMAKERS_CATALOG` dans `src/bookmakersCatalog.js`, puis régénérer ce document à la
main (même liste, même structure). Ne jamais ajouter de lien d'affiliation.
