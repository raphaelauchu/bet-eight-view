-- ===================== Parcours guide de configuration du compte (src/GuidedOnboarding.js) ======
-- Nouvelles colonnes utilisees par le parcours guide (derriere FEATURE_FLAGS.guidedOnboarding,
-- src/featureFlags.js -- desactive par defaut, visible seulement pour les admins). Purement
-- additive : `add column if not exists` partout, aucune colonne NOT NULL sans valeur par defaut,
-- aucune nouvelle policy RLS (les policies "select/insert/update own profile" existantes sur
-- `profiles`, deja en place pour first_name/last_name/username/etc., s'appliquent sans
-- modification). Les apercus Vercel partagent la base de PRODUCTION -- cette migration doit donc
-- pouvoir cohabiter sans casser quoi que ce soit avec l'ancien code client encore deploye tant que
-- le drapeau reste a `false`, voir docs/FEATURE_FLAGS.md ("Regle des migrations additives").

-- Telephone optionnel (format E.164 valide cote client, voir src/GuidedOnboarding.js) -- utilise
-- plus tard pour un code de verification (pas encore implemente). Jamais obligatoire.
alter table profiles add column if not exists phone text;

-- Style de bankroll auto-declare a l'etape 3 ('starting'|'casual'|'regular'|'pro', voir
-- src/GuidedOnboarding.js) -- personnalisation uniquement (comme onboarding_answers.betSize dans
-- l'onboarding actuel, 20261126_2_onboarding.sql), ne cree jamais de compte ni de solde.
alter table profiles add column if not exists bankroll_style text;

-- Consentement explicite aux courriels marketing (etape 5, case DECOCHEE par defaut -- LCAP/CASL,
-- jamais pre-cochee). `not null default false` : sans danger a ajouter sur une table deja en
-- production car un DEFAULT est fourni, les lignes existantes ET les futurs inserts du code
-- ancien (qui ignore cette colonne) obtiennent `false` automatiquement, jamais de NULL ambigu
-- quant au consentement.
alter table profiles add column if not exists marketing_consent boolean not null default false;
alter table profiles add column if not exists marketing_consent_at timestamptz;
