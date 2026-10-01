import React, { useState, useEffect, useCallback } from 'react';
import AuthScreen from '../components/license/AuthScreen';

// Caisse reliée : appairage avec le Poste principal du magasin (docs/adr/0003).
export default function PairingPage({ hostname, onBack }) {
  const [found, setFound]       = useState(null);   // null = recherche en cours
  const [target, setTarget]     = useState(null);   // { host, port, name }
  const [manualHost, setManual] = useState('');
  const [code, setCode]         = useState('');
  const [name, setName]         = useState(`Caisse ${hostname || ''}`.trim());
  const [error, setError]       = useState('');
  const [busy, setBusy]         = useState(false);
  const [done, setDone]         = useState(null);

  const search = useCallback(async () => {
    setFound(null);
    const list = await window.api.station.discover();
    setFound(list);
    if (list.length === 1) setTarget(list[0]);
  }, []);

  useEffect(() => { search(); }, [search]);

  async function submit(e) {
    e.preventDefault();
    const dest = target || (manualHost.trim() && { host: manualHost.trim() });
    if (!dest) { setError('Choisissez le Poste principal, ou saisissez son adresse.'); return; }
    setBusy(true);
    setError('');
    const r = await window.api.station.pair({ host: dest.host, port: dest.port, code, name });
    setBusy(false);
    if (!r.success) { setError(r.error); return; }
    setDone(r);
    setTimeout(() => window.api.station.relaunch(), 2500);
  }

  if (done) {
    return (
      <AuthScreen title="Caisse reliée" subtitle={`Rattachée à ${done.principalName}`}>
        <p className="lic-help">Cette caisse est <strong>{done.register.code} — {done.register.name}</strong>. StockFlow redémarre…</p>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen wide title="Relier cette caisse" subtitle="Sur le Poste principal : Paramètres › Caisses reliées › « Ajouter une caisse »">
      <form className="pairing" onSubmit={submit}>
        {error && <div className="lp-error"><span>⚠</span><span>{error}</span></div>}

        <div className="pairing__section">
          <span className="lic-machine__label">Poste principal</span>
          {found === null && <p className="lic-help">Recherche sur le réseau du magasin…</p>}
          {found?.length === 0 && (
            <p className="lic-help">Aucun Poste principal trouvé. Vérifiez qu'il est allumé et sur le même réseau, ou saisissez son adresse.</p>
          )}
          {found?.map((p) => (
            <button
              key={p.host}
              type="button"
              className={`role-choice ${target?.host === p.host ? 'role-choice--active' : ''}`}
              onClick={() => { setTarget(p); setManual(''); }}
            >
              <span className="role-choice__title">{p.name}</span>
              <span className="role-choice__text">{p.host} · version {p.version}</span>
            </button>
          ))}
          <div className="pairing__row">
            <input
              className="lp-field__input"
              placeholder="Adresse saisie à la main (ex. 192.168.1.20)"
              value={manualHost}
              onChange={(e) => { setManual(e.target.value); setTarget(null); }}
            />
            <button type="button" className="lic-secondary pairing__retry" onClick={search}>Rechercher</button>
          </div>
        </div>

        <div className="pairing__section">
          <span className="lic-machine__label">Code affiché sur le Poste principal</span>
          <input
            className="lp-field__input pairing__code"
            placeholder="XXXX-XXXX"
            value={code}
            maxLength={9}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            autoFocus
          />
        </div>

        <div className="pairing__section">
          <span className="lic-machine__label">Nom de cette caisse</span>
          <input className="lp-field__input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </div>

        <button type="submit" className="lp-submit" disabled={busy || code.replace(/[^0-9A-Z]/g, '').length !== 8}>
          {busy ? <span className="lp-submit__spinner" /> : <><span>Relier cette caisse</span><span className="lp-submit__arrow">→</span></>}
        </button>
        <button type="button" className="lic-import__switch" onClick={onBack}>Revenir au choix du rôle</button>
      </form>
    </AuthScreen>
  );
}
