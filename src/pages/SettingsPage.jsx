import React, { useState, useEffect, useCallback } from 'react';
import ConfirmModal from '../components/ConfirmModal';
import { useConfirm } from '../hooks/useConfirm';

export default function SettingsPage({ showToast, stores, reloadStores }) {
  const { confirm, confirmProps } = useConfirm();
  // ── Store info ──────────────────────────────────────────────
  const [form, setForm] = useState({
    store_name: '', store_address: '', store_phone: '', store_thanks: '',
  });
  const [saving, setSaving] = useState(false);

  // ── Multi-boutiques ─────────────────────────────────────────
  const [storeForm, setStoreForm] = useState({ name: '', address: '', phone: '' });
  const [addingStore, setAddingStore] = useState(false);

  // ── Backup state ────────────────────────────────────────────
  const [dbInfo, setDbInfo] = useState(null);
  const [backups, setBackups] = useState([]);
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    const [info, storeInfo, backupList] = await Promise.all([
      window.api.backup.info(),
      window.api.store.getInfo(),
      window.api.backup.list(),
    ]);
    setDbInfo(info);
    setForm({
      store_name:    storeInfo.store_name || '',
      store_address: storeInfo.store_address || '',
      store_phone:   storeInfo.store_phone || '',
      store_thanks:  storeInfo.store_thanks || '',
    });
    setBackups(backupList.backups || []);
    setLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  // ── Store handlers ──────────────────────────────────────────
  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    await window.api.store.setInfo(form);
    showToast('Paramètres enregistrés', 'success');
    setSaving(false);
  }

  function onChange(e) {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  }

  // ── Backup handlers ─────────────────────────────────────────
  async function handleBackupManual() {
    setBackingUp(true);
    const r = await window.api.backup.save();
    if (r.success) {
      showToast(`Sauvegarde créée (${r.size})`, 'success');
      loadAll();
    } else if (r.error !== 'Annulé') {
      showToast(r.error, 'error');
    }
    setBackingUp(false);
  }

  async function handleAutoBackup() {
    setBackingUp(true);
    const r = await window.api.backup.auto();
    if (r.success) {
      showToast('Sauvegarde automatique créée', 'success');
      loadAll();
    } else {
      showToast('Erreur de sauvegarde', 'error');
    }
    setBackingUp(false);
  }

  async function handleRestoreFile() {
    if (!await confirm('Restaurer depuis un fichier ? Une sauvegarde automatique sera créée avant la restauration.')) return;
    setRestoring(true);
    const r = await window.api.backup.restore();
    if (r.success) {
      showToast(`Base restaurée depuis "${r.source}" (${r.size})`, 'success');
      loadAll();
    } else if (r.error !== 'Annulé') {
      showToast(r.error, 'error');
    }
    setRestoring(false);
  }

  async function handleRestoreAutoBackup(backupPath, name) {
    if (!await confirm(`Restaurer la sauvegarde "${name}" ? L'état actuel sera sauvegardé avant la restauration.`)) return;
    setRestoring(true);
    const r = await window.api.backup.restoreAuto(backupPath);
    if (r.success) {
      showToast(`Restauré depuis "${r.source}"`, 'success');
      loadAll();
    } else {
      showToast(r.error, 'error');
    }
    setRestoring(false);
  }

  async function handleDeleteBackup(backupPath, name) {
    if (!await confirm(`Supprimer la sauvegarde "${name}" ? Cette action est irréversible.`)) return;
    const r = await window.api.backup.delete(backupPath);
    if (r.success) {
      showToast('Sauvegarde supprimée', 'success');
      loadAll();
    } else {
      showToast(r.error, 'error');
    }
  }

  if (loading) return <div className="page-loader">Chargement…</div>;

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Paramètres</h1>
          <p className="page__sub">Configuration de la boutique, tickets et sauvegardes</p>
        </div>
      </div>

      {/* ══════ SAUVEGARDE / RESTAURATION ══════ */}
      <div className="settings-section">
        <h2 className="settings-section__title">Sauvegarde et restauration</h2>
        <p className="settings-desc">
          Protégez vos données en créant des sauvegardes régulières. En cas de problème, restaurez une version précédente en un clic.
        </p>
      </div>

      <div className="backup-grid">
        {/* Info BDD actuelle */}
        <div className="card backup-info-card">
          <h3 className="card__title">Base de données actuelle</h3>
          {dbInfo ? (
            <div className="backup-info">
              <div className="backup-info__row">
                <span className="backup-info__label">Emplacement</span>
                <span className="backup-info__value backup-info__path">{dbInfo.path}</span>
              </div>
              <div className="backup-info__row">
                <span className="backup-info__label">Taille</span>
                <span className="backup-info__value">{dbInfo.sizeFormatted}</span>
              </div>
              <div className="backup-info__row">
                <span className="backup-info__label">Dernière modification</span>
                <span className="backup-info__value">{dbInfo.lastModifiedFormatted}</span>
              </div>
            </div>
          ) : (
            <p className="card__empty">Impossible de lire les infos</p>
          )}
        </div>

        {/* Actions de backup */}
        <div className="card">
          <h3 className="card__title">Actions</h3>
          <div className="backup-actions">
            <button className="backup-action-btn" onClick={handleBackupManual} disabled={backingUp || restoring}>
              <span className="backup-action-btn__icon">💾</span>
              <div className="backup-action-btn__text">
                <strong>{backingUp ? 'En cours…' : 'Sauvegarder vers un fichier'}</strong>
                <small>Choisir un emplacement (clé USB, dossier…)</small>
              </div>
            </button>
            <button className="backup-action-btn" onClick={handleAutoBackup} disabled={backingUp || restoring}>
              <span className="backup-action-btn__icon">⚡</span>
              <div className="backup-action-btn__text">
                <strong>Sauvegarde rapide</strong>
                <small>Sauvegarde automatique dans le dossier StockFlow</small>
              </div>
            </button>
            <button className="backup-action-btn backup-action-btn--restore" onClick={handleRestoreFile} disabled={backingUp || restoring}>
              <span className="backup-action-btn__icon">📂</span>
              <div className="backup-action-btn__text">
                <strong>{restoring ? 'Restauration…' : 'Restaurer depuis un fichier'}</strong>
                <small>Sélectionner un fichier .db de sauvegarde</small>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Historique des sauvegardes automatiques */}
      <div className="card" style={{ marginTop: 18 }}>
        <h3 className="card__title">
          Historique des sauvegardes
          {backups.length > 0 && <span className="badge badge--neutral">{backups.length}</span>}
        </h3>
        {backups.length === 0 ? (
          <p className="card__empty">Aucune sauvegarde automatique. Elles sont créées au démarrage de l'application.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Fichier</th>
                  <th>Date</th>
                  <th>Type</th>
                  <th className="num">Taille</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {backups.map((b, i) => (
                  <tr key={i}>
                    <td className="mono td-bold">{b.name}</td>
                    <td className="mono">{b.dateFormatted}</td>
                    <td>
                      <span className={`badge ${b.isAuto ? 'badge--neutral' : 'badge--primary'}`}>
                        {b.isAuto ? 'Auto' : 'Manuel'}
                      </span>
                    </td>
                    <td className="num mono">{b.sizeFormatted}</td>
                    <td className="td-actions">
                      <button
                        className="btn-sm btn-sm--edit"
                        onClick={() => handleRestoreAutoBackup(b.path, b.name)}
                        disabled={restoring}
                      >
                        Restaurer
                      </button>
                      <button
                        className="btn-sm btn-sm--danger"
                        onClick={() => handleDeleteBackup(b.path, b.name)}
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ══════ MULTI-BOUTIQUES ══════ */}
      <div className="settings-section" style={{ marginTop: 32 }}>
        <h2 className="settings-section__title">Boutiques</h2>
        <p className="settings-desc">
          Gérez vos points de vente. Chaque vente, achat et retour est associé à la boutique sélectionnée dans la barre latérale.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Nom</th><th>Adresse</th><th>Téléphone</th><th className="num">Ventes</th><th className="num">CA</th><th></th></tr>
            </thead>
            <tbody>
              {(stores || []).map(s => (
                <tr key={s.id}>
                  <td className="td-bold">
                    {s.name}
                    {s.is_default ? <span className="badge badge--primary" style={{ marginLeft: 8 }}>Par défaut</span> : ''}
                  </td>
                  <td className="muted">{s.address || '—'}</td>
                  <td className="mono">{s.phone || '—'}</td>
                  <td className="num mono">{s.sales_count || 0}</td>
                  <td className="num mono td-bold">{Number(s.total_revenue || 0).toLocaleString('fr-FR')} F</td>
                  <td className="td-actions">
                    {!s.is_default && (
                      <button className="btn-sm btn-sm--edit" onClick={async () => {
                        await window.api.stores.setDefault(s.id);
                        showToast(`"${s.name}" définie comme boutique par défaut`, 'success');
                        reloadStores && reloadStores();
                      }}>Par défaut</button>
                    )}
                    {!s.is_default && (
                      <button className="btn-sm btn-sm--danger" onClick={async () => {
                        if (!await confirm(`Supprimer "${s.name}" ? Les transactions seront réassignées à la boutique par défaut.`)) return;
                        const r = await window.api.stores.delete(s.id);
                        if (r.success) { showToast('Boutique supprimée', 'success'); reloadStores && reloadStores(); }
                        else showToast(r.error, 'error');
                      }}>Supprimer</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!addingStore ? (
          <div style={{ padding: '12px 20px' }}>
            <button className="btn btn--ghost" onClick={() => setAddingStore(true)}>+ Ajouter une boutique</button>
          </div>
        ) : (
          <div className="store-add-form">
            <input placeholder="Nom de la boutique *" value={storeForm.name}
              onChange={e => setStoreForm(p => ({ ...p, name: e.target.value }))} autoFocus />
            <input placeholder="Adresse" value={storeForm.address}
              onChange={e => setStoreForm(p => ({ ...p, address: e.target.value }))} />
            <input placeholder="Téléphone" value={storeForm.phone}
              onChange={e => setStoreForm(p => ({ ...p, phone: e.target.value }))} />
            <button className="btn btn--primary" onClick={async () => {
              if (!storeForm.name.trim()) { showToast('Le nom est requis', 'error'); return; }
              const r = await window.api.stores.create(storeForm);
              if (r.success) {
                showToast('Boutique créée', 'success');
                setStoreForm({ name: '', address: '', phone: '' });
                setAddingStore(false);
                reloadStores && reloadStores();
              } else showToast(r.error, 'error');
            }}>Créer</button>
            <button className="btn btn--ghost" onClick={() => setAddingStore(false)}>Annuler</button>
          </div>
        )}
      </div>

      {/* ══════ BOUTIQUE + APERÇU TICKET ══════ */}
      <div className="settings-section" style={{ marginTop: 32 }}>
        <h2 className="settings-section__title">Informations de la boutique</h2>
        <p className="settings-desc">
          Ces informations apparaissent sur tous les tickets de caisse et reçus générés.
        </p>
      </div>

      <div className="settings-grid">
        <div className="card">
          <form onSubmit={handleSave} className="modal-form">
            <div className="form-group">
              <label>Nom de la boutique</label>
              <input name="store_name" value={form.store_name} onChange={onChange}
                placeholder="Ex: Quincaillerie Centrale" />
            </div>
            <div className="form-group">
              <label>Adresse</label>
              <input name="store_address" value={form.store_address} onChange={onChange}
                placeholder="Ex: Avenue Cheikh Anta Diop, Dakar" />
            </div>
            <div className="form-group">
              <label>Téléphone</label>
              <input name="store_phone" value={form.store_phone} onChange={onChange}
                placeholder="Ex: 77 123 45 67" />
            </div>
            <div className="form-group">
              <label>Message de remerciement</label>
              <input name="store_thanks" value={form.store_thanks} onChange={onChange}
                placeholder="Ex: Merci de votre visite !" />
            </div>
            <button type="submit" className="btn btn--primary" disabled={saving} style={{ marginTop: 8 }}>
              {saving ? 'Enregistrement…' : 'Enregistrer les paramètres'}
            </button>
          </form>
        </div>

        <div className="card">
          <h3 className="card__title">Aperçu du ticket</h3>
          <div className="receipt-preview">
            <div className="rp-header">
              <div className="rp-store-name">{form.store_name || 'StockFlow'}</div>
              {form.store_address && <div className="rp-store-info">{form.store_address}</div>}
              {form.store_phone && <div className="rp-store-info">Tél: {form.store_phone}</div>}
            </div>
            <div className="rp-divider-thick" />
            <div className="rp-meta"><span>Reçu N°</span><span>000042</span></div>
            <div className="rp-meta"><span>Date</span><span>{new Date().toLocaleDateString('fr-FR')}</span></div>
            <div className="rp-meta"><span>Client</span><span>Mme Ndiaye</span></div>
            <div className="rp-divider" />
            <div className="rp-item">
              <div className="rp-item-name">Ciment Portland 50kg</div>
              <div className="rp-item-detail"><span>3 x 4 500</span><span>13 500</span></div>
            </div>
            <div className="rp-item">
              <div className="rp-item-name">Fer à béton 10mm</div>
              <div className="rp-item-detail"><span>5 x 3 200</span><span>16 000</span></div>
            </div>
            <div className="rp-divider" />
            <div className="rp-total"><span>TOTAL</span><span>29 500 F</span></div>
            <div className="rp-divider" />
            <div className="rp-footer">
              <div className="rp-thanks">{form.store_thanks || 'Merci de votre visite !'}</div>
              <div>Conservez ce reçu comme preuve d'achat</div>
            </div>
          </div>
        </div>
      </div>
      <ConfirmModal {...confirmProps} />
    </div>
  );
}
