import React, { useEffect, useState } from 'react';
import Modal from './Modal';

// Caisse reliée › Ce poste (Admins, docs/adr/0005) : repartir de zéro dans une
// nouvelle installation — par exemple pour faire de ce PC un Poste principal.
// Possible une seule fois ; l'installation actuelle est gardée de côté.
export default function RegisterStationDialog({ onClose }) {
  const [info, setInfo] = useState(null);
  const [step, setStep] = useState('info'); // info | confirm
  const [pending, setPending] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { window.api.installation.info().then(setInfo); }, []);

  async function startFresh(force = false) {
    setBusy(true); setError('');
    const r = await window.api.installation.startFresh({ force });
    setBusy(false);
    if (r.code === 'PENDING_SALES') setPending(r.count);
    else if (!r.success && !r.canceled) setError(r.error);
    // Succès : StockFlow redémarre sur le choix du rôle.
  }

  const cur = info?.current;
  return (
    <Modal title="Ce poste" isOpen onClose={onClose} width={480}>
      {cur && (
        <div className="cash-dialog">
          <div className="reinstall-card" style={{ marginBottom: 0 }}>
            <b>Caisse {cur.registerCode}</b>
            <span>reliée au Poste principal « {cur.principalName} »</span>
          </div>
          {!info.canStartFresh ? (
            <p>Ce PC a déjà changé de rôle une fois. Pour aller plus loin, contactez le support OVOSO TECH.</p>
          ) : step === 'info' ? (
            <>
              <p>
                Pour faire de ce PC un Poste principal ou un Poste unique, la caisse repart de zéro : une installation neuve
                démarre, et la caisse actuelle est gardée de côté sans rien effacer.
              </p>
              <p className="form-hint">Ce changement n'est possible qu'une fois sur ce PC. Le Poste principal libère la place de cette caisse.</p>
              <button type="button" className="btn btn--ghost btn--full" onClick={() => setStep('confirm')}>Repartir de zéro…</button>
            </>
          ) : (
            <>
              <p><b>Confirmer ?</b> StockFlow va redémarrer sur le choix du rôle de ce poste.</p>
              {pending > 0 && (
                <p className="form-hint form-hint--error">
                  {pending} opération(s) faite(s) hors ligne n'ont pas encore été envoyées au Poste principal. Attendez qu'elles
                  partent, ou exportez-les pour les ressaisir.
                </p>
              )}
              {error && <p className="form-hint form-hint--error">{error}</p>}
              <div className="cash-dialog__actions">
                <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>Annuler</button>
                {pending > 0 ? (
                  <button type="button" className="btn btn--danger" onClick={() => startFresh(true)} disabled={busy}>Exporter et repartir de zéro</button>
                ) : (
                  <button type="button" className="btn btn--danger" onClick={() => startFresh(false)} disabled={busy}>Repartir de zéro</button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
