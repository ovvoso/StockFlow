import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Switch from './Switch';

// Imprimante de tickets de ce poste : Paramètres, et en-tête du Mode Caisse.
export default function PrinterSettings() {
  const [info, setInfo] = useState(null);
  const [msg, setMsg] = useState(null);
  const refresh = () => window.api.printer.info().then(setInfo);
  useEffect(() => { refresh(); }, []);
  if (!info) return null;

  async function save(patch) {
    setMsg(null);
    setInfo(await window.api.printer.save(patch));
  }
  async function test() {
    setMsg({ text: 'Impression…' });
    const r = await window.api.printer.test();
    setMsg(r.success ? { text: "Ticket d'essai envoyé" } : { text: r.error, error: true });
  }

  const missing = info.selected && !info.printers.some((p) => p.name === info.selected);
  return (
    <>
      {info.printers.length === 0 && !missing ? (
        <div className="printer-row">
          <p className="printer-empty" style={{ flex: 1 }}>Aucune imprimante trouvée. Branchez-la, puis actualisez.</p>
          <button type="button" className="btn btn--ghost" onClick={refresh}><RefreshCw size={16} aria-hidden="true" /> Actualiser</button>
        </div>
      ) : (
        <div className="printer-row">
          <select aria-label="Imprimante de tickets" value={info.selected} onChange={(e) => save({ printer: e.target.value })}>
            {!info.selected && <option value="">Choisir une imprimante…</option>}
            {missing && <option value={info.selected}>{info.selected} (débranchée)</option>}
            {info.printers.map((p) => <option key={p.name} value={p.name}>{p.label}</option>)}
          </select>
          <button type="button" className="btn btn--ghost" onClick={test} disabled={!info.selected}>Essayer</button>
        </div>
      )}
      {msg && <p className={`printer-msg ${msg.error ? 'printer-msg--error' : ''}`} role="status">{msg.text}</p>}
      <Switch label="Imprimer après chaque vente" checked={info.auto} onChange={(auto) => save({ auto })} />
    </>
  );
}
