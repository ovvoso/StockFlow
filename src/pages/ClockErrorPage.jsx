import React, { useState } from 'react';
import AuthScreen from '../components/license/AuthScreen';

// Date incohérente : l'horloge du poste a reculé de plus de 24 h.
export default function ClockErrorPage({ status, onRetry }) {
  const [checking, setChecking] = useState(false);
  const lastSeen = new Date(status.lastSeenAt).toLocaleString('fr-FR', {
    day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });

  async function retry() {
    setChecking(true);
    await onRetry();
    setChecking(false);
  }

  return (
    <AuthScreen title="La date de l'ordinateur est incorrecte" subtitle="StockFlow ne peut pas démarrer" wide>
      <p className="lic-help">
        StockFlow a déjà fonctionné le <strong>{lastSeen}</strong>, mais l'ordinateur indique
        aujourd'hui une date antérieure. Remettez la bonne date et la bonne heure dans les
        paramètres de Windows, puis cliquez sur Réessayer.
      </p>
      <button type="button" className="lp-submit" onClick={retry} disabled={checking}>
        {checking ? <span className="lp-submit__spinner" /> : <span>Réessayer</span>}
      </button>
    </AuthScreen>
  );
}
