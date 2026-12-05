import React from 'react';

// ===================== Pieces partagees entre les pages de Reglages (6 decembre 2026) =====================
// Extrait de src/SettingsPage.js pour que src/SecurityPage.js (nouvelle page "Connexion et
// securite", separee pour eviter que SettingsPage.js ne devienne demesure) puisse les reutiliser
// SANS creer de cycle d'import entre les deux fichiers.

export const pageWrapStyle = { padding: '20px', maxWidth: '560px', margin: '0 auto', fontFamily: '-apple-system, sans-serif' };
export const carteStyle = { backgroundColor: 'var(--c-0d0d0d)', borderRadius: '20px', padding: '18px', border: '1px solid var(--c-161616)' };
export const titreCarteStyle = { margin: 0, color: 'var(--c-555)', fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.6px' };
export const labelStyleFlat = { margin: 0, fontSize: '11px', color: 'var(--c-555)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' };
export const labelStyle = { display: 'block', marginBottom: '8px', color: 'var(--c-555)', fontSize: '12px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.6px' };
export const inputStyle = { width: '100%', padding: '12px 14px', backgroundColor: 'var(--c-0d0d0d)', border: '1px solid var(--c-222)', borderRadius: '12px', color: 'var(--c-white)', fontSize: '14px', boxSizing: 'border-box', outline: 'none' };

export function Header({ onBack, title }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
      <button onClick={onBack} style={{ backgroundColor: 'transparent', border: '1px solid var(--c-222)', color: 'var(--c-666)', padding: '7px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '13px' }}>←</button>
      <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800', letterSpacing: '-0.5px' }}>{title}</h2>
    </div>
  );
}

// `id` (optionnel) : associe le <label> a son champ via htmlFor, pour que getByLabelText()
// fonctionne cote tests -- DropdownPill, lui, porte deja son propre aria-label independant,
// `id` n'a donc d'effet que pour un <input> enfant qui porte le MEME id.
export function Champ({ label, children, hint, id }) {
  return (
    <div>
      <label htmlFor={id} style={labelStyle}>{label}</label>
      {children}
      {hint && <p style={{ margin: '6px 0 0', fontSize: '11px', color: 'var(--c-555)', lineHeight: 1.5 }}>{hint}</p>}
    </div>
  );
}

export function EditActions({ onSave, onCancel, disabled, t }) {
  return (
    <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
      <button type="button" onClick={onSave} disabled={disabled}
        style={{ padding: '8px 16px', backgroundColor: '#f97316', color: 'white', border: 'none', borderRadius: '10px', cursor: disabled ? 'not-allowed' : 'pointer', fontSize: '13px', fontWeight: '700', opacity: disabled ? 0.5 : 1 }}>
        {t('settings_edit_save')}
      </button>
      <button type="button" onClick={onCancel}
        style={{ padding: '8px 16px', backgroundColor: 'transparent', color: 'var(--c-666)', border: '1px solid var(--c-222)', borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: '600' }}>
        {t('settings_edit_cancel')}
      </button>
    </div>
  );
}

export function IconChevronRight({ color = 'currentColor', size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

export function IconPencil({ color = 'currentColor', size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}
