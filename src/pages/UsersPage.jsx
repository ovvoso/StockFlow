import React, { useState, useEffect, useCallback } from 'react';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../hooks/useConfirm';
import PasswordInput from '../components/PasswordInput';

export default function UsersPage({ showToast }) {
  const { isSuperAdmin } = useAuth();
  const { confirm, confirmProps } = useConfirm();
  const [users, setUsers] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [pwModal, setPwModal] = useState(null);
  const [form, setForm] = useState({ username: '', password: '', role: 'user' });
  const [newPw, setNewPw] = useState('');

  const load = useCallback(async () => { setUsers(await window.api.auth.getUsers()); }, []);
  useEffect(() => { load(); }, [load]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.username.trim() || !form.password.trim()) { showToast('Champs requis', 'error'); return; }
    if (form.password.length < 4) { showToast('Mot de passe min. 4 caractères', 'error'); return; }
    const r = await window.api.auth.createUser(form.username.trim(), form.password, form.role);
    if (r.success) { showToast('Compte créé', 'success'); setModalOpen(false); setForm({ username: '', password: '', role: 'user' }); load(); }
    else showToast(r.error, 'error');
  }

  async function handleToggle(u) {
    const r = await window.api.auth.toggleActive(u.id);
    if (r.success) { showToast(`Compte ${r.active ? 'activé' : 'désactivé'}`, 'success'); load(); }
    else showToast(r.error, 'error');
  }

  async function handleDelete(u) {
    if (u.role === 'superadmin') { showToast('Impossible', 'error'); return; }
    if (!await confirm(`Supprimer "${u.username}" ?`)) return;
    await window.api.auth.deleteUser(u.id); showToast('Supprimé', 'success'); load();
  }

  async function handleChangePw(e) {
    e.preventDefault();
    if (newPw.length < 4) { showToast('Min. 4 caractères', 'error'); return; }
    await window.api.auth.changePassword(pwModal.id, newPw);
    showToast('Mot de passe changé', 'success'); setPwModal(null); setNewPw('');
  }

  const roleLabel = r => r === 'superadmin' ? 'Super Admin' : r === 'admin' ? 'Admin' : 'Utilisateur';
  const roleClass = r => r === 'superadmin' ? 'badge--super' : r === 'admin' ? 'badge--primary' : 'badge--neutral';

  // Les admins ne peuvent créer que des users ; les superadmins peuvent créer admin + user
  const availableRoles = isSuperAdmin
    ? [{ v: 'admin', l: 'Administrateur' }, { v: 'user', l: 'Utilisateur' }]
    : [{ v: 'user', l: 'Utilisateur' }];

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">Utilisateurs</h1>
          <p className="page__sub">{users.length} comptes enregistrés</p>
        </div>
        <button className="btn btn--primary" onClick={() => setModalOpen(true)}>+ Créer un compte</button>
      </div>

      <div className="card card--table">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Identifiant</th><th>Rôle</th><th>Statut</th><th>Créé le</th><th></th></tr></thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id} className={!u.active ? 'row--disabled' : ''}>
                  <td className="td-bold">{u.username}</td>
                  <td><span className={`badge ${roleClass(u.role)}`}>{roleLabel(u.role)}</span></td>
                  <td>
                    {u.active
                      ? <span className="badge badge--success">Actif</span>
                      : <span className="badge badge--danger">Désactivé</span>}
                  </td>
                  <td className="mono muted">{new Date(u.created_at).toLocaleDateString('fr-FR')}</td>
                  <td className="td-actions">
                    {u.role !== 'superadmin' && (
                      <>
                        <button className="btn-sm btn-sm--edit" onClick={() => handleToggle(u)}>
                          {u.active ? 'Désactiver' : 'Activer'}
                        </button>
                        <button className="btn-sm btn-sm--edit" onClick={() => { setPwModal(u); setNewPw(''); }}>
                          Mot de passe
                        </button>
                        {isSuperAdmin && (
                          <button className="btn-sm btn-sm--danger" onClick={() => handleDelete(u)}>Supprimer</button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal créer compte */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Nouveau compte">
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-group"><label>Identifiant *</label>
            <input value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} autoFocus placeholder="Ex: jean.dupont" /></div>
          <div className="form-group"><label>Mot de passe *</label>
            <PasswordInput value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Min. 4 caractères" /></div>
          <div className="form-group"><label>Rôle</label>
            <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
              {availableRoles.map(r => <option key={r.v} value={r.v}>{r.l}</option>)}
            </select></div>
          <div className="modal-form__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>Annuler</button>
            <button type="submit" className="btn btn--primary">Créer</button>
          </div>
        </form>
      </Modal>

      <ConfirmModal {...confirmProps} />
      {/* Modal changer mot de passe */}
      <Modal isOpen={!!pwModal} onClose={() => setPwModal(null)} title={pwModal ? `Mot de passe — ${pwModal.username}` : ''}>
        <form onSubmit={handleChangePw} className="modal-form">
          <div className="form-group"><label>Nouveau mot de passe</label>
            <PasswordInput value={newPw} onChange={e => setNewPw(e.target.value)} autoFocus placeholder="Min. 4 caractères" /></div>
          <div className="modal-form__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setPwModal(null)}>Annuler</button>
            <button type="submit" className="btn btn--primary">Changer</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
