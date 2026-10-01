import React, { useState, useEffect } from 'react';
import AutoUpdate from '../components/AutoUpdate';
import AuthScreen from '../components/license/AuthScreen';

// Caisse reliée qui ne peut pas travailler avec son Poste principal.
const MESSAGES = {
  PRINCIPAL_UNREACHABLE: {
    title: 'Poste principal injoignable',
    text: 'Vérifiez que le Poste principal est allumé, que StockFlow y est ouvert, et que cette caisse est sur le même réseau.',
  },
  REGISTER_REVOKED: {
    title: 'Caisse révoquée',
    text: 'Le Poste principal ne reconnaît plus cette caisse. Pour la réutiliser, reliez-la à nouveau avec un nouveau code.',
  },
  VERSION_MISMATCH: {
    title: 'Mise à jour nécessaire',
    text: 'Cette caisse et le Poste principal n\'ont pas la même version de StockFlow. Installez la même version sur les deux postes.',
  },
  FEATURE_REQUIRED: {
    title: 'Licence du Poste principal',
    text: 'La licence du Poste principal n\'inclut pas les caisses reliées (licence Entreprise).',
  },
  PRINCIPAL_NOT_READY: {
    title: 'Poste principal à terminer',
    text: 'Terminez l\'installation du Poste principal (licence, conditions d\'utilisation, Super Admin, profil entreprise), puis réessayez.',
  },
};

export default function LinkErrorPage({ code, principalName, onRetry }) {
  const [busy, setBusy] = useState(false);
  const m = MESSAGES[code] || MESSAGES.PRINCIPAL_UNREACHABLE;

  async function retry() { setBusy(true); await onRetry(); setBusy(false); }

  // Injoignable ou installation du Poste principal à terminer : nouvel essai toutes les
  // 5 s, la caisse repart seule dès que le Poste principal est de retour.
  useEffect(() => {
    if (code !== 'PRINCIPAL_UNREACHABLE' && code !== 'PRINCIPAL_NOT_READY') return undefined;
    const id = setInterval(onRetry, 5000);
    return () => clearInterval(id);
  }, [code, onRetry]);

  async function relink() {
    await window.api.station.forgetPairing();
    window.api.station.relaunch();
  }

  // Version différente : la caisse se met à jour seule depuis le Poste principal.
  if (code === 'VERSION_MISMATCH') return <AutoUpdate />;
  const auto = code === 'PRINCIPAL_UNREACHABLE' || code === 'PRINCIPAL_NOT_READY';

  return (
    <AuthScreen wide title={m.title} subtitle={principalName ? `Poste principal : ${principalName}` : undefined}>
      <p className="lic-help">{m.text}</p>
      {auto && <p className="lp-hint">Reconnexion automatique dès son retour…</p>}
      <button type="button" className="lp-submit" onClick={retry} disabled={busy}>
        {busy ? <span className="lp-submit__spinner" /> : <span>Réessayer</span>}
      </button>
      {(code === 'REGISTER_REVOKED' || code === 'PRINCIPAL_UNREACHABLE') && (
        <button type="button" className="lic-import__switch" onClick={relink}>Relier cette caisse à un autre Poste principal</button>
      )}
    </AuthScreen>
  );
}
