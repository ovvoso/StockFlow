import React, { useState, useEffect } from 'react';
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

// Comparaison de versions « 3.0.0 » > « 2.1.4 »
function newer(a, b) {
  const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

/** Version différente : mise à jour fournie par le Poste principal. */
function UpdateFromPrincipal() {
  const [info, setInfo] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { window.api.station.updateInfo().then(setInfo); }, []);
  useEffect(() => window.api.station.onUpdateProgress(setProgress), []);

  if (!info) return null;
  const { currentVersion, update } = info;
  if (!update) {
    return <p className="lic-help">Sur le Poste principal : <strong>Caisses › Mise à jour des caisses</strong>, puis réessayez.</p>;
  }
  if (!newer(update.version, currentVersion)) {
    return <p className="lic-help">Cette caisse ({currentVersion}) est plus récente que le Poste principal ({update.version}) : mettez d'abord à jour le Poste principal.</p>;
  }

  async function install() {
    setError('');
    setProgress(0);
    const r = await window.api.station.installUpdate();
    if (!r.success) { setError(r.error); setProgress(null); }
  }

  return (
    <div className="update-box">
      <p className="lic-help">Version {currentVersion} → <strong>{update.version}</strong></p>
      {error && <div className="lp-error"><span>⚠</span><span>{error}</span></div>}
      {progress === null ? (
        <button type="button" className="lp-submit" onClick={install}>
          <span>Mettre à jour vers {update.version}</span><span className="lp-submit__arrow">↓</span>
        </button>
      ) : (
        <>
          <div className="update-bar"><div className="update-bar__fill" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
          <p className="lp-hint">{progress < 1 ? `Téléchargement… ${Math.round(progress * 100)} %` : 'Installation… StockFlow va redémarrer.'}</p>
        </>
      )}
    </div>
  );
}

export default function LinkErrorPage({ code, principalName, onRetry }) {
  const [busy, setBusy] = useState(false);
  const m = MESSAGES[code] || MESSAGES.PRINCIPAL_UNREACHABLE;

  async function retry() { setBusy(true); await onRetry(); setBusy(false); }

  async function relink() {
    await window.api.station.forgetPairing();
    window.api.station.relaunch();
  }

  return (
    <AuthScreen wide title={m.title} subtitle={principalName ? `Poste principal : ${principalName}` : undefined}>
      <p className="lic-help">{m.text}</p>
      {code === 'VERSION_MISMATCH' && <UpdateFromPrincipal />}
      <button type="button" className="lp-submit" onClick={retry} disabled={busy}>
        {busy ? <span className="lp-submit__spinner" /> : <span>Réessayer</span>}
      </button>
      {(code === 'REGISTER_REVOKED' || code === 'PRINCIPAL_UNREACHABLE') && (
        <button type="button" className="lic-import__switch" onClick={relink}>Relier cette caisse à un autre Poste principal</button>
      )}
    </AuthScreen>
  );
}
