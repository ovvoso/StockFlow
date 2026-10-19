import React, { useState } from 'react';
import AuthScreen from '../components/license/AuthScreen';

// Réinstallation manuelle d'une caisse (docs/adr/0005) : on reprend la caisse
// telle qu'elle était, ou on repart de zéro dans une nouvelle installation (une
// seule fois) — par exemple pour faire de ce PC un Poste principal.
export default function ReinstallPage({ installation, onResume }) {
  const cur = installation.current;
  const [pending, setPending] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function resume() {
    setBusy(true);
    await window.api.installation.resume();
    onResume();
  }

  async function startFresh(force = false) {
    setBusy(true); setError('');
    const r = await window.api.installation.startFresh({ force });
    setBusy(false);
    if (r.code === 'PENDING_SALES') setPending(r.count);
    else if (!r.success && !r.canceled) setError(r.error);
    // Succès : StockFlow redémarre sur le choix du rôle.
  }

  return (
    <AuthScreen wide title="Installation précédente trouvée" subtitle="Ce PC était déjà utilisé avec StockFlow">
      <div className="reinstall-card">
        <b>Caisse {cur.registerCode || ''}</b>
        <span>reliée au Poste principal « {cur.principalName || '—'} »</span>
      </div>

      <button type="button" className="lp-submit" onClick={resume} disabled={busy}>
        <span>Reprendre cette caisse</span><span className="lp-submit__arrow">→</span>
      </button>

      <div className="reinstall-fresh">
        <button type="button" className="lic-import__switch" onClick={() => startFresh(false)} disabled={busy}>
          Repartir de zéro (par exemple pour en faire un Poste principal)
        </button>
        <p className="lp-hint">
          La caisse actuelle est gardée de côté, sans rien effacer. Ce changement n'est possible qu'une fois sur ce PC.
        </p>
      </div>

      {pending > 0 && (
        <div className="lp-error">
          <span>⚠</span>
          <span>
            {pending} opération(s) faite(s) hors ligne n'ont pas encore été envoyées au Poste principal.
            Reprenez la caisse le temps qu'elles partent, ou exportez-les pour les ressaisir.{' '}
            <button type="button" className="lic-link" onClick={() => startFresh(true)} disabled={busy}>Exporter et repartir de zéro</button>
          </span>
        </div>
      )}
      {error && <div className="lp-error"><span>⚠</span><span>{error}</span></div>}
    </AuthScreen>
  );
}
