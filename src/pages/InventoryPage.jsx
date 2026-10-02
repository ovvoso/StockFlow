import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, Trash2 } from 'lucide-react';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import ScanInput from '../components/ScanInput';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../hooks/useConfirm';
import { useDataRefresh } from '../context/DataRefreshContext';
import { fDate } from '../utils/format';

// Inventaire physique (licence Pro) : scanner chaque article compté, puis valider
// pour aligner le stock. Seuls les produits comptés sont modifiés.
export default function InventoryPage({ showToast }) {
  const { user } = useAuth();
  const { confirm, confirmProps } = useConfirm();
  const [inv, setInv] = useState(undefined);
  const [history, setHistory] = useState([]);
  const [products, setProducts] = useState([]);
  const [detail, setDetail] = useState(null);

  const load = useCallback(async () => {
    const [open, list] = await Promise.all([window.api.inventory.getOpen(), window.api.inventory.list()]);
    setInv(open);
    setHistory(list);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (inv) window.api.products.getAll().then(setProducts); }, [inv?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useDataRefresh(load);

  async function start() {
    const r = await window.api.inventory.start(user?.id);
    if (r.success) setInv(r.inventory);
  }

  async function count(productId, opts) {
    const r = await window.api.inventory.count(inv.id, productId, opts);
    if (!r.success) { showToast(r.error, 'error'); return; }
    setInv(await window.api.inventory.get(inv.id));
  }

  async function onScan(code) {
    const p = await window.api.products.getByBarcode(code);
    if (!p) { showToast(`Code « ${code} » non reconnu`, 'error'); return; }
    await count(p.id);
  }

  async function remove(productId) {
    await window.api.inventory.removeLine(inv.id, productId);
    setInv(await window.api.inventory.get(inv.id));
  }

  async function validate() {
    const gaps = inv.lines.filter((l) => l.difference !== 0).length;
    if (!await confirm(`Valider l'inventaire ? Le stock de ${gaps} produit(s) sera corrigé selon le comptage.`)) return;
    const r = await window.api.inventory.validate(inv.id, user?.id);
    if (!r.success) { showToast(r.error, 'error'); return; }
    showToast(`Inventaire validé : ${r.gaps} écart(s) corrigé(s)`, 'success');
    load();
  }

  async function cancel() {
    if (!await confirm('Abandonner cet inventaire ? Les comptages seront perdus, le stock reste inchangé.')) return;
    await window.api.inventory.cancel(inv.id, user?.id);
    load();
  }

  async function openDetail(id) {
    setDetail(await window.api.inventory.get(id));
  }

  if (inv === undefined) return null;
  const counted = new Set(inv?.lines.map((l) => l.product_id));
  const gaps = inv ? inv.lines.filter((l) => l.difference !== 0).length : 0;

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Inventaire</h1>
          <p className="page__sub">Comptez les articles en rayon : le stock est corrigé à la validation</p>
        </div>
        {inv && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn--ghost" onClick={cancel}>Abandonner</button>
            <button className="btn btn--primary" onClick={validate} disabled={!inv.lines.length}>
              <ClipboardCheck size={16} aria-hidden="true" /> Valider l'inventaire
            </button>
          </div>
        )}
      </div>

      {!inv ? (
        <div className="card inv-start">
          <ClipboardCheck size={40} aria-hidden="true" className="inv-start__icon" />
          <p>Scannez chaque article compté (un scan = une unité) ou saisissez la quantité.
            Les produits non comptés gardent leur stock.</p>
          <button className="btn btn--primary" onClick={start}>Démarrer un inventaire</button>
        </div>
      ) : (
        <>
          <div className="card inv-bar">
            <ScanInput onScan={onScan} placeholder="Scanner un article…" className="inv-bar__scan" />
            <select value="" onChange={(e) => e.target.value && count(Number(e.target.value), { add: 1 })} className="inv-bar__add">
              <option value="">Ajouter sans code-barres…</option>
              {products.filter((p) => !counted.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <div className="inv-bar__stats">
              <span><strong>{inv.lines.length}</strong> produits comptés</span>
              <span className={gaps ? 'inv-gap--neg' : ''}><strong>{gaps}</strong> écart(s)</span>
            </div>
          </div>

          <div className="card">
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Produit</th><th>Code-barres</th><th className="num">Stock théorique</th><th className="num">Compté</th><th className="num">Écart</th><th /></tr></thead>
                <tbody>
                  {inv.lines.map((l) => (
                    <tr key={l.product_id}>
                      <td className="td-bold">{l.name}</td>
                      <td className="mono muted">{l.barcode || '—'}</td>
                      <td className="num mono">{l.expected}</td>
                      <td className="num">
                        <input type="number" min="0" className="inv-count" value={l.counted}
                          onChange={(e) => count(l.product_id, { set: e.target.value })} />
                      </td>
                      <td className={`num mono ${l.difference < 0 ? 'inv-gap--neg' : l.difference > 0 ? 'inv-gap--pos' : 'muted'}`}>
                        {l.difference > 0 ? `+${l.difference}` : l.difference}
                      </td>
                      <td><button className="btn-icon btn-icon--danger" onClick={() => remove(l.product_id)} aria-label={`Retirer ${l.name}`}><Trash2 size={15} aria-hidden="true" /></button></td>
                    </tr>
                  ))}
                  {!inv.lines.length && <tr><td colSpan={6} className="empty-row">Scannez le premier article</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {history.length > 0 && (
        <div className="card" style={{ marginTop: 24 }}>
          <h3 className="card__title">Inventaires validés</h3>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>N°</th><th>Validé le</th><th>Par</th><th className="num">Produits</th><th className="num">Écarts</th><th /></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="mono">{h.id}</td>
                    <td>{fDate(h.finished_at)}</td>
                    <td>{h.created_by_name || '—'}</td>
                    <td className="num mono">{h.products}</td>
                    <td className={`num mono ${h.gaps ? 'inv-gap--neg' : ''}`}>{h.gaps}</td>
                    <td><button className="btn-sm btn-sm--edit" onClick={() => openDetail(h.id)}>Détails</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal isOpen={!!detail} onClose={() => setDetail(null)} title={detail ? `Inventaire n°${detail.id}` : ''} width="640px">
        {detail && (
          <table className="table table--compact">
            <thead><tr><th>Produit</th><th className="num">Théorique</th><th className="num">Compté</th><th className="num">Écart</th></tr></thead>
            <tbody>
              {detail.lines.map((l) => (
                <tr key={l.product_id}>
                  <td>{l.name}</td>
                  <td className="num mono">{l.expected}</td>
                  <td className="num mono">{l.counted}</td>
                  <td className={`num mono ${l.difference < 0 ? 'inv-gap--neg' : l.difference > 0 ? 'inv-gap--pos' : 'muted'}`}>{l.difference > 0 ? `+${l.difference}` : l.difference}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Modal>
      <ConfirmModal {...confirmProps} />
    </div>
  );
}
