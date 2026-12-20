import React from 'react';
import { BOOKMAKERS_SUPPORTES } from './bookmakers';
import { autoBookmakerForAccount, bookmakerDepuisKind } from './bankrollCalc';
import { formatOdds, parseOdds } from './oddsFormat';

export const TYPES_BET = ['Moneyline', 'Prop joueur', 'Total', 'Parlay'];
export const STAT_VALEURS = ['buts', 'passes', 'points', 'tirs', 'hits', 'blocs'];

export const TYPE_BET_DEPUIS_IA = {
  moneyline: 'Moneyline',
  spread: 'Moneyline',
  prop: 'Prop joueur',
  total: 'Total',
  parlay: 'Parlay',
};

export function mapperStatDepuisIA(valeur) {
  if (!valeur) return '';
  const v = String(valeur).toLowerCase();
  if (v.includes('but') || v.includes('goal')) return 'buts';
  if (v.includes('passe') || v.includes('assist')) return 'passes';
  if (v.includes('point')) return 'points';
  if (v.includes('tir') && !v.includes('bloq')) return 'tirs';
  if (v.includes('hit') || v.includes('échec') || v.includes('echec')) return 'hits';
  if (v.includes('bloc')) return 'blocs';
  return '';
}

export const champStyle = { width: '100%', padding: '10px 12px', backgroundColor: 'var(--c-0d0d0d)', border: '1px solid var(--c-1f1f1f)', borderRadius: '8px', color: 'var(--c-white)', fontSize: '14px', boxSizing: 'border-box', outline: 'none' };
export const labelStyle = { color: 'var(--c-555)', fontSize: '12px', marginBottom: '6px', fontWeight: '500' };

// Construit un objet form (utilise par BetAutoForm) a partir d'une ligne bets_auto existante.
// `oddsFormat` (defaut 'decimal') : la cote STOCKEE reste toujours decimale (data.cote) -- ce
// parametre ne change que la valeur AFFICHEE dans le champ de saisie, dans le format choisi par
// l'utilisateur (voir src/oddsFormat.js/src/PreferencesContext.js).
export function formDepuisBetAuto(data, oddsFormat = 'decimal') {
  const estTotal = data.type_bet === 'Total';
  return {
    // Optionnel (voir le champ "sportsbook d'origine") : une valeur existante mais non reconnue
    // n'est PAS forcee vers un choix arbitraire, elle retombe sur "non specifie" plutot que de
    // faire semblant qu'un bookmaker precis a ete selectionne.
    bookmaker: BOOKMAKERS_SUPPORTES.includes(data.bookmaker) ? data.bookmaker : '',
    account_id: data.account_id || null,
    type_bet: TYPES_BET.includes(data.type_bet) ? data.type_bet : TYPES_BET[0],
    joueur_ou_equipe: data.joueur_nom || '',
    stat_pariee: !estTotal ? (mapperStatDepuisIA(data.stat_type) || STAT_VALEURS[0]) : STAT_VALEURS[0],
    over_under: estTotal && data.stat_type === 'Under' ? 'under' : 'over',
    ligne: data.ligne ?? '',
    mise: data.mise ?? '',
    cote: data.cote != null ? formatOdds(data.cote, oddsFormat).replace('—', '') : '',
    equipe: data.equipe || '',
    adversaire: data.adversaire || '',
    date_match: data.game_date || '',
    game_id: data.game_id || '',
  };
}

// Traduit un objet form vers les colonnes de la table bets_auto. `form.cote` est saisi dans le
// format choisi par l'utilisateur (voir BetAutoForm ci-dessous) -- TOUJOURS reconverti en decimal
// ici (parseOdds) avant l'enregistrement : la cote canonique en base reste decimale, sans
// exception (voir src/oddsFormat.js).
export function champsDBDepuisForm(form, t, oddsFormat = 'decimal') {
  const coteDecimale = parseOdds(form.cote, oddsFormat);
  const gainPotentiel = form.mise && coteDecimale ? (parseFloat(form.mise) * coteDecimale - parseFloat(form.mise)) : null;
  const statType = form.type_bet === 'Prop joueur'
    ? (t ? t(`stat_${form.stat_pariee}`) : form.stat_pariee) || null
    : form.type_bet === 'Total'
    ? (form.over_under === 'under' ? 'Under' : 'Over')
    : null;
  return {
    bookmaker: form.bookmaker || null,
    account_id: form.account_id || null,
    type_bet: form.type_bet,
    joueur_nom: form.type_bet === 'Prop joueur' || form.type_bet === 'Parlay' ? (form.joueur_ou_equipe || null) : null,
    equipe: form.equipe || null,
    adversaire: form.adversaire || null,
    stat_type: statType,
    ligne: form.ligne !== '' ? parseFloat(form.ligne) : null,
    mise: parseFloat(form.mise),
    cote: coteDecimale,
    gain_potentiel: gainPotentiel !== null ? parseFloat(gainPotentiel.toFixed(2)) : null,
    game_date: form.date_match || null,
    game_id: form.game_id || null,
  };
}

// Champs du formulaire, adaptes au type de pari selectionne (Moneyline / Prop joueur / Total / Parlay).
// Partage entre BetImportFlow (creation) et BetDetailSheet (edition).
export function BetAutoForm({ form, setForm, t, accounts, onCreateAccount, oddsFormat = 'decimal' }) {
  const STAT_OPTIONS = STAT_VALEURS.map(v => ({ value: v, label: t(`stat_${v}`) }));
  const estMoneyline = form.type_bet === 'Moneyline';
  const estProp = form.type_bet === 'Prop joueur';
  const estTotal = form.type_bet === 'Total';
  const estParlay = form.type_bet === 'Parlay';

  function champ(nom, label, props = {}) {
    return (
      <div>
        <div style={labelStyle}>{label}</div>
        <input style={champStyle} value={form[nom]} onChange={e => setForm({ ...form, [nom]: e.target.value })} {...props} />
      </div>
    );
  }

  // Compte (src/Bankroll.js) : optionnel -- seuls les appelants qui connaissent la liste des
  // comptes de l'utilisateur (BetImportFlow, BetDetailSheet) passent `accounts`. Choisir un
  // compte derive automatiquement le bookmaker (son `kind`, voir autoBookmakerForAccount) --
  // l'utilisateur peut toujours le corriger manuellement juste apres, ce champ reste editable.
  // Aucun compte par defaut/cache : "Aucun compte" est une option explicite et visible (le pari
  // ne compte alors dans aucun total), jamais un repli silencieux vers un compte "Principal".
  function selectionnerCompte(compteId) {
    const bookmakerDerive = autoBookmakerForAccount(accounts, compteId);
    setForm({ ...form, account_id: compteId || null, bookmaker: bookmakerDerive || form.bookmaker });
  }

  // onCreateAccount (optionnel) renvoie une promesse resolue avec le compte cree (ou null si
  // l'utilisateur annule) -- une fois cree, il est immediatement selectionne ici, sans retour
  // manuel au menu deroulant. Le bookmaker est derive directement du `kind` du compte renvoye
  // (pas via selectionnerCompte/autoBookmakerForAccount, qui cherchent dans la prop `accounts` --
  // potentiellement pas encore mise a jour au moment ou cette promesse se resout).
  async function creerEtSelectionnerCompte() {
    const nouveauCompte = await onCreateAccount?.();
    if (!nouveauCompte) return;
    const bookmakerDerive = bookmakerDepuisKind(nouveauCompte.kind);
    setForm({ ...form, account_id: nouveauCompte.id, bookmaker: bookmakerDerive || form.bookmaker });
  }

  async function changerCompte(valeur) {
    if (valeur === '__new__') { await creerEtSelectionnerCompte(); return; }
    selectionnerCompte(valeur);
  }

  return (
    <>
      {accounts && accounts.length === 0 && onCreateAccount ? (
        // Aucun compte du tout : propose explicitement d'en creer un avant d'enregistrer
        // (jamais de compte cache/par defaut cree a la place) -- voir onCreateAccount.
        <div style={{ padding: '14px', borderRadius: '10px', border: '1px dashed var(--c-333)', backgroundColor: 'var(--c-0d0d0d)', textAlign: 'center' }}>
          <p style={{ margin: '0 0 10px', color: 'var(--c-888)', fontSize: '13px' }}>{t('bank_form_no_account_yet')}</p>
          <button type="button" onClick={creerEtSelectionnerCompte} style={{ padding: '9px 16px', borderRadius: '20px', border: 'none', backgroundColor: '#f97316', color: 'white', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}>
            {t('bank_add_account_cta')}
          </button>
        </div>
      ) : accounts && (
        <div>
          <div style={labelStyle}>{t('bank_form_account_label')}</div>
          <select style={champStyle} value={form.account_id || ''} onChange={e => changerCompte(e.target.value)}>
            <option value="">{t('bank_form_account_none')}</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            {onCreateAccount && <option value="__new__">{t('bank_create_account_inline')}</option>}
          </select>
        </div>
      )}
      <div>
        <div style={labelStyle}>{t('import_field_bookmaker')}</div>
        <select style={champStyle} value={form.bookmaker} onChange={e => setForm({ ...form, bookmaker: e.target.value })}>
          <option value="">{t('import_field_bookmaker_none')}</option>
          {BOOKMAKERS_SUPPORTES.map(b => <option key={b}>{b}</option>)}
        </select>
      </div>
      <div>
        <div style={labelStyle}>{t('import_field_bet_type')}</div>
        <select style={champStyle} value={form.type_bet} onChange={e => setForm({ ...form, type_bet: e.target.value })}>
          {TYPES_BET.map(bt => <option key={bt}>{bt}</option>)}
        </select>
      </div>

      {estMoneyline && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          {champ('equipe', t('import_field_team_backed'))}
          {champ('adversaire', t('import_field_opponent'))}
        </div>
      )}

      {estProp && (
        <>
          {champ('joueur_ou_equipe', t('import_field_player'))}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <div style={labelStyle}>{t('import_field_stat_dropdown')}</div>
              <select style={champStyle} value={form.stat_pariee} onChange={e => setForm({ ...form, stat_pariee: e.target.value })}>
                {STAT_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            {champ('ligne', t('import_field_line'), { type: 'number', step: '0.5' })}
          </div>
        </>
      )}

      {estTotal && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <div style={labelStyle}>{t('import_field_over_under')}</div>
              <select style={champStyle} value={form.over_under} onChange={e => setForm({ ...form, over_under: e.target.value })}>
                <option value="over">Over</option>
                <option value="under">Under</option>
              </select>
            </div>
            {champ('ligne', t('import_field_line'), { type: 'number', step: '0.5' })}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            {champ('equipe', t('import_field_team'))}
            {champ('adversaire', t('import_field_opponent'))}
          </div>
        </>
      )}

      {estParlay && champ('joueur_ou_equipe', t('import_field_description'))}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        {champ('mise', t('import_field_stake'), { type: 'number' })}
        {champ('cote', `${t('import_field_odds')} (${oddsFormat === 'american' ? t('odds_format_american') : t('odds_format_decimal')})`, {
          type: 'text', inputMode: oddsFormat === 'american' ? 'text' : 'decimal',
          placeholder: oddsFormat === 'american' ? '-110' : '1.91',
        })}
      </div>
      {champ('date_match', t('import_field_match_date'), { type: 'date' })}
    </>
  );
}
