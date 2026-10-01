import React, { useState, useEffect, useRef } from 'react';

// Caisse reliée dont la version diffère du Poste principal : mise à jour automatique
// depuis le Poste principal, sans clic (docs/adr/0003). Tant que l'installateur n'est
// pas déposé sur le Poste principal, la caisse attend et réessaie.
const RETRY_MS = 10000;
const START_DELAY_S = 3;

function newer(a, b) {
  const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

export default function AutoUpdate() {
  const [state, setState] = useState({ phase: 'checking' }); // checking | waiting | older | countdown | downloading | installing | error
  const started = useRef(false);

  useEffect(() => window.api.station.onUpdateProgress((p) => {
    setState(p >= 1 ? { phase: 'installing' } : { phase: 'downloading', progress: p });
  }), []);

  useEffect(() => {
    let timer;
    async function check() {
      const { currentVersion, update } = await window.api.station.updateInfo();
      if (started.current) return;
      // Toujours réessayer tant que la mise à jour n'a pas démarré : l'installateur
      // peut être déposé (ou le Poste principal mis à jour) à tout moment.
      if (!update || update.version === currentVersion) {
        setState({ phase: 'waiting', currentVersion }); timer = setTimeout(check, RETRY_MS); return;
      }
      if (!newer(update.version, currentVersion)) {
        setState({ phase: 'older', currentVersion, version: update.version }); timer = setTimeout(check, RETRY_MS); return;
      }
      started.current = true;
      countdown(update.version, currentVersion, START_DELAY_S);
    }
    function countdown(version, currentVersion, s) {
      setState({ phase: 'countdown', version, currentVersion, seconds: s });
      if (s > 0) { timer = setTimeout(() => countdown(version, currentVersion, s - 1), 1000); return; }
      setState({ phase: 'downloading', version, progress: 0 });
      window.api.station.installUpdate().then((r) => {
        if (!r.success) { started.current = false; setState({ phase: 'error', error: r.error }); timer = setTimeout(check, RETRY_MS); }
      });
    }
    check();
    return () => clearTimeout(timer);
  }, []);

  const pct = Math.round((state.progress || 0) * 100);
  return (
    <div className="update-overlay" role="dialog" aria-modal="true" aria-label="Mise à jour de la caisse">
      <div className="update-card">
        <div className="update-card__icon" aria-hidden="true">⟳</div>
        <h2>Mise à jour de la caisse</h2>

        {state.phase === 'checking' && <p>Vérification…</p>}
        {state.phase === 'waiting' && (
          <p>Le Poste principal a une nouvelle version. En attente de sa mise à disposition (écran <strong>Caisses</strong> du Poste principal)…</p>
        )}
        {state.phase === 'older' && (
          <p>Cette caisse ({state.currentVersion}) est plus récente que le Poste principal ({state.version}) : mettez d'abord à jour le Poste principal.</p>
        )}
        {state.phase === 'countdown' && (
          <p>Version {state.currentVersion} → <strong>{state.version}</strong>. Début dans {state.seconds} s…</p>
        )}
        {(state.phase === 'downloading' || state.phase === 'installing') && (
          <>
            <div className="update-bar"><div className="update-bar__fill" style={{ width: `${state.phase === 'installing' ? 100 : pct}%` }} /></div>
            <p>{state.phase === 'installing' ? 'Installation… la caisse redémarre dans un instant.' : `Téléchargement depuis le Poste principal… ${pct} %`}</p>
          </>
        )}
        {state.phase === 'error' && <p className="update-card__error">{state.error} Nouvel essai dans quelques secondes…</p>}
      </div>
    </div>
  );
}
