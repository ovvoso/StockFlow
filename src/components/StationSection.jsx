import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { HardDrive, Trash2 } from 'lucide-react';
import Modal from './Modal';
import PasswordInput from './PasswordInput';
import { useAuth } from '../context/AuthContext';

// Paramètres › Ce poste (docs/adr/0005) : l'installation active de ce PC, les
// anciennes gardées de côté, et « Tout effacer et repartir à neuf » (Super Admin).
const ROLE_LABELS = { single: 'Poste unique', principal: 'Poste principal', register: 'Caisse reliée' };
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(b / 1024))} Ko`);
const date = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : 'installation d\'origine');

function describe(inst) {
  if (inst.role === 'register') return `Caisse ${inst.registerCode || ''} reliée à « ${inst.principalName || '—'} »`;
  return ROLE_LABELS[inst.role] || 'Installation sans rôle';
}

export default function StationSection({ showToast }) {
  const { isSuperAdmin } = useAuth();
  const [info, setInfo] = useState(null);
  const [wiping, setWiping] = useState(false);

  useEffect(() => { window.api.installation.info().then(setInfo); }, []);
  if (!info) return null;

  return (
    <>
      <div className="settings-section" style={{ marginTop: 32 }}>
        <h2 className="settings-section__title">Ce poste</h2>
      </div>
      <div className="card settings-section">
        <div className="station-inst">
          <HardDrive size={18} aria-hidden="true" />
          <div>
            <b>{describe(info.current)}</b>
            <span>Installation active — {date(info.current.createdAt)} — {size(info.current.size)}</span>
          </div>
        </div>
        {info.previous.map((p) => (
          <div key={p.id} className="station-inst station-inst--old">
            <HardDrive size={18} aria-hidden="true" />
            <div>
              <b>{describe(p)}</b>
              <span>Ancienne installation, gardée de côté — {date(p.createdAt)} — {size(p.size)}
                {p.pendingSales > 0 ? ` — ${p.pendingSales} opération(s) jamais envoyée(s)` : ''}</span>
            </div>
          </div>
        ))}
        <p className="settings-desc" style={{ margin: '12px 0 0' }}>
          Ce poste ne peut plus changer de rôle de lui-même. Pour en refaire une caisse ou repartir d'une installation neuve,
          toutes ses données doivent être effacées.
        </p>
        {isSuperAdmin && (
          <button type="button" className="btn btn--danger-ghost station-wipe" onClick={() => setWiping(true)}>
            <Trash2 size={16} aria-hidden="true" /> Supprimer toutes les données et repartir à neuf
          </button>
        )}
      </div>
      {wiping && createPortal(<WipeDialog onClose={() => setWiping(false)} showToast={showToast} />, document.body)}
    </>
  );
}

/** Effacement complet : mot de passe du Super Admin, nom de l'entreprise, sauvegarde proposée. */
function WipeDialog({ onClose }) {
  const { user } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [withBackup, setWithBackup] = useState(true);
  const [backupDir, setBackupDir] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function pick() {
    const dir = await window.api.installation.pickBackupDir();
    if (dir) setBackupDir(dir);
  }

  async function submit(e) {
    e.preventDefault();
    if (withBackup && !backupDir) { setError('Choisissez où enregistrer la sauvegarde, ou décochez-la.'); return; }
    setBusy(true); setError('');
    const r = await window.api.installation.wipe({ username: user.username, password, confirmName, backupDir: withBackup ? backupDir : null });
    setBusy(false);
    if (!r.success) setError(r.error);
    // Succès : StockFlow redémarre sur une installation neuve.
  }

  return (
    <Modal title="Supprimer toutes les données" isOpen onClose={onClose} width={520}>
      <form className="wipe" onSubmit={submit}>
        <p className="wipe__warn">
          Toutes les données de StockFlow sur ce PC seront <b>définitivement effacées</b> : produits, ventes, clients,
          journal, licence, et les anciennes installations gardées de côté. StockFlow redémarrera comme une installation neuve.
        </p>
        <label className="wipe__check">
          <input type="checkbox" checked={withBackup} onChange={(e) => setWithBackup(e.target.checked)} />
          Enregistrer d'abord une sauvegarde complète (recommandé)
        </label>
        {withBackup && (
          <div className="wipe__dir">
            <button type="button" className="btn btn--ghost" onClick={pick}>Choisir le dossier…</button>
            <span>{backupDir || 'Aucun dossier choisi (clé USB, Documents…)'}</span>
          </div>
        )}
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label>Mot de passe du Super Admin</label>
          <PasswordInput value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} autoFocus />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label>Tapez le nom de l'entreprise pour confirmer</label>
          <input value={confirmName} onChange={(e) => { setConfirmName(e.target.value); setError(''); }} />
        </div>
        {error && <p className="form-hint form-hint--error">{error}</p>}
        <button type="submit" className="btn btn--danger btn--full" disabled={busy || !password || !confirmName}>
          {busy ? 'Effacement…' : 'Tout effacer et repartir à neuf'}
        </button>
      </form>
    </Modal>
  );
}
