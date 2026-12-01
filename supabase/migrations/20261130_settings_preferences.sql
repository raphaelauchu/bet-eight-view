-- ===================== Preferences d'affichage (format des cotes, devise) =====================
-- src/oddsFormat.js / src/PreferencesContext.js / src/SettingsPage.js. Stocke sur `profiles`
-- (deja soumise a RLS -- policies "select/insert/update own profile" existantes, creees hors de
-- ce dossier de migrations via le dashboard Supabase, voir 20261118_profiles_add_province.sql et
-- les migrations suivantes qui s'appuient sur la meme base -- rien a ajouter ici). Idempotente
-- (add column if not exists, drop constraint if exists avant de la recreer).
--
-- La cote CANONIQUE reste et reste decimale partout en base (paris.cote, bets_auto.cote) --
-- odds_format ne change AUCUNE donnee existante, seulement comment une cote decimale est
-- AFFICHEE/SAISIE cote client (voir src/oddsFormat.js:formatOdds/parseOdds).
alter table profiles add column if not exists odds_format text not null default 'decimal';
alter table profiles drop constraint if exists profiles_odds_format_check;
alter table profiles add constraint profiles_odds_format_check check (odds_format in ('decimal', 'american'));

-- Devise PAR DEFAUT des nouveaux comptes de bankroll/paris et des totaux affiches -- ne modifie
-- jamais la devise d'un compte existant (voir src/Bankroll.js) et n'implique AUCUNE conversion de
-- taux de change nulle part dans l'app.
alter table profiles add column if not exists currency text not null default 'CAD';
alter table profiles drop constraint if exists profiles_currency_check;
alter table profiles add constraint profiles_currency_check check (currency in ('CAD', 'USD'));

-- Comptes EXISTANTS : gardent les defauts ci-dessus (decimal / CAD) -- le choix reste modifiable
-- dans les reglages (src/SettingsPage.js), jamais force retroactivement.
