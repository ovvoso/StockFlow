import React, { useState, useEffect, useCallback } from 'react';
import ConfirmModal from '../components/ConfirmModal';
import { useConfirm } from '../hooks/useConfirm';
import { useAuth } from '../context/AuthContext';
import LicenseSection from '../components/license/LicenseSection';

export default function SettingsPage({ showToast, stores, reloadStores }) {
  const { confirm, confirmProps } = useConfirm();
  const { isSuperAdmin } = useAuth();
  // ── Store info ──────────────────────────────────────────────
  const [form, setForm] = useState({
    store_name: '', store_address: '', store_phone: '', store_thanks: '',
  });
  const [saving, setSaving] = useState(false);

  // ── TVA ─────────────────────────────────────────────────────
  const [tva, setTva] = useState({ enabled: false, rate: '18' });
  const [savingTva, setSavingTva] = useState(false);

  // ── Multi-boutiques ─────────────────────────────────────────
  const [storeForm, setStoreForm] = useState({ name: '', address: '', phone: '' });
  const [addingStore, setAddingStore] = useState(false);

  // ── Google Drive ─────────────────────────────────────────────
  const [drive, setDrive]           = useState({ connected: false, email: null, lastUpload: null, lastUploadStatus: 'success', autoBackup: '0', autoBackupFreq: 'daily' });
  const [driveFiles, setDriveFiles] = useState([]);
  const [driveQuota, setDriveQuota] = useState(null);
  const [driveLoading, setDriveLoading]           = useState(false);
  const [driveFilesLoading, setDriveFilesLoading] = useState(false);

  // ── Backup state ────────────────────────────────────────────
  const [dbInfo, setDbInfo] = useState(null);
  const [backups, setBackups] = useState([]);
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    const [info, storeInfo, backupList, tvaEnabled, tvaRate, driveStatus] = await Promise.all([
      window.api.backup.info(),
      window.api.store.getInfo(),
      window.api.backup.list(),
      window.api.settings.get('tva_enabled'),
      window.api.settings.get('tva_rate'),
      window.api.drive.status(),
    ]);
    setDbInfo(info);
    setForm({
      store_name:    storeInfo.store_name || '',
      store_address: storeInfo.store_address || '',
      store_phone:   storeInfo.store_phone || '',
      store_thanks:  storeInfo.store_thanks || '',
    });
    setTva({ enabled: tvaEnabled === '1', rate: tvaRate || '18' });
    setBackups(backupList.backups || []);
    setDrive(driveStatus);
    setLoading(false);
    // Les données Drive (réseau) chargent en arrière-plan après le rendu
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  // Chargement Drive en arrière-plan (réseau) — sans bloquer l'affichage
  useEffect(() => {
    if (!drive.connected) return;
    let cancelled = false;
    Promise.all([window.api.drive.list(), window.api.drive.quota()])
      .then(([rList, rQuota]) => {
        if (cancelled) return;
        if (rList.success) setDriveFiles(rList.files);
        if (rQuota && !rQuota.error) setDriveQuota(rQuota);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [drive.connected]);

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

  // ── TVA handler ─────────────────────────────────────────────
  async function handleSaveTva(e) {
    e.preventDefault();
    const rate = Number(tva.rate);
    if (isNaN(rate) || rate < 0 || rate > 100) { showToast('Taux TVA invalide (0–100)', 'error'); return; }
    setSavingTva(true);
    await window.api.settings.set('tva_enabled', tva.enabled ? '1' : '0');
    await window.api.settings.set('tva_rate', String(rate));
    showToast('Paramètres TVA enregistrés', 'success');
    setSavingTva(false);
  }

  // ── Google Drive handlers ────────────────────────────────────
  async function handleDriveConnect() {
    setDriveLoading(true);
    const r = await window.api.drive.connect();
    if (r.success) {
      showToast(`Connecté à Google Drive (${r.email})`, 'success');
      const status = await window.api.drive.status();
      setDrive(status);
      const q = await window.api.drive.quota();
      if (q && !q.error) setDriveQuota(q);
    } else {
      showToast(r.error || 'Connexion échouée', 'error');
    }
    setDriveLoading(false);
  }

  async function handleDriveDisconnect() {
    if (!await confirm('Déconnecter Google Drive ? Vos sauvegardes Drive restent intactes.')) return;
    await window.api.drive.disconnect();
    setDrive(prev => ({ ...prev, connected: false, email: null, lastUpload: null }));
    setDriveFiles([]); setDriveQuota(null);
    showToast('Déconnecté de Google Drive', 'info');
  }

  async function handleDriveUpload() {
    setDriveLoading(true);
    const r = await window.api.drive.upload();
    if (r.success) {
      showToast(`Sauvegardé sur Drive (${r.fileName})`, 'success');
      const [status, rList, rQuota] = await Promise.all([
        window.api.drive.status(),
        window.api.drive.list(),
        window.api.drive.quota(),
      ]);
      setDrive(status);
      if (rList.success) setDriveFiles(rList.files);
      if (rQuota && !rQuota.error) setDriveQuota(rQuota);
    } else {
      showToast(r.error || 'Erreur upload Drive', 'error');
    }
    setDriveLoading(false);
  }

  async function handleDriveList() {
    setDriveFilesLoading(true);
    const [rList, rQuota] = await Promise.all([window.api.drive.list(), window.api.drive.quota()]);
    if (rList.success) setDriveFiles(rList.files);
    else showToast(rList.error || 'Erreur liste Drive', 'error');
    if (rQuota && !rQuota.error) setDriveQuota(rQuota);
    setDriveFilesLoading(false);
  }

  async function handleDriveRestore(fileId, name) {
    if (!await confirm(`Restaurer "${name}" depuis Google Drive ? L'état actuel sera sauvegardé localement.`)) return;
    setDriveLoading(true);
    const r = await window.api.drive.restore(fileId);
    if (r.success) { showToast('Base restaurée depuis Google Drive', 'success'); loadAll(); }
    else showToast(r.error || 'Erreur restauration Drive', 'error');
    setDriveLoading(false);
  }

  async function handleAutoBackupChange(field, value) {
    const next = { enabled: drive.autoBackup === '1', freq: drive.autoBackupFreq, [field]: value };
    setDrive(prev => ({ ...prev, autoBackup: next.enabled ? '1' : '0', autoBackupFreq: next.freq }));
    await window.api.drive.setAutoBackup({ enabled: next.enabled, freq: next.freq });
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

      {/* ══════ GOOGLE DRIVE ══════ */}
      <div className="settings-section">
        <h2 className="settings-section__title">Google Drive</h2>
        <p className="settings-desc">
          Connectez votre compte Google pour sauvegarder automatiquement vos données. Les 30 dernières sauvegardes sont conservées.
        </p>
      </div>

      <div className="drive-card card">

        {/* ── Statut + actions principales ── */}
        <div className="drive-header">
          <div className="drive-status-block">
            <span className={`drive-dot ${drive.connected ? 'drive-dot--on' : ''}`} />
            <div>
              <div className="drive-status-label">
                {drive.connected ? 'Connecté' : 'Google Drive'}
              </div>
              {drive.connected && drive.email && (
                <div className="drive-email">{drive.email}</div>
              )}
            </div>
          </div>

          <div className="drive-actions">
            {drive.connected ? (
              <button className="btn btn--ghost drive-disconnect-btn" onClick={handleDriveDisconnect} disabled={driveLoading}>
                Déconnecter
              </button>
            ) : (
              <button className="btn btn--primary" onClick={handleDriveConnect} disabled={driveLoading}>
                {driveLoading ? 'Connexion…' : 'Se connecter avec Google'}
              </button>
            )}
          </div>
        </div>

        {drive.connected && (<>

          {/* ── Sauvegarde automatique ── */}
          <div className="drive-section">
            <div className="drive-section__title">Sauvegarde automatique</div>
            <div className="drive-auto-row">
              <label className="drive-auto-toggle">
                <input
                  type="checkbox"
                  checked={drive.autoBackup === '1'}
                  onChange={e => handleAutoBackupChange('enabled', e.target.checked)}
                />
                <span>{drive.autoBackup === '1' ? 'Sauvegarde automatique activée' : 'Sauvegarde automatique désactivée'}</span>
              </label>
              {drive.autoBackup === '1' && (
                <div className="drive-freq-row">
                  <span>Fréquence :</span>
                  <select
                    value={drive.autoBackupFreq}
                    onChange={e => handleAutoBackupChange('freq', e.target.value)}
                    className="drive-freq-select"
                  >
                    <option value="daily">Tous les jours</option>
                    <option value="weekly">Toutes les semaines</option>
                  </select>
                </div>
              )}
            </div>
            {drive.lastUploadFormatted && (
              <div className="drive-last-info">
                <span>Dernière sauvegarde : <strong>{drive.lastUploadFormatted}</strong></span>
                <span className={`badge ${drive.lastUploadStatus === 'success' ? 'badge--success' : 'badge--danger'}`}>
                  {drive.lastUploadStatus === 'success' ? 'success' : 'erreur'}
                </span>
              </div>
            )}
          </div>

          {/* ── Barre de stockage ── */}
          {driveQuota && (
            <div className="drive-section drive-quota">
              <div className="drive-quota-label">
                <span>{driveQuota.usedFormatted} / {driveQuota.limitFormatted} utilisés</span>
                <span>{driveQuota.percent}%</span>
              </div>
              <div className="drive-quota-bar">
                <div
                  className={`drive-quota-fill ${driveQuota.percent > 90 ? 'drive-quota-fill--danger' : driveQuota.percent > 70 ? 'drive-quota-fill--warning' : ''}`}
                  style={{ width: `${driveQuota.percent}%` }}
                />
              </div>
            </div>
          )}

          {/* ── Boutons actions ── */}
          <div className="drive-section drive-btns">
            <button className="btn btn--primary" onClick={handleDriveUpload} disabled={driveLoading}>
              {driveLoading ? '⏳ En cours…' : '☁ Sauvegarder maintenant'}
            </button>
            <button className="btn btn--ghost" onClick={handleDriveList} disabled={driveFilesLoading}>
              {driveFilesLoading ? '⏳' : '↻ Actualiser'}
            </button>
          </div>

          {/* ── Historique ── */}
          <div className="drive-section drive-history">
            <div className="drive-history-title">
              Historique des sauvegardes
              <span className="drive-history-hint">Les 30 dernières sauvegardes sont conservées</span>
            </div>
            {driveFiles.length === 0 ? (
              <p className="card__empty" style={{ padding: '10px 0' }}>
                Cliquez sur "Actualiser" pour charger l'historique.
              </p>
            ) : (
              <div className="table-wrap">
                <table className="table table--compact">
                  <thead>
                    <tr>
                      <th>Nom</th>
                      <th>Date</th>
                      <th className="num">Taille</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {driveFiles.map(f => (
                      <tr key={f.id}>
                        <td className="mono">{f.name}</td>
                        <td className="mono">{f.createdAtFormatted}</td>
                        <td className="num mono">{f.sizeFormatted}</td>
                        <td className="td-actions">
                          <button
                            className="btn-sm btn-sm--edit"
                            onClick={() => handleDriveRestore(f.id, f.name)}
                            disabled={driveLoading}
                          >Restaurer</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </>)}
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

      {/* ══════ TVA ══════ */}
      <div className="settings-section" style={{ marginTop: 32 }}>
        <h2 className="settings-section__title">Taxes (TVA)</h2>
        <p className="settings-desc">
          Activez la TVA pour l'afficher sur les tickets, reçus PDF et en mode caisse. Définissez le taux global et le régime par produit (TTC / HT / Exonéré).
        </p>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <form onSubmit={handleSaveTva} className="modal-form">
          <div className="tva-toggle-row">
            <label className="tva-toggle-label">
              <input
                type="checkbox"
                className="tva-toggle-checkbox"
                checked={tva.enabled}
                onChange={e => setTva(t => ({ ...t, enabled: e.target.checked }))}
              />
              <span>Activer la TVA</span>
            </label>
            {tva.enabled && (
              <div className="tva-rate-row">
                <label>Taux TVA (%)</label>
                <input
                  type="number"
                  className="tva-rate-input"
                  min="0" max="100" step="0.1"
                  value={tva.rate}
                  onChange={e => setTva(t => ({ ...t, rate: e.target.value }))}
                />
              </div>
            )}
          </div>
          {tva.enabled && (
            <p className="tva-hint">
              Taux actuel : <strong>{tva.rate}%</strong> — Les produits en mode <em>HT</em> seront convertis en TTC lors de la vente.
              Les produits <em>exonérés</em> ne sont pas soumis à la TVA.
            </p>
          )}
          <button type="submit" className="btn btn--primary" disabled={savingTva} style={{ marginTop: 12 }}>
            {savingTva ? 'Enregistrement…' : 'Enregistrer les paramètres TVA'}
          </button>
        </form>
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
      {isSuperAdmin && <LicenseSection showToast={showToast} />}

      {/* ── Mode Test Onboarding (développement uniquement) ────── */}
      {isSuperAdmin && process.env.NODE_ENV !== 'production' && (
        <div className="settings-section">
          <div className="onb-test-section">
            <p className="onb-test-title">⚠ Zone de test — Super Admin</p>
            <p className="onb-test-desc">
              Réinitialise la licence et les CGU pour rejouer le processus d'onboarding complet
              (Licence → CGU → Connexion). Vos données ne sont pas effacées. Absent de l'exe installé.
            </p>
            <button
              className="btn btn--danger"
              onClick={async () => {
                const ok = await confirm('La licence et les CGU seront réinitialisées. L\'application redémarrera le processus d\'onboarding. Vos données restent intactes. Continuer ?');
                if (!ok) return;
                await window.api.license.resetForTesting();
                await window.api.settings.set('cgu_version', '');
                window.location.reload();
              }}
            >
              Tester l'onboarding complet
            </button>
          </div>
        </div>
      )}

      <ConfirmModal {...confirmProps} />
    </div>
  );
}
