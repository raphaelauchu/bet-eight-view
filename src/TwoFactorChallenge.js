import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getT } from './i18n';

// ===================== Porte MFA a la connexion (6 decembre 2026) =====================
// Montee par src/App.js UNIQUEMENT quand getAuthenticatorAssuranceLevel() rapporte
// currentLevel==='aal1' && nextLevel==='aal2' -- c'est a dire : un facteur TOTP verifie existe
// sur ce compte ET la session courante ne l'a pas encore satisfait. Fonctionne identiquement
// pour une connexion par courriel OU un retour de Google (meme verification cote serveur, aucune
// branche speciale necessaire ici). Un compte sans 2FA n'atteint jamais ce composant.
//
// Challenge + verify refaits ENSEMBLE a chaque tentative (jamais un challengeId mis en cache
// depuis le montage) : plus robuste si le premier code tape est errone ou si le challenge a
// expire entre-temps.
export function TwoFactorChallenge({ lang, onVerified, onLogout }) {
  const t = getT(lang);
  const [factorId, setFactorId] = useState(null);
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState('');
  const [chargement, setChargement] = useState(false);
  const [pret, setPret] = useState(false);

  useEffect(() => {
    let annule = false;
    (async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (annule) return;
      const facteur = (data?.totp || []).find(f => f.status === 'verified');
      if (error || !facteur) {
        setErreur(t('twofa_challenge_error_generic'));
        return;
      }
      setFactorId(facteur.id);
      setPret(true);
    })();
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!factorId || code.length !== 6) return;
    setChargement(true);
    setErreur('');
    const { data: challengeData, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
    if (challengeError) {
      setErreur(t('twofa_challenge_error_generic'));
      setChargement(false);
      return;
    }
    const { error: verifyError } = await supabase.auth.mfa.verify({ factorId, challengeId: challengeData.id, code });
    setChargement(false);
    if (verifyError) {
      const msg = (verifyError.message || '').toLowerCase();
      setErreur(msg.includes('too many') || msg.includes('rate') ? t('twofa_challenge_error_too_many') : t('twofa_challenge_error_invalid'));
      setCode('');
      return;
    }
    onVerified();
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', backgroundColor: 'var(--c-080808)', padding: '20px' }}>
      <div style={{ width: '100%', maxWidth: '380px', backgroundColor: 'var(--c-0d0d0d)', border: '1px solid var(--c-161616)', borderRadius: '24px', padding: '32px 28px', boxSizing: 'border-box', fontFamily: '-apple-system, sans-serif' }}>
        <h1 style={{ color: 'var(--c-white)', margin: '0 0 8px', fontSize: '22px', fontWeight: '900', letterSpacing: '-0.3px' }}>{t('twofa_challenge_title')}</h1>
        <p style={{ color: 'var(--c-555)', margin: '0 0 24px', fontSize: '14px', lineHeight: 1.5 }}>{t('twofa_challenge_sub')}</p>
        <form onSubmit={handleSubmit}>
          <label htmlFor="twofa-challenge-code" style={{ display: 'block', marginBottom: '8px', color: 'var(--c-555)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
            {t('twofa_enroll_code_label')}
          </label>
          <input id="twofa-challenge-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric" autoFocus maxLength={6} placeholder="000000"
            style={{ width: '100%', padding: '14px', textAlign: 'center', fontSize: '22px', letterSpacing: '6px', backgroundColor: 'var(--c-080808)', border: '1px solid var(--c-222)', borderRadius: '12px', color: 'var(--c-white)', boxSizing: 'border-box', outline: 'none' }} />
          {erreur && <p style={{ color: 'var(--color-negative)', fontSize: '13px', margin: '12px 0 0' }}>{erreur}</p>}
          <button type="submit" disabled={!pret || chargement || code.length !== 6}
            style={{
              width: '100%', marginTop: '18px', padding: '14px',
              background: 'linear-gradient(135deg, #f97316, #ea580c)', color: 'white', border: 'none', borderRadius: '12px',
              fontSize: '15px', fontWeight: '700',
              cursor: (!pret || chargement || code.length !== 6) ? 'not-allowed' : 'pointer',
              opacity: (!pret || chargement || code.length !== 6) ? 0.6 : 1,
            }}>
            {chargement ? t('auth_loading') : t('twofa_challenge_submit')}
          </button>
        </form>
        <div style={{ textAlign: 'center', marginTop: '20px' }}>
          <button type="button" onClick={onLogout}
            style={{ background: 'none', border: 'none', color: 'var(--c-555)', textDecoration: 'underline', cursor: 'pointer', fontSize: '13px' }}>
            {t('menu_signout')}
          </button>
        </div>
      </div>
    </div>
  );
}

export default TwoFactorChallenge;
