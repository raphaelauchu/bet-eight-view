import { createPortal } from 'react-dom';
import { useIsMobile } from './useIsMobile';
import { BottomSheet } from './BottomSheet';
import { AddAccountBody } from './AddAccountBody';

// ===================== Conteneur generique feuille du bas (mobile) / modale centree (desktop) ====
// SheetOrModal + AddAccountSheet vivent dans leur propre fichier (comme src/AddAccountBody.js pour
// la meme raison) pour que src/Bets.js (MyBetsSection) et src/Bankroll.js puissent tous les deux
// l'utiliser sans cycle d'import : Bankroll.js importe MyBetsSection depuis Bets.js (fusion de la
// page Bets dans Bankroll, 20 decembre 2026), et Bets.js importait jusque-la AddAccountSheet
// depuis Bankroll.js -- Bankroll.js -> Bets.js -> Bankroll.js aurait ferme un cycle. Bankroll.js
// importe desormais SheetOrModal/AddAccountSheet d'ici, comme Bets.js.

export function SheetOrModal({ title, onClose, children, maxWidth = 440 }) {
  const isMobile = useIsMobile();
  if (isMobile) {
    return <BottomSheet onClose={onClose} title={title}>{children}</BottomSheet>;
  }
  return createPortal(
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 2300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: `${maxWidth}px`, maxHeight: '85vh', overflowY: 'auto', backgroundColor: 'var(--c-111)', border: '1px solid var(--c-222)', borderRadius: '18px', padding: '20px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <span style={{ fontSize: '16px', fontWeight: '800', color: 'var(--c-white)' }}>{title}</span>
          <button onClick={onClose} aria-label="Fermer" style={{ width: '30px', height: '30px', minHeight: '30px', borderRadius: '50%', border: '1px solid var(--c-222)', background: 'none', color: 'var(--c-888)', cursor: 'pointer', fontSize: '14px' }}>✕</button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

// ===================== Ajouter un compte =====================
// Le formulaire lui-meme (AddAccountBody) vit dans son propre fichier (src/AddAccountBody.js)
// pour que src/Home.js puisse le reutiliser sans importer ce fichier-ci non plus.

export function AddAccountSheet({ t, utilisateur, existingKinds, onClose, onCreated }) {
  return (
    <SheetOrModal title={t('bank_add_account_title')} onClose={onClose}>
      <AddAccountBody t={t} utilisateur={utilisateur} existingKinds={existingKinds} onCreated={onCreated} />
    </SheetOrModal>
  );
}
